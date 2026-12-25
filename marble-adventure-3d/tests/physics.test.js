import test from 'node:test'
import assert from 'node:assert/strict'
import { courses, makeCourse } from '../src/courses.js'
import { Simulation, FixedClock, STEP, RADIUS, direction, initPhysics } from '../src/physics.js'

await initPhysics()

// Use real contact geometry and stage parameters, moving each mechanism to the
// spawn point so that failures are independent of the route to that mechanism.
function sample(id,type) {
  const f=makeCourse(id).floors.find(f=>f.type===type)
  assert.ok(f,type)
  const tile={...f,index:undefined,x:0,y:0,s:0,yaw:0}
  if(type==='ferry') {
    tile.x=f.travelX??0
    tile.s=f.travelS??f.range
  }
  return tile
}
function road(props={}) {
  return {x:0,y:0,s:0,w:30,l:30,pitch:0,yaw:0,type:'road',...props}
}
function simulation(t,floors=[road()],extra={}) {
  const events=[]
  const course={floors,bars:[],stars:[],gates:[],goal:{x:0,y:0,s:9999},...extra}
  const sim=new Simulation(course,name=>events.push(name))
  t.after(()=>sim.dispose())
  return {sim,events}
}
function run(sim,n,input) {
  for(let i=0;i<n;i++) sim.tick(input)
}
function near(value,target,delta=1e-6) {
  assert.ok(Math.abs(value-target)<delta,`${value} outside ${target} ± ${delta}`)
}
const forward={z:-1}

test('同じ時刻の入力なら30・60・144fpsで120Hzの軌跡とイベントが一致する',t=>{
  function replay(fps) {
    const {sim,events}=simulation(t,[road({l:160})])
    const clock=new FixedClock(), samples=[]
    let ticks=0
    for(let i=0;i<fps*6;i++) {
      clock.advance(1/fps,()=>{
        sim.tick({z:-1,x:ticks>=120&&ticks<180 ? .5 : 0,jump:ticks===210,brake:ticks>=570})
        if(++ticks%12===0) samples.push([sim.pos.x,sim.pos.y,sim.pos.z,sim.speed])
      })
    }
    assert.equal(ticks,720)
    near(sim.time,6)
    assert.ok(events.includes('jump')&&events.includes('land'))
    assert.equal(sim.falls,0)
    return {samples,events}
  }
  const baseline=replay(60)
  for(const fps of [30,144]) assert.deepEqual(replay(fps),baseline)
})

test('待機中とゴール後は時計が進まず、スター未取得でもゴールは一度だけ発火する',t=>{
  const {sim,events}=simulation(t,[road()],{goal:{x:0,s:6,y:0},stars:[{x:5,y:1,s:3}]})
  run(sim,300)
  assert.equal(sim.time,0)
  run(sim,150,forward)
  assert.ok(sim.won)
  const time=sim.time,z=sim.pos.z
  run(sim,300,{x:1,jump:true})
  sim.reset('retry')
  assert.equal(sim.time,time)
  assert.equal(sim.pos.z,z)
  assert.ok(sim.taken.every(taken=>!taken))
  assert.deepEqual(events,['goal'])
})

test('視点の回転に合わせて移動軸が回り、対角入力の長さを保つ',()=>{
  const left=direction(0,-1,Math.PI/2)
  near(left.x,-1)
  near(left.z,0)
  for(const angle of [-Math.PI,-.7,0,1.2,Math.PI]) {
    const d=direction(.6,-.8,angle)
    near(Math.hypot(d.x,d.z),1)
    const back=direction(d.x,d.z,-angle)
    near(back.x,.6)
    near(back.z,-.8)
  }
})

test('ジャンプの先行入力は着地直前なら一度発動し、早すぎる入力は失効する',t=>{
  for(const [frame,expected] of [[93,['jump','land','jump']],[65,['jump','land']]]) {
    const {sim,events}=simulation(t)
    sim.tick({jump:true})
    run(sim,frame-1)
    assert.equal(sim.ground,null)
    assert.ok(sim.ball.linvel().y<0)
    sim.tick({jump:true})
    assert.deepEqual(events,['jump'])
    run(sim,115-frame)
    assert.deepEqual(events,expected)
  }
})

