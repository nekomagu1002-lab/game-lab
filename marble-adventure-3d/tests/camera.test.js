import RAPIER from '@dimforge/rapier3d-compat'
import test from 'node:test'
import assert from 'node:assert/strict'
import {makeCourse,courses} from '../src/courses.js'
import {Simulation,initPhysics,direction} from '../src/physics.js'
import {playArt} from '../src/track.js'
import {dispose} from '../src/scenery.js'
import {drive} from './driver.js'

await initPhysics()
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)

test('全55か所の曲がり角でプレイヤーの水平角・上下角・距離・画角・移動軸を保つ',t=>{
  let count=0,frames=0,obstructed=0
  for(const {id} of courses){
    const c=makeCourse(id)
    const sim=new Simulation(c)
    const art=playArt(sim,0)
    const camera=art.camera
    const seen=new Set()
    const yaw=id%2===0?.41:-.67, pitch=id%2===0?.52:.73
    const expected=direction(0,-1,yaw)
    let clear=9.1,previous=9.1
    const cast=sim.cameraDistance.bind(sim)
    sim.cameraDistance=(origin,axis,len)=>{
      // Measure actual Rapier clearance independently of the course heading.
      near(len,9.1)
      clear=cast(origin,axis,len)
      return clear
    }
    try {
      for(let k=0;k<15000&&!sim.won;k++){
        sim.tick(drive(sim))
        if(k%6)continue
        art.update(sim.time,.05,yaw,pitch,k===0)
        const f=c.floors[sim.routeIndex]
        const dx=camera.position.x-sim.pos.x,dz=camera.position.z-sim.pos.z
        const distance=Math.hypot(dx,dz)/Math.cos(pitch)
        const recovering=previous<9.1-1e-6
        const change=distance-previous
        previous=distance
        if(f.turn==null)continue
        seen.add(f.index)
        near(camera.rotation.x,-pitch+.108)
        near(camera.rotation.y,yaw)
        near(camera.fov,56)
        if(clear<9.1||recovering) {
          // The high oblique view reaches the deck above the tower's ramp.
          assert.equal(id,7)
          assert.ok(distance<=clear+1e-6&&Math.abs(change)<.85)
          if(clear>=9.1)assert.ok(change>=0)
          obstructed++
        } else near(distance,9.1)
        near(dx,-expected.x*distance*Math.cos(pitch))
        near(dz,-expected.z*distance*Math.cos(pitch))
        frames++
      }
      assert.ok(sim.won)
      assert.equal(seen.size,c.floors.filter(f=>f.turn!=null).length)
      count+=seen.size
    } finally {dispose(art);sim.dispose()}
  }
  assert.equal(count,55)
  t.diagnostic(count+' corners, '+frames+' frames, '+obstructed+' tower avoidance/recovery frames')
})

test('視線上の障害物だけを避け、退避後は水平角を変えず徐々に元の視点へ戻る',()=>{
  const c=makeCourse(0)
  const s=new Simulation(c)
  const art=playArt(s,0)
  const cam=art.camera
  const frame=snap=>art.update(0,1/60,0,.59,snap)
  const dist=()=>Math.hypot(cam.position.z,cam.position.y-s.pos.y-.49)
  try {
    frame(true)
    near(dist(),9.1)
    // Place a real raised collider behind the ball, then remove it.
    const wall=s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,2,2.5))
    s.world.createCollider(RAPIER.ColliderDesc.cuboid(2,2,.25),wall)
    s.world.step()
    frame(false)
    assert.ok(dist()<3)
    near(cam.rotation.y,0)
    assert.ok(cam.rotation.x<-.482&&cam.rotation.x>-.64)
    s.world.removeRigidBody(wall)
    s.world.step()
    let prev=dist()
    for(let i=0;i<180;i++) {
      frame(false)
      const next=dist()
      near(cam.rotation.y,0)
      assert.ok(next>=prev-1e-6&&next-prev<.8)
      prev=next
    }
    near(dist(),9.1)
    near(cam.rotation.x,-.482)
  } finally {dispose(art);s.dispose()}
})
