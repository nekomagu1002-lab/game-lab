// World Z changes sign and may repeat. Project a position onto the floor actually
// supporting the marble and measure progress along the authored path.
export function along(p,f) {
  return -(p.x-f.x)*Math.sin(f.yaw||0)-(p.z+f.s)*Math.cos(f.yaw||0)
}
export function across(p,f) {
  return (p.x-f.x)*Math.cos(f.yaw||0)-(p.z+f.s)*Math.sin(f.yaw||0)
}
export function heading(sim) {
  const f=sim.course.floors[sim.routeIndex]
  return f?.turn??f?.yaw??0
}
// Flatten the end of each crossing to give the player time to step on/off.
export function ferryPhase(f,t) {
  const c=Math.cos(t*f.rate)
  return c*(1.5-.5*c*c)
}

export function updateRoute(sim) {
  const {pos:p,course:c,ground}=sim
  const f=ground?.f
  if(!Number.isFinite(p.x+p.y+p.z)||p.y<sim.floorY-(c.dropLimit??6.8)) {
    sim.reset('fall')
    return
  }
  if(f?.index!=null) {
    const delta=along(p,f)
    const range=f.end-f.start
    let offset=delta/Math.cos(f.pitch)+range/2
    if(f.turn!=null) {
      const leaving=along(p,{...f,yaw:f.turn})
      offset=range/2+Math.min(0,delta)+Math.max(0,leaving)
    }
    if(f.type==='ferry'){
      const travel=.5-.5*ferryPhase(f,sim.motion)
      const deck=ground.body.translation()
      const local=along(p,{x:deck.x,s:-deck.z,yaw:f.yaw})
      offset=f.l/2+local+(range-f.l)*travel
    }
    sim.distance=f.start+Math.max(0,Math.min(range,offset))
    sim.routeIndex=f.index
    sim.highWater=Math.max(sim.highWater,sim.distance)
  }
  const near=g=>{
    if(g.indexFloor!=null) {
      // No credit from underneath, from another lap, or while falling past a gate.
      if(f&&f.index!==g.indexFloor)return false
      if(!f&&(sim.routeIndex<g.indexFloor-1||sim.routeIndex>g.indexFloor))return false
      if(!f&&Math.abs(sim.floorY-g.y)>1.25)return false
    }
    return Math.abs(across(p,g))<(g.w??12)*.5+.18&&Math.abs(along(p,g))<1.35&&p.y>g.y+.18&&p.y<g.y+3.25
  }
  const next=c.gates[sim.checkpoint+1]
  if(next&&near(next)) {
    sim.checkpoint++
    sim.emit('checkpoint',next)
  }
  c.stars.forEach((star,i)=>{
    if(!sim.taken[i]&&Math.hypot(p.x-star.x,p.y-star.y,p.z+star.s)<1.52) {
      sim.taken[i]=true
      sim.emit('star',i)
    }
  })
  if(sim.checkpoint+1===c.gates.length&&near(c.goal)) {
    sim.won=true
    sim.emit('goal')
  }
}
