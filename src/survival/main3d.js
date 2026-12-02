import {CHARACTERS,PLAYABLE,PORTRAITS,RULES as R} from './config.js';
import {SurvivalGame} from './engine.js';
import {Renderer3D} from './render3d.js';
import {GameAudio} from './audio.js';

const $=s=>document.querySelector(s),audio=new GameAudio();
let selected='frog',game=null,paused=false,session=null,run=0,noticeUntil=0,submitting=false;
const canvas=$('#game'),keys=new Set();let renderer3d=null,touch={x:0,y:0},equipped='egg',lookTouch=null,dragLook=null,wasLocked=false,pointerFallback=false;
const timeText=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${(t%60).toFixed(1).padStart(4,'0')}`;
function message(text){$('#notice').textContent=text;noticeUntil=performance.now()+3000;$('#notice').style.opacity=1;}
function safeName(){return ($('#name').value.trim()||'路过的奶蛙').slice(0,24);}
function localScores(){try{return JSON.parse(localStorage.getItem('naiwa:survival:scores')||'[]');}catch{return [];}}
function saveLocal(row){try{localStorage.setItem('naiwa:survival:scores',JSON.stringify([...localScores(),row].sort((a,b)=>b.duration-a.duration).slice(0,20)));}catch{}}
async function request(body){const response=await fetch('/api/survival',{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000)});const result=await response.json();if(!response.ok)throw Error(result.error||'暂时连接不上排行榜');return result;}
function listScores(rows){const list=$('#ranking');list.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent='还没有成绩。第一只上榜的会是谁？';p.style.cssText='font-size:12px;color:#819889';list.append(p);}
  rows.forEach((row,index)=>{const div=document.createElement('div');div.className='rank';const no=document.createElement('span');no.textContent=String(index+1).padStart(2,'0');const text=document.createElement('div');text.textContent=row.name;const small=document.createElement('small');small.textContent=CHARACTERS.find(c=>c.id===row.character)?.name||'奶蛙';text.append(small);const score=document.createElement('strong');score.textContent=`${Number(row.duration).toFixed(1)}s`;div.append(no,text,score);list.append(div);});}
async function loadBoard(){try{const data=await request();if(data.enabled){$('#board-status').textContent=data.local?'本地演示榜 · 重启后清空':'全站生存榜 · 按存活时间排名';listScores(data.scores);return;}}catch{}$('#board-status').textContent='全站排行榜未连接 · 当前仅显示本机记录';listScores(localScores());}
function choose(id){selected=id;for(const b of document.querySelectorAll('.character')){b.classList.toggle('selected',b.dataset.id===id);b.setAttribute('aria-pressed',String(b.dataset.id===id));}const character=CHARACTERS.find(c=>c.id===id);$('#selected-info').textContent=`${character.name} / ${character.description}`;}
for(const c of CHARACTERS){const b=document.createElement('button');b.className=`character${c.locked?' locked':''}`;b.dataset.id=c.id;b.setAttribute('aria-label',`${c.name}，${c.description}`);b.setAttribute('aria-pressed','false');const portrait=document.createElement('img');portrait.src=PORTRAITS[c.id];portrait.alt=c.name;portrait.width=180;portrait.height=180;const title=document.createElement('b');title.textContent=c.name;const tag=document.createElement('small');tag.textContent=c.locked?'🔒 未拥有':c.tag;b.append(portrait,title,tag);b.disabled=!!c.locked;b.addEventListener('click',()=>choose(c.id));$('#characters').append(b);}choose('frog');
$('.section-title>span').textContent=`${PLAYABLE.length} 位可用角色`;

function resize(){renderer3d?.resize();}
window.addEventListener('resize',resize);
async function start(){
  if(submitting)return;submitting=true;const current=++run;$('#start').disabled=true;$('#start').textContent='正在进入水域…';audio.stop();
  try{await audio.unlock();}catch{message('音频暂时不可用，可以继续游戏');}
  try{renderer3d??=new Renderer3D(canvas);await renderer3d.prepare(selected);}catch(error){console.error(error);message('三维模型加载失败，请刷新重试');submitting=false;$('#start').disabled=false;$('#start').textContent='开始游戏';return;}
  let remote=null;try{remote=await request({action:'start',name:safeName(),character:selected});}catch{}
  if(current!==run)return;
  session=remote?.enabled?remote:null;game=new SurvivalGame(selected);game.drain();paused=false;keys.clear();touch={x:0,y:0};equipped='egg';
  renderer3d.start(game);document.body.classList.add('playing');document.body.classList.remove('has-result');$('#lobby').hidden=true;$('#result').hidden=true;$('#arena').hidden=false;$('#pause-overlay').hidden=true;$('#pause').textContent='暂停';resize();canvas.focus();audio.play('start');message('3 秒准备时间 · 别让他听见你踩水');$('#start').disabled=false;$('#start').innerHTML='进入水域 <span>↗</span>';submitting=false;
}
function requestLook(){
  if(!game?.alive||paused||pointerFallback)return;
  const fallback=()=>{pointerFallback=true;message('按住右键拖动视角，左键投掷');};
  if(!canvas.requestPointerLock){fallback();return;}
  try{const result=canvas.requestPointerLock();result?.catch(fallback);}catch{fallback();}
}
function togglePause(value=!paused){
  if(!game?.alive)return;paused=value;keys.clear();touch={x:0,y:0};$('#pause-overlay').hidden=!paused;$('#pause').textContent=paused?'继续':'暂停';
  if(paused){if(document.pointerLockElement===canvas)document.exitPointerLock();audio.context?.suspend();}else{audio.context?.resume();canvas.focus();}
}
async function finish(){
  const ended=game,current=run;document.body.classList.add('has-result');if(document.pointerLockElement===canvas)document.exitPointerLock();keys.clear();touch={x:0,y:0};const row={name:safeName(),character:ended.originalCharacter,duration:Math.round(ended.time*1000)/1000};saveLocal(row);
  $('#result').hidden=false;$('#final-time').textContent=`${ended.time.toFixed(1)}s`;$('#result-title').textContent=ended.reason==='主动结束本局。'?'本局结束':'被抓住了';$('#result-reason').textContent=ended.reason;$('#save-state').textContent='成绩已保存到本机。';$('#pause-overlay').hidden=true;
  if(session?.token&&ended.reason!=='主动结束本局。'){
    $('#save-state').textContent='正在记录成绩…';try{const data=await request({action:'finish',token:session.token,duration:row.duration});if(current!==run)return;$('#save-state').textContent=data.enabled?'成绩已记入生存排行榜。':'全站榜未连接，成绩已保存到本机。';}catch{if(current===run)$('#save-state').textContent='全站榜暂时连接失败，成绩已保存在本机。';}}
  await loadBoard();
}
function events(){for(const e of game.drain()){if(e.type==='message')message(e.text);if(e.type==='egg')audio.play('egg',e,game.player,2);if(e.type==='water')audio.water(e,game.player);if(e.type==='laugh')audio.play('laugh',e,game.player);if(e.type==='pickup')message(e.kind==='egg'?'捡到奶蛋 +1':'捡到奶屎 +1');if(e.type==='caught'){audio.play('laugh',e.player,game.player);audio.play('laugh',e.enemy,game.player);finish();}}}
function cycleItem(){equipped=equipped==='egg'?'poop':'egg';}
function updateHUD(){
 const g=game;$('#timer').textContent=timeText(g.time);
 if((equipped==='egg'?g.eggs:g.poops)===0&&(equipped==='egg'?g.poops:g.eggs)>0)cycleItem();
 $('#inventory').textContent=`${equipped==='egg'?'▸ ':''}奶蛋 ${g.eggs}  ·  ${equipped==='poop'?'▸ ':''}奶屎 ${g.poops}`;
 renderer3d.hold((equipped==='egg'?g.eggs:g.poops)>0?equipped:null);
 const left=Math.max(0,g.cooldown-g.time),c=CHARACTERS.find(c=>c.id===g.character),active=['small','bean','pink'].includes(g.character);
 $('#skill-hint').hidden=!active;$('#skill-state').textContent=g.character==='pink'?'逃脱 · 仅一次':`${c.tag} · ${left>0?left.toFixed(1)+'s':'就绪'}`;
 $('#passive-state').textContent=active?'':c.tag;
 $('#skill-touch').hidden=!active;$('#skill-touch').disabled=left>0||(g.character==='pink'&&g.pinkUsed);
 $('#throw-touch').disabled=(equipped==='egg'?g.eggs:g.poops)<=0;
 $('#look-hint').hidden=paused||!g.alive||document.pointerLockElement===canvas||matchMedia('(pointer:coarse)').matches;
 $('#look-hint').textContent=pointerFallback?'右键拖动视角 · 左键投掷':'点击画面控制视角 · 左键投掷';
}
let last=performance.now(),acc=0;
function frame(now){
 const elapsed=Math.min((now-last)/1000,.1);last=now;
 if(game){if(game.alive&&!paused){acc+=elapsed;while(acc>=1/60){
   const strafe=Number(keys.has('d'))-Number(keys.has('a'))+touch.x,forward=Number(keys.has('w'))-Number(keys.has('s'))-touch.y;
   game.update(1/60,{...renderer3d.movement(strafe,forward),look:renderer3d.facing()});events();acc-=1/60;if(!game.alive){acc=0;break;}
 }}else acc=0;renderer3d.draw(game);updateHUD();}
 if(now>noticeUntil)$('#notice').style.opacity=0;requestAnimationFrame(frame);
}requestAnimationFrame(frame);
function action(kind){if(!game?.alive||paused)return;if(kind==='skill')game.skill(renderer3d.skillAim(game.player));else game.throw(equipped,renderer3d.throwAim());events();}
window.addEventListener('keydown',e=>{
 if(['INPUT','TEXTAREA'].includes(e.target.tagName)||!game?.alive)return;const key=e.key.toLowerCase();
 if(['w','a','s','d','e','escape'].includes(key))e.preventDefault();
 if(key==='escape'&&!e.repeat){togglePause(true);return;}if(paused)return;keys.add(key);if(key==='e'&&!e.repeat)action('skill');
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{if(game?.alive&&!paused)togglePause(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.alive)togglePause(true);});
document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===canvas;if(locked)pointerFallback=false;if(wasLocked&&!locked&&game?.alive&&!paused)togglePause(true);wasLocked=locked;});
document.addEventListener('pointerlockerror',()=>{pointerFallback=true;});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&game?.alive&&!paused)renderer3d.look(e.movementX,e.movementY);});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{if(!game?.alive||paused)return;e.preventDefault();cycleItem();},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(!game?.alive||paused)return;
 if(e.pointerType==='touch'){lookTouch={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button===2){if(document.pointerLockElement===canvas)cycleItem();else{dragLook={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}return;}
 if(e.button===0){if(document.pointerLockElement===canvas||pointerFallback)action('throw');else requestLook();}
});
canvas.addEventListener('pointermove',e=>{
 if(!game?.alive||paused)return;
 const tracking=e.pointerType==='touch'&&lookTouch?.id===e.pointerId?lookTouch:dragLook;
 if(tracking){renderer3d.look(e.clientX-tracking.x,e.clientY-tracking.y);tracking.x=e.clientX;tracking.y=e.clientY;}
});
canvas.addEventListener('pointerup',e=>{if(lookTouch?.id===e.pointerId){if(Math.hypot(e.clientX-lookTouch.startX,e.clientY-lookTouch.startY)<8)action('throw');lookTouch=null;}dragLook=null;});
canvas.addEventListener('pointercancel',()=>{lookTouch=null;dragLook=null;});
const stick=$('#stick');let stickPointer=null;
function moveStick(e){if(e.pointerId!==stickPointer)return;const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,l=Math.max(30,Math.hypot(dx,dy));touch={x:dx/l,y:dy/l};stick.firstElementChild.style.transform=`translate(${touch.x*27}px,${touch.y*27}px)`;}
stick.addEventListener('pointerdown',e=>{stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);moveStick(e);});stick.addEventListener('pointermove',moveStick);
for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,()=>{stickPointer=null;touch={x:0,y:0};stick.firstElementChild.style.transform='';});
$('#start').onclick=start;$('#again').onclick=start;
$('#choose').onclick=()=>{$('#result').hidden=true;$('#arena').hidden=true;$('#lobby').hidden=false;game=null;document.body.classList.remove('playing','has-result');if(document.pointerLockElement===canvas)document.exitPointerLock();audio.stop();};
$('#pause').onclick=()=>togglePause();$('#resume').onclick=()=>{togglePause(false);requestLook();};
$('#quit').onclick=()=>{game.alive=false;game.reason='主动结束本局。';finish();};
$('#throw-touch').onclick=()=>action('throw');$('#skill-touch').onclick=()=>action('skill');$('#inventory').onclick=cycleItem;
$('#refresh').onclick=loadBoard;$('#sound').onclick=()=>{audio.muted=!audio.muted;$('#sound').textContent=`声音 ${audio.muted?'关':'开'}`;if(audio.muted)audio.stop();};
loadBoard();
