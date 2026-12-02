import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MODELS} from './models.js';
import {buildRoom} from './room.js';
import {RULES as R} from './config.js';
import {cameraMovement,projectilePosition,launchProjectile} from './motion.js';

const loader=new GLTFLoader(),assets=new Map(),resolved=new Map();
export function loadModel(id){
  if(!MODELS[id])return Promise.reject(Error(`未知模型 ${id}`));
  if(!assets.has(id))assets.set(id,loader.loadAsync(MODELS[id].url).then(value=>{resolved.set(id,value);return value;}).catch(error=>{assets.delete(id);throw error;}));
  return assets.get(id);
}
export function modelInstance(gltf,height){
  const root=new THREE.Group(),model=gltf.scene.clone(true);
  // Tripo GLBs face +X. Game movement and the viewer use +Z as forward.
  model.rotation.y-=Math.PI/2;
  model.updateMatrixWorld(true);
  let box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
  model.scale.multiplyScalar(height/Math.max(size.y,.001));model.updateMatrixWorld(true);
  box=new THREE.Box3().setFromObject(model);const center=box.getCenter(new THREE.Vector3());
  model.position.x-=center.x;model.position.y-=box.min.y;model.position.z-=center.z;
  model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
  root.add(model);
  return root;
}
export class Renderer3D{
  constructor(canvas){
    this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#9abac2');
    this.scene.fog=new THREE.Fog('#9abac2',12,30);
    this.camera=new THREE.PerspectiveCamera(48,1,.05,60);
    this.camera.fov=78;this.camera.rotation.order='YXZ';this.camera.updateProjectionMatrix();this.scene.add(this.camera);
    this.yaw=0;this.pitch=-.10;this.held=null;this.heldKind=null;this.hunter=null;
    this.room=buildRoom(this.scene);this.renderer.toneMappingExposure=1.05;
    this.boardGeometry=new THREE.BoxGeometry(1,.12,1);
    const boardUV=this.boardGeometry.attributes.uv;for(const face of [0,1,4,5])for(let v=face*4;v<face*4+4;v++)boardUV.setY(v,boardUV.getY(v)*.12);
    this.boardEdges=new THREE.EdgesGeometry(this.boardGeometry);
    this.edgeMaterial=new THREE.LineBasicMaterial({color:'#a0aaa3',transparent:true,opacity:.3});
    this.boardMaterial=this.room.boardMaterial;
    this.arcOffset=.22;
    this.arc=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:'#e6e2a7',dashSize:.07,gapSize:.045,transparent:true,opacity:.85}));this.arc.frustumCulled=false;this.scene.add(this.arc);
    this.landing=new THREE.Mesh(new THREE.RingGeometry(.09,.12,32),new THREE.MeshBasicMaterial({color:'#e6e2a7',side:THREE.DoubleSide,depthWrite:false}));this.landing.rotation.x=-Math.PI/2;this.scene.add(this.landing);
    this.boards=new Map();this.entities=new Map();this.noises=new Map();this.ray=new THREE.Raycaster();
    this.waterPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);this.pointer=new THREE.Vector2();
  }
  async prepare(id){await Promise.all([...new Set([id,'frog','sigma','egg','poop',...(id==='mouse'?['pink']:[])])].map(loadModel));}
  make(id,height=MODELS[id].height){const root=modelInstance(resolved.get(id),height);this.scene.add(root);return root;}
  start(g){
    for(const map of [this.boards,this.entities,this.noises]){for(const object of map.values())this.scene.remove(object);map.clear();}
    if(this.player)this.scene.remove(this.player);if(this.enemy)this.scene.remove(this.enemy);
    if(this.hunter){this.scene.remove(this.hunter);this.hunter=null;}
    if(this.held){this.camera.remove(this.held);this.held=null;this.heldKind=null;}
    this.playerId=g.character;this.player=this.make(g.character);this.enemy=this.make('sigma');
    this.player.visible=false;this.yaw=0;this.pitch=-.10;this.arcOffset=.22;
    this.camera.position.set(g.player.x/100,.55,g.player.y/100);this.camera.rotation.set(this.pitch,-this.yaw,0,'YXZ');
  }
  resize(){const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;this.renderer.setSize(rect.width,rect.height,false);this.camera.aspect=rect.width/rect.height;this.camera.updateProjectionMatrix();}
  look(dx,dy){this.yaw+=dx*.0024;this.pitch=Math.max(-1.25,Math.min(1.25,this.pitch-dy*.0024));this.camera.rotation.set(this.pitch,-this.yaw,0,'YXZ');}
  movement(strafe,forward){return cameraMovement(this.yaw,strafe,forward);}
  facing(){return {x:Math.sin(this.yaw),y:-Math.cos(this.yaw)};}
  skillAim(player){const d=this.facing();return {x:player.x+d.x*300,y:player.y+d.y*300};}
  adjustArc(delta){this.arcOffset=THREE.MathUtils.clamp(this.arcOffset-Math.sign(delta)*.07,-.45,1.05);}
  throwAim(){this.camera.updateMatrixWorld(true);const elevation=THREE.MathUtils.clamp(this.pitch+this.arcOffset,-1.2,1.3),d=new THREE.Vector3(Math.sin(this.yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(this.yaw)*Math.cos(elevation)),origin=this.camera.localToWorld(new THREE.Vector3(.16,-.15,-.32));return {direction:{x:d.x,y:d.y,z:d.z},origin:{x:origin.x*100,y:origin.z*100,height:origin.y*100}};}
  hold(kind){if(this.heldKind===kind)return;if(this.held)this.camera.remove(this.held);this.heldKind=kind;this.held=kind?modelInstance(resolved.get(kind),.13):null;if(this.held){this.held.position.set(.18,-.19,-.38);this.held.traverse(n=>{if(n.isMesh){n.castShadow=false;n.receiveShadow=false;}});this.camera.add(this.held);}}
  draw(g){
    const player=g.player,enemy=g.enemy,time=g.time;
    const live=new Set();
    for(const board of g.boards){if(!board.active)continue;live.add(board.id);let mesh=this.boards.get(board.id);
      if(!mesh){mesh=new THREE.Mesh(this.boardGeometry,this.boardMaterial.clone());mesh.receiveShadow=true;mesh.add(new THREE.LineSegments(this.boardEdges,this.edgeMaterial));this.boards.set(board.id,mesh);this.scene.add(mesh);}
      mesh.position.set(board.x/100,.015+Math.sin(time*1.4+board.id)*.008,board.y/100);mesh.rotation.y=-board.angle;
      const age=board.steppedAt===null?0:time-board.steppedAt,warn=age>=R.collapse-R.warning;
      const flash=warn&&Math.sin(time*16)>0;mesh.material.color.set(flash?'#ffd889':'#ffffff');mesh.material.emissive.set(flash?'#a45c16':'#000000');mesh.material.emissiveIntensity=flash?.6:0;mesh.material.transparent=false;
    }
    for(const [id,mesh] of this.boards)if(!live.has(id)){this.scene.remove(mesh);mesh.material.dispose();this.boards.delete(id);}
    if(this.playerId!==g.character){this.scene.remove(this.player);this.playerId=g.character;this.player=this.make(g.character);this.player.visible=false;}
    const jump=g.jumpHeight/100;
    this.player.position.set(player.x/100,(g.boardAt(player)?.active ? .075 : -.055)+jump,player.y/100);
    this.player.rotation.set(0,Math.atan2(g.lastDirection.x,g.lastDirection.y),g.roll?(time-g.roll.start)/g.roll.duration*Math.PI*4:0);
    this.enemy.position.set(enemy.x/100,g.time<enemy.stunUntil?.24:-.04,enemy.y/100);
    this.enemy.rotation.set(0,Math.PI/2-enemy.angle,g.time<enemy.stunUntil?Math.PI/2:0);
    if(g.pinkHunter){if(!this.hunter)this.hunter=this.make('pink');const h=g.pinkHunter,stride=(time-h.born)*19;this.hunter.position.set(h.x/100,.02+Math.abs(Math.sin(stride))*.055,h.y/100);this.hunter.rotation.set(.12,Math.PI/2-h.angle,Math.sin(stride)*.06);}else if(this.hunter){this.scene.remove(this.hunter);this.hunter=null;}
    const visible=new Set();
    const place=(item,kind,x,y,z,height)=>{visible.add(item);let object=this.entities.get(item);if(!object){object=this.make(kind,height);this.entities.set(item,object);}object.position.set(x,y,z);};
    for(const item of g.items)place(item,item.kind,item.x/100,.09+Math.sin(time*3+item.x)*.025,item.y/100,MODELS[item.kind].height);
    for(const trap of g.traps)place(trap,'poop',trap.x/100,.015,trap.y/100,.20);
    for(const shot of g.projectiles){const p=projectilePosition(shot,time);place(shot,shot.kind,p.x/100,p.height/100,p.y/100,.22);}
    for(const [key,object] of this.entities)if(!visible.has(key)){this.scene.remove(object);this.entities.delete(key);}
    const heard=new Set();
    for(const noise of g.noises){heard.add(noise);let ring=this.noises.get(noise);if(!ring){ring=new THREE.Mesh(new THREE.RingGeometry(.97,1,48),new THREE.MeshBasicMaterial({color:noise.kind==='egg'?'#ffe18c':'#c4e3e6',transparent:true,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;
        if(noise.kind==='water'){const drops=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(36),3)),new THREE.PointsMaterial({color:'#c7c7a1',size:.025,transparent:true,opacity:.9}));ring.add(drops);}
        this.scene.add(ring);this.noises.set(noise,ring);}const age=time-noise.born;ring.position.set(noise.x/100,-.04,noise.y/100);ring.scale.setScalar(.12+age*(noise.kind==='egg'?.95:.55));ring.material.opacity=Math.max(0,.65-age*.4);
      const drops=ring.children[0];if(drops){drops.visible=age<.65;const positions=drops.geometry.attributes.position,scale=ring.scale.x;for(let i=0;i<12;i++){const a=i*Math.PI/6,r=age*(.25+(i%3)*.06);positions.setXYZ(i,Math.cos(a)*r/scale,Math.sin(a)*r/scale,Math.max(0,age*1.15-age*age*2)/scale);}positions.needsUpdate=true;drops.material.opacity=Math.max(0,1-age/ .65);}
}
    for(const [key,ring] of this.noises)if(!heard.has(key)){this.scene.remove(ring);ring.traverse(n=>{n.geometry?.dispose();n.material?.dispose();});this.noises.delete(key);}
    const floor=g.boardAt(player)?.active ? .075 : -.055,eye=Math.max(.38,MODELS[g.character].height*.86);
    this.camera.position.set(player.x/100,floor+eye+jump,player.y/100);this.camera.rotation.set(this.pitch,-this.yaw,0,'YXZ');
    this.arc.visible=this.landing.visible=!!this.heldKind&&g.alive;
    if(this.arc.visible){
      const shot=launchProjectile(player,this.throwAim(),this.heldKind,0),points=[];let hit;
      for(let t=0;t<=shot.duration+1/60;t+=1/60){const pos=projectilePosition(shot,t),floor=g.boardAt(pos)?7.5:0;hit=pos;points.push(new THREE.Vector3(pos.x/100,Math.max(pos.height,floor)/100,pos.y/100));if(pos.falling&&pos.height<=floor+.001)break;}
      this.arc.geometry.dispose();this.arc.geometry=new THREE.BufferGeometry().setFromPoints(points);this.arc.computeLineDistances();this.landing.position.set(hit.x/100,(g.boardAt(hit)? .075:0)+.008,hit.y/100);
    }
    this.room.update(time);

    this.renderer.render(this.scene,this.camera);
  }
}
