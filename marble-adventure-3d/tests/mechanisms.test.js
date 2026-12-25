import test from 'node:test'
import assert from 'node:assert/strict'
import {makeCourse,courses} from '../src/courses.js'
import {Simulation,direction,initPhysics,TILT_LIMIT} from '../src/physics.js'
import {along} from '../src/navigation.js'

await initPhysics()

// Isolate real decks and the actual landing. Add 6 m of run-up from rest.
// In the control trial only, replace the rotating or falling bodies with fixed
// boards of exactly the same dimensions. The input and landing are identical.
function cross(c,f,jumpAt,fixed=false) {
  const count=f.type==='seesaw'?1:3
  const landing=c.floors[f.index+count]
  const ahead=direction(0,-1,f.yaw)
  const start={...f,x:f.x-ahead.x*(f.l/2+6),s:f.s+ahead.z*(f.l/2+6),
    type:'road',index:f.index-1,l:12,chain:undefined,end:f.start,start:f.start-12}
  const tiles=c.floors.slice(f.index,f.index+count).map(b=>fixed?{...b,type:'road'}:b)
  const gate={...start,indexFloor:start.index,distance:start.start+6}
  const events=[]
  const sim=new Simulation({...c,floors:[start,...tiles,landing],gates:[gate],stars:[],bars:[],
    goal:{s:10000,y:0,x:0}},(name,body)=>events.push([name,body?.f?.index,sim.time]))
  sim.checkpoint=0
  sim.reset()
  try {
    let jumped=false, angle=0
    for(let k=0;k<640&&!sim.falls;k++) {
      const jump=!jumped&&along(sim.pos,f)+f.l/2>=jumpAt
      if(jump){
        jumped=true
        angle=sim.dynamics[0]?.angle??0
      }
      sim.tick({...ahead,jump})
      if(sim.ground?.f===landing) return {pass:true,events,angle}
    }
    assert.equal(sim.falls,1,'must recover, not stall')
    assert.equal(sim.routeIndex,start.index)
    for(const d of sim.dynamics) {
      assert.ok(d.body.isEnabled())
      assert.equal(d.elapsed,0)
      assert.equal(d.falling,false)
      assert.equal(d.angle,0)
    }
    return {pass:false,events,angle}
  } finally {sim.dispose()}
}

test('全シーソーで踏切の違いを水平に固定した対照と比較',t=>{
  let count=0
  for(const {id} of courses) {
    const c=makeCourse(id)
    for(const f of c.floors.filter(f=>f.type==='seesaw')){
      const late=f.l-.5
      assert.equal(cross(c,f,Infinity).pass,false)
      assert.equal(cross(c,f,late,true).pass,true)
      const miss=cross(c,f,late)
      assert.equal(miss.pass,false)
      assert.ok(miss.angle<-.29)
      for(const offset of [-1,0,1])assert.equal(cross(c,f,f.l-f.launch+offset).pass,true)
      count++
    }
  }
  assert.equal(count,6)
  t.diagnostic('全6台で直進・残り0.5mの踏切は落下、黄色の帯の前・中央・後は着地')
})

test('連鎖崩落は直進で落ち、床を固定すると渡れる。帯から跳べば最後の床を踏まずに通過',t=>{
  for(const id of [6,9]){
    const c=makeCourse(id)
    const first=c.floors.find(f=>f.chain===f.index)
    const mid=c.floors[first.index+1]
    assert.equal(cross(c,first,Infinity).pass,false)
    assert.equal(cross(c,first,Infinity,true).pass,true)
    for(const offset of [-1,0,1]){
      const result=cross(c,first,first.l+mid.l-mid.launch+offset)
      assert.ok(result.pass)
      const byName=name=>result.events.filter(e=>e[0]===name)
      const warnings=byName('crack'),falls=byName('break')
      assert.equal(byName('jump').length,1)
      assert.deepEqual(falls.map(e=>e[1]),[first.index,first.index+1,first.index+2])
      for(let i=0;i<3;i++) {
        assert.equal(warnings[i][1],falls[i][1])
        assert.ok(falls[i][2]-warnings[i][2]>.52)
        if(i)assert.ok(falls[i][2]>falls[i-1][2])
      }
    }
    t.diagnostic(c.name+'　連鎖3枚の予告・崩落順・落下復帰・帯の3位置での成功を確認')
  }
})

test('シーソーはブレーキ解除で低い側に転がり、離れた後に揺れが収まる',()=>{
  const f={...makeCourse(5).floors[2],x:0,s:0,index:undefined}
  const sim=new Simulation({floors:[f],bars:[],stars:[],gates:[],goal:{x:0,y:0,s:9000}})
  const [board]=sim.dynamics
  try {
    for(let i=0;i<44;i++)sim.tick({z:1})
    for(let i=0;i<56;i++)sim.tick({brake:true})
    assert.ok(board.angle>.18&&Math.abs(sim.ball.linvel().z)<.06)
    const z=sim.pos.z
    for(let i=0;i<155;i++)sim.tick()
    assert.equal(sim.ground,board)
    assert.ok(sim.pos.z>z+2&&sim.ball.linvel().z>3)
    assert.ok(Math.abs(board.angle-TILT_LIMIT)<.001)
    // Isolate free oscillation without the fall respawn resetting the pivot.
    sim.ground=null
    let low=0
    for(let i=0;i<480;i++){
      sim.move(board)
      sim.world.step()
      low=Math.min(low,board.angle)
      assert.ok(Math.abs(board.angle)<=TILT_LIMIT)
    }
    assert.ok(low<-.03&&low>-.13)
    assert.ok(Math.abs(board.angle)<.001&&Math.abs(board.omega)<.002)
  } finally {sim.dispose()}
})
