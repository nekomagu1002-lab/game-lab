import {along,across} from '../src/navigation.js'

// Keyboard-only controller for both browser replay and Node. Read the live
// position, velocity and visible mechanism phases; never change game state.
const drivers = new WeakMap()
const tau = 2*Math.PI
const point = f => ({x:f.x,z:-f.s})
const clamp = (v,n) => Math.min(n,Math.max(-n,v))

function route(course) {
  return {
    gaps:new Map(course.gaps.map(g=>[g.indexFloor,g])),
    bars:new Map(course.bars.map(b=>[b.indexFloor,b])),
    hold:0
  }
}

export function drive(sim,collect=true) {
  let state=drivers.get(sim)
  if(!state||!sim.motion||sim.motion<state.lastMotion) {
    state=route(sim.course)
    drivers.set(sim,state)
  }
  state.lastMotion=sim.motion
  // 30 Hz direction changes. A space press lasts one physics tick.
  if(state.hold-- > 0) return state.keys
  state.hold=3
  const {course:c,pos:p,routeIndex:i}=sim
  const f=c.floors[i], next=c.floors[i+1], v=sim.ball.linvel()
  const ice=f.type==='ice'
  const grounded=!!sim.ground
  const fromCenter=along(p,f)
  const edge=f.l*Math.cos(f.pitch)/2-fromCenter
  const gap=state.gaps.get(i)

  // Aim at the center of the bend first, then turn. Ice needs an explicit
  // brake to shed the component of velocity along the old heading.
  if(f.turn!=null&&fromCenter>=-(ice?1.4:2.2)) state.turn=f
  const yaw=state.turn===f?f.turn:f.yaw
  const cos=Math.round(Math.cos(yaw)), sin=Math.round(Math.sin(yaw))
  const forward=-(v.x*sin+v.z*cos), side=v.x*cos-v.z*sin
  const axis={x:f.x,s:f.s,yaw}
  let go=1, target=0, brake=ice&&state.turn===f&&Math.abs(side)>1
  let jump=false

  // Move toward an offset star while there is still room to steer back.
  if(collect) {
    c.stars.forEach((star,k)=>{
      if(sim.taken[k]||star.indexFloor<i||star.indexFloor>i+1) return
      const d=-along(p,{...star,yaw})
      if(d>-.6&&d<8) target=across(point(star),axis)
    })
  }

  if(gap) {
    const d=-along(p,gap)
    if(d<5.1) {
      const offset=across(point(next),axis)
      target=grounded?clamp(offset,f.w/2-1):offset
    }
    if(d>0&&d<1.4&&grounded) jump=true
  }
  if(f.launch&&edge>0&&edge<=f.launch+.16&&grounded) jump=true
  const slide=f.type==='slide'?f:next?.type==='slide'&&edge<5?next:null
  if(slide) {
    target=across(point(slide),axis)+slide.range*Math.sin(slide.rate*(sim.motion+.25))*.75
  }
  // Wait on the dock for the inbound ferry. Ride without directional
  // input, then aim at the far dock as the deck slows down.
  if(next?.type==='ferry'&&edge<3.3&&state.board!==next) {
    const phase=sim.motion*next.rate%tau
    if(phase>tau-.59&&phase<tau-.24) state.board=next
    else {go=0; brake=true}
  }
  if(f.type==='ferry'&&grounded) {
    const phase=sim.motion*f.rate%tau
    if(phase>Math.PI-.58&&phase<Math.PI+.2) state.depart=f
    const deck=sim.ground.body.translation()
    const local=along(p,{x:deck.x,s:-deck.z,yaw})
    if(state.depart!==f) {
      if(local> -1.7) go=0
      target=across(p,axis)+side*.16
    } else {
      target=across(point(next),axis)
    }
  }
  const bar=state.bars.get(i)
  if(bar) {
    const d=-along(p,{...bar,yaw})
    if(d>5.8&&state.passed!==bar) {
      const eta=d/10+Math.max(0,10-forward)**2/600
      const angle=bar.phase+bar.speed*(sim.motion+eta)-yaw
      if(Math.abs(Math.sin(angle))<.16) state.passed=bar
      else {go=0; brake=true}
    }
    if(d>0&&d<4.05&&grounded) jump=true
  }
  const lead=!grounded ? .39 : ice&&!brake ? Math.max(.23,Math.abs(side)/10.6) : .16
  const error=target-across(p,axis)-side*lead
  const steer=Math.abs(error)>.23?Math.sign(error):0
  state.keys={x:steer*cos-go*sin,z:-go*cos-steer*sin,brake,jump:false}
  return jump?{...state.keys,jump}:state.keys
}
