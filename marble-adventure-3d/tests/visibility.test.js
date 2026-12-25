import test from 'node:test'
import assert from 'node:assert/strict'
import { Material, Raycaster, Vector3 } from 'three'
import { makeCourse } from '../src/courses.js'
import { heading } from '../src/navigation.js'
import { initPhysics, RADIUS, Simulation } from '../src/physics.js'
import { dispose } from '../src/scenery.js'
import { playArt } from '../src/track.js'
import { drive } from './driver.js'

await initPhysics()

test('らせん塔の上層床が視点と球中心の間を遮らない（初期視点・進行方向）', t => {
  for (const follow of [false, true]) {
    const sim = new Simulation(makeCourse(7))
    const art = playArt(sim, 0)
    const ray = new Raycaster(), center = new Vector3()
    const label = follow ? '進行方向' : '初期視点'
    // Raycaster cannot evaluate GLSL. Exclude scenery with the custom cutaway
    // shader, which discards fragments on this sight line, and transparent FX.
    const opaque = []
    art.scene.traverse(o => {
      if (o.isMesh && o.material.vertexColors && !o.material.transparent &&
          o.material.onBeforeCompile === Material.prototype.onBeforeCompile) opaque.push(o)
    })
    assert.ok(opaque.length >= sim.course.floors.length)
    try {
      let samples = 0
      for (let step = 0; step < 120 * 100 && !sim.won && !sim.falls; step++) {
        sim.tick(drive(sim))
        if (step % 4) continue
        art.update(sim.time, 1 / 30, follow ? heading(sim) : 0, .59, step === 0)
        art.scene.updateMatrixWorld(true)
        const camera = art.camera.position
        center.copy(sim.pos).sub(camera)
        ray.far = center.length() - RADIUS
        ray.set(camera, center.normalize())
        const obstruction = ray.intersectObjects(opaque, false).find(hit =>
          hit.object.visible && hit.object.parent.visible)
        assert.ok(!obstruction, `${label}・床${sim.routeIndex}・${sim.time.toFixed(3)}秒で遮蔽`)
        samples++
      }
      assert.ok(sim.won)
      t.diagnostic(`${label} 30fps相当で${samples}回検査`)
    } finally {
      dispose(art)
      sim.dispose()
    }
  }
})
