import * as T from 'three'
import {titleArt,dispose,thumbnails} from './scenery.js'
import {playArt} from './track.js'
import {initPhysics,Simulation,FixedClock,direction,STEP} from './physics.js'
import {makeCourse} from './courses.js'
import {heading} from './navigation.js'
import {Progress,skins} from './progress.js'
import {GameAudio} from './audio.js'
import * as menu from './menus.js'

const canvas=document.getElementById('game'),ui=document.getElementById('ui')
const progress=new Progress(), audio=new GameAudio(),keys=new Set()
const pitchDefault=.59
let art,renderer,sim,clock,thumbs,mode='',backTo='',record,locked
let yaw=0,pitch=pitchDefault,drag=null,jump=false,snap=true,toast=0,finishDelay=0
let lastFrame=0,animation=0,slow=0,autoScale=1,dirty=true
const clamp=T.MathUtils.clamp

function saved() {
  document.getElementById('notice').textContent=progress.saved?'':'このタブでは記録を保存できません。プレイは続けられます。'
}
function resize() {
  const q=progress.settings.quality
  const scale=q==='high'?Math.min(devicePixelRatio,2):q==='low'?.67:Math.min(devicePixelRatio,1.35)*autoScale
  renderer.setPixelRatio(Math.min(scale,Math.sqrt(3800000/(innerWidth*innerHeight))))
  renderer.setSize(innerWidth,innerHeight,false)
  art.camera.aspect=innerWidth/innerHeight
  art.camera.updateProjectionMatrix()
  dirty=true
}
function release() {
  keys.clear()
  jump=false
  drag=null
  canvas.style.cursor='default'
}
function recenter(){
  yaw=heading(sim)
  pitch=pitchDefault
  snap=true
}
function background() {
  if(sim){sim.dispose();sim=null}
  dispose(art)
  art=titleArt(progress.skin)
  resize()
  audio.scene(-1)
}
function show(screen) {
  if(['skins','help','settings'].includes(screen)&&screen!==mode) backTo=mode
  if(['home','select'].includes(screen)&&sim) background()
  mode=screen
  release()
  if(mode==='select') thumbs??=thumbnails(renderer)
  const content={
    home:()=>menu.title(progress),
    select:()=>menu.select(progress,thumbs),
    skins:()=>menu.skinMenu(progress),
    settings:()=>menu.settings(progress),
    help:()=>menu.help(),
    pause:()=>menu.pause(sim),
    play:()=>menu.hud(sim,progress),
    result:()=>menu.result(sim,progress,record,unlocks())
  }
  ui.innerHTML=content[mode]()
  saved()
  if(mode==='play'){
    menu.refresh(sim,0,yaw)
    canvas.style.cursor='grab'
  }
  audio.pause(!!sim&&mode!=='play'&&mode!=='result')
  dirty=true
  lastFrame=0
}
function start(id) {
  if(!progress.accessible(id)) return
  sim?.dispose()
  dispose(art)
  sim=new Simulation(makeCourse(id),event)
  art=playArt(sim,progress.skin)
  locked=skins.map((s,i)=>!progress.unlocked(i))
  clock=new FixedClock()
  toast=finishDelay=0
  recenter()
  resize()
  show('play')
  audio.scene(id)
  audio.play('start')
}
function unlocks() {
  return skins.filter((s,i)=>locked[i]&&progress.unlocked(i)).map(s=>s.name)
}
function event(name,value) {
  audio.play(name)
  let msg
  const id=sim.course.id
  switch(name){
    case 'fall':case 'retry':
      release()
      recenter()
      canvas.style.cursor='grab'
      msg=sim.checkpoint<0?'スタートに復帰':'チェックポイント '+(sim.checkpoint+1)+' に復帰'
      break
    case 'checkpoint':
      msg='チェックポイント　'+(value.index+1)+' / '+sim.course.gates.length
      art.burst(34,0x09ffff,.16,6)
      break
    case 'star':
      msg=progress.collect(id,value)?'スター獲得！　'+progress.starCount+' / 30':'スター！　'+sim.taken.filter(Boolean).length+' / 3'
      saved()
      art.burst(27,0xffd505,.19,5)
      break
    case 'goal':
      record=progress.finish(id,sim.time)
      saved()
      art.burst(95,0xffd21a,.23,8)
      audio.roll(0,false)
      finishDelay=.88
      release()
      msg='ゴール！'
      break
    case 'jump': case 'land': art.burst(8,0xffeabc,.079,2.5);break
    case 'bump': audio.play('land');art.burst(13,0xff6630,.15,4);break
    case 'boost':case 'spring':art.burst(22,name==='boost'?0x28faff:0xff4684);break
  }
  if(msg){
    toast=1.65
    menu.announce(sim,msg)
  }
}
function handle(action) {
  audio.unlock()
  if(action!=='sound') audio.play('click')
  switch(action) {
    case 'start': {
      const id=progress.records.findIndex(r=>!r.best&&!r.legacyBest)
      start(id===-1?0:id)
      break
    }
    case 'pause': if(!sim.won)show('pause');break
    case 'resume': show('play');break
    case 'retry': show('play');sim.reset('retry');break
    case 'restart': start(sim.course.id);break
    case 'next':start(sim.course.id+1);break
    case 'back': show(mode==='pause'?'play':backTo);break
    case 'sound':
      progress.configure({muted:!progress.settings.muted})
      audio.configure(progress.settings)
      audio.play('click')
      show(mode)
      break
    default:
      if(action.startsWith('stage-')) start(+action.slice(6))
      else if(action.startsWith('skin-')) {
        if(progress.equip(+action.slice(5))){
          audio.play('skin')
          background()
          show('skins')
        }
      } else show(action)
  }
}
ui.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]')
  if(button&&!button.disabled) handle(button.dataset.act)
})
ui.addEventListener('input',e=>{
  const el=e.target, name=el.dataset.name
  if(!name) return
  let value=el.value
  if(el.type==='range') {
    el.nextElementSibling.textContent=value+'%'
    value=+value/100
  } else if(el.type==='checkbox') value=el.checked
  progress.configure({[name]:value})
  saved()
  audio.configure(progress.settings)
  if(name==='quality')resize()
})
ui.addEventListener('change',e=>{if(['sfx','muted'].includes(e.target.dataset.name))audio.play('click')})
function pause() {
  release()
  if(mode==='play'&&!sim.won) show('pause')
}
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pause()
  audio.suspend(document.hidden)
  lastFrame=0
})
addEventListener('keydown',e=>{
  if(!mode||e.altKey||e.ctrlKey||e.metaKey)return
  const k=e.code
  if(k==='Escape'&&!e.repeat) {
    if(mode==='play') pause()
    else if(mode==='select') handle('home')
    else if(mode==='result')handle('select')
    else if(mode!=='home')handle('back')
    return
  }
  if(mode!=='play'||sim.won) {
    if(mode==='home'&&k==='Enter'&&!e.repeat&&document.activeElement===document.body)handle('start')
    return
  }
  if(k==='Space'||k.startsWith('Arrow'))e.preventDefault()
  if(e.repeat)return
  keys.add(k)
  if(k==='Space')jump=true
  if(k==='KeyR')sim.reset('retry')
  if(k==='KeyC')recenter()
})
addEventListener('keyup',e=>keys.delete(e.code))
canvas.addEventListener('contextmenu',e=>e.preventDefault())
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||sim.won)return
  canvas.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY}
  canvas.style.cursor='grabbing'
})
canvas.addEventListener('pointermove',e=>{
  if(!drag||mode!=='play')return
  const k=progress.settings.sensitivity*.005
  yaw-=(e.clientX-drag.x)*k
  pitch=clamp(pitch+(e.clientY-drag.y)*k,.16,1.13)
  drag={x:e.clientX,y:e.clientY}
})
canvas.addEventListener('lostpointercapture',()=>{
  drag=null
  if(mode==='play')canvas.style.cursor='grab'
})
function step() {
  if(sim.won)return
  const held=(...a)=>Number(a.some(k=>keys.has(k)))
  yaw+=STEP*2.2*(held('KeyQ')-held('KeyE'))
  const d=direction(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),held('KeyS','ArrowDown')-held('KeyW','ArrowUp'),yaw)
  sim.tick({...d,jump,brake:held('ShiftLeft','ShiftRight')})
  jump=false
}
function paint(dt) {
  if(sim) art.update(animation,dt,yaw,pitch,snap)
  else art.update(animation)
  snap=false
  renderer.render(art.scene,art.camera)
  dirty=false
}
function frame(now) {
  const dt=lastFrame?Math.max(0,(now-lastFrame)/1000):0
  lastFrame=now
  if(mode==='play'||mode==='home'||dirty){
    animation+=Math.min(.125,dt)
    if(mode==='play') {
      if(!sim.won&&!(__TEST__&&window.qa?.manual===sim)){
        clock.advance(dt,step)
        if(!sim.won)audio.roll(sim.speed,!!sim.ground,sim.ground?.f.type)
      }
      menu.refresh(sim,toast-=dt,yaw)
      if(sim.won&&(finishDelay-=Math.min(dt,.125))<=0) {
        audio.play('medal')
        show('result')
      }
    }
    if(dt>.032&&progress.settings.quality==='auto') {
      if(++slow>32&&autoScale>.67) {
        autoScale=Math.max(.66,autoScale*.81)
        slow=0
        resize()
      }
    } else slow=Math.max(0,slow-1)
    paint(Math.min(dt,.12))
  }
  requestAnimationFrame(frame)
}

