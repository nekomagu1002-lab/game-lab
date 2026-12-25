import * as T from 'three'
import {marble, group, batch, goldStar, shadow, tree, leaf, flower, drum, box, island, PI, seeded} from './art.js'
import {landmark} from './landmarks.js'

// Upper sky, horizon, turf or stone, course surface, exposed rock, trim.
export const palettes=[
  [0x1696ff,0xb0f5ff,0x94de2b,0xffdc83,0xb56036,0xff842b],
  [0x3071eb,0xd0fcff,0x5ce1aa,0xffe4b0,0x815762,0xff7443],
  [0x2366aa,0xffdaa0,0xffb532,0x9bb5c4,0x425176,0x283857],
  [0x4966de,0xacffff,0xf1fcff,0xc1eaff,0x5383c9,0x608eff],
  [0x4486fe,0xffe5ed,0x90e055,0xffdfa5,0xa16570,0xfb5d95],
  [0x242668,0xab9bff,0x46dadd,0xc3cef2,0x34326c,0x6652cb],
  [0x551940,0xff985b,0xff6333,0x967179,0x582e41,0xfdb32a],
  [0x182879,0xffbad5,0x758cdf,0xffe7ce,0x454e93,0xf4a62a],
  [0xa94170,0xffcb76,0xef873a,0xffd493,0x9e4948,0xd35a37],
  [0x315df8,0xbaefff,0x91de4a,0xffeac2,0x885ac4,0xff436e]
]

