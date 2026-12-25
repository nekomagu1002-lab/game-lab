export const courses=[
  ['そよ風の草原','草原','曲がって、跳んで、加速', [35,63],0x55d599],
  ['雲をわたる橋','天空','直角橋と下り坂の制動', [50,83],0x51c7ff],
  ['ギアギア工場','工場','ベルトの横流しと回転バー', [49,81],0xff9241],
  ['クリスタル氷河','氷河','氷上のヘアピンと切り返し', [57,94],0x5bd5ed],
  ['花咲く空中庭園','庭園','横渡しの舟と飛び石', [61,101],0xff81ac],
  ['バランス研究所','研究所','傾く橋から段差を越える', [55,88],0x9287ff],
  ['はじける火山島','火山','崩れる飛び石の連続ジャンプ', [48,82],0xff6746],
  ['星見のらせん塔','塔','二層の回廊を駆け上がる', [56,95],0x6988ef],
  ['夕映えの回廊','遺跡','氷と機械の切り替え', [63,106],0xe99955],
  ['虹のグランプリ','虹','全種の仕掛けで最後の挑戦', [87,143],0xffb421]
].map(([name,theme,about,limits,color],id)=>({name,theme,about,limits,color,id}))

// x / s = world X / -Z. Distance follows the actual route, including sideways
// ferry travel. Turns have a distinct entry and exit instead of overlapping slabs.
export function makeCourse(id) {
  const floors=[], gates=[], stars=[], bars=[], hints=[], gaps=[]
  let x=0,s=-7,y=0,yaw=0,dist=-7
  const offset=(forward,side=0,angle=yaw)=>({
    x:-forward*Math.round(Math.sin(angle))+side*Math.round(Math.cos(angle)),
    s: forward*Math.round(Math.cos(angle))+side*Math.round(Math.sin(angle))})
  function walk(forward,side=0,dy=0){
    const v=offset(forward,side)
    x+=v.x; s+=v.s; y+=dy
    dist+=Math.hypot(forward,side,dy)
  }
  function lane(l,w=9,type='road',extra={},dy=0){
    const start=dist, p=offset(l/2)
    const f={index:floors.length,type,x:x+p.x,s:s+p.s,y:y+dy/2,yaw,w,l:Math.hypot(l,dy),
      pitch:Math.atan2(dy,l),start,...extra}
    walk(l,0,dy)
    f.end=dist
    floors.push(f)
    return f
  }
  function mark(f,side=0,forward=0){
    const v=offset(forward,side,f.yaw)
    return {x:f.x+v.x,s:f.s+v.s,y:f.y,yaw:f.yaw,w:f.w,indexFloor:f.index,distance:(f.start+f.end)/2+forward}
  }
  function hint(text,lead=0,span=40){hints.push({at:Math.max(0,dist-lead),span,text})}
  function gate(message,l=14,w=11){
    if(message)hint(message,3,43)
    const f=lane(l,w,'gate')
    gates.push({...mark(f),index:gates.length})
  }
  function star(side=3,l=17,w=11){
    const f=lane(l,w,'island')
    const a=mark(f,side)
    stars.push({...a,y:y+1.05})
  }
  function turn(dir,size=12,ice=false){
    const start=dist
    walk(size/2)
    const f={index:floors.length,type:ice?'ice':'turn',x,y,s,yaw,w:size,l:size,pitch:0,start}
    yaw=Math.atan2(Math.sin(yaw-dir*Math.PI/2),Math.cos(yaw-dir*Math.PI/2))
    f.turn=yaw; f.sign=dir
    walk(size/2)
    f.end=dist
    floors.push(f)
  }
  function ramp(dy,l=22,w=8){ lane(l,w,'road',{},dy) }
  function jump(size=3.4,side=0,dy=0,w=8,l=12,type='land'){
    const f=floors.at(-1)
    gaps.push({x,s,y,yaw,indexFloor:f.index,distance:dist,size,side,w:f.w})
    walk(size,side,dy)
    lane(l,w,type)
  }
  function spring(dy=3.35,w=8){
    lane(7,w)
    lane(3,w,'spring')
    walk(3.8,0,dy)
    lane(14,w+1,'land')
  }
  function dash(w=9){lane(5,w,'boost');lane(20,w)}
  function sweep(speed=1.65,w=10,l=19){
    const f=lane(l,w,'hazard')
    bars.push({...mark(f),y:y+.54,w:w-.52,speed,phase:yaw+f.index*.71,hub:true})
  }
  function belt(side,forward=0,l=16,w=10){
    const v=offset(forward,side)
    lane(l,w,'conveyor',{vx:v.x,vz:-v.s})
  }
  function ice(l=19,w=10){lane(l,w,'ice')}
  function seesaw(w=7,dy=.4){
    lane(7,w+1)
    lane(16,w,'seesaw',{launch:4.2})
    walk(1.55,0,dy)
    lane(12,w+1,'land')
  }
  function slide(){
    lane(7,10,'dock')
    lane(12,7,'slide',{range:4.2,rate:1.18})
    lane(7,10,'dock')
  }
  function ferry(side){
    lane(10,10,'dock')
    const start=dist, v=offset(6,side/2)
    walk(4.5)
    walk(6,side/2)
    const f={index:floors.length,x,s,y,yaw,l:9,w:8,pitch:0,type:'ferry',start,
      travelX:v.x,travelS:v.s,rate:.91,range:6,side}
    walk(6,side/2)
    walk(4.5)
    f.end=dist
    floors.push(f)
    lane(10,10,'dock')
  }
  function crumble(n=3,w=8){for(let i=0;i<n;i++)lane(5.4,w,'crumble')}

  // Once touched, the three tiles fail in order, even the untouched last tile.
  // Preserve the overall length and provide a stable runway after the jump.
  function wave(total){
    hint('連鎖崩落！　走りながら黄色い帯でジャンプ',12,26)
    const chain=floors.length
    lane(4.6,6,'crumble',{chain,delay:.54})
    lane(4.8,6,'crumble',{chain,delay:.73,launch:2.7})
    lane(3.5,6,'crumble',{chain,delay:.83,leapOver:true})
    lane(total-12.9,8,'land')
  }

  lane(22,12,'start')
  switch(id) {
    case 0:
      hint('W A S D  移動　•　金色のスターは集めても、通り過ぎてもOK',15,22)
      star(2.6)
      hint('黄色い矢印で右折　•　Shift で減速',10,20)
      turn(1,15)
      lane(13,10)
      gate('C で道の正面に視点を合わせよう　•　R で復帰')
      ramp(3.2,18,10)
      star(-3)
      turn(-1,14)
      hint('赤白の線の手前で、進みながら Space！',8)
      lane(14,10);jump(2.8,0,0,10,15)
      gate('坂でキーを離すと転がるよ　•　曲がる前に Shift')
      ramp(-4,19,9);lane(8)
      turn(-1,14)
      star(3)
      lane(15,6.8)
      turn(1,14)
      hint('水色の矢印で加速！　市松模様がゴール',7)
      dash()
      break
    case 1:
      hint('細い橋は中央へ　•　曲がり角の矢印が次の道',15)
      lane(19,5.8);turn(-1);ramp(5.8,23,6.2);star(-3.3)
      turn(1);lane(15,4.8)
      gate('下り坂の終わりでブレーキ。角の中央で C を押すと次の道を向く')
      ramp(-6,28,6.5);lane(15,5.5);turn(1)
      lane(21,4.4);turn(1);lane(9,6)
      jump(3.5,0,.45);star(3)
      turn(-1)
      gate('上り坂は前進を続けよう。橋の端では早めに減速')
      ramp(6,22,5.6);lane(12,4.6);turn(-1)
      lane(18,4);jump(3.6);star(-3.6);turn(1)
      lane(17,4.5);ramp(-3.8,19,6)
      break
    case 2:
      hint('黄色い矢印に流されるよ　•　逆方向の入力で調整',15)
      belt(3.1);lane(8);belt(-3);star(-3.5);turn(1)
      gate('赤いバーは回る向きを見て、近づく前にジャンプ')
      sweep(1.4);belt(-3.2,0,14);sweep(-1.75)
      turn(-1);star(3.4)
      gate('進行方向と逆のベルトでは、手前から助走しよう')
      belt(0,-3.6);lane(7);jump(3.5,0,.5)
      turn(-1);belt(3.1);sweep(1.84);lane(9,6)
      turn(1);star(-3)
      gate('コンベアを抜けたら速度を整えて最後のバーへ')
      belt(-3.3,1.6);sweep(-2.1);belt(0,4,14)
      break
    case 3:
      hint('氷ではキーを離しても滑る　•　Shift を早めに',15)
      ice(21);turn(1,15,true);ice(18);star(3)
      turn(-1,13)
      gate('氷のＳ字。ブレーキで向きを変え、矢印の先へ')
      ice(18);turn(-1,14,true);ice(17);turn(1,14,true);ice(21)
      star(-3.6);turn(1)
      gate('折り返しは一度減速。C で曲がった先を見よう')
      ramp(-5,22);ice(13);turn(1,15,true);ice(18)
      turn(-1,14,true);ice(18,8)
      gate('氷を抜けたら跳び移って最後のコーナーへ')
      ice(18);jump(3.3,0,0,9,13);star(3.4)
      turn(-1,14,true);ice(24,7)
      break
    case 4:
      hint('飛び石は左右にずれる　•　斜めに助走してジャンプ',15)
      jump(3.1,4.4,.45,8,12);jump(3,-4.6,.55,8,13);star(-3.4)
      gate('白い舟が近づいたら乗ってキーを離す。対岸で前へ')
      ferry(15)
      turn(1);spring();star(3.5)
      gate('横に往復する橋の動きに合わせて渡ろう')
      lane(10,7);jump(3.1,-4,.45);jump(3.1,5,-.45)
      turn(-1);slide()
      gate('２隻目は左の岸へ　•　乗り込んだら中央で待とう')
      ferry(-18);star(-3.5)
      turn(-1);spring();lane(12,6)
      break
    case 5:
      hint('シーソーは端が沈む前に、黄色い帯でジャンプ！',15)
      seesaw(8);star(-3.2);turn(-1)
      spring(3.75)
      gate('シーソーは助走をつけて、黄色い帯でジャンプ')
      seesaw(6.6,.7);turn(1)
      lane(10,7);jump(3,4.7,.9);jump(3,-4,.9);star(3.5)
      gate('ジャンプ台に正面から乗ると上の道へ')
      spring(3.65);turn(1)
      seesaw(6,.6);star(-3.4);turn(1)
      gate('下りで加速したら、橋に入る前に中央へ')
      ramp(-6,23);seesaw(5.7,.7);turn(-1);spring()
      break
    case 6:
      hint('ひび割れた床は赤くなると崩れる。止まらず跳ぼう',15)
      crumble();jump(3.4,0,.3)
      star(3.4);turn(1)
      gate('着地したらすぐ次の赤白線へ。左右のずれも見よう')
      crumble(2);jump(3,4.7,0,8,6.5,'crumble');jump(3,-4,0,8,12)
      lane(10,6);turn(-1);ramp(-4,18)
      gate('回転バーを跳び越えたら崩れる橋へ')
      sweep(-1.65);crumble(3,6);jump(3.7,0,.4)
      star(-3.4);turn(-1)
      gate('三段跳び！　次の着地点を見て横入力を切り替えよう')
      crumble(2);jump(3.1,-3.6,-.4,8,6.4,'crumble')
      jump(3,4.2,-.35,8,6.4,'crumble');jump(3.1,-3.6,0,8,13)
      turn(1);star(3.5);wave(21.6)
      break
    case 7:
      // Two square laps, 48 m per side and 13 m vertical separation.
      // Wider platforms on the lower lap can catch a miss on the upper lap.
      hint('塔を右回りに登ろう　•　角の中央で C を押すと次の道を向く',15)
      star(3.4);lane(10,7);turn(1)
      lane(5);ramp(6.5,26,8);lane(5);turn(1)
      gate('折り返しの道も矢印を目印に進もう',14,14)
      lane(22,17);turn(1)
      lane(5);ramp(6.5,26,8);lane(5);turn(1)
      star(-3,18);lane(18,7);turn(1)
      gate('上の回廊へ。下の階に落ちたら R でここへ戻れる',12)
      ramp(6.5,24,7);turn(1)
      lane(6,8);sweep(-1.72,8,21);lane(9,7);turn(1)
      gate('最後の坂を登って、頂上のバーを跳び越えよう',12)
      ramp(6.5,24,7);turn(1)
      star(3.5,16);sweep(1.95,9,20);turn(1)
      lane(13,6)
      break
    case 8:
      hint('横向きのベルトで進路を整え、バーを越えよう',15)
      belt(3.1);sweep(-1.95);star(-3.5);turn(-1)
      gate('氷の直角カーブから、動く橋に乗り継ごう')
      ice(19);turn(1,14,true);ice(15);slide()
      jump(3.3,4.8,.6);star(3.5)
      gate('進むタイミングを選んで横渡しの舟へ')
      ferry(16);turn(1)
      belt(-3.2);sweep(2);turn(-1)
      gate('沈む橋の先は連続ジャンプ。着地で中央に戻ろう')
      seesaw(6);crumble(2,7);jump(3.6,-3.7,.4);star(-3.6)
      turn(-1);sweep(-1.9);dash()
      break
    case 9:
      hint('最後の冒険！　まずは下りから細い直角橋へ',15)
      ramp(-6,23,7);lane(6,6);turn(1)
      lane(15,4.6);jump(3.8,0,.6);star(3.6)
      gate('氷を抜けた先の回転バーに注意')
      ice(16);turn(-1,14,true);ice(16);belt(-3.15);sweep(1.95)
      gate('舟で向こう岸へ。降りたら飛び石に挑戦')
      ferry(-16);jump(3.3,4,.55);jump(3,-4.8,.6);star(-3.6)
      turn(-1);spring(3.65)
      gate('シーソーから崩れる床へ。跳ぶ位置を意識しよう')
      seesaw(6.4,.6);crumble(3,6);jump(3.6,3.5)
      turn(-1);sweep(-1.82);star(3.6);turn(1)
      gate('最後の登り。動く橋を見てから進もう')
      ramp(6.4,24,7);turn(1);slide();spring()
      gate('回転バーを越えたらラストスパート！')
      sweep(2.13);wave(31.7);dash()
  }
  const finish=lane(20,14,'finish')
  const goal=mark(finish,0,-2)
  return {...courses[id],floors,gates,stars,bars,hints,gaps,goal,dropLimit:id===7?15:6.8}
}
