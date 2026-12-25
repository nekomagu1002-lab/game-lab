import * as T from 'three'
import {skins} from './progress.js'

export const PI=Math.PI
export function seeded(seed) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function group(parent,x=0,y=0,z=0) {
  const g=new T.Group()
  g.position.set(x,y,z)
  parent?.add(g)
  return g
}
const cube=new T.BoxGeometry(), gem=new T.DodecahedronGeometry(), crystal=new T.IcosahedronGeometry()
const swatches=new Map()
export function shape(g,geo,color,x,y,z,w=1,h=1,d=1) {
  if(!swatches.has(color)) swatches.set(color,new T.MeshLambertMaterial({color,flatShading:true}))
  const mesh=new T.Mesh(geo,swatches.get(color))
  mesh.position.set(x,y,z)
  mesh.scale.set(w,h,d)
  g.add(mesh)
  return mesh
}
export const box=(g,c,x,y,z,w,h,d)=>shape(g,cube,c,x,y,z,w,h,d)
export const leaf=(g,c,x,y,z,w,h=w,d=w,coarse=false)=>shape(g,coarse?crystal:gem,c,x,y,z,w,h,d)
export function drum(g,c,x,y,z,top,bottom,h,n=9) {
  return shape(g,new T.CylinderGeometry(top,bottom,h,n,1,false,-PI/n),c,x,y,z)
}

// Bake flat surfaces with directional skylight into one draw per visible chunk.
const sun=new T.Vector3(-.44,.83,.33).normalize()
export function batch(g,offset=0) {
  const out=new T.BufferGeometry()
  const positions=[],colors=[]
  g.updateWorldMatrix(true,true)
  const inverse=g.matrixWorld.clone().invert()
  const m=new T.Matrix4(),a=new T.Vector3(),b=a.clone(),c=a.clone(),normal=a.clone()
  g.traverse(o=>{
    if(!o.isMesh) return
    m.multiplyMatrices(inverse,o.matrixWorld)
    const geom=o.geometry,pos=geom.attributes.position,idx=geom.index
    const color=o.material.color
    for(let i=0,n=idx?.count??pos.count;i<n;i+=3) {
      a.fromBufferAttribute(pos,idx?idx.getX(i):i).applyMatrix4(m)
      b.fromBufferAttribute(pos,idx?idx.getX(i+1):i+1).applyMatrix4(m)
      c.fromBufferAttribute(pos,idx?idx.getX(i+2):i+2).applyMatrix4(m)
      positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
      T.Triangle.getNormal(a,b,c,normal)
      const direct=Math.max(0,normal.dot(sun)),sky=(normal.y+1)*.5
      const r=color.r*(.28+.19*sky+direct*.72)
      const green=color.g*(.31+.23*sky+direct*.59)
      const blue=color.b*(.47+.17*sky+direct*.37)
      colors.push(r,green,blue,r,green,blue,r,green,blue)
    }
  })
  out.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  out.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.clear()
  const mesh=new T.Mesh(out,new T.MeshBasicMaterial({vertexColors:true,polygonOffset:!!offset,polygonOffsetFactor:offset,polygonOffsetUnits:offset}))
  g.add(mesh)
  return g
}