test('崖を離れた直後のジャンプを許可し、猶予時間後の空中ジャンプを禁止する',t=>{
  for(const delay of [6,18]) {
    const {sim,events}=simulation(t,[road({l:6})])
    for(let i=0;i<120&&sim.ground;i++) sim.tick(forward)
    assert.equal(sim.ground,null)
    run(sim,delay,forward)
    sim.tick({z:-1,jump:true})
    assert.equal(events.includes('jump'),delay===6)
    assert.equal(sim.ball.linvel().y>0,delay===6)
  }
})

test('空中でジャンプを毎ステップ連打しても、着地まで再上昇しない',t=>{
  const {sim,events}=simulation(t)
  let peak=0
  for(let i=0;i<300;i++) {
    sim.tick({jump:true})
    peak=Math.max(peak,sim.pos.y)
  }
  assert.deepEqual(events,['jump','land','jump','land','jump'])
  assert.ok(peak>2.4&&peak<3)
})

for(const reason of ['retry','fall']) test(`${reason} で最新ゲートに復帰し、運動状態だけを初期化する`,t=>{
  const floors=[road({type:'boost',w:8,l:8}),road({type:'gate',s:10,w:8,l:12})]
  const gate={x:0,s:9,y:0}
  const {sim,events}=simulation(t,floors,{gates:[gate],stars:[{x:0,y:1.05,s:3}]})
  for(let i=0;i<120&&sim.checkpoint<0;i++) sim.tick(forward)
  assert.equal(sim.checkpoint,0)
  run(sim,5,{x:1,jump:true})
  assert.ok(sim.boost>0&&sim.buffer>0&&sim.lock>0&&sim.speed>0)
  assert.ok(Math.abs(sim.ball.angvel().x)>1)
  const elapsed=sim.time
  if(reason==='retry') sim.reset('retry')
  else for(let i=0;i<300&&!sim.falls;i++) sim.tick({x:1})
  assert.equal(events.at(-1),reason)
  assert.equal(sim.falls,Number(reason==='fall'))
  assert.equal(sim.retries,Number(reason==='retry'))
  assert.ok(sim.time>=elapsed)
  assert.equal(sim.checkpoint,0)
  assert.equal(sim.taken[0],true)
  assert.equal(sim.ground.f.type,'gate')
  near(sim.pos.x,gate.x)
  near(sim.pos.z,-gate.s)
  near(sim.pos.y,gate.y+RADIUS,.03)
  for(const field of ['speed','motion','boost','buffer','lock']) assert.equal(sim[field],0)
  const angular=sim.ball.angvel(),velocity=sim.ball.linvel()
  near(Math.hypot(angular.x,angular.y,angular.z),0)
  near(Math.hypot(velocity.x,velocity.z),0)
  // Reset performs one gravity step to rebuild Rapier's contact queries.
  assert.ok(Math.abs(velocity.y)<=22*STEP+.001)
  near(sim.ball.rotation().w,1)
  sim.tick({jump:true})
  assert.equal(events.at(-1),'jump')
})

for(const type of ['ferry','slide']) test(`${type} の上で10秒入力せず複数往復しても運ばれ続ける`,t=>{
  const f=sample(4,type)
  const {sim}=simulation(t,[f])
  const [platform]=sim.dynamics
  const axis=type==='slide'||Math.abs(f.x)>Math.abs(f.s)?'x':'z'
  const amplitude=type==='slide'?f.range:Math.max(Math.abs(f.x),Math.abs(f.s))
  sim.started=true
  let min=0,max=0,drift=0
  for(let i=0;i<1200;i++) {
    sim.tick()
    assert.ok(sim.ground===platform)
    const x=sim.pos[axis]
    min=Math.min(min,x)
    max=Math.max(max,x)
    const pos=platform.body.translation()
    drift=Math.max(drift,Math.hypot(sim.pos.x-pos.x,sim.pos.z-pos.z))
  }
  assert.equal(sim.falls,0)
  assert.ok(max-min>1.9*amplitude)
  assert.ok(drift<.55,`drift ${drift}`)
  sim.reset('retry')
  near(platform.body.translation()[axis],0)
  near(platform.vx,0)
  near(platform.vz,0)
})