function sky(scn,idx,title) {
  const [upper,horizon]=palettes[idx]
  const g=group(scn)
  const random=seeded(536)
  const skydome=new T.Mesh(new T.SphereGeometry(190,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{blue:{value:new T.Color(upper)},pale:{value:new T.Color(horizon)}},
    vertexShader:`varying vec3 v;void main(){v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 blue,pale; varying vec3 v; void main(){
      vec3 n=normalize(v);
      float a=smoothstep(-.28,.23,n.y);
      vec3 col=mix(pale,blue,a);
      col=mix(col,blue,.57*smoothstep(.32,.95,-n.y));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  skydome.renderOrder=-10
  g.add(skydome)
  const mountains=group(g), clouds=group(g)
  for(let j=0;j<40;j++) {
    const a=j*PI/20,r=random()*22+76, h=random()*18+21, x=r*Math.sin(a),z=r*Math.cos(a)
    const color=[0x3a99c7,0x53bacf,0x5fb4ce,0x77cbe1][j%4]
    drum(mountains,color,x,-42,z,2,16,h+18,7)
    if(idx===3||idx===7||j%3===0) drum(mountains,0xf8feff,x,-42+h*.5+9,z,.2,4,9,7)
  }
  for(let i=0;i<42;i++) {
    const a=i*2*PI/42,r=54+random()*19
    const p=group(clouds,r*Math.sin(a),i%3===0?-17-random()*11:random()*24-10,r*Math.cos(a))
    p.rotation.y=a
    p.scale.setScalar(.62+random()*.75)
    for(let j=-2;j<=2;j++){
      const h=(3-Math.abs(j))*(1+random()*.85)
      leaf(p,0xfaffff,j*2.85,h*.55,0,3.8,h,3.5)
    }
  }
  batch(clouds);batch(mountains)
  for(const p of [clouds,mountains]) {
    const col=p.children[0].geometry.attributes.color
    for(let i=0;i<col.count;i++) {
      const k=p===clouds?.44:.82
      col.setXYZ(i,k*col.getX(i)+1-k,k*col.getY(i)+1-k,k*col.getZ(i)+1-k)
    }
  }
  scn.fog=new T.Fog(horizon,title?18:32,title?106:97)
  return {g,clouds}
}

export function dispose(art) {
  art?.scene.traverse(o=>{
    if(o.isInstancedMesh) o.dispose()
    if(o.isMesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
}

export function thumbnails(renderer) {
  const size=renderer.getSize(new T.Vector2())
  const ratio=renderer.getPixelRatio()
  renderer.setPixelRatio(1)
  renderer.setSize(384,208,false)
  const images=palettes.map(([blue,horizon,grass,,rock],i)=>{
    const scene=new T.Scene()
    scene.background=new T.Color(blue).lerp(new T.Color(horizon),.39)
    const g=group(scene)
    island(g,0,0,0,6.2,grass,rock)
    for(const j of [-1,1]) {
      if([2,5,6].includes(i)) leaf(g,grass,j*5,.68,0,1,1.5,1,true)
      else tree(g,j*4.9,0,.4,j===1?1.2:.83,[3,4,8].includes(i)?i:1)
      for(let k=0;k<3;k++) leaf(g,horizon,j*(10+k*2),2+j*2,-8,3+k,2.6-k*.32,3)
    }
    batch(g)
    addLandmark(scene,[],i,0,0,0,.87,-.23)
    const camera=new T.PerspectiveCamera(37,384/208,.1,100)
    camera.position.set(0,6.3,17)
    camera.lookAt(0,3.5,0)
    renderer.render(scene,camera)
    const url=renderer.domElement.toDataURL()
    dispose({scene})
    return url
  })
  renderer.setPixelRatio(ratio)
  renderer.setSize(size.x,size.y,false)
  return images
}
export function sceneBase(idx,title=false) {
  const scene=new T.Scene()
  const {g,clouds}=sky(scene,idx,title)
  const camera=new T.PerspectiveCamera(title?44:56,1,.08,220)
  const rotors=[]
  return {scene,camera,rotors,
    environment(t){
      g.position.copy(camera.position)
      clouds.rotation.y=Math.sin(.06*t)*.066
      for(const r of rotors) r.rotation.z=.55-t*.49
    }}
}

export function addLandmark(parent,rotors,idx,x,y,z,k=1,yaw=0) {
  const g=landmark(idx),r=g.userData.rotor
  if(r) r.removeFromParent()
  batch(g)
  if(r) {
    batch(r)
    g.add(r)
    rotors.push(r)
  }
  parent.add(g)
  g.scale.setScalar(k)
  g.position.set(x,y,z)
  g.rotation.y=yaw
  return g
}

function flags(parent,x,y,z,scale,side=1) {
  const g=group(parent,x,y,z)
  g.scale.set(scale,scale,scale)
  drum(g,0xfaf4e7,0,1.45,0,.044,.055,2.9)
  leaf(g,0xffb51b,0,2.92,0,.11)
  for(let i=0;i<8;i++) {
    box(g,0xff3046,side*(.09+i*.17),2.35+.08*Math.sin(i*.8),0,.19,.9-i*.098,.054)
  }
  box(g,0xffefc6,side*.29,2.41,.036,.11,.77,.02)
}

export function titleArt(index) {
  const {scene,camera,rotors,environment}=sceneBase(0,true)
  const g=group(scene), rnd=seeded(132)
  // The foreground is a grassy launch bluff, the distant road winds towards the mill.
  island(g,4,0,4,6.3)
  island(g,9.15,0,-18.8,6.4)
  addLandmark(scene,rotors,0,9.45,.01,-20.2,.74,-.38)
  for(const [x,y,z,r] of [[-21,-10,-19,4],[-37,-14,-35,7],[24,-5,-26,9],[.3,-8,-23,3],[22,-3,-9,6],[-11,-9,-12,4],[-2,-12,-42,5]]) {
    island(g,x,y,z,r)
    for(let i=0;i<4;i++) tree(g,x+(i-1.3)*r*.32,y,z-.5*Math.sin(i),r*(.093+rnd()*.075),i%2)
  }
  addLandmark(scene,rotors,1,1.3,3.05,-28,.44,.2)
  for(const [x,z,k,style] of [[5.4,-18,.85,1],[6,-19,.71,1],[4.75,-17,.52,0],[12,-16,.97,0],[13.3,-17,1.2,1],[8.9,-16,.5,0],[12.6,-20,1.21,1],[8.4,1.6,1.24,1],[7.5,1.7,.91,0]]) tree(g,x,0,z,k,style)
  const path=new T.CatmullRomCurve3([[3.75,0,1.51],[1.83,0,-3.4],[3,.15,-8],[7.6,.04,-12.8],[9,0,-16.9]].map(p=>new T.Vector3(...p)))
  for(let i=0;i<41;i++) {
    const {x,y,z}=path.getPoint(i/41),t=path.getTangent(i/41)
    const p=group(g,x,y,z)
    p.rotation.y=Math.atan2(-t.x,-t.z)
    box(p,i%2?0xf5ad55:0xffc36a,0,-.12,0,2.86,.27,.49)
    for(const s of [-1,1]) {
      box(p,0x935039,1.18*s,-.36,0,.28,.31,.6)
      if(i%5===1) {
        box(p,0xa95431,1.36*s,.24,0,.18,.77,.18)
        box(p,0xffebbd,1.36*s,.54,0,.19,.09,.19)
      }
      box(p,0xd98243,1.36*s,.29,0,.12,.1,.62)
    }
  }
  flags(g,6.49,.07,-1.97,.93)
  flags(g,5.35,.09,-12.8,.9,-1)
  flags(g,9.3,.09,-12.9,.9)
  for(let j=0;j<3;j++) {
    const x=[-2.1,1.05,6.55][j], z=[3.4,1.6,2.1][j]
    for(let i=0;i<6;i++) {
      const k=rnd()*.51+.34
      leaf(g,[0x42b536,0x68cc20,0x299f49][i%3],x+rnd()*1.42,.06,z+rnd(),k,.5+rnd()*.46,k)
    }
  }
  for(let i=0;i<235;i++) {
    const x=rnd()*12-2,z=rnd()*6-.1
    if(Math.hypot(x-3.6,z-1.8)<2.3||Math.hypot(x-4,z-4)>5.85) continue
    leaf(g,[0xb2e93c,0x68bf25,0x85d729][i%3],x,.011,z,.08+rnd()*.25,.027,.1+rnd()*.1,true)
    if(i%6===0) {
      for(let j=-1;j<=1;j++) drum(g,j===0?0x44aa24:0x77be1a,x+j*.08,.126,z,0,.068,.32+rnd()*.17,4).rotation.z=-j*.48
    }
  }
  for(const [x,z,k,c] of [[1.64,4.57,1.21],[1,3.6,.83,0xff9730],[4.49,4.31,1.08],[5.93,4.4,1.35,0xff6181],[6.15,3.9,.86],[2.1,5.38,.9],[3,5.7,.71,0xff9072],[.9,1.7,1.1],[.25,2,1.3,0xff5756],[5.9,2.5,1.2]]) flower(g,x,0,z,k,c)
  batch(g)
  const ball=marble(index,1.86)
  ball.position.set(3.63,1.86,1.82)
  scene.add(ball)
  shadow(scene,2.27,3.82,.056,1.78)
  shadow(scene,1.57,3.6,.063,2.12).material.uniforms.opacity.value=.85
  const stars=[[.97,3.36,1.5,.45],[5.22,4.28,1.85,.55],[5.17,3.22,2.91,.27]].map(a=>goldStar(scene,...a))
  return {scene,camera,update(t){
    const aspect=Math.max(1,Math.min(2.25,camera.aspect))
    const h=Math.max(1.63/aspect,.92)
    camera.position.set(3.63-2.02*aspect,.115*Math.sin(t*.6)+5,1.82+10.18*h)
    camera.lookAt(camera.position.x,2.29,1.82)
    environment(t)
    ball.rotation.set(.22+.035*Math.cos(t*.75),-.18,-.63+.035*Math.sin(.85*t))
    stars.forEach((a,j)=>{
      a.rotation.y=.1+.55*Math.sin(t*1.28+j*2)
      a.rotation.z=[.31,-.23,-.16][j]
      a.position.y=[3.36,4.28,3.22][j]+Math.sin(t*1.9+j*2)*.095
    })
  }}
}
