import * as THREE from 'three';
import {RULES as R} from './config.js';

// Endless misty pool (liminal "poolrooms" look): clear green water over a tiled
// floor, big flat tiled slabs with foam edges, giant tiled columns fading into a
// pale yellow-green haze and strings of coloured bulbs. Tiled walls rise straight
// out of the water at the pool edge (no deck or steps). Lighting is a hemisphere + one shadowless sun, so it stays cheap.
export const FOG_COLOR=new THREE.Color('#d7dcb5');
export const FOG_DENSITY=.085;

let seed=41;const random=()=>((seed=seed*16807%2147483647)/2147483647);
const canvases={};
function tileImage(kind='pale'){
  if(canvases[kind])return canvases[kind];
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const c=canvas.getContext('2d');
  const [grout,base,spread]=kind==='pale'?['#9db59c',[214,232,208],14]:['#8fa996',[196,214,200],12];
  c.fillStyle=grout;c.fillRect(0,0,512,512);
  for(let y=0;y<512;y+=32)for(let x=0;x<512;x+=32){const k=(random()-.5)*spread;c.fillStyle=`rgb(${base[0]+k},${base[1]+k},${base[2]+k})`;c.fillRect(x+2,y+2,29,29);c.fillStyle='#ffffff30';c.fillRect(x+2,y+2,29,1);}
  for(let i=0;i<18;i++){const x=random()*512,y=random()*512,r=20+random()*70,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(90,110,80,.10)');g.addColorStop(1,'rgba(90,110,80,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
  return canvases[kind]=canvas;
}
export function tiles(rx,ry,color='#ffffff',kind='pale'){
  const map=new THREE.CanvasTexture(tileImage(kind));map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;map.repeat.set(rx,ry);
  return new THREE.MeshStandardMaterial({map,color,roughness:.5,metalness:0});
}
// White foam ring for the edge of each slab where it meets the water.
export const FOAM_SCALE=1.22;
function foamMaterial(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const c=canvas.getContext('2d');
  const inner=256/FOAM_SCALE,edge=(256-inner)/2;
  c.fillStyle='#fff';c.fillRect(0,0,256,256);c.globalCompositeOperation='destination-out';
  // Ragged outer edge, then punch out the middle (the slab sits there).
  for(let i=0;i<256;i+=4){const j=random()*edge*.7;c.fillRect(i,0,4,j);c.fillRect(i,256-j,4,j);c.fillRect(0,i,j,4);c.fillRect(256-j,i,j,4);}
  c.fillRect(edge-1,edge-1,inner+2,inner+2);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,transparent:true,opacity:.85,depthWrite:false,color:'#e9fbf2'});
}
const fogChunk=`vec3 toCam=cameraPosition-surface;float fogFactor=1.-exp(-fogDensity*fogDensity*dot(toCam,toCam));`;
function waterMaterial(){
  return new THREE.ShaderMaterial({
    uniforms:{time:{value:0},fogColor:{value:FOG_COLOR},fogDensity:{value:FOG_DENSITY}},
    vertexShader:`uniform float time;varying vec3 surface;void main(){vec3 p=position;p.z+=sin(p.x*1.6+time*.9)*.006+cos(p.y*2.1-time*.7)*.005;vec4 world=modelMatrix*vec4(p,1.);surface=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float time;uniform vec3 fogColor;uniform float fogDensity;varying vec3 surface;
      void main(){
        vec2 uv=surface.xz;
        // Pool floor tiles seen through shallow clear water, wobbling with refraction.
        vec2 r=uv+vec2(sin(uv.y*1.7+time*.9),cos(uv.x*1.5+time*.8))*.035;
        vec2 t=fract(r*2.);float grout=max(1.-smoothstep(.0,.05,t.x)*smoothstep(1.,.95,t.x),1.-smoothstep(.0,.05,t.y)*smoothstep(1.,.95,t.y));
        vec3 color=mix(vec3(.02,.42,.12),vec3(.006,.2,.06),grout);
        color=mix(color,vec3(.015,.36,.16),.3+.2*sin(uv.x*.21+uv.y*.17));
        // Sparse white squiggles on the surface.
        float n=sin(uv.x*.9+sin(uv.y*.55+time*.35)*2.2+time*.3)*sin(uv.y*.8+sin(uv.x*.6-time*.28)*2.1);
        float streak=1.-smoothstep(0.,.018,abs(n-.72));
        color=mix(color,vec3(.7,.92,.85),streak*.6);
        ${fogChunk}
        gl_FragColor=vec4(mix(color,fogColor,fogFactor),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
function mistMaterial(offset,strength){
  return new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:`varying vec3 surface;void main(){vec4 world=modelMatrix*vec4(position,1.);surface=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float time;varying vec3 surface;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=surface.xz*.3+vec2(${offset.toFixed(1)});float m=n(p+vec2(time*.04,time*.015))*.65+n(p*2.3-vec2(time*.03,0.))*.35;
        float near=smoothstep(.5,4.,length(cameraPosition-surface));
        gl_FragColor=vec4(vec3(.87,.88,.78),smoothstep(.3,.85,m)*${strength.toFixed(2)}*near);}`
  });
}
export function buildRoom(scene){
  const w=R.width/100,d=R.height/100,h=14,rim=10;
  scene.background=FOG_COLOR.clone();scene.fog=new THREE.FogExp2(FOG_COLOR,FOG_DENSITY);
  scene.add(new THREE.HemisphereLight('#fffbe6','#8fae95',1.8));
  const sun=new THREE.DirectionalLight('#fff7dc',1.1);sun.position.set(w*.3,20,d*.2);sun.target.position.set(w/2,0,d/2);scene.add(sun,sun.target);
  const box=(x,y,z,sx,sy,sz,material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);mesh.position.set(x,y,z);scene.add(mesh);return mesh;};
  // Water runs a little past the playable edge, straight up to the walls.
  const water=new THREE.Mesh(new THREE.PlaneGeometry(w+2,d+2,120,90),waterMaterial());water.rotation.x=-Math.PI/2;water.position.set(w/2,-.08,d/2);scene.add(water);
  for(const z of [-1.15,d+1.15])box(w/2,h/2-.5,z,w+2.6,h+1,.3,tiles((w+2.6)/2,(h+1)/2,'#ffffff','deck'));
  for(const x of [-1.15,w+1.15])box(x,h/2-.5,d/2,.3,h+1,d+2.6,tiles((d+2.6)/2,(h+1)/2,'#ffffff','deck'));
  // Faint ceiling far above, mostly swallowed by the haze.
  const ceiling=new THREE.Mesh(new THREE.PlaneGeometry(w+rim*2,d+rim*2),new THREE.MeshBasicMaterial({color:'#e7e8d6'}));ceiling.rotation.x=Math.PI/2;ceiling.position.set(w/2,h,d/2);scene.add(ceiling);
  // Giant tiled columns half-sunk into the walls; they stop short of the playable area.
  const column=new THREE.CylinderGeometry(1.2,1.2,h,28,1,true),columnMat=tiles(5,h/2.5,'#f3f6ee');
  for(const [x,z] of [[w*.3,-1.6],[w*.75,-1.6],[-1.6,d*.45],[w+1.6,d*.3],[w+1.6,d*.8],[w*.55,d+1.6],[w*.12,d+1.6]]){
    const mesh=new THREE.Mesh(column,columnMat);mesh.position.set(x,h/2,z);scene.add(mesh);
  }
  // Strings of coloured bulbs sagging across the pool.
  const bulbs=[],wire=new THREE.LineBasicMaterial({color:'#6b6f66'});
  for(const [z0,z1,y] of [[-1,d*.45,6.4],[d*.3,d+1,6.8],[d*.6,-1,7.2],[d+1,d*.7,6.2]]){
    const points=[];for(let i=0;i<=60;i++){const u=i/60,x=-1+(w+2)*u;points.push(new THREE.Vector3(x,y-Math.sin(u*Math.PI)*1.6,z0+(z1-z0)*u));}
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),wire));
    for(let i=1;i<60;i++)bulbs.push(points[i]);
  }
  const palette=['#ff5a4e','#ffd34d','#58e06e','#55b8ff','#ff8be0','#ffffff'].map(c=>new THREE.Color(c));
  const lights=new THREE.InstancedMesh(new THREE.SphereGeometry(.06,8,6),new THREE.MeshBasicMaterial({fog:false}),bulbs.length);
  const m=new THREE.Matrix4();bulbs.forEach((p,i)=>{m.makeTranslation(p.x,p.y-.08,p.z);lights.setMatrixAt(i,m);lights.setColorAt(i,palette[i%palette.length]);});scene.add(lights);
  const mists=[[.03,0,.22]].map(([y,offset,strength])=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w+rim*2,d+rim*2),mistMaterial(offset,strength));mesh.rotation.x=-Math.PI/2;mesh.position.set(w/2,y,d/2);mesh.renderOrder=2;scene.add(mesh);return mesh;});
  return {water,boardMaterial:tiles(R.board/100*.6,R.board/100*.6,'#e6f4dd'),foamMaterial:foamMaterial(),
    update(time){water.material.uniforms.time.value=time;for(const mist of mists)mist.material.uniforms.time.value=time;return false;}};
}