test('カメラの球が壁に達する前に距離を縮め、開放方向ではボールを無視する',t=>{
  const {sim}=simulation(t,[road(),road({s:-4,y:3,w:5,l:1})])
  const behind={x:0,y:0,z:1}
  const d=sim.cameraDistance({x:0,y:2.5,z:0},behind,7)
  assert.ok(d>3&&d+.22<3.5)
  const close=sim.cameraDistance({x:0,y:2.5,z:3.1},behind,7)
  assert.ok(close>0&&close+.22<.4)
  near(sim.cameraDistance(sim.pos,behind,7),7)
  near(sim.cameraDistance({x:0,y:2.5,z:0},behind,2),2)
})

test('回転バーは静止した球を実際に押し、接触する側が逆なら当たらない',t=>{
  for(const x of [-3,3]) {
    const bar={...makeCourse(2).bars[0],x,s:-2,y:.54,phase:0}
    const {sim}=simulation(t,[road()],{bars:[bar]})
    sim.started=true
    run(sim,60)
    if(x<0) assert.ok(sim.pos.z<-1&&sim.speed>2)
    else near(Math.hypot(sim.pos.x,sim.pos.z),0)
    sim.reset('retry')
    near(sim.dynamics[0].body.rotation().w,1)
  }
})

for(const hub of [false,true]) test(`CCDは500 m/sでも${hub?'中心軸':'バー'}の貫通を防ぐ`,t=>{
  const bar={...makeCourse(2).bars[0],x:0,s:2.1,y:.54,phase:0,hub}
  const {sim}=simulation(t,[road()],{bars:[bar]})
  const speed=500
  assert.ok(speed*STEP>bar.s+.28+RADIUS)
  sim.ball.setLinvel({x:0,y:0,z:-speed},true)
  sim.tick(forward)
  near(sim.pos.z,-bar.s+(hub?.68:.28)+RADIUS,.085)
  sim.tick(forward)
  assert.ok(sim.ball.linvel().z>0)
  assert.equal(sim.falls,0)
})

test('崩れる床の無効化後は着地扱いせず、落下復帰で床を元に戻す',t=>{
  const {sim,events}=simulation(t,[sample(6,'crumble')])
  const [tile]=sim.dynamics
  sim.started=true
  let disabled=false
  for(let i=0;i<300&&!sim.falls;i++) {
    sim.tick()
    if(!tile.body.isEnabled()) {
      disabled=true
      assert.equal(sim.ground===tile,false,'無効化した床を接地判定が検出')
    }
  }
  assert.ok(disabled)
  assert.deepEqual(events,['crack','break','fall'])
  assert.ok(tile.body.isEnabled())
  assert.equal(tile.elapsed,0)
  near(tile.body.translation().y,-tile.h)
  assert.ok(sim.ground===tile)
})

test('いったん崩れた床に、リトライせず復活を待ってから乗り直せる',t=>{
  const tile=sample(6,'crumble')
  const {sim,events}=simulation(t,[tile,road({x:tile.w/2+10,w:20})])
  const [platform]=sim.dynamics
  run(sim,125,{x:1})
  run(sim,120)
  assert.ok(!platform.body.isEnabled())
  run(sim,250)
  assert.ok(platform.body.isEnabled())
  run(sim,135,{x:-1})
  assert.ok(sim.ground===platform)
  assert.deepEqual(events,['crack','break','crack'])
  assert.equal(sim.falls,0)
})

test('シーソーの前後の荷重で傾きが反転し、リトライで水平に戻る',t=>{
  for(const sign of [-1,1]) {
    const {sim}=simulation(t,[sample(5,'seesaw')])
    const [pivot]=sim.dynamics
    run(sim,55,{z:sign})
    run(sim,47)
    assert.ok(sim.ground===pivot)
    assert.ok(sign*pivot.angle>.04)
    assert.ok(sim.pos.y<RADIUS-.12)
    sim.reset('retry')
    near(pivot.angle,0)
    near(pivot.omega,0)
    near(pivot.body.rotation().w,1)
  }
})

test('氷の上は惰性で滑り、ブレーキで制動距離が短くなる',t=>{
  function coast(f,brake) {
    const {sim}=simulation(t,[f])
    sim.started=true
    sim.ball.setLinvel({x:0,y:0,z:-6},true)
    sim.ball.setAngvel({x:-6/RADIUS,y:0,z:0},true)
    run(sim,120,{brake})
    return -sim.pos.z
  }
  const ice=sample(3,'ice')
  const free=coast(ice,false)
  assert.ok(free>4)
  assert.ok(coast(ice,true)<free*.5)
  assert.ok(coast(road(),false)<free*.5)
})

