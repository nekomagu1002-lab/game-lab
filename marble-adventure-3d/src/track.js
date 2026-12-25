import * as T from 'three'
import {marble, group, batch, goldStar, shadow, tree, leaf, flower, drum, box, shape, island, PI, seeded} from './art.js'
import {sceneBase,palettes,addLandmark} from './scenery.js'
import {RADIUS,crumbleDelay,warningDuration} from './physics.js'
import {across,along} from './navigation.js'

const warm=0xfffaf0, blue=0x137fe5, gold=0xffb611, ink=0x253b63
function arrow(parent,x,y,z,size,c,angle=0) {
  const g=group(parent,x,y,z)
  g.rotation.y=angle
  for(const j of [-1,1]) box(g,c,.38*j*size,0,0,1.07*size,.018,.32*size).rotation.y=-j*.6
}
function checks(g,z,width) {
  for(let j=0;j<2;j++) for(let i=0;i<16;i++)
    box(g,(i+j)%2?ink:warm,(i-7.5)*width/16,.017,z-j*width/16,width/16,.028,width/16)
}
function gate(g,w,z,goal=false) {
  const main=goal?0xff5921:0x03d8cb
  const half=w/2-.14
  for(const s of [-half,half]) {
    drum(g,ink,s,.32,z,.42,.61,.64)
    drum(g,main,s,2.52,z,.23,.28,4.1)
    for(const y of [1,1.44,4.3]) drum(g,warm,s,y,z,.3,.3,.21)
    leaf(g,gold,s,4.87,z,.45)
    box(g,ink,s,2.6,z,.77,1.54,.64)
    const tick=group(g,s,2.65,z+.34)
    arrow(tick,0,0,0,.41,main)
    tick.rotation.x=PI/2
  }
  if(goal) {
    for(let i=0;i<24;i++)
      for(let j=0;j<2;j++) box(g,(i+j)%2?ink:warm,(i-11.5)*half/12,4.68+j*half/12,z,half/12,half/12,.27)
    checks(g,z,w)
  } else {
    for(let i=-1;i<=1;i++) box(g,i===0?main:warm,0,.03,z+i*.35,w,.03,i===0?.47:.18)
    for(let i=0;i<10;i++) {
      const x=(i-4.5)*1.04
      leaf(g,warm,x,4.65+.038*(25-x*x),z,.12,.22,.12,true)
    }
  }
}
function plant(g,id,x,y,z,k,rand) {
  if([2,5,6].includes(id)) {
    const colors=[palettes[id][2],palettes[id][4],palettes[id][5]]
    for(let i=0;i<4;i++) {
      const h=k*(1+rand()*2)
      const p=group(g,x+rand()*k,y,z+rand()*k)
      p.rotation.z=rand()*.85-.4
      drum(p,colors[(i+1)%3],0,h*.5,0,.38*k,.41*k,h,6)
      drum(p,colors[i%3],0,h,0,id===2?.41*k:0,.4*k,k*.54,6)
    }
  } else tree(g,x,y,z,k,[3,4,8].includes(id)?id:Math.floor(rand()*2))
}

function dress(g,id,f,rand,pad) {
  const {w,l}=f, [,,grass,,dirt]=palettes[id]
  const garden=[0,1,4,9].includes(id)
  if(pad) {
    for(const sign of [-1,1]) {
      const n=f.type==='start'?4:2
      for(let i=0;i<n;i++) {
        const x=sign*(w/2+1.6+rand()*1.3),z=l*(i+.47)/n-l/2
        island(g,x,-.35,z,2.6+rand()*.65,grass,dirt)
        plant(g,id,x,-.34,z,1+rand()*.5,rand)
        for(let j=0;j<4;j++) leaf(g,garden?0x58b929:grass,x-sign*1.18,-.04,z+rand()*3-1.35,.72,.54,.69,true)
      }
    }
  }
  for(const sign of [-1,1]) {
    for(let j=-l/2+1;j<l/2-1;j+=3.7) {
      if(rand()<.12) continue
      const x=sign*(w/2-.26)
      if(garden&&w>6) {
        leaf(g,0x63b723,x,.05,j,.21,.27,.19,true)
        if(rand()<.55) flower(g,x,0,j+.2,.68+rand()*.33,rand()>.3?warm:0xff7678)
      } else {
        box(g,warm,x,.012,j,.23,.02,.82)
      }
    }
  }
}

