import {courses} from './courses.js'
import {medal, skins} from './progress.js'
import {icon,logo} from './icons.js'
import {heading,ferryPhase} from './navigation.js'

export const pad=n=>String(n).padStart(2,'0')
export function time(t) {
  if(t==null) return '--:--.--'
  const n=Math.ceil(t*100-1e-6)
  return pad(Math.floor(n/6000))+':'+pad(Math.floor(n/100)%60)+'.'+pad(n%100)
}
export const medals={gold:'金',silver:'銀',bronze:'銅'}
const starRow=stars=>stars.map(on=>'<i class="'+(on?'on':'off')+'">'+icon('star')+'</i>').join('')
function round(action,ico,label){
  return `<button class="round" data-act="${action}" title="${label}" aria-label="${label}">${icon(ico)}</button>`
}
function btn(action,ico,label,cls='') {
  return `<button class="btn ${cls}" data-act="${action}">${ico?icon(ico):''}${label}</button>`
}
function sound(p) {
  return p.settings.muted?round('sound','mute','ミュートを解除'):round('sound','sound','ミュート')
}
export function title(p) {
 return `<div class="tools">${sound(p)}${round('help','help','遊び方')}${round('settings','settings','設定')}</div>
 <div class="title">${logo}${btn('start','play',p.cleared&&p.cleared<10?'つづきから':'プレイ','primary')}
 <div class="secondary">${btn('select','map','ステージ選択')}${btn('skins','ball','ボール')}</div></div>
 <div class="glint a"></div><div class="glint b"></div><div class="glint c"></div>`
}
function dialog(name,body,iconName='',cls='') {
  return `<div class="shade"><section class="dialog ${cls}" role="dialog" aria-label="${name}">
  <div class="head"><h1>${iconName?icon(iconName):''}${name}</h1>${round('back','close','閉じる')}</div>${body}</section></div>`
}
function range(name,caption,value,min=0,max=100) {
  return `<label>${caption}<input data-name="${name}" type="range" min="${min}" max="${max}" step="1" value="${Math.round(value*100)}"><output>${Math.round(value*100)}%</output></label>`
}
export function settings({settings:s}) {
 return dialog('設定',`<div class="settings">
 ${range('music','BGM',s.music)}${range('sfx','効果音',s.sfx)}
 <label>ミュート<input type="checkbox" data-name="muted" ${s.muted?'checked':''}></label>
 ${range('sensitivity','マウス感度',s.sensitivity,40,200)}
 <label>画質<select data-name="quality">${[['auto','自動'],['high','高画質'],['low','軽量']].map(([id,n])=>'<option value="'+id+'" '+(id===s.quality?'selected':'')+'>'+n+'</option>').join('')}</select></label>
 </div><p class="foot">設定は変更時に自動保存されます</p>`,'settings')
}
export function help(){
 const rows=[['W A S D','カメラの向きに合わせて移動'],['ドラッグ','カメラを回す（Q・E でも左右回転）'],['C','道の正面を向く。角の中央で次の道へ'],['Space','ジャンプ'],['Shift','減速・ブレーキ'],['R','直前のチェックポイントに戻る'],['Esc','ポーズ・再開']]
 return dialog('遊び方',`<p>ボールを転がして、市松模様のゴールを目指そう！</p>
 <div class="keys">${rows.map(([a,b])=>'<div><kbd>'+a+'</kbd>'+b+'</div>').join('')}</div>
 <p class="foot">水色のゲートを順に通ると、復帰地点が更新されます。<br>スターは任意です。ベストタイムと収集状況は自動保存されます。</p>`,'help','guide')
}
export function skinMenu(p) {
 return dialog('ボールを選択',`<div class="skins">${skins.map((s,i)=>`
  <button class="skin ${p.skin===i?'active':''}" data-act="skin-${i}" ${p.unlocked(i)?'':'disabled'}>
  <i class="sample" style="--base:${s.base};--stripe:${s.stripe};--accent:${s.accent}"></i>
  <b>${s.name}</b><small>${p.skin===i?icon('tick')+' 使用中':p.unlocked(i)?'選択する':icon('lock')+s.requirement}</small></button>`).join('')}</div>
  <p class="foot">スター ${p.starCount} / 30　•　どのボールも性能は同じです</p>`,'ball','wardrobe')
}
function award(m) {
  return m?`<span class="medal ${m}" title="${medals[m]}メダル">${icon('medal')}</span>`:''
}
export function select(p,thumbs) {
 return `<div class="shade atlas"><section class="map">
  <div class="head">${round('home','back','タイトルへ')}<h1>ステージ選択</h1>
  <div class="summary">${icon('flag')}${p.cleared} / 10　${icon('star')}${p.starCount} / 30</div></div>
  <div class="courses">${courses.map(({id,name,limits,about})=>{
    const {best,stars,legacyBest}=p.records[id],open=p.accessible(id)
    return `<button class="course" data-act="stage-${id}" ${open?'':'disabled'} title="${open?about:'前のステージをクリアすると解放'}">
    <div class="thumb" style="background-image:url('${thumbs[id]}')"><b>${pad(id+1)}</b>${open?award(medal(best,limits)):icon('lock')}</div>
    <strong>${name}</strong><div class="collect">${starRow(stars)}</div>
    <small>${open?(legacyBest&&!best?icon('tick')+' 旧コースクリア':icon('clock')+' '+time(best)):'ステージ '+pad(id)+' クリアで解放'}</small></button>`
  }).join('')}</div>
  <div class="mapfoot">${btn('skins','ball','ボールを変更')}<span>${p.records.some(r=>r.legacyBest)?'旧版の進行とスターを引き継ぎました。タイムとメダルは新コース専用です。':'各ステージのスターは 3 個。集めた数でボールが増えます。'}</span></div>
 </section></div>`
}
export function pause(sim) {
 const c=sim.course
 return dialog('ポーズ',`<p>STAGE ${pad(c.id+1)}　${c.name}</p>
 <div class="goalTime">${award('gold')}${time(c.limits[0])}　${award('silver')}${time(c.limits[1])}　${award('bronze')}完走</div>
 <div class="pauseActions">
 ${btn('resume','play','ゲームに戻る','primary wide')}
 ${btn('retry','flag','復帰地点へ')}${btn('restart','retry','最初から')}
 ${btn('help','help','遊び方')}${btn('settings','settings','設定')}
 ${btn('select','map','ステージ選択')}${btn('home','home','タイトルへ')}
 </div>`,'pause','paused')
}
export function result(sim,p,record,newSkins) {
 const c=sim.course, m=medal(sim.time,c.limits),best=p.records[c.id].best
 return `<div class="shade victory"><section class="dialog result" role="dialog">
 <span class="eyebrow">STAGE ${pad(c.id+1)}　${c.name}</span>
 <h1>${c.id===9?'全ステージクリア！':'ステージクリア！'}</h1>
 <div class="prize">${award(m)} ${medals[m]}メダル</div>
 <div class="score">${time(sim.time)}</div>
 <div class="best">${record?'<b>自己ベスト更新！</b>':'自己ベスト　'+time(best)}</div>
 <div class="collect" title="今回集めたスター">${starRow(sim.taken)}</div>
 <p>今回のスター ${sim.taken.filter(Boolean).length} / 3　　落下 ${sim.falls} 回</p>
 ${newSkins.length?'<p class="unlock">新しいボール「'+newSkins.join('」「')+'」を解放！</p>':''}
 <div class="resultActions">${c.id===9?btn('home','home','タイトルへ','primary wide'):btn('next','next','次のステージ','primary wide')}
 ${btn('restart','retry','もう一度')}${btn('select','map','ステージ選択')}</div>
 </section></div>`
}
export function hud(sim,p) {
 const c=sim.course,rec=p.records[c.id]
 return `<div class="hud">
  <div class="level"><b>STAGE ${pad(c.id+1)}</b><strong>${c.name}</strong></div>
  <div class="timer">${icon('clock')} <span id="time">00:00.00</span><small>BEST　${time(rec.best)}</small></div>
  <div class="runStars"><div class="collect" id="stars">${starRow(sim.taken)}</div>${round('pause','pause','ポーズ（Esc）')}</div>
  <div class="progress"><div class="meter"><div id="passed"></div>${c.gates.map(g=>'<i style="left:'+100*g.distance/c.goal.distance+'%"></i>').join('')}</div>${icon('flag')}</div>
  <div id="guide" hidden><span>${icon('next')}</span><kbd>C</kbd><b>正面へ</b></div>
  <div id="hint"></div>
  <div class="ctrl"><kbd>Space</kbd>ジャンプ　<kbd>R</kbd>復帰　<kbd>Esc</kbd>ポーズ</div>
  <div id="toast"></div>
  </div>`
}
export function refresh(sim,elapsed,yaw) {
  const el=id=>document.getElementById(id)
  el('time').textContent=time(sim.time)
  const c=sim.course,d=sim.distance
  el('passed').style.width=100*(sim.won?1:Math.min(1,Math.max(0,d/c.goal.distance)))+'%'
  const h=c.hints.findLast(h=>h.at<=d)
  const f=c.floors[sim.routeIndex]
  const relative=yaw-heading(sim)
  const guide=el('guide')
  guide.hidden=Math.cos(relative)>.90||sim.won
  if(!guide.hidden)guide.firstElementChild.style.transform='rotate('+(relative-Math.PI/2)+'rad)'
  const missed=c.gates[sim.checkpoint+1]
  let text=h&&(d-h.at<h.span||!sim.started)?h.text:''
  if(f.type==='ferry')text=ferryPhase(f,sim.motion)<-.96?'接岸！　C で正面を向いて前へ':'舟が向こう岸に着くまで中央で待とう'
  if(!c.id&&f.index===2)text='角の中央で C を押すと、次の道が正面に来るよ'
  if(sim.impact>0)text='Shift で踏ん張ろう！'
  if(f.type==='seesaw')text='先端が沈む前に、黄色い帯でジャンプ！'
  if(c.id===7&&d<sim.highWater-80)text='下の階に着地　•　R で直前のゲートへ'
  if(missed&&d>missed.distance+8)text='水色のゲートを通り忘れたよ　•　R で戻ろう'
  if(el('hint').textContent!==text) el('hint').textContent=text
  el('toast').hidden=elapsed<=0
}
export function announce(sim,msg) {
  document.getElementById('stars').innerHTML=starRow(sim.taken)
  const t=document.getElementById('toast')
  t.hidden=false
  t.textContent=msg
  t.animate([{transform:'translateY(.5em) scale(.88)',opacity:0},{transform:'translateY(0)',opacity:1}],{duration:180})
}