test('コンベアは無操作でも横に運び、ジャンプ台は上方と前方に打ち出す',t=>{
  const {sim:belt}=simulation(t,[{...sample(2,'conveyor'),vx:2.2,vz:0}])
  belt.started=true
  run(belt,120)
  assert.ok(belt.pos.x>1.7)
  near(belt.pos.z,0)
  const {sim,events}=simulation(t,[sample(4,'spring')])
  run(sim,75,forward)
  assert.deepEqual(events,['spring'])
  assert.ok(sim.pos.y>5&&sim.pos.z<-4)
})

test('通常走行と加速床の速度、走行中のジャンプ距離',t=>{
  const {sim}=simulation(t,[road({l:100})])
  run(sim,120,forward)
  near(sim.speed,10,.02)
  const z=sim.pos.z
  sim.tick({...forward,jump:true})
  for(let i=0;i<140&&!sim.ground;i++) sim.tick(forward)
  assert.ok(sim.ground)
  near(z-sim.pos.z,8.6,.2)
  const {sim:boost}=simulation(t,[road({type:'boost',l:100})])
  run(boost,120,forward)
  near(boost.speed,15,.02)
})

test('平地で離鍵すると徐々に減速、Shift で制動距離を半減できる',t=>{
  function stop(brake) {
    const {sim}=simulation(t,[road({l:100})])
    run(sim,120,forward)
    const start=sim.pos.z
    run(sim,12,{brake})
    assert.ok(sim.speed>0&&sim.speed<9)
    run(sim,108,{brake})
    assert.ok(sim.speed<.02)
    return start-sim.pos.z
  }
  const free=stop(false), braking=stop(true)
  assert.ok(free>2&&free<3)
  assert.ok(braking>1&&braking<free*.5)
})

test('無入力の坂では傾斜が大きいほど重力で加速し、逆向きの斜面なら逆向きに転がる',t=>{
  function coast(pitch) {
    const {sim}=simulation(t,[road({pitch})])
    sim.started=true
    run(sim,120)
    assert.ok(sim.ground)
    return sim.ball.linvel().z
  }
  const gentle=coast(.15), steep=coast(.3)
  assert.ok(gentle>1.5&&steep>gentle*1.65)
  near(-coast(-.3),steep,.03)
})

test('前後左右と斜めの坂で上りの離鍵後に減速し、坂を転がり戻る',t=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,.4,.8]) {
    const {sim}=simulation(t,[road({pitch:.3,yaw,l:90,w:6})])
    const input=direction(0,-1,yaw)
    const slopeSpeed=()=>{const v=sim.ball.linvel();return v.x*input.x+v.z*input.z}
    run(sim,96,input)
    assert.ok(slopeSpeed()>9.5&&sim.pos.y>2)
    const crossTrack=()=>sim.pos.x*input.z-sim.pos.z*input.x
    const releaseX=crossTrack()
    assert.ok(Math.abs(releaseX)<.5)
    run(sim,120)
    assert.ok(slopeSpeed()>2&&slopeSpeed()<6)
    run(sim,120)
    const high=sim.pos.y
    run(sim,120)
    assert.ok(sim.ground&&slopeSpeed()<-3&&sim.pos.y<high-.4)
    near(crossTrack(),releaseX,.005)
    assert.equal(sim.falls,0)
  }
})

test('下り坂で離鍵すると適度に加速し、Shift で停止近くまで制動できる',t=>{
  const floor=road({pitch:-.3,l:160})
  const {sim}=simulation(t,[floor])
  run(sim,120,forward)
  run(sim,120)
  const afterOneSecond=sim.speed
  run(sim,240)
  assert.ok(afterOneSecond>11&&sim.speed>afterOneSecond&&sim.speed<15)
  const {sim:braking}=simulation(t,[floor])
  run(braking,120,forward)
  const start=braking.pos.z
  run(braking,120,{brake:true})
  assert.ok(braking.ground&&start-braking.pos.z<1.6)
  assert.ok(Math.abs(braking.ball.linvel().z)<.06)
})

