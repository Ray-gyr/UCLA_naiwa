import * as THREE from 'three';
import {RULES as R} from './config.js';

function texture(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d');let seed=31;const random=()=>((seed=seed*16807%2147483647)/2147483647);
  c.fillStyle=kind==='wood'?'#725034':kind==='wall'?'#aca16c':'#aaa88d';c.fillRect(0,0,512,512);
  for(let i=0;i<18000;i++){const shade=random()>.5?'255,244,191':'23,20,10';c.fillStyle=`rgba(${shade},${random()*.10})`;c.fillRect(random()*512,random()*512,kind==='wood'?random()*70:2,1+random()*2);}
  if(kind==='wood'){
    for(let y=0;y<512;y+=100){c.fillStyle='#30281c';c.fillRect(0,y,512,5);c.fillStyle='#ab8959';c.fillRect(0,y+5,512,2);
      for(let x=25;x<512;x+=460){c.fillStyle='#24251e';c.beginPath();c.arc(x,y+18,4,0,7);c.fill();}}
    for(let i=0;i<28;i++){const y=random()*512;c.strokeStyle='#382a1b50';c.beginPath();c.moveTo(0,y);c.bezierCurveTo(160,y-12,300,y+14,512,y);c.stroke();}
  }else if(kind==='wall'){
    c.strokeStyle='#736c4040';c.lineWidth=2;
    for(let x=0;x<512;x+=32)for(let y=0;y<512;y+=64){c.beginPath();c.moveTo(x,y);c.lineTo(x+12,y+28);c.lineTo(x,y+56);c.lineTo(x-12,y+28);c.closePath();c.stroke();}
    const stain=c.createLinearGradient(0,350,0,512);stain.addColorStop(0,'#332e1000');stain.addColorStop(1,'#302f1566');c.fillStyle=stain;c.fillRect(0,0,512,512);
  }else{c.strokeStyle='#504e3b';c.lineWidth=5;c.strokeRect(0,0,512,512);}
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;return map;
}
export function buildRoom(scene){
  const w=R.width/100,d=R.height/100,h=3.1;
  scene.background=new THREE.Color('#484634');scene.fog=new THREE.Fog('#55513a',9,25);
  scene.add(new THREE.HemisphereLight('#d3d1a0','#252a20',1.0));
  const wallpaper=texture('wall');wallpaper.repeat.set(9,1);
  const wallMaterial=new THREE.MeshStandardMaterial({map:wallpaper,roughness:.97});
  const trimMaterial=new THREE.MeshStandardMaterial({color:'#4c4931',roughness:.9});
  const box=(x,y,z,sx,sy,sz,material)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh);return mesh;};
  for(const z of [-.13,d+.13]){box(w/2,h/2-.08,z,w+.5,h,.26,wallMaterial);box(w/2,.11,z,w,.24,.32,trimMaterial);}
  for(const x of [-.13,w+.13]){box(x,h/2-.08,d/2,.26,h,d,wallMaterial);box(x,.11,d/2,.32,.24,d,trimMaterial);}
  const ceilingMap=texture('ceiling');ceilingMap.repeat.set(w,d);
  box(w/2,h,d/2,w+.5,.12,d+.5,new THREE.MeshStandardMaterial({map:ceilingMap,roughness:1,side:THREE.DoubleSide}));
  const water=new THREE.Mesh(new THREE.PlaneGeometry(w,d,64,48),new THREE.MeshStandardMaterial({color:'#383c29',roughness:.24,metalness:.35}));water.rotation.x=-Math.PI/2;water.position.set(w/2,-.08,d/2);water.receiveShadow=true;scene.add(water);
  const fixtures=[];
  for(let x=2;x<w;x+=3.5)for(let z=2;z<d;z+=4){
    box(x,h-.10,z,1.35,.10,.34,trimMaterial);
    const mat=new THREE.MeshStandardMaterial({color:'#fffbd0',emissive:'#fff7b3',emissiveIntensity:2.4});
    const lamp=box(x,h-.16,z,1.18,.025,.22,mat);fixtures.push(lamp);
    const glow=new THREE.PointLight('#eee7ad',8,6,2);glow.position.set(x,h-.35,z);scene.add(glow);
    // A broken reflection under each ceiling fixture adds depth to the flooded floor.
    const reflection=new THREE.Mesh(new THREE.PlaneGeometry(.16,1.7),new THREE.MeshBasicMaterial({color:'#e1d590',transparent:true,opacity:.10,depthWrite:false}));reflection.rotation.x=-Math.PI/2;reflection.position.set(x,-.075,z);scene.add(reflection);
  }
  // Repeated wall pilasters, damp skirting and utility conduits frame the room.
  for(let x=1;x<w;x+=3){for(const z of [.08,d-.08])box(x,1.4,z,.22,2.9,.16,wallMaterial);}
  for(let z=1;z<d;z+=3){for(const x of [.08,w-.08])box(x,1.4,z,.16,2.9,.22,wallMaterial);}
  const wood=texture('wood');
  return {water,fixtures,boardMaterial:new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.025,roughness:.88,color:'#ffffff'})};
}