export function marble(index,r) {
  const skin=skins[index]
  const mesh=new T.Mesh(new T.SphereGeometry(r,80,56), new T.ShaderMaterial({
    uniforms:{base:{value:new T.Color(skin.base)},trim:{value:new T.Color(skin.accent)},stripe:{value:new T.Color(skin.stripe)}},
    vertexShader:`
      varying vec3 localN, viewN, eye;
      void main(){
        localN=normal;
        viewN=normalMatrix*normal;
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform vec3 base,trim,stripe;
      varying vec3 localN, viewN, eye;
      void main(){
        vec3 n=normalize(viewN), v=normalize(eye), p=normalize(localN);
        vec3 light=normalize(vec3(-.47,.8,.52));
        float band=abs(p.y);
        float aa=fwidth(band)*.60;
        vec3 paint=mix(stripe,base,smoothstep(.136-aa,.136+aa,band));
        paint=mix(paint,trim,1.-smoothstep(.027-aa,.027+aa,abs(band-.205)));
        float lam=max(0.,dot(n,light));
        float ambient=.24+.2*n.y;
        vec3 col=paint*(ambient+lam*.76)+paint*vec3(.01,.07,.17);
        float rim=1.-max(0.,dot(n,v));
        vec3 ref=reflect(-v,n);
        float shine=pow(max(0.,dot(ref,light)),64.);
        col+=vec3(.02,.22,.31)*max(ref.y,0.)*max(n.y,0.);
        col+=vec3(.06,.12,.14)*smoothstep(.36,.62,ref.y)*.55;
        col+=vec3(.32,.77,1.)*pow(rim,2.4);
        col+=vec3(.2,.31,.08)*smoothstep(.65,1.,-ref.y)*.32;
        col+=vec3(1.)*(shine*2.+pow(shine,.11)*.24);
        col+=vec3(.8,1.,1.)*pow(max(0.,dot(ref,normalize(vec3(.9,.2,-.17)))),60.)*.72;
        col*=smoothstep(-1.28,-.59,n.y)*.4+.6;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  mesh.rotation.set(.25,0,-.65)
  return mesh
}

export function shadow(parent,r,x=0,y=.022,z=0) {
  const mesh=new T.Mesh(new T.PlaneGeometry(2*r,2*r), new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{opacity:{value:.46}},
    vertexShader:`varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float opacity;void main(){
      float d=length(v-.5)*2.;
      gl_FragColor=vec4(.043,.073,.14,opacity*(1.-smoothstep(.0,1.,d)));
    }`
  }))
  mesh.rotation.x=-PI/2
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
}
export function goldStar(parent,x,y,z,r=.74) {
  const g=group(parent,x,y,z), path=new T.Shape()
  for(let i=0;i<10;i++){
    const a=PI*i/5, l=i%2?.49:.92
    path[i?'lineTo':'moveTo'](Math.sin(a)*l, Math.cos(a)*l)
  }
  path.closePath()
  const geom=new T.ExtrudeGeometry(path,{depth:.18,bevelSize:.085,bevelThickness:.085,bevelSegments:2})
  shape(g,geom,0xffaa08,0,0,-.09)
  const inner=new T.ShapeGeometry(path)
  shape(g,inner,0xffef34,0,0,.179,.96,.96,1)
  shape(g,inner,0xffef34,0,0,-.179,.96,.96,1).rotation.y=PI
  g.scale.setScalar(r)
  batch(g)
  const colors=g.children[0].geometry.attributes.color
  for(let i=0;i<colors.count;i++) colors.setXYZ(i,colors.getX(i)*1.75,colors.getY(i)*1.58,colors.getZ(i)*1.2)
  return g
}

export function tree(parent,x,y,z,k=1,style=0) {
  const g=group(parent,x,y,z)
  g.scale.setScalar(k)
  drum(g,0x8f5436,0,1,0,.19,.28,2.1,7)
  if(style===1||style===3) {
    for(let i=0;i<3;i++) {
      const r=1.37-i*.24
      drum(g,[0x148865,0x14b168,0x50d259][i],0,1.85+i*.94,0,.05,r,2.27,8)
      if(style===3) drum(g,0xe7ffff,0,2.28+i*.94,0,.05,r*.78,1.72,8)
    }
  } else {
    const colors=style===4?[0xf65391,0xff97c0,0xffafcb]:style===8?[0xeb5c32,0xff9024,0xffd037]:[0x2fb743,0x6dd527,0x9fe629]
    leaf(g,colors[0],0,2.45,0,1.42,1.43,1.33).rotation.y=x
    leaf(g,colors[1],-.45,3.27,.2,1.13,1.34,1.05)
    leaf(g,colors[2],.76,2.86,.32,.96,1,.93)
    leaf(g,0x628824,0,.01,0,1,.025,.9,true)
  }
}
export function flower(parent,x,y,z,k=1,c=0xfffdf1) {
  const g=group(parent,x,y,z)
  g.scale.setScalar(k)
  box(g,0x38952c,0,.22,0,.047,.44,.05)
  leaf(g,0x68ba1e,.08,.17,0,.18,.07,.075,true).rotation.z=.6
  const head=group(g,0,.44,0)
  head.rotation.set(-.43,.46*Math.sin(7*x),x)
  for(let i=0;i<5;i++) {
    const a=i*2*PI/5
    leaf(head,c,Math.sin(a)*.135,Math.cos(a)*.135,0,.102,.132,.069,true).rotation.z=-a
  }
  leaf(head,0xffab00,0,0,.06,.104,.104,.07)
}

export function island(g,x,y,z,r,c=0x8dd83a,dirt=0xb45b38) {
  const p=group(g,x,y,z)
  p.scale.setScalar(r)
  drum(p,dirt,0,-.49,0,1,.65,.77,11)
  drum(p,0x754151,0,-1,0,.66,.32,.29,11)
  drum(p,c,0,-.073,0,1.01,1.02,.145,11)
  for(let i=0;i<11;i++) {
    const a=i*PI*2/11, h=.22+.22*Math.sin(i*6.8)**2
    leaf(p,i%2?dirt:0x93503d,Math.sin(a)*.76,-.54,Math.cos(a)*.76,.26,h+.15,.27,true)
    leaf(p,c,Math.sin(a)*.9,-.12,Math.cos(a)*.9,.14,h*.58,.15,true)
  }
  return p
}
