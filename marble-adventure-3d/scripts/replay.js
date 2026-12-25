// Replay a key trace through the unmodified file:// build. Only the browser
// animation-frame clock is controlled, no game variables or module hooks.
import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {initPhysics, Simulation, direction} from '../src/physics.js'
import {heading,along} from '../src/navigation.js'
import {makeCourse} from '../src/courses.js'
import {drive} from '../tests/driver.js'

await initPhysics()
const align=process.argv.includes('--align')
function trace(id) {
  const sim=new Simulation(makeCourse(id))
  const frames=[]
  let yaw=0
  for(let i=0;i<300*120&&!sim.won;i++){
    const input=drive(sim)
    const f=sim.course.floors[sim.routeIndex]
    const reset=align&&heading(sim)!==yaw&&f.turn!=null&&along(sim.pos,f)>-1.5
    if(reset)yaw=heading(sim)
    const local=direction(input.x,input.z,-yaw)
    const keys=[local.x<0?'KeyA':local.x>0?'KeyD':'',local.z<0?'KeyW':local.z>0?'KeyS':'',input.brake?'ShiftLeft':''].filter(Boolean).join(',')
    const prev=frames.at(-1)
    if(!prev||keys!==prev.keys||input.jump||reset||prev.steps===12) frames.push({keys,jump:input.jump,steps:1,reset})
    else prev.steps++
    sim.tick(input)
  }
  assert.ok(sim.won)
  if(align)assert.equal(frames.filter(f=>f.reset).length,sim.course.floors.filter(f=>f.turn!=null).length)
  const seconds=sim.time
  sim.dispose()
  return {frames,seconds}
}
const browser=await chromium.launch({channel:'chrome',headless:true})
try {
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text())})
  await page.addInitScript(()=>{
    const queue=[]
    let step=0
    window.requestAnimationFrame=callback=>queue.push(callback)
    window.advanceFrame=count=>{
      step+=count
      const time=1000+step*1000/120
      queue.splice(0).forEach(callback=>callback(time))
    }
  })
  const click=action=>page.locator('[data-act="'+action+'"]').evaluate(el=>el.click())
  const records=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('marble-adventure-3d.save.v2')).records)
  await page.goto(pathToFileURL('index.html').href)
  await click('sound')
  await click('start')
  const all=process.argv.includes('--all')
  const results=[]
  for(let id=0;id<(all?10:1);id++){
    if(id>0) await click('next')
    const {frames,seconds}=trace(id)
    const info=await page.evaluate(async frames=>{
      const send=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{bubbles:true,code}))
      let last=[]
      advanceFrame(0)
      for(const [i,{jump,steps,keys,reset}] of frames.entries()){
        if(reset){send('keydown','KeyC');send('keyup','KeyC')}
        const held=keys.split(',').filter(Boolean)
        last.filter(k=>!held.includes(k)).forEach(k=>send('keyup',k))
        held.filter(k=>!last.includes(k)).forEach(k=>send('keydown',k))
        last=held
        if(jump){send('keydown','Space');send('keyup','Space')}
        advanceFrame(steps)
        if(i%20===0)await new Promise(resolve=>setTimeout(resolve,0))
      }
      for(let i=0;i<10;i++)advanceFrame(12)
      return document.querySelector('main').innerText
    },frames)
    assert.match(info,/ステージクリア/,info)
    const record=(await records())[id]
    assert.equal(record.best,seconds)
    assert.ok(record.stars.every(Boolean))
    const result={stage:id+1,frames:frames.length,turns:frames.filter(f=>f.reset).length,seconds:+seconds.toFixed(3)}
    results.push(result)
    console.log(result)
  }
  await page.reload()
  await click('select')
  const medals=await page.locator('.gold').count()
  assert.equal(medals,results.length)
  assert.deepEqual(errors,[])
  console.log('Chrome 1920x1080 production key replay and reload OK. Gold medals:',medals)
} finally {
  await browser.close()
}
