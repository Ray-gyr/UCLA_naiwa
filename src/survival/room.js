import * as THREE from 'three';
import {RULES as R} from './config.js';

// BV1GA1QzwELm: pale square ceramics, cyan/lavender water, tall white
// columns, diffuse daylight and small swimming-pool pennants.
function ceramicMap(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');c.fillStyle='#adb2aa';c.fillRect(0,0,512,512);
  let seed=41;const random=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let y=0;y<512;y+=64)for(let x=0;x<512;x+=64){
    const v=Math.floor(218+random()*12);c.fillStyle=`rgb(${v+3},${v+3},${v-5})`;c.fillRect(x+2,y+2,60,60);
    c.fillStyle='#ffffff90';c.fillRect(x+3,y+3,58,1);c.fillRect(x+3,y+3,1,58);
    c.fillStyle='#66756c50';c.fillRect(x+61,y+3,1,59);c.fillRect(x+3,y+61,59,1);
    for(let i=0;i<30;i++){c.fillStyle='#7d888710';c.fillRect(x+4+random()*55,y+4+random()*55,2,1);}
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;return map;
}
function tiles(rx,ry){const map=ceramicMap();map.repeat.set(rx,ry);return new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.006,roughness:.32,metalness:0});}
function waterMaterial(){
  return new THREE.ShaderMaterial({uniforms:{time:{value:0}},transparent:false,
    vertexShader:`uniform float time;varying vec3 surface;void main(){vec3 p=position;p.z+=sin(p.x*3.1+time*.8)*.005+cos(p.y*4.7-time*.65)*.004;vec4 world=modelMatrix*vec4(p,1.);surface=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`uniform float time;varying vec3 surface;
      vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      float ripples(vec2 uv){vec2 base=floor(uv),f=fract(uv);float a=8.,b=8.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j)),h=hash(base+o);vec2 v=o+.5+.35*sin(time*.4+6.283*h)-f;float d=dot(v,v);if(d<a){b=a;a=d;}else if(d<b)b=d;}return 1.-smoothstep(.015,.085,b-a);}
      void main(){vec2 uv=surface.xz;float wave=sin(uv.x*.65+time*.24)+sin(uv.y*.9-time*.19);vec3 base=mix(vec3(.045,.43,.42),vec3(.22,.32,.67),.5+.24*wave);vec2 flow=uv*2.0;flow+=vec2(sin(uv.y*3.8+time*.65)+sin(uv.x*2.3-time*.3),cos(uv.x*3.1-time*.55)+sin(uv.y*2.5+time*.4))*.24;float lines=ripples(flow);vec3 color=mix(base,vec3(.79,.96,1.),lines*.5);float sheen=pow(.5+.5*sin(uv.x*1.5+uv.y*.4+time*.5),18.)*.07;color+=sheen;float mist=smoothstep(9.,24.,distance(cameraPosition,surface));color=mix(color,vec3(.88,.93,.92),mist*.60);gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  });
}
export function buildRoom(scene){
  const w=R.width/100,d=R.height/100,h=7;
  scene.background=new THREE.Color('#e5eeeb');scene.fog=new THREE.Fog('#e5eeeb',8,25);
  scene.add(new THREE.HemisphereLight('#f7fcff','#a9c8bc',2.6));
  const sunlight=new THREE.DirectionalLight('#fffaf1',2.5);sunlight.position.set(w*.35,9,d*.55);sunlight.castShadow=true;sunlight.shadow.mapSize.set(1024,1024);Object.assign(sunlight.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.5,far:25});sunlight.target.position.set(w/2,0,d/2);sunlight.shadow.bias=-.0005;scene.add(sunlight,sunlight.target);
  const box=(x,y,z,sx,sy,sz,material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;};
  const plaster=new THREE.MeshStandardMaterial({color:'#f3f3e9',roughness:.6});
  // The coping is outside the playable boundary; collision still stops at the pool wall.
  for(const z of [-.27,d+.27]){box(w/2,h/2,z,w+1,h,.36,tiles(w/2,h/2));box(w/2,.04,z,w+.5,.20,.52,tiles(w/2,.26));}
  for(const x of [-.27,w+.27]){box(x,h/2,d/2,.36,h,d,tiles(d/2,h/2));box(x,.04,d/2,.52,.20,d,tiles(.26,d/2));}
  box(w/2,h+.05,d/2,w+1,.12,d+1,plaster);
  // Tall structural columns, matching the video's large empty indoor volume.
  for(let x=1.4;x<w;x+=4.1)for(const z of [-.02,d+.02])box(x,h/2,z,.58,h,.44,plaster);
  for(let z=2;z<d;z+=4.5)for(const x of [-.02,w+.02])box(x,h/2,z,.44,h,.58,plaster);
  const sky=new THREE.MeshBasicMaterial({color:'#fffefa'});
  for(let x=3;x<w;x+=5)box(x,h-.03,d/2,2.4,.025,d-3,sky);
  const floor=tiles(w/2,d/2);floor.color.set('#80bfbd');box(w/2,-.48,d/2,w,.12,d,floor);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(w,d,100,80),waterMaterial());water.rotation.x=-Math.PI/2;water.position.set(w/2,-.08,d/2);scene.add(water);
  // Sparse pool bunting hangs high above the water, with no new obstacles.
  for(const z of [2.2,d-2.2]){
    const points=[];for(let x=.5;x<w;x+=.3)points.push(new THREE.Vector3(x,4.5-Math.sin(x/w*Math.PI)*.45,z));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#afb8b0'})));
    const colors=['#b5d7df','#e9dcb3','#d6c0b8','#c6d8bd'];
    for(let x=.6,i=0;x<w-.5;x+=.42,i++){const y=4.5-Math.sin(x/w*Math.PI)*.45;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute([x,y,z,x+.24,y,z,x+.12,y-.28,z],3));geometry.computeVertexNormals();scene.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:colors[i%4],side:THREE.DoubleSide,roughness:.8})));}
  }
  // Stainless pool ladder rails are outside the collision wall.
  const steel=new THREE.MeshStandardMaterial({color:'#b8c8c8',metalness:.8,roughness:.22});
  for(const x of [w*.72,w*.72+.36]){const rail=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.75,12),steel);rail.position.set(x,.35,d-.04);scene.add(rail);}
  for(const y of [.04,.23,.42])box(w*.72+.18,y,d-.04,.36,.025,.035,steel);
  return {water,boardMaterial:tiles(1.5,1.5),update(time){water.material.uniforms.time.value=time;}};
}