test('全コースの実際の傾斜面で静止状態から自然に転がり、下端の床へ接続する',t=>{
  let count=0
  for(const {id} of courses) {
    const course=makeCourse(id)
    for(const f of course.floors.filter(f=>f.pitch)) {
      const {sim}=simulation(t,[],course)
      // This is an isolated slope test, independent of route/race inputs.
      const rise=Math.sign(f.pitch)
      const uphill=direction(0,-rise,f.yaw)
      const u=f.l/2-2
      const length=u*Math.cos(f.pitch)
      const start={x:f.x+uphill.x*length,z:-f.s+uphill.z*length,
        y:f.y+u*Math.abs(Math.sin(f.pitch))+RADIUS/Math.cos(f.pitch)}
      sim.ball.setTranslation(start,true)
      sim.world.step()
      sim.ground=sim.support()
      assert.equal(sim.ground?.f,f)
      sim.pos=sim.ball.translation()
      sim.floorY=start.y-RADIUS
      sim.started=true
      for(let i=0;i<8/STEP&&sim.ground?.f===f;i++) sim.tick()
      assert.equal(sim.ground?.f,course.floors[f.index-rise])
      assert.equal(sim.falls,0)
      assert.ok(sim.pos.y<start.y-2&&sim.speed>5&&sim.speed<15)
      count++
    }
  }
  assert.ok(count>0)
  t.diagnostic(`実コースの坂道 ${count} 区間`)
})

test('ジャンプ台の発射方向が90度・180度・斜めのコースに追従する',t=>{
  for(const yaw of [Math.PI/2,Math.PI,-Math.PI/2,-.6]) {
    const {sim,events}=simulation(t,[{...sample(4,'spring'),yaw}])
    sim.started=true
    run(sim,75)
    const f=direction(0,-1,yaw)
    assert.ok(sim.pos.y>5&&sim.pos.x*f.x+sim.pos.z*f.z>5)
    near(sim.pos.x*f.z-sim.pos.z*f.x,0,.002)
    assert.deepEqual(events,['spring'])
  }
})

test('横向きのシーソーがワールド X 軸沿いの荷重で傾く',t=>{
  for(const sign of [-1,1]) {
    const {sim}=simulation(t,[{...sample(5,'seesaw'),yaw:-Math.PI/2}])
    run(sim,48,{x:sign})
    run(sim,76)
    assert.ok(sim.dynamics[0].angle*sign<-.035)
    assert.ok(sim.pos.y<RADIUS-.1)
  }
})

test('異なる乗降地点を結ぶ斜めの移動床で、静止したまま対岸まで移動できる',t=>{
  const f=road({type:'ferry',w:7,l:8,yaw:Math.PI/2,travelX:7,travelS:-3,x:7,s:-3,rate:Math.PI/3})
  const {sim}=simulation(t,[f])
  sim.started=true
  run(sim,360)
  assert.equal(sim.ground,sim.dynamics[0])
  near(sim.pos.x,14,.05)
  near(sim.pos.z,6,.05)
  sim.reset('retry')
  const pos=sim.dynamics[0].body.translation()
  near(pos.x,0)
  near(pos.z,0)
})

test('庭園・回廊・グランプリの各舟に直前の復帰地点から乗り、接岸を見てから歩いて降りられる',t=>{
  let crossings=0
  for(const id of [4,8,9]) {
    const course=makeCourse(id)
    for(const ferry of course.floors.filter(f=>f.type==='ferry')) {
      const {sim}=simulation(t,[],course)
      sim.checkpoint=course.gates.findLastIndex(g=>g.distance<ferry.start)
      sim.reset('retry')
      sim.started=true
      const input=direction(0,-1,ferry.yaw)
      const period=2*Math.PI/ferry.rate
      // Allow roughly 1/6 s extra for accelerating from rest. Release the
      // movement key 1.5 m onto the deck, then wait through the crossing.
      const travel=(ferry.start-sim.distance+1.5)/10+1/6
      run(sim,Math.round((period-travel)/STEP))
      run(sim,Math.round(travel/STEP),input)
      assert.equal(sim.ground?.f,ferry)
      run(sim,Math.round(period*.5/STEP))
      assert.equal(sim.ground?.f,ferry)
      run(sim,130,input)
      assert.equal(sim.ground?.f,course.floors[ferry.index+1])
      assert.equal(sim.falls,0)
      crossings++
    }
  }
  assert.equal(crossings,4)
})
