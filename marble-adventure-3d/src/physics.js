import RAPIER from '@dimforge/rapier3d-compat'
import {updateRoute,ferryPhase} from './navigation.js'
export const initPhysics = () => RAPIER.init()
export const STEP = 1/120, RADIUS=.63
export const SPEED=10, BOOST_SPEED=15
export const TILT_LIMIT=Math.PI/10
export const crumbleDelay=f=>f.delay??.82
export const warningDuration=f=>f.chain!=null ? .54 : crumbleDelay(f)
const zero = {x:0,y:0,z:0}, identity={...zero,w:1}, down={x:0,y:-1,z:0}
const clamp = (n,a,b) => Math.min(b,Math.max(a,n))
// Local pitch first, then the course heading. Matches Three's Euler order YXZ.
function rot(pitch,yaw) {
  const sy=Math.sin(yaw/2),cy=Math.cos(yaw/2),sx=Math.sin(pitch/2),cx=Math.cos(pitch/2)
  return {x:cy*sx,y:sy*cx,z:-sy*sx,w:cy*cx}
}
const approach=(v,t,a)=>v+clamp(t-v,-a,a)
export function direction(x,z,angle) {
  const exact=n=>Math.abs(n)<1e-12?0:n
  const cos=exact(Math.cos(angle)),sin=exact(Math.sin(angle))
  return {x:x*cos+z*sin,z:z*cos-x*sin}
}
export class Simulation {
  time=0
  started=false
  won=false
  checkpoint=-1
  falls=0
  retries=0
  taken=[false,false,false]
  dynamics=[]
  surfaces=new Map()
  cameraShape=new RAPIER.Ball(.22)
  constructor(course,emit=()=>{}) {
    this.course=course
    this.emit=emit
    const world=this.world=new RAPIER.World({x:0,y:-22,z:0})
    world.timestep=STEP
    world.maxCcdSubsteps=4
    for(const f of [...course.floors,...course.bars]) {
      const mobile=['seesaw','slide','crumble','ferry'].includes(f.type)||!!f.speed
      const h=f.speed?.27:f.type==='seesaw'?.21:.5
      const body=world.createRigidBody(mobile ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.fixed())
      const yaw=f.yaw??0, pitch=f.pitch??0
      const back=direction(0,1,yaw)
      const offset=h*Math.sin(pitch)
      body.setTranslation({x:f.x-back.x*offset,y:f.y-(f.speed?0:h*Math.cos(pitch)),z:-f.s-back.z*offset},true)
      body.setRotation(rot(pitch,yaw),true)
      const desc=RAPIER.ColliderDesc.cuboid(f.w/2,h,f.speed?.28:f.l/2)
      desc.setFriction(f.type==='ice'?.015:.65).setRestitution(f.speed?.4:0)
      const item={f,body,h,back,normal:{
        x:back.x*Math.sin(pitch),y:Math.cos(pitch),z:back.z*Math.sin(pitch)
      }}
      if(!f.speed) this.surfaces.set(world.createCollider(desc,body).handle,item)
      else {
        world.createCollider(desc,body)
        // A real fulcrum forces a choice between a timed jump and a side route.
        if(f.hub)world.createCollider(RAPIER.ColliderDesc.cylinder(.72,.68)
          .setTranslation(0,.18,0).setFriction(.3),body)
      }
      if(mobile) this.dynamics.push(item)
    }
    this.ball=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setCanSleep(false).setAngularDamping(.26))
    this.collider=world.createCollider(RAPIER.ColliderDesc.ball(RADIUS).setFriction(.65).setRestitution(.015),this.ball)
    this.reset()
  }

  reset(reason) {
    if(this.won) return
    if(reason==='fall') this.falls++
    if(reason==='retry') this.retries++
    const spawn=this.course.gates[this.checkpoint]||{x:0,y:0,s:0}
    this.routeIndex=spawn.indexFloor??0
    this.distance=spawn.distance??0
    this.highWater=this.distance
    this.pos={x:spawn.x,y:spawn.y+RADIUS+.02,z:-spawn.s}
    this.ball.setTranslation(this.pos,true)
    this.ball.setLinvel(zero,true)
    this.ball.setAngvel(zero,true)
    this.ball.setRotation(identity,true)
    this.ball.resetForces(true)
    this.ball.resetTorques(true)
    this.motion=this.buffer=this.lock=this.boost=this.speed=this.impact=0
    this.floorY=spawn.y
    this.coyote=.09
    this.ground=null
    this.spring=null
    for(const d of this.dynamics) {
      d.angle=d.omega=d.elapsed=d.vx=d.vz=0
      d.falling=false
      d.body.setEnabled(true)
      this.move(d,true)
    }
    // Step once to rebuild broad phase after teleporting the player and kinematic bodies.
    this.world.step()
    this.ground=this.support()
    if(reason) this.emit(reason)
  }
  support() {
    const ray=new RAPIER.Ray(this.ball.translation(),down)
    // The downward ray reaches a sloping support farther than a horizontal one.
    const hit=this.world.castRayAndGetNormal(ray,(RADIUS+.075)/.58,false,undefined,undefined,this.collider)
    if(hit&&hit.normal.y>.58&&hit.timeOfImpact*hit.normal.y<=RADIUS+.075) {
      const item=this.surfaces.get(hit.collider.handle)
      if(item?.body.isEnabled()&&!item.falling) return item
    }
    return null
  }
  cameraDistance(position,dir,len) {
    const hit=this.world.castShape(position,identity,dir,this.cameraShape,0,len,true,undefined,undefined,this.collider)
    return hit?Math.max(.03,hit.time_of_impact-.09):len
  }
  shadow() {
    const hit=this.world.castRayAndGetNormal(new RAPIER.Ray(this.pos,down),12,false,undefined,undefined,this.collider)
    return hit&&hit.normal.y>.5&&hit.collider.isEnabled()&&hit.collider.parent()?.isEnabled()?hit:null
  }
  move(d,reset=false) {
    const {f,body,h}=d
    const t=this.motion
    let x=f.x, y=f.y-h, z=-f.s, pitch=0,yaw=f.yaw??0
    if(f.speed) {
      y=f.y
      yaw=t*f.speed+f.phase
    } else if(f.type==='slide') {
      x+=f.range*Math.sin(t*f.rate)
    } else if(f.type==='ferry') {
      const phase=ferryPhase(f,t)
      x-=(f.travelX??0)*phase
      z+=(f.travelS??f.range)*phase
    } else if(f.type==='seesaw') {
      // Damped pivot: load torque depends on the marble's signed distance to the fulcrum.
      const lever=(this.pos.x-f.x)*d.back.x+(this.pos.z+f.s)*d.back.z
      const load=d===this.ground?clamp(lever/(f.l/2),-1,1):0
      // Keep the tip's initial downward acceleration below gravity so the
      // rider stays in contact. Release into a lighter, underdamped return.
      const occupied=d===this.ground
      const torque=occupied?16*load-30*d.angle-7*d.omega:-18*d.angle-3.7*d.omega
      d.omega+=clamp(torque,-2.35,2.35)*STEP
      d.angle=clamp(d.angle+d.omega*STEP,-TILT_LIMIT,TILT_LIMIT)
      if(Math.abs(d.angle)>=TILT_LIMIT&&d.angle*d.omega>0)d.omega=0
      pitch=d.angle
      d.normal={x:d.back.x*Math.sin(pitch),y:Math.cos(pitch),z:d.back.z*Math.sin(pitch)}
    } else if(f.type==='crumble') {
      const under=this.ground?.f
      const triggered=d===this.ground||(f.chain!=null&&under?.chain===f.chain)
      const delay=crumbleDelay(f)
      const warn=delay-warningDuration(f)
      if(d.elapsed||triggered) {
        if(d.elapsed<=warn&&d.elapsed+STEP>warn)this.emit('crack',d)
        d.elapsed+=STEP
      }
      const fall=d.elapsed-delay
      if(fall>=0&&!d.falling) {
        d.falling=true
        this.emit('break',d)
      }
      if(d.falling) y-=(f.chain!=null?36:14)*fall*fall
      if(fall>.82) body.setEnabled(false)
      if(d.elapsed>4) {
        d.elapsed=0
        d.falling=false
        y=f.y-h
        reset=true
        body.setEnabled(true)
      }
    }
    if(!body.isEnabled()) return
    const prev=body.translation()
    d.vx=reset?0:(x-prev.x)/STEP
    d.vz=reset?0:(z-prev.z)/STEP
    if(reset) {
      body.setTranslation({x,y,z},true)
      body.setRotation(rot(pitch,yaw),true)
    }
    body.setNextKinematicTranslation({x,y,z})
    body.setNextKinematicRotation(rot(pitch,yaw))
  }

  tick({x=0,z=0,jump=false,brake=false}={}) {
    if(this.won) return
    if(x||z||jump) this.started=true
    if(!this.started) return
    this.time+=STEP
    this.motion+=STEP
    for(const d of this.dynamics) this.move(d)
    const ground=this.ground, f=ground?.f
    const v=this.ball.linvel()
    const ice=f?.type==='ice'
    this.buffer=jump?.14:Math.max(0,this.buffer-STEP)
    this.lock=Math.max(0,this.lock-STEP)
    this.coyote=ground?.105:Math.max(0,this.coyote-STEP)
    this.boost=Math.max(0,this.boost-STEP)
    if(f?.type==='boost') {
      if(!this.boost) this.emit('boost')
      this.boost=1.52
    }
    const power=brake?3.25:this.boost?BOOST_SPEED:SPEED
    const norm=Math.max(1,Math.hypot(x,z))
    // On a pivot let the drive yield a little to the downhill component.
    // No input means free rolling governed by Rapier, as on a fixed ramp.
    const pivot=f?.type==='seesaw'
    const bias=pivot&&!brake&&(x||z)?6*Math.sin(ground.angle):0
    const dx=x*power/norm+(f?.vx||ground?.vx||0)+(bias?bias*ground.back.x:0)
    const dz=z*power/norm+(f?.vz||ground?.vz||0)+(bias?bias*ground.back.z:0)
    const accel=ground?(brake?42:ice?5.3:30):9
    const coasting=(!!f?.pitch||pivot)&&!x&&!z&&!brake&&!ice
    const drag=coasting ? .15+.85*Math.max(0,Math.hypot(v.x,v.z)-14) : 0
    const follow=(value,target,input)=>{
      // With no drive or brake on a ramp, leave tangential acceleration to
      // Rapier gravity and contact friction. A small drag limits long descents.
      if(coasting) return value*(1-Math.min(1,drag*STEP))
      // Let the swept bar keep its momentum. Shift still gives immediate braking.
      if(this.impact>0&&!brake) return approach(value,target,5*STEP)
      if(!ground&&!input&&!brake) return value*.999
      const a=(!input&&!brake&&ground)?(ice?1.05:20):accel
      return approach(value,target,a*STEP)
    }
    v.x=follow(v.x,dx,x)
    v.z=follow(v.z,dz,z)
    if(ground&&!coasting) {
      const a=this.ball.angvel()
      // Match the rolling surface speed to the full tangent, including rise.
      const n=ground.normal, vx=v.x-(ground.vx||0), vz=v.z-(ground.vz||0)
      const vy=-(n.x*vx+n.z*vz)/n.y
      const rx=(n.y*vz-n.z*vy)/RADIUS, rz=(n.x*vy-n.y*vx)/RADIUS
      const ry=(n.z*vx-n.x*vz)/RADIUS
      this.ball.setAngvel({x:approach(a.x,rx,.6),y:ry?approach(a.y,ry,.6):a.y*.97,z:approach(a.z,rz,.6)},true)
    }
    if(f?.type==='spring'&&this.spring!==ground) {
      this.spring=ground
      v.y=14.6
      const {back}=ground
      const impulse=Math.max(0,9.25+v.x*back.x+v.z*back.z)
      v.x-=back.x*impulse
      v.z-=back.z*impulse
      this.lock=.2
      this.buffer=this.coyote=0
      this.emit('spring')
    } else if(this.buffer&&this.coyote&&!this.lock) {
      v.y=9.55
      this.buffer=this.coyote=0
      this.lock=.16
      this.emit('jump')
    }
    if(ground&&f.type!=='spring') this.spring=null
    this.ball.setLinvel(v,true)
    this.world.step()
    const p=this.pos=this.ball.translation()
    const recovering=this.impact>0
    this.impact=Math.max(0,this.impact-STEP)
    if(this.course.bars.length) {
      this.world.contactPairsWith(this.collider,other=>{
        if(this.surfaces.has(other.handle))return
        this.world.contactPair(this.collider,other,m=>{
          if(m.numSolverContacts())this.impact=.42
        })
      })
      if(!recovering&&this.impact)this.emit('bump')
    }
    this.speed=Math.hypot(v.x,v.z)
    this.ground=this.lock?null:this.support()
    if(this.ground) {
      if(!ground&&v.y<-3.4) this.emit('land')
      this.floorY=p.y-RADIUS
    }
    updateRoute(this)
  }
  dispose() { this.world.free() }
}

export class FixedClock {
  remaining=0
  advance(dt,tick) {
    // Limit recovery work after a stall. Paused/hidden tabs don't call advance.
    this.remaining+=Math.min(dt,.125)
    while(this.remaining>=STEP-1e-9) {
      tick()
      this.remaining-=STEP
    }
  }
}
