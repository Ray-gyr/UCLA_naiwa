import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {MODELS} from './models.js';
import {loadModel,modelInstance} from './render3d.js';
const canvas=document.querySelector('#viewer'),status=document.querySelector('#status'),select=document.querySelector('#model');
const scene=new THREE.Scene();scene.background=new THREE.Color('#e4e7e6');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
const camera=new THREE.PerspectiveCamera(40,1,.01,50);camera.position.set(0,.9,3.3);
const controls=new OrbitControls(camera,canvas);controls.target.set(0,.7,0);controls.enableDamping=true;
scene.add(new THREE.HemisphereLight('#ffffff','#8a806b',2));const sun=new THREE.DirectionalLight('#fff4df',3);sun.position.set(-3,5,4);scene.add(sun);
const floor=new THREE.Mesh(new THREE.CircleGeometry(2,64),new THREE.MeshStandardMaterial({color:'#c4cdca',roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.01;scene.add(floor);
let current,token=0;
async function choose(id){const request=++token;status.textContent=`正在加载${MODELS[id].name}…`;try{const gltf=await loadModel(id);if(request!==token)return;if(current)scene.remove(current);current=modelInstance(gltf,1.5);scene.add(current);let triangles=0;current.traverse(node=>{if(node.isMesh)triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3;});status.textContent=`${MODELS[id].name} · LAP 生成 · ${Math.round(triangles).toLocaleString()} 三角面 · 静态模型`;}catch(error){status.textContent=`${MODELS[id].name}加载失败`;console.error(error);}}
for(const [id,model] of Object.entries(MODELS)){const option=document.createElement('option');option.value=id;option.textContent=model.name;select.append(option);}select.onchange=()=>choose(select.value);
function resize(){const r=canvas.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();}window.addEventListener('resize',resize);resize();choose('sigma');
function frame(){controls.update();renderer.render(scene,camera);requestAnimationFrame(frame);}requestAnimationFrame(frame);