async function boot() {
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  audio.configure(progress.settings)
  await initPhysics()
  background()
  addEventListener('resize',resize)
  canvas.addEventListener('webglcontextlost',pause)
  canvas.addEventListener('webglcontextrestored',()=>{dirty=true})
  show('home')
  frame(0)
  if(__TEST__) {
    const {drive}=await import('../tests/driver.js')
    window.qa={
      get state(){return {mode,yaw,pitch,camera:{pos:art.camera.position,yaw:art.camera.rotation.y,tilt:art.camera.rotation.x,fov:art.camera.fov},time:sim?.time,started:sim?.started,cp:sim?.checkpoint,pos:sim?.pos,
        falls:sim?.falls,retries:sim?.retries,won:sim?.won,stars:sim?.taken,cleared:progress.cleared,
        distance:sim?.distance,floor:sim?.routeIndex,heading:sim&&heading(sim),
        saved:progress.saved,skin:progress.skin,settings:progress.settings,stats:renderer.info.render,
        scale:renderer.getPixelRatio(),audio:audio.ctx?.state}},
      run(until=Infinity) {
        if(mode!=='play')throw Error('Game is not running')
        this.manual=sim
        for(let n=0;n<36000&&!sim.won&&sim.distance<until;n++) sim.tick(drive(sim))
        snap=true
        toast=0
        menu.refresh(sim,0,yaw)
        paint(.016)
        return this.state
      }
    }
  }
}
boot().catch(err=>{
  console.error(err)
  ui.innerHTML='<div class="loading">起動できませんでした。WebGL 2 対応のブラウザで再読み込みしてください。</div>'
})
