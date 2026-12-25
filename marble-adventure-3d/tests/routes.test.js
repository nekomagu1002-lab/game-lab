import test from 'node:test'
import assert from 'node:assert/strict'
import { courses, makeCourse } from '../src/courses.js'
import { initPhysics, Simulation, STEP } from '../src/physics.js'
import { drive } from './driver.js'

await initPhysics()

// Each run starts with a new world. No teleports, waits outside the clock,
// assisted retries, or edits to the authored colliders are allowed.
function run(course, collect, visited) {
  const events = []
  const sim = new Simulation(course, event => events.push(event))
  let sideways = 0, braking = 0, contacts = 0
  try {
    for (let i = 0; i < 150 / STEP && !sim.won && !sim.falls; ++i) {
      const input = drive(sim, collect)
      assert.ok([-1,0,1].includes(input.x) && [-1,0,1].includes(input.z))
      if (input.x) sideways++
      if (input.brake) braking++
      sim.tick(input)
      if (sim.ground) visited.add(sim.ground.f)
      // Physical collision with a rotating bar can push the marble forward.
      // Verify the controller cleared each one on its own.
      if (course.bars.length) sim.world.contactPairsWith(sim.collider, col => {
        if (!sim.surfaces.has(col.handle)) sim.world.contactPair(sim.collider, col, m => {
          if (m.numSolverContacts()) contacts++
        })
      })
    }
    const info = `stage=${course.id+1}, collect=${collect}, time=${sim.time.toFixed(2)}, index=${sim.routeIndex}, checkpoint=${sim.checkpoint+1}`
    const count = name => events.filter(event => event === name).length
    const tiles = type => course.floors.filter(f => f.type === type)
    assert.equal(sim.falls, 0, info)
    assert.equal(sim.retries, 0, info)
    assert.ok(sim.won, info)
    assert.equal(count('goal'), 1, info)
    assert.equal(count('checkpoint'), course.gates.length, info)
    assert.equal(sim.checkpoint, course.gates.length - 1, info)
    assert.equal(count('star'), collect ? 3 : 0, info)
    assert.deepEqual(sim.taken, [collect,collect,collect], info)
    assert.equal(count('spring'), tiles('spring').length, info)
    assert.equal(count('boost'), tiles('boost').length, info)
    assert.ok(count('jump') >= course.gaps.length + course.bars.length + tiles('seesaw').length, info)
    assert.equal(contacts, 0, info)
    assert.ok(sideways * STEP > 1, info)
    if (tiles('ice').some(f => f.turn != null)) assert.ok(braking > 0, info)
    if (collect) {
      assert.equal(count('crack'), tiles('crumble').length, info)
      assert.equal(count('break'), tiles('crumble').length, info)
    }
    return {time:sim.time, sideways:sideways*STEP, braking:braking*STEP, jumps:count('jump')}
  } finally {
    sim.dispose()
  }
}

test('全チェックポイントで一度ずつ R を使い、全スターを持ってゴールに復帰可能', t => {
  let total = 0
  for (const {id} of courses) {
    const course = makeCourse(id)
    const sim = new Simulation(course)
    try {
      let last = -1
      for (let frame = 0; frame < 150 / STEP && !sim.won && !sim.falls; frame++) {
        sim.tick(drive(sim))
        if (sim.checkpoint !== last) {
          last = sim.checkpoint
          sim.reset('retry')
          assert.equal(sim.ground.f.type, 'gate')
          assert.equal(sim.routeIndex, course.gates[last].indexFloor)
          assert.equal(sim.distance, course.gates[last].distance)
          total++
        }
      }
      assert.ok(sim.won, course.name)
      assert.ok(sim.taken.every(Boolean), course.name)
      assert.equal(sim.retries, course.gates.length)
      assert.equal(sim.falls, 0)
    } finally { sim.dispose() }
  }
  assert.ok(total >= courses.length * 2)
  t.diagnostic(`全${total}地点`)
})

for (const { id, name } of courses) {
  test(`${id+1} ${name} を全スター・スターなしの両方で完走`, t => {
    const course = makeCourse(id)
    const visited = new Set()
    const all = run(course, true, visited)
    const none = run(course, false, visited)
    // Every floor must be used except the last tile of a chain, which
    // should already be falling under the jump.
    for(const f of course.floors.filter(f=>f.leapOver))assert.ok(!visited.has(f))
    const missed = course.floors.filter(f => !f.leapOver&&!visited.has(f)).map(f => [f.index, f.type])
    assert.deepEqual(missed, [])
    t.diagnostic(`全スター ${all.time.toFixed(2)}秒、スターなし ${none.time.toFixed(2)}秒、金 ${course.limits[0]}秒、全取得時の左右入力 ${all.sideways.toFixed(1)}秒、Shift ${all.braking.toFixed(1)}秒、ジャンプ ${all.jumps}回`)
    assert.ok(all.time <= course.limits[0] && none.time <= course.limits[0], '両ルートで金メダル獲得')
  })
}