const special={boost:0x00beef, spring:0xff4084, ice:0x82edff, conveyor:0x486382,
  crumble:0xf58a47, seesaw:0xffc347, ferry:0xe0ffff,slide:0xe0ffff}
// Only scenery can be cut away. The floor and all physical hazards stay opaque.
function cutaway(material,focus) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.focus={value:focus}
    shader.vertexShader='varying vec3 sceneryPosition;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nsceneryPosition=(modelMatrix*vec4(transformed,1.0)).xyz;')
    shader.fragmentShader='uniform vec3 focus; varying vec3 sceneryPosition;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      vec3 axis=cameraPosition-focus;
      float along=clamp(dot(sceneryPosition-focus,axis)/max(.01,dot(axis,axis)),0.,1.);
      vec3 delta=sceneryPosition-focus-along*axis;
      if(along>.015 && dot(delta,delta)<1.5)discard;
      `)
  }
}
function corner(g,f,id,focus) {
  const [, ,rim,road,dirt]=palettes[id], ice=f.type==='ice'
  const w=f.w,h=w/2,side=f.sign
  const border=ice?0x209acf:rim
  box(g,dirt,0,-.6,0,w-.04,.8,w-.04)
  box(g,ice?special.ice:road,0,-.14,0,w,.28,w)
  // Mark the outside of the turn, leaving both road mouths unobstructed.
  for(const angle of [0,side*PI/2]){
    const p=group(g)
    p.rotation.y=angle
    box(p,border,0,-.21,-h+.38,w,.43,.76)
    for(let j=0;j<10;j++) box(p,j%2?warm:ink,(j-4.5)*(w-1)/10,.017,-h+.81,(w-1)/10,.03,.26)
  }
  for(const [height,a,color] of [[.022,.17,ink],[.043,0,ice?warm:gold]]) {
    const outline=new T.Shape()
    const vertices=[[-.44-a,3.12+a],[-.44-a,-.44-a],[1.84-a,-.44-a],
      [1.84-a,-1.53-a*1.9],[3.78+1.65*a,0],[1.84-a,1.53+a*1.9],
      [1.84-a,.44+a],[.44+a,.44+a],[.44+a,3.12+a]]
    vertices.forEach(([x,z],i)=>outline[i?'lineTo':'moveTo'](x*side,-z))
    outline.closePath()
    shape(g,new T.ShapeGeometry(outline),color,0,height,0).rotation.x=-PI/2
  }
  // Direction signs are beyond the far edge of the physical deck.
  const board=group(null)
  for(const x of [-2.1,2.1]) drum(board,ink,x,.52,-h-.08,.09,.13,1.22)
  box(board,ink,0,1.58,-h-.08,5.5,1.76,.16)
  box(board,0xffbf18,0,1.58,-h+.013,5.28,1.52,.04)
  for(const x of [-1.58,0,1.58])for(const sign of [-1,1])
    box(board,ink,x,1.58+.28*sign,-h+.06,.99,.32,.075).rotation.z=-side*sign*.67
  batch(g)
  batch(board)
  cutaway(board.children[0].material,focus)
  g.add(board)
  g.position.set(f.x,f.y,-f.s)
  g.rotation.y=f.yaw
  return g
}
function surface(parent,f,id,rand,moving,focus) {
  const g=group(parent)
  if(f.turn!=null) return corner(g,f,id,focus)
  const {w,l,type}=f
  const [,,rim,road,dirt,trim]=palettes[id]
  const pad=['gate','start','island','finish'].includes(type)
  const foliage=pad?group(null):g
  const edge=type in special
  const verge=edge?.26:Math.min(.95,w*.116)
  const h=moving?moving.h*2:id===7?1:pad?2.2:1.26
  const c=special[type]||road
  const band=edge?type==='ice'?warm:ink:rim
  box(g,dirt,0,-h*.5-.09,0,w-.06,h-.18,l-.07)
  box(g,band,0,-.13,0,w,.24,l)
  box(g,c,0,-.047,0,w-2*verge,.094,l)
  for(const sign of [-1,1]) {
    const x=sign*(w/2-verge/2)
    box(g,band,x,-.04,0,verge,.08,l)
    box(g,edge?gold:trim,sign*(w/2-.04),-.34,0,.095,.14,l-.08)
    if(!edge) {
      box(g,warm,sign*(w/2-verge-.1),.007,0,.16,.015,l-.1)
      for(let z=-l/2+.6;z<l/2;z+=2.1)
        box(g,trim,sign*(w/2-verge-.32),.006,z,.16,.015,.84)
    }
  }
  if(!edge) {
    for(let i=0;i<l*1.05;i++){
      const x=(rand()-.5)*(w-2.8),z=(rand()-.5)*(l-.7)
      const shade=new T.Color(c).multiplyScalar(rand()<.5?.89:1.06).getHex()
      box(g,shade,x,.003,z,.13+rand()*.54,.007,.08+rand()*.14)
    }
    if(type==='start') {
      checks(g,l/2-9,w-2*verge)
      for(const side of [-1,1]) {
        const x=side*(w/2-.42)
        drum(foliage,warm,x,1.72,l/2-9,.068,.084,3.44)
        leaf(foliage,gold,x,3.51,l/2-9,.16)
        for(let i=0;i<6;i++)
          box(foliage,0xff3745,x+side*(.12+i*.23),2.83-i*.02,l/2-9,.24,1.05-.16*i,.08)
      }
    }
    if(type==='gate') gate(foliage,w,0)
    if(type==='finish') gate(foliage,w,2,true)
    dress(foliage,id,f,rand,pad)
    if(type!=='hazard'&&type!=='finish')
      for(let z=l*.5-4;z>-l*.5+2;z-=10) arrow(g,0,.022,z,.74,warm)
    if(pad) {
      for(let i=0;i<9;i++) leaf(foliage,dirt,(rand()-.5)*w,-h-1,(rand()-.5)*l,1.9,1.4+rand()*1.6,1.8,true)
    }
  } else {
    if(type==='spring') {
      for(let k=3;k>=1;k--) drum(g,k%2?warm:0xf8329f,0,.05-.009*k,0,.41*k,.41*k,.038,24)
      for(const x of [-2.6,2.6]) arrow(g,x,.04,0,.85,warm)
    } else if(type==='boost'||type==='conveyor') {
      const angle=type==='boost'?0:Math.atan2(-f.vx,-f.vz)-f.yaw
      for(let z=-l/2+1.2;z<l/2;z+=2.1) {
        for(const x of [-w*.26,0,w*.26]) arrow(g,x,.03,z,1.1,type==='boost'?warm:gold,angle)
      }
    } else if(type==='ice') {
      for(let i=0;i<l*.8;i++) {
        box(g,0xcaffff,(rand()-.5)*(w-2),.008,(rand()-.5)*(l-1),.08,.018,.44+rand()*1.37).rotation.y=.76
      }
    } else if(type==='crumble') {
      for(let i=0;i<5;i++) {
        const x=(rand()-.5)*(w-2),z=.3+(rand()-.5)*Math.min(3,l-2.3)
        box(g,0x872c31,x,.02,z,.13,.016,1.3).rotation.y=.5
        box(g,0xbb4031,x-.12,.02,z-.74,.09,.016,.58).rotation.y=-.75
      }
      box(g,ink,0,.011,-l/2+.09,w,.024,.18)
    } else {
      const color=type==='seesaw'?ink:0x019ddb
      for(const side of [-1,1]){
        box(g,color,0,.012,side*(l/2-.48),w-.65,.025,.34)
        if(type==='slide')arrow(g,side*1.72,.021,0,1.08,color,-side*PI/2)
        else if(type==='ferry')arrow(g,0,.021,side*2.16,1.16,color,0)
        else for(let i=0;i<(side<0?1:2);i++)arrow(g,0,.021,side*1.23*(i+1),.84,color)
      }
      if(type==='seesaw') {
        drum(g,ink,0,-.58,0,.55,.55,w+.4,12).rotation.z=PI/2
        box(g,warm,0,.015,0,w,.025,.25)
      } else drum(g,color,0,-1.05,0,2.5,1.68,.53)
    }
  }
  batch(g,f.yaw?1:0)
  if(f.launch) {
    // Keep the jump stripe yellow while a failing tile flashes red.
    const stripe=group(g,0,0,f.launch-l/2)
    box(stripe,ink,0,.046,0,w-.24,.032,2.42)
    box(stripe,0xffdc14,0,.066,0,w-.53,.028,2.06)
    for(const side of [-1,0,1])arrow(stripe,side*w*.28,.1,0,Math.min(.92,w*.12),ink)
    batch(stripe)
  }
  if(pad) {
    batch(foliage)
    cutaway(foliage.children[0].material,focus)
    g.add(foliage)
  }
  if(!moving) {
    g.position.set(f.x,f.y,-f.s)
    g.rotation.set(f.pitch,f.yaw,0,'YXZ')
  }
  return g
}
function bar(parent,f) {
  const g=group(parent)
  box(g,0xec2139,0,0,0,f.w,.54,.56)
  for(let x=-f.w*.5+.45;x<f.w*.5;x+=1.45) box(g,warm,x,0,0,.44,.55,.57)
  drum(g,ink,0,.13,0,.68,.68,1.34,16)
  drum(g,gold,0,.85,0,.64,.68,.1,16)
  drum(g,0xef2639,0,.91,0,.4,.4,.04,12)
  return batch(g)
}

function distant(scene,sim,rotors,rand) {
  const {id,floors,gates}=sim.course
  const [,,grass,,rock]=palettes[id]
  const deco=[],placed=[]
  function vacant(x,z,r) {
    if(placed.some(a=>Math.hypot(x-a.x,z-a.z)<r+a.r+2)) return false
    if(floors.some(f=>{
      const dl=Math.abs(along({x,z},f))-f.l/2-(f.type==='ferry'?6:0)
      const dw=Math.abs(across({x,z},f))-f.w/2-(Math.abs(f.side||0)/2||f.range||0)
      return Math.max(dw,dl)<r+6
    })) return false
    placed.push({x,z,r})
    return true
  }
  if(id===7) {
    // One fixed spire at the heart of both laps gives the player a height reference.
    const tower=group(scene,24,-3,-24)
    island(tower,0,0,0,11,grass,rock)
    batch(tower)
    addLandmark(tower,rotors,7,0,0,0,3.25,0)
    placed.push({x:24,z:-24,r:12})
    deco.push(tower)
  }
  for(const [i,f] of [{x:0,y:0,s:0,yaw:0},...gates].entries()) {
    if(id===7)break
    for(const sign of [1,-1]){
      const side=sign*(i%2===0?1:-1)
      const x=f.x+side*19*Math.cos(f.yaw)-23*Math.sin(f.yaw)
      const z=-f.s-side*19*Math.sin(f.yaw)-23*Math.cos(f.yaw)
      if(!vacant(x,z,6.3))continue
      const p=group(scene,x,f.y-1,z)
      const g=group(p)
      island(g,0,0,0,6.3,grass,rock)
      plant(g,id,side*4.5,0,1.1,.97,rand)
      batch(g)
      addLandmark(p,rotors,id,0,id===1?3:0,0,1.12,f.yaw-side*.48)
      deco.push(p)
      break
    }
  }
  for(let i=0;i<floors.length;i++) {
    const f=floors[i],side=i%2===0?-1:1
    const a=f.yaw+side*(.9+rand()*1.24),d=22+rand()*20
    const x=f.x-Math.sin(a)*d,z=-f.s-Math.cos(a)*d
    const r=4+rand()*6
    if(!vacant(x,z,r)) continue
    const g=group(scene,x,f.y-10+rand()*11,z)
    island(g,0,0,0,r,grass,rock)
    for(let j=0;j<5;j++) plant(g,id,(rand()-.5)*r,0,(rand()-.5)*r,.85+rand(),rand)
    deco.push(batch(g))
  }
  return deco
}

// Snow, petals, embers and drifting glints share one instance buffer.
function weather(scene,id,rand) {
  const flurry=id===3,petals=id===4,embers=id===6||id===2
  const tint=[0xfff991,0xffffff,0xffcc4b,0xffffff,0xff98c7,0x9cffff,0xffeb54,0xfff4b1,0xffbd37,0xfffaf5][id]
  const n=flurry||petals||embers?160:68
  const geo=petals?new T.IcosahedronGeometry(.128):new T.OctahedronGeometry(.094)
  const bits=new T.InstancedMesh(geo,new T.MeshBasicMaterial({color:tint}),n)
  const field=Array.from({length:n},()=>[rand()*46,rand()*15,rand()*54,rand()])
  const tmp=new T.Object3D()
  bits.frustumCulled=false
  scene.add(bits)
  const wrap=T.MathUtils.euclideanModulo
  return (p,t)=>{
    const dy=t*(flurry?-1.7:petals?-.94:embers?2.6:.25)
    field.forEach(([x,y,z,k],i)=>{
      const px=wrap(x+t*.38+Math.sin(t+z)-p.x,46)-23
      const py=wrap(y+dy*(1+k*.5)-p.y,15)-4
      const pz=wrap(z-p.z,54)-40
      tmp.position.set(p.x+px,p.y+py,p.z+pz)
      tmp.rotation.set(t*.76+k,x+t*1.2,t*.5+y)
      const v=Math.min(1,Math.max(0,(Math.hypot(px,py,pz)-5)*.25))*(.6+Math.sin(t*2+x)*.33)
      tmp.scale.set(v,petals?v*.22:v,v*(petals?1.6:1))
      tmp.updateMatrix()
      bits.setMatrixAt(i,tmp.matrix)
    })
    bits.instanceMatrix.needsUpdate=true
  }
}

export function playArt(sim,skin) {
  const {scene,camera,rotors,environment}=sceneBase(sim.course.id)
  const {id,floors,stars}=sim.course, rand=seeded(id*37+234)
  const decor=distant(scene,sim,rotors,rand)
  const chunks=[],mobile=[]
  const items=stars.map(a=>goldStar(scene,a.x,a.y,-a.s,.86))
  const starShadows=stars.map(a=>shadow(scene,1.05,a.x,a.y-1,-a.s))
  const drift=weather(scene,id,seeded(39+id))
  const halo=shadow(scene,1)
  const ball=marble(skin,RADIUS)
  scene.add(ball)
  for(const f of floors) {
    const d=sim.dynamics.find(d=>d.f===f)
    const mesh=surface(scene,f,id,rand,d,ball.position)
    if(d) mobile.push({mesh,d})
    else chunks.push(mesh)
  }
  for(const d of sim.dynamics.filter(d=>d.f.speed)) mobile.push({mesh:bar(scene,d.f),d})
  for(const a of sim.course.gaps) {
    const floor=floors[a.indexFloor]
    const moving=mobile.find(e=>e.d.f===floor)
    const g=moving?group(moving.mesh,0,0,-floor.l/2):group(scene,a.x,a.y,-a.s)
    if(!moving)g.rotation.y=a.yaw
    for(let i=-2;i<=2;i++)
      box(g,i%2?0xfff2cc:0xff6034,i*a.w*.16,.049,.35,a.w*.16,.051,.55)
    if(a.side)arrow(g,0,.078,2.35,1.1,ink,-Math.atan2(a.side,6))
    batch(g)
    if(!moving)chunks.push(g)
  }
  const fx=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),110)
  fx.frustumCulled=false
  scene.add(fx)
  const particles=[],dummy=new T.Object3D()
  function burst(n,color,size=.14,speed=5) {
    for(let i=0;i<n;i++) {
      const a=rand()*2*PI, v=(.13+rand())*speed
      particles.push({p:new T.Vector3().copy(sim.pos),v:new T.Vector3(Math.cos(a)*v,rand()*speed*1.26,Math.sin(a)*v),
        ttl:.45+rand()*.5,c:new T.Color(i%3?color:warm),r:size*(.6+rand())})
    }
    if(particles.length>110) particles.splice(0,particles.length-110)
  }
  const up=new T.Vector3(0,0,1), direction=new T.Vector3(),aim=new T.Vector3()
  let zoom=9.1, smoothY=0, trail=0,lift=0
  function update(t,dt,yaw,pitch,snap=false) {
    const pos=sim.pos
    ball.position.copy(pos)
    ball.quaternion.copy(sim.ball.rotation())
    smoothY=snap?pos.y:T.MathUtils.lerp(smoothY,pos.y,1-Math.exp(-12*dt))
    smoothY=T.MathUtils.clamp(smoothY,pos.y-.72,pos.y+.6)
    // Course headings only affect the guide and explicit C/reset commands.
    // Keep the orbit and FOV fixed. Ease over close obstacles and back out,
    // with a hard collision limit if an object suddenly crosses the sightline.
    const boom=9.1
    aim.set(pos.x,smoothY+.49,pos.z)
    function clearance(angle) {
      direction.set(Math.sin(yaw)*Math.cos(angle),Math.sin(angle),Math.cos(yaw)*Math.cos(angle))
      return sim.cameraDistance(aim,direction,boom)
    }
    const direct=clearance(pitch)
    const desired=Math.min(1.25-pitch,Math.max(0,4.4-direct)*.21)
    lift=snap?desired:T.MathUtils.lerp(lift,desired,1-Math.exp(-(desired>lift?12:6)*dt))
    const angle=pitch+lift
    const safe=lift>1e-6?clearance(angle):direct
    zoom=snap?safe:Math.min(safe,T.MathUtils.lerp(zoom,safe,1-Math.exp(-6*dt)))
    camera.position.copy(aim).addScaledVector(direction,zoom)
    camera.rotation.set(-angle+.108,yaw,0,'YXZ')
    environment(t)
    drift(pos,t)
    for(const g of chunks) g.visible=Math.abs(g.position.z-pos.z)<106
    for(const g of decor) g.visible=Math.abs(g.position.z-pos.z)<105
    for(const {mesh,d} of mobile) {
      mesh.visible=d.body.isEnabled()&&Math.abs(-d.f.s-pos.z)<100
      if(!mesh.visible) continue
      mesh.quaternion.copy(d.body.rotation())
      mesh.position.copy(d.body.translation())
      if(!d.f.speed) mesh.translateY(d.h)
      if(d.f.type==='crumble') {
        const left=crumbleDelay(d.f)-d.elapsed
        const danger=d.elapsed>0&&left<=warningDuration(d.f)
        const flash=.72+.28*Math.cos(32*left)
        mesh.children[0].material.color.setRGB(1,1,1)
        if(danger)mesh.children[0].material.color.setRGB(1,Math.max(.08,left*flash),.15)
      }
    }
    items.forEach((m,i)=>{
      m.visible=!sim.taken[i]&&Math.abs(m.position.z-pos.z)<75
      starShadows[i].visible=m.visible
      m.rotation.y=Math.sin(t*2)*.78
      m.rotation.z=Math.sin(t*3)*.11
      m.position.y=stars[i].y+Math.sin(t*3)*.17
    })
    const hit=sim.shadow()
    halo.visible=!!hit
    if(hit) {
      halo.position.copy(pos).y-=hit.timeOfImpact-.073
      halo.quaternion.setFromUnitVectors(up,hit.normal)
      halo.material.uniforms.opacity.value=.65/Math.max(1,hit.timeOfImpact*.56)
    }
    trail-=dt
    if(sim.speed>4&&sim.ground&&trail<0&&!sim.won) {
      burst(sim.boost?4:1,sim.boost?0x00eeff:0xffecb2,.067,1.3)
      trail=.056
    }
    let count=0
    for(let i=particles.length-1;i>=0;i--) {
      const a=particles[i]
      if((a.ttl-=dt)<=0){particles.splice(i,1);continue}
      a.v.y-=11*dt
      a.p.addScaledVector(a.v,dt)
      dummy.position.copy(a.p)
      dummy.rotation.set(a.ttl*7,t*5,i)
      dummy.scale.setScalar(Math.min(a.ttl*4,1)*a.r)
      dummy.updateMatrix()
      fx.setMatrixAt(count,dummy.matrix)
      fx.setColorAt(count++,a.c)
    }
    fx.count=count
    fx.instanceMatrix.needsUpdate=true
    if(fx.instanceColor)fx.instanceColor.needsUpdate=true
  }
  return {camera,scene,update,burst}
}
