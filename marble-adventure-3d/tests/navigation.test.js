import test from 'node:test'
import assert from 'node:assert/strict'
import {courses,makeCourse} from '../src/courses.js'
import {along,across,heading,updateRoute} from '../src/navigation.js'
import {direction,initPhysics,Simulation,RADIUS} from '../src/physics.js'
import {drive} from './driver.js'
import {playArt} from '../src/track.js'
import {dispose} from '../src/scenery.js'
import * as T from 'three'

await initPhysics()

// Explicit fixtures for bad state transitions. The route and replay tests use
// continuous control inputs instead, without positioning or progress overrides.
function at(c,marker,checkpoint) {
  return {course:c,checkpoint,pos:{x:marker.x,z:-marker.s,y:marker.y+RADIUS},
    ground:{f:c.floors[marker.indexFloor]},floorY:marker.y,routeIndex:marker.indexFloor,
    highWater:0,taken:[false,false,false],events:[],emit(name){this.events.push(name)},reset(reason){this.emit(reason)}}
}
test('全ゲート・ゴールで高さ、接地先、順番、横幅を照合する',()=>{
  for(const {id} of courses) {
    const c=makeCourse(id)
    for(const [i,g] of [...c.gates,c.goal].entries()) {
      const event=g===c.goal?'goal':'checkpoint'
      const accepts=(change)=>{
        const sim=at(c,g,i-1)
        change?.(sim)
        updateRoute(sim)
        return sim.events.includes(event)
      }
      assert.ok(accepts())
      assert.ok(accepts(sim=>{sim.ground=null;sim.pos.y+=2.05}))
      assert.equal(accepts(sim=>{sim.pos.y+=13}),false)
      assert.equal(accepts(sim=>{sim.pos.y-=13;sim.floorY-=13}),false)
      assert.equal(accepts(sim=>{sim.ground=null;sim.floorY+=13}),false)
      assert.equal(accepts(sim=>{sim.ground={f:c.floors[g.indexFloor-1]}}),false)
      assert.equal(accepts(sim=>{sim.pos.x+=g.w*Math.cos(g.yaw);sim.pos.z-=g.w*Math.sin(g.yaw)}),false)
      if(i>0)assert.equal(accepts(sim=>{sim.checkpoint--}),false)
    }
  }
})

test('塔の真下を通過しても上のゲート・ゴール・スターに触れない',()=>{
  const c=makeCourse(7)
  for(const g of [c.gates[1],c.gates[2],c.goal,c.stars[2]]) {
    const sim=at(c,g,g===c.goal?c.gates.length-1:(g.index??2)-1)
    const lower=c.floors.find(f=>f.index<g.indexFloor&&Math.abs(across(sim.pos,f))<f.w/2&&Math.abs(along(sim.pos,f))<f.l*Math.cos(f.pitch)/2)
    assert.ok(lower)
    const height=lower.y+along(sim.pos,lower)*Math.tan(lower.pitch)
    assert.ok(height<g.y-6)
    sim.pos.y=height+RADIUS
    sim.floorY=height
    sim.ground={f:lower}
    updateRoute(sim)
    assert.deepEqual(sim.events,[])
    assert.equal(sim.routeIndex,lower.index)
  }
})

test('コース投影の離隔検査。36m以上先の床との接近と別階層の重なり',t=>{
  let pairs=0, min=Infinity
  for(const {id} of courses) {
    const floors=makeCourse(id).floors
    const bounds=floors.map(f=>{
      const a=f.w/2+(f.type==='slide'?f.range:0)+Math.abs(f.side||0)/2
      const b=f.l*Math.cos(f.pitch)/2+(f.type==='ferry'?6:0)
      const [w,l]=Math.abs(Math.sin(f.yaw))>.5?[b,a]:[a,b]
      const rise=Math.abs(f.l*Math.sin(f.pitch)/2)
      return {...f,w,l,bottom:f.y-rise,top:f.y+rise}
    })
    for(const a of bounds)for(const b of bounds){
      if(b.start-a.end<36)continue
      const x=Math.max(0,Math.abs(a.x-b.x)-a.w-b.w)
      const z=Math.max(0,Math.abs(a.s-b.s)-a.l-b.l)
      const gap=Math.hypot(x,z)
      if(b.bottom-a.top<3) {
        min=Math.min(min,gap)
        assert.ok(gap>13.5,'stage '+(id+1)+' floors '+a.index+' / '+b.index)
      }
      if(gap<.01)assert.equal(id,7)
      pairs++
    }
  }
  t.diagnostic(pairs+' pairs, minimum XZ separation with <3m rise '+min.toFixed(2)+'m')
})

test('各コーナーで出口とCの方向が一致し、各ゲートからの再開で前を向く',()=>{
  for(const {id} of courses){
    const c=makeCourse(id)
    let last=-1
    for(const f of c.floors){
      assert.ok(f.start>=last||!f.index)
      assert.ok(f.end>f.start)
      last=f.end
      if(f.turn==null)continue
      const sim={course:c,routeIndex:f.index}
      const d=direction(0,-1,heading(sim))
      const next=c.floors[f.index+1]
      assert.ok(Math.abs(Math.cos(next.yaw-f.yaw))<1e-8)
      assert.equal(heading(sim),next.yaw)
      assert.ok((next.x-f.x)*d.x-(next.s-f.s)*d.z>0)
    }
    for(const g of c.gates)assert.equal(heading({course:c,routeIndex:g.indexFloor}),g.yaw)
  }
})

test('走行中のボール投影とカメラ距離を初期視点・道の正面・横向きで標本検査',t=>{
  let samples=0,worst=Infinity,edges=0
  for(const {id} of courses) {
    const sim=new Simulation(makeCourse(id))
    const art=playArt(sim,0)
    try {
      for(let k=0;k<15000&&!sim.won;k++){
        sim.tick(drive(sim))
        if(k%24)continue
        const a=heading(sim)
        for(const yaw of [0,a,a+Math.PI/2]){
          art.update(sim.time,.016,yaw,.59,true)
          const cam=art.camera
          cam.aspect=16/9
          cam.updateProjectionMatrix()
          cam.updateMatrixWorld(true)
          const p=new T.Vector3().copy(sim.pos)
          const d=p.distanceTo(cam.position)
          worst=Math.min(d,worst)
          assert.ok(d>2.5,'camera close on stage '+(id+1)+' floor '+sim.routeIndex+' d='+d)
          const screen=p.project(cam)
          assert.ok(Math.abs(screen.x)<.7&&Math.abs(screen.y)<.8&&Math.abs(screen.z)<1)
          if(Math.abs(screen.y)>.65)edges++
          samples++
        }
      }
      assert.ok(sim.won)
    } finally {dispose(art);sim.dispose()}
  }
  t.diagnostic(samples+' samples, min '+worst.toFixed(2)+'m, near edges '+edges)
})