test('初期視点での前進固定と前進＋ジャンプの両方を各コースで比較', t => {
  for (const {id, name} of courses) {
    const c = makeCourse(id)
    const runs = []
    // W alone, then W plus the successful controller's takeoff rule.
    for (const jumping of [false,true]) {
      const sim = new Simulation(c)
      try {
        let farthest = 0
        for(let i=0;i<60/STEP&&!sim.falls&&!sim.won;i++) {
          sim.tick({z:-1, jump:jumping && drive(sim,false).jump})
          farthest = Math.max(farthest, sim.distance)
        }
        assert.equal(sim.won, false, name)
        const fraction = farthest/c.goal.distance
        assert.ok(fraction < .5, name)
        runs.push((fraction*100).toFixed(1))
      } finally { sim.dispose() }
    }
    t.diagnostic(`${name}　Wのみ ${runs[0]}%、W＋ジャンプ ${runs[1]}%`)
  }
})

test('氷の曲がり角で Shift だけを抜くと同じ操舵方針では曲がり切れない', t => {
  // A controlled comparison of this specific controller, not proof that
  // all alternative trajectories require the brake key.
  for (const {id,name} of courses) {
    const course = makeCourse(id)
    const corner = course.floors.find(f => f.type === 'ice' && f.turn != null)
    if (!corner) continue
    const sim = new Simulation(course)
    try {
      let removed = 0
      for (let i=0; i < 60/STEP && !sim.falls && !sim.won; i++) {
        const keys = drive(sim)
        if (sim.routeIndex === corner.index && keys.brake) {
          sim.tick({...keys, brake:false})
          removed++
        } else sim.tick(keys)
      }
      assert.ok(removed > 0, name)
      assert.equal(sim.falls, 1, name)
      t.diagnostic(`${name}　最初の氷の角で減速を解除、${sim.time.toFixed(2)}秒で落下`)
    } finally { sim.dispose() }
  }
})

test('左右にずれた飛び石で横入力だけを省いた場合を比較', t => {
  for (const {id,name} of courses) {
    const c = makeCourse(id)
    const edges = c.gaps.filter(g => g.side).map(g => g.indexFloor)
    if (!edges.length) continue
    const sim = new Simulation(c)
    try {
      let omitted = 0
      for (let i=0; i < 150/STEP && !sim.falls && !sim.won; i++) {
        const keys = drive(sim)
        // routeIndex stays at the takeoff tile while airborne. Remove
        // side steering there but keep the controller's jump and brake.
        if (edges.includes(sim.routeIndex)) {
          const facingX = Math.abs(Math.sin(c.floors[sim.routeIndex].yaw)) > .5
          const side = facingX ? 'z' : 'x'
          if (keys[side]) omitted++
          sim.tick({...keys, [side]:0})
        } else sim.tick(keys)
      }
      assert.ok(omitted > 0, name)
      assert.equal(sim.falls, 1, name)
      t.diagnostic(`${name}　踏切と空中で横入力を省くと${sim.time.toFixed(2)}秒で落下`)
    } finally { sim.dispose() }
  }
})

test('塔の上層でバーに当たった後、下層への着地と Shift での立て直しを比較', t => {
  const c = makeCourse(7)
  const upper = c.floors[c.bars[0].indexFloor]
  for (const recover of [false,true]) {
    const sim = new Simulation(c)
    try {
      // Use the same approach from the start for both trials. The first
      // upper-deck bar heads south, so hold S instead of timing a jump.
      for (let i=0; i < 60/STEP && sim.routeIndex !== upper.index; i++) sim.tick(drive(sim))
      assert.equal(sim.routeIndex, upper.index)
      assert.equal(sim.checkpoint, 1)
      let contactAt = null
      for (let i=0; i < 8/STEP && sim.routeIndex === upper.index; i++) {
        const elapsed = contactAt === null ? 0 : (i-contactAt)*STEP
        const brake = recover && elapsed >= .3 && elapsed < .8
        sim.tick({z:1,brake})
        if (sim.impact && contactAt === null) contactAt = i+1
      }
      assert.notEqual(contactAt, null)
      assert.equal(sim.falls, 0)
      assert.equal(sim.checkpoint, 1)
      assert.equal(sim.won, false)
      const landing = sim.ground.f
      if (recover) {
        assert.equal(landing.index, upper.index+1)
        assert.equal(landing.y, upper.y)
        t.diagnostic(`衝突の0.3秒後からShiftを0.5秒併用　${sim.time.toFixed(2)}秒で上層の次の床へ`)
      } else {
        assert.equal(upper.y-landing.y, 13)
        assert.ok(landing.index < sim.course.gates[1].indexFloor)
        for (let i=0; i<30; i++) sim.tick({brake:true})
        assert.equal(sim.ground.f,landing)
        t.diagnostic(`直進継続　${upper.y}mのバーから${landing.y}mの下層に着地、最新ゲートを維持`)
        sim.reset('retry')
        assert.equal(sim.routeIndex, c.gates[1].indexFloor)
        assert.equal(sim.impact, 0)
      }
      for (let i=0; i < 60/STEP && !sim.won && !sim.falls; i++) sim.tick(drive(sim))
      assert.ok(sim.won)
      assert.equal(sim.falls,0)
      assert.ok(sim.taken.every(Boolean))
    } finally { sim.dispose() }
  }
})
