import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MODELS} from './models.js';
import {buildRoom,FOAM_SCALE} from './room.js';
import {Hands} from './hands.js';
import {CHARACTERS} from './config.js';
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));this.renderer.shadowMap.enabled=false;
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;
    this.scene=new THREE.Scene();
    this.camera=new THREE.PerspectiveCamera(48,1,.05,80);
    this.camera.fov=78;this.camera.rotation.order='YXZ';this.camera.updateProjectionMatrix();this.scene.add(this.camera);
    this.yaw=0;this.pitch=-.10;this.sensitivity=.0028;this.turnAcc=0;this.pitchAcc=0;this.calm=matchMedia('(prefers-reduced-motion: reduce)').matches;this.view={};this.heldKind=null;this.hunter=null;this.death=null;this.clock=performance.now()/1000;
    this.room=buildRoom(this.scene);this.renderer.toneMappingExposure=1.1;
    this.hands=new Hands(this.camera);
    // Warm glow around whatever you are holding (the egg in the reference is softly lit).
    this.handLight=new THREE.PointLight('#ffd48a',.12,.6,2);this.handLight.position.set(.1,-.08,-.22);this.camera.add(this.handLight);
    // Cheap contact shadow for sigma, since shadow maps are off.
    this.blob=new THREE.Mesh(new THREE.CircleGeometry(.45,24),new THREE.MeshBasicMaterial({color:'#000',transparent:true,opacity:.25,depthWrite:false}));this.blob.rotation.x=-Math.PI/2;this.scene.add(this.blob);
    const size=R.board/100;this.boardGeometry=new THREE.BoxGeometry(size,.12,size);
    const boardUV=this.boardGeometry.attributes.uv;for(const face of [0,1,4,5])for(let v=face*4;v<face*4+4;v++)boardUV.setY(v,boardUV.getY(v)*.12/size);
    // Foam ring around each slab at the waterline.
    this.foamGeometry=new THREE.PlaneGeometry(size*FOAM_SCALE,size*FOAM_SCALE);this.foamGeometry.rotateX(-Math.PI/2);this.foamMaterial=this.room?.foamMaterial;
    this.boardEdges=new THREE.EdgesGeometry(this.boardGeometry);
    this.edgeMaterial=new THREE.LineBasicMaterial({color:'#a0aaa3',transparent:true,opacity:.3});
    this.boardMaterial=this.room.boardMaterial;
    this.arc=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:'#d8cf8e',dashSize:.07,gapSize:.045,transparent:true,opacity:.55,fog:false}));this.arc.frustumCulled=false;{const geo=this.arc.geometry,n=600;geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));geo.setAttribute('lineDistance',new THREE.BufferAttribute(new Float32Array(n),1).setUsage(THREE.DynamicDrawUsage));}this.scene.add(this.arc);
    this.landing=new THREE.Mesh(new THREE.RingGeometry(.09,.12,32),new THREE.MeshBasicMaterial({color:'#d8cf8e',side:THREE.DoubleSide,depthWrite:false,transparent:true,opacity:.7,fog:false}));this.landing.rotation.x=-Math.PI/2;this.scene.add(this.landing);
    this.boards=new Map();this.entities=new Map();this.noises=new Map();this.ray=new THREE.Raycaster();
    this.waterPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);this.pointer=new THREE.Vector2();
  }
  async prepare(id){await Promise.all([...new Set([id,'frog','sigma','egg','poop',...(id==='mouse'?['pink']:[])])].map(loadModel));}
  make(id,height=MODELS[id].height){const root=modelInstance(resolved.get(id),height);this.scene.add(root);return root;}
  start(g){
    for(const map of [this.boards,this.entities,this.noises]){for(const object of map.values())this.scene.remove(object);map.clear();}
    if(this.player)this.scene.remove(this.player);if(this.enemy)this.scene.remove(this.enemy);
    if(this.hunter){this.scene.remove(this.hunter);this.hunter=null;}
    this.hands.reset();this.heldKind=null;this.death=null;this.view={air:false,fov:78,phase:0,speed:0,side:0,turn:0,tilt:0,roll:0,floor:null,px:null,py:null};this.turnAcc=0;this.pitchAcc=0;this.camera.fov=78;this.camera.updateProjectionMatrix();
    this.playerId=g.character;this.player=this.make(g.character);this.enemy=this.make('sigma');
    this.player.visible=false;this.yaw=0;this.pitch=-.10;this.hands.setColor(CHARACTERS.find(c=>c.id===g.character).color);
    this.camera.position.set(g.player.x/100,.55,g.player.y/100);this.camera.rotation.set(this.pitch,-this.yaw,0,'YXZ');
  }
  resize(){const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;this.renderer.setSize(rect.width,rect.height,false);this.camera.aspect=rect.width/rect.height;this.camera.updateProjectionMatrix();}
  look(dx,dy){const s=this.sensitivity,before=this.pitch;this.yaw+=dx*s;this.pitch=Math.max(-1.25,Math.min(1.25,this.pitch-dy*s));this.turnAcc+=dx*s;this.pitchAcc+=this.pitch-before;}
  movement(strafe,forward){return cameraMovement(this.yaw,strafe,forward);}
  facing(){return {x:Math.sin(this.yaw),y:-Math.cos(this.yaw)};}
  skillAim(player){const d=this.facing(),r=R.spacing*1.5;return {x:player.x+d.x*r,y:player.y+d.y*r};}
  throwAim(){this.camera.updateMatrixWorld(true);const elevation=THREE.MathUtils.clamp(this.pitch+.22,-1.2,1.3),d=new THREE.Vector3(Math.sin(this.yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(this.yaw)*Math.cos(elevation)),origin=this.camera.localToWorld(new THREE.Vector3(.16,-.2,-.37));return {direction:{x:d.x,y:d.y,z:d.z},origin:{x:origin.x*100,y:origin.z*100,height:origin.y*100}};}
  hold(kind){this.heldKind=kind;this.hands.hold(kind,k=>modelInstance(resolved.get(k),k==='egg'?.12:.1));}
  threw(){this.hands.throw(performance.now()/1000);}
  kill(captor){this.death={start:performance.now()/1000,captor,from:null};this.hands.die(this.death.start);}
  // `at` = player position interpolated between the last two 60 Hz physics steps, so the
  // camera moves every display frame (no judder on 120/144 Hz screens).
  draw(g,at){
    const player=g.player,enemy=g.enemy,time=g.time,pos=at||{x:player.x,y:player.y,h:g.jumpHeight};
    const now=performance.now()/1000,dt=Math.min(.1,Math.max(1e-3,now-this.clock));this.clock=now;
    const live=new Set();
    for(const board of g.boards){if(!board.active)continue;live.add(board.id);let mesh=this.boards.get(board.id);
      if(!mesh){mesh=new THREE.Mesh(this.boardGeometry,this.boardMaterial.clone());mesh.receiveShadow=true;mesh.add(new THREE.LineSegments(this.boardEdges,this.edgeMaterial));const foam=new THREE.Mesh(this.foamGeometry,this.room.foamMaterial);foam.position.y=-.075;foam.renderOrder=1;mesh.add(foam);this.boards.set(board.id,mesh);this.scene.add(mesh);}
      mesh.position.set(board.x/100,.015+Math.sin(time*1.4+board.id)*.008,board.y/100);mesh.rotation.y=-board.angle;
      const age=board.steppedAt===null?0:time-board.steppedAt,warn=age>=R.collapse-R.warning;
      const flash=warn&&Math.sin(time*16)>0;mesh.material.color.set(flash?'#ffd889':'#e6f4dd');mesh.material.emissive.set(flash?'#a45c16':'#000000');mesh.material.emissiveIntensity=flash?.6:0;mesh.material.transparent=false;
    }
    for(const [id,mesh] of this.boards)if(!live.has(id)){this.scene.remove(mesh);mesh.material.dispose();this.boards.delete(id);}
    if(this.playerId!==g.character){this.scene.remove(this.player);this.playerId=g.character;this.player=this.make(g.character);this.player.visible=false;this.hands.setColor(CHARACTERS.find(c=>c.id===g.character).color);}
    const jump=g.jumpHeight/100;
    this.player.position.set(player.x/100,(g.boardAt(player)?.active ? .075 : -.055)+jump,player.y/100);
    this.player.rotation.set(0,Math.atan2(g.lastDirection.x,g.lastDirection.y),g.roll?(time-g.roll.start)/g.roll.duration*Math.PI*4:0);
    this.enemy.position.set(enemy.x/100,g.time<enemy.stunUntil?.24:-.04,enemy.y/100);
    this.enemy.rotation.set(0,Math.PI/2-enemy.angle,g.time<enemy.stunUntil?Math.PI/2:0);
    this.blob.position.set(enemy.x/100,-.07,enemy.y/100);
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
    this.updateCamera(g,pos,dt);
    this.arc.visible=this.landing.visible=!!this.heldKind&&g.alive;
    if(this.arc.visible){
      const shot=launchProjectile(player,this.throwAim(),this.heldKind,0),points=[];let hit;
      for(let t=0;t<=shot.duration+1/60;t+=1/60){const pos=projectilePosition(shot,t),floor=g.boardAt(pos)?7.5:0;hit=pos;points.push(new THREE.Vector3(pos.x/100,Math.max(pos.height,floor)/100,pos.y/100));if(pos.falling&&pos.height<=floor+.001)break;}
      // Reuse one buffer for the aim arc instead of allocating a new geometry every frame.
      const geo=this.arc.geometry,position=geo.attributes.position,lengths=geo.attributes.lineDistance;let run=0;
      points.forEach((p,i)=>{if(i>=position.count)return;position.setXYZ(i,p.x,p.y,p.z);if(i)run+=p.distanceTo(points[i-1]);lengths.setX(i,run);});
      geo.setDrawRange(0,Math.min(points.length,position.count));position.needsUpdate=lengths.needsUpdate=true;this.landing.position.set(hit.x/100,(g.boardAt(hit)? .075:0)+.008,hit.y/100);
    }
    if(this.death)this.jumpscare(now,g);
    this.hands.update(now,dt,g.alive&&g.moving,g.airborne,this.view);
    this.buzz=this.room.update(time);
    this.renderer.render(this.scene,this.camera);
  }
  // First-person camera with a sense of speed: FOV widens with running speed, head bob
  // while walking, a lean into strafes and turns, and a smoothed step on/off slabs.
  updateCamera(g,pos,dt){
    const v=this.view,ease=r=>Math.min(1,dt*r);
    const floorTarget=g.boardAt(pos)?.active?.075:-.055;v.floor=v.floor==null?floorTarget:v.floor+(floorTarget-v.floor)*ease(16);
    const vx=v.px==null?0:(pos.x-v.px)/dt,vz=v.py==null?0:(pos.y-v.py)/dt;v.px=pos.x;v.py=pos.y;
    const run=g.alive?Math.min(1.6,Math.hypot(vx,vz)/R.playerSpeed):0;v.speed+=(run-v.speed)*ease(8);
    const c=Math.cos(this.yaw),s=Math.sin(this.yaw),side=g.alive?(vx*c+vz*s)/R.playerSpeed:0;v.side+=(side-v.side)*ease(7);
    v.turn+=(this.turnAcc/dt-v.turn)*ease(10);v.tilt+=(this.pitchAcc/dt-v.tilt)*ease(10);this.turnAcc=0;this.pitchAcc=0;
    // Footfalls happen at the bottom of the head bob (phase = n·π); each one plays a step sound via onStep.
    // Cadence: ~0.42 s per step at full walking speed (STEP_RATE at speed 1). Reduced motion keeps the steps, not the bob.
    const stride=Math.min(1,v.speed),k=this.calm?0:stride,surface=g.boardAt(pos)?.active?'slab':'water';
    if(g.alive&&v.air&&!g.airborne){v.phase=Math.floor(v.phase/Math.PI)*Math.PI+.01;this.onStep?.(surface,0,1.25);}
    else if(g.alive&&!g.airborne&&!g.roll&&stride>.05){const before=Math.floor(v.phase/Math.PI);v.phase+=dt*(4.5+3*stride);const now=Math.floor(v.phase/Math.PI);if(now>before)this.onStep?.(surface,now%2?1:-1,.75+.25*stride);}
    v.air=g.airborne;
    const bob=(Math.abs(Math.sin(v.phase))-.5)*.028*k;
    const roll=this.calm?0:Math.sin(v.phase)*.005*k-v.side*.03-Math.max(-.035,Math.min(.035,v.turn*.008));
    v.roll+=(roll-v.roll)*ease(12);
    const fov=78+(this.calm?0:10*Math.min(1.3,v.speed));if(Math.abs(fov-v.fov)>.02){v.fov+=(fov-v.fov)*ease(5);this.camera.fov=v.fov;this.camera.updateProjectionMatrix();}
    const eye=Math.max(.38,MODELS[g.character].height*.86);
    this.camera.position.set(pos.x/100,v.floor+eye+pos.h/100+bob,pos.y/100);this.camera.rotation.set(this.pitch,-this.yaw,v.roll,'YXZ');
  }
  // Caught: the camera is yanked round to the captor, which then lunges into your face.
  jumpscare(now,g){
    const d=this.death,t=now-d.start,captor=d.captor==='pink'&&this.hunter?this.hunter:this.enemy,cam=this.camera.position;
    if(!d.from)d.from={x:captor.position.x,y:captor.position.y,z:captor.position.z,yaw:this.yaw,pitch:this.pitch};
    const height=MODELS[d.captor==='pink'?'pink':'sigma'].height,eye=height*.95;
    const dx=d.from.x-cam.x,dz=d.from.z-cam.z,flat=Math.hypot(dx,dz)||1;
    let yaw=Math.atan2(dx,-dz);while(yaw-d.from.yaw>Math.PI)yaw-=Math.PI*2;while(yaw-d.from.yaw<-Math.PI)yaw+=Math.PI*2;
    const lunge=THREE.MathUtils.smoothstep(t,.13,.27),turn=THREE.MathUtils.smoothstep(t,0,.12);
    this.yaw=d.from.yaw+(yaw-d.from.yaw)*turn;
    const face={x:cam.x+dx/flat*.7,z:cam.z+dz/flat*.7,y:cam.y-eye*1.15};
    this.pitch=d.from.pitch+(Math.atan2(d.from.y+eye-cam.y,flat)*(1-lunge)-d.from.pitch)*turn;
    captor.position.set(d.from.x+(face.x-d.from.x)*lunge,d.from.y+(face.y-d.from.y)*lunge,d.from.z+(face.z-d.from.z)*lunge);
    captor.scale.setScalar(1+.15*lunge);captor.rotation.set(0,Math.atan2(-dx,-dz),0);
    const shake=lunge>0?.012*Math.max(.3,1-(t-.27)*.8):0;
    if(shake){captor.position.x+=(Math.random()-.5)*shake;captor.position.y+=(Math.random()-.5)*shake;captor.rotation.z=(Math.random()-.5)*.12;}
    this.camera.fov=78-14*lunge;this.camera.updateProjectionMatrix();
    this.camera.rotation.set(this.pitch+(Math.random()-.5)*shake*.6,-this.yaw+(Math.random()-.5)*shake*.6,(Math.random()-.5)*shake);
  }
}
