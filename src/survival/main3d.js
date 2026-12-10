import {CHARACTERS,PLAYABLE,PORTRAITS,ITEMS} from './config.js';
import {SurvivalGame,distance} from './engine.js';
import {Renderer3D} from './render3d.js';
import {GameAudio} from './audio.js';

const $=s=>document.querySelector(s),audio=new GameAudio();
const QUIT='主动结束本局。',ITEM_ORDER=['egg','poop'],SCARE_MS=1500;
let selected='frog',game=null,paused=false,session=null,run=0,noticeUntil=0,submitting=false,dying=false;
const canvas=$('#game'),keys=new Set();let renderer3d=null,touch={x:0,y:0},equipped='egg',lookTouch=null,wasLocked=false,wheel=0,lastWheel=0,lastSwitch=0;
const pick=list=>list[Math.floor(Math.random()*list.length)];
const timeText=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${(t%60).toFixed(1).padStart(4,'0')}`;
function message(text){$('#notice').textContent=text;noticeUntil=performance.now()+3000;$('#notice').style.opacity=1;}
function safeName(){return ($('#name').value.trim()||'无名奶蛙').slice(0,24);}
// A name is required before the first dive. Same rules as the leaderboard API.
const TOP=100; // must match TOP in api/survival.js
const NAME_KEY='naiwa:survival:name',nameDialog=$('#name-dialog'),nameInput=$('#name-dialog-input');
function nameProblem(value){const name=value.trim();if(!name)return '名字不能是空的。';if(name.length>24)return '名字最多 24 个字。';if(/\p{C}/u.test(name))return '名字里有看不见的奇怪字符，换一个吧。';return '';}
function rememberName(){const name=$('#name').value.trim();if(!nameProblem(name)){try{localStorage.setItem(NAME_KEY,name);}catch{}}}
try{const saved=localStorage.getItem(NAME_KEY);if(saved&&!nameProblem(saved))$('#name').value=saved;}catch{}
function askName(error=''){nameInput.value=$('#name').value.trim();$('#name-error').textContent=error;if(!nameDialog.open)nameDialog.showModal();nameInput.focus();nameInput.select();}
// Device account: a random id kept in this browser. One account = one name = one best run on the board.
// (crypto.getRandomValues works on plain-http LAN pages, unlike crypto.randomUUID.)
const ACCOUNT_KEY='naiwa:survival:account';
const account=(()=>{try{const saved=localStorage.getItem(ACCOUNT_KEY);if(/^[A-Za-z0-9_-]{16,64}$/.test(saved||''))return saved;}catch{}const id=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');try{localStorage.setItem(ACCOUNT_KEY,id);}catch{}return id;})();
function dive(){if(nameProblem($('#name').value)){askName();return;}rememberName();start();}
$('#name-form').addEventListener('submit',e=>{e.preventDefault();const problem=nameProblem(nameInput.value);if(problem){$('#name-error').textContent=problem;nameInput.focus();return;}$('#name').value=nameInput.value.trim();rememberName();nameDialog.close();start();});
nameInput.addEventListener('input',()=>{$('#name-error').textContent='';});
$('#name-cancel').onclick=()=>nameDialog.close();
nameDialog.addEventListener('click',e=>{if(e.target===nameDialog)nameDialog.close();});
$('#name').addEventListener('change',rememberName);
function localScores(){try{return JSON.parse(localStorage.getItem('naiwa:survival:scores')||'[]');}catch{return [];}}
// Like the global board, keep only each name's best run. Returns that name's previous best.
const playerKey=name=>name.trim().normalize('NFKC').toLowerCase();
function saveLocal(row){const key=playerKey(row.name),rows=localScores(),mine=rows.find(r=>playerKey(String(r.name||''))===key),previous=mine?.duration||0;
  if(row.duration>previous){try{localStorage.setItem('naiwa:survival:scores',JSON.stringify([...rows.filter(r=>playerKey(String(r.name||''))!==key),row].sort((a,b)=>b.duration-a.duration).slice(0,20)));}catch{}}return previous;}
function saveText(where,duration,previous){if(!previous)return `成绩已刻上${where}。`;if(duration>previous)return `新纪录！比上次多活了 ${(duration-previous).toFixed(1)} 秒，已刻上${where}。`;return `没破纪录（你的最好成绩 ${previous.toFixed(1)}s），${where}只留最好的那次。`;}
async function request(body){const response=await fetch(body?'/api/survival':`/api/survival?account=${account}`,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000)});const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'暂时连接不上排行榜'),{code:result.code});return result;}
function listScores(rows,me=null){const list=$('#ranking');list.replaceChildren();const mine=$('#my-rank');mine.hidden=!me;
  if(me)mine.textContent=me.rank<=TOP?`你在第 ${me.rank} 名（${Number(me.duration).toFixed(1)}s），榜上高亮的就是你。`:`你目前第 ${me.rank} 名（${Number(me.duration).toFixed(1)}s）。榜上只显示前 ${TOP} 名，再多活一会儿就能上去。`;if(!rows.length){const p=document.createElement('p');p.textContent='还没有奶蛙活着回来过。';p.className='empty';list.append(p);}
  rows.forEach((row,index)=>{const div=document.createElement('div');div.className=row.mine?'rank mine':'rank';const no=document.createElement('span');no.textContent=String(index+1).padStart(2,'0');const text=document.createElement('div');text.textContent=row.name;const small=document.createElement('small');small.textContent=CHARACTERS.find(c=>c.id===row.character)?.name||'奶蛙';text.append(small);const score=document.createElement('strong');score.textContent=`${Number(row.duration).toFixed(1)}s`;div.append(no,text,score);list.append(div);});}
async function loadBoard(){try{const data=await request();if(data.enabled){$('#board-status').textContent=data.local?'本地演示榜 · 重启就忘了你':`全站前 ${TOP} 名 · 一只奶蛙只留最好的一次 · 共 ${data.total??data.scores.length} 只留下了记录`;listScores(data.scores,data.me);const mine=$('#ranking .mine'),list=$('#ranking');if(mine)list.scrollTop=mine.offsetTop-list.clientHeight/2;return;}}catch{}$('#board-status').textContent='全站排行榜没连上 · 这里只有你自己的记录';listScores(localScores());}

// Lobby: polaroid "missing frog" cards.
function choose(id){selected=id;for(const b of document.querySelectorAll('.character')){b.classList.toggle('selected',b.dataset.id===id);b.setAttribute('aria-pressed',String(b.dataset.id===id));}const character=CHARACTERS.find(c=>c.id===id);$('#selected-info').innerHTML='';const b=document.createElement('b');b.textContent=`${character.name} · ${character.tag}`;const description=document.createElement('span');description.className='description';description.textContent=character.description;$('#selected-info').append(b,description);}
CHARACTERS.forEach((c,i)=>{const b=document.createElement('button');b.className=`character${c.locked?' locked':''}`;b.style.setProperty('--tilt',`${((i*37)%7-3)*.7}deg`);b.dataset.id=c.id;b.setAttribute('aria-label',`${c.name}，${c.description}`);b.setAttribute('aria-pressed','false');const frame=document.createElement('span');frame.className='photo';const portrait=document.createElement('img');portrait.src=PORTRAITS[c.id];portrait.alt=c.name;portrait.width=180;portrait.height=180;frame.append(portrait);const title=document.createElement('b');title.textContent=c.name;const tag=document.createElement('small');tag.textContent=c.locked?'🔒 '+c.tag:c.tag;b.append(frame,title,tag);b.disabled=!!c.locked;b.addEventListener('click',()=>choose(c.id));$('#characters').append(b);});choose('frog');
$('.section-title>span').textContent=`${PLAYABLE.length} 只自愿报名（其实没有）`;

// Hotbar at the bottom centre.
const slots={};
for(const [i,kind] of ITEM_ORDER.entries()){const slot=document.createElement('button');slot.className='slot';slot.type='button';slot.dataset.kind=kind;const key=document.createElement('kbd');key.textContent=i+1;const img=document.createElement('img');img.src=ITEMS[kind].icon;img.alt='';const count=document.createElement('b');const name=document.createElement('small');name.textContent=ITEMS[kind].name;slot.append(key,img,count,name);slot.addEventListener('click',()=>equip(kind));$('#hotbar').append(slot);slots[kind]={slot,count};}
{const hint=document.createElement('span');hint.className='hotbar-hint';hint.textContent='滚轮切换';$('#hotbar').append(hint);}
const owned=kind=>kind==='egg'?game.eggs:game.poops;
function equip(kind){if(!game?.alive||paused)return;equipped=kind;}
function cycleItem(step=1){const i=ITEM_ORDER.indexOf(equipped);equipped=ITEM_ORDER[(i+step+ITEM_ORDER.length)%ITEM_ORDER.length];}

function resize(){renderer3d?.resize();}
window.addEventListener('resize',resize);
async function start(){
  if(submitting)return;submitting=true;const current=++run;$('#start').disabled=true;$('#start').textContent='正在把你推下水…';audio.stop();
  try{await audio.unlock();}catch{message('音频暂时不可用，可以继续游戏');}
  // Load the models and claim the name at the same time; a taken name is reported without waiting for the models.
  const loading=(async()=>{try{renderer3d??=new Renderer3D(canvas);renderer3d.onStep=(surface,foot,volume)=>audio.step(surface,{foot,volume});await renderer3d.prepare(selected);return true;}catch(error){console.error(error);return false;}})();
  let remote=null;try{remote=await request({action:'start',name:safeName(),character:selected,account});}catch(error){if(error.code==='name-taken'&&current===run){submitting=false;$('#start').disabled=false;$('#start').innerHTML='下水 <span>↗</span>';askName(error.message);return;}}
  if(!await loading){message('三维模型加载失败，请刷新重试');submitting=false;$('#start').disabled=false;$('#start').innerHTML='下水 <span>↗</span>';return;}
  if(current!==run)return;
  session=remote?.enabled?remote:null;game=new SurvivalGame(selected);game.drain();before=null;paused=false;dying=false;document.body.classList.remove('dying');keys.clear();touch={x:0,y:0};equipped='egg';
  renderer3d.start(game);document.body.classList.add('playing');document.body.classList.remove('has-result');$('#scare').className='';$('#lobby').hidden=true;$('#result').hidden=true;$('#arena').hidden=false;$('#pause-overlay').hidden=true;$('#pause').textContent='暂停';resize();canvas.focus();
  audio.play('start');audio.startAmbient();message('3 秒后他会醒。别踩水，他听得见。');$('#start').disabled=false;$('#start').innerHTML='下水 <span>↗</span>';submitting=false;
}
function requestLook(){
  if(!game?.alive||paused)return;
  // Ask for raw (unaccelerated) mouse movement; fall back to a normal lock if unsupported.
  const lock=options=>{try{return canvas.requestPointerLock?.(options);}catch{return null;}};
  const pending=lock({unadjustedMovement:true});if(pending?.catch)pending.catch(()=>{lock()?.catch?.(()=>{});});
}
function togglePause(value=!paused){
  if(!game?.alive)return;paused=value;keys.clear();touch={x:0,y:0};$('#pause-overlay').hidden=!paused;$('#pause').textContent=paused?'继续':'暂停';
  if(paused){if(document.pointerLockElement===canvas)document.exitPointerLock();audio.context?.suspend();}else{audio.context?.resume();canvas.focus();}
}
const DEATH_TITLES=['你被抱走了','寄','西格玛很满意','你已经是西格玛的形状了','嘎。'];
const DEATH_TAILS=['他说下次还来找你玩。','你的拖鞋还漂在水面上。','据说他只是想要一个抱抱。','池水深度：你。','管理处提醒：请勿在泳池内被抓。','他把你的名字记在了小本本上。'];
async function finish(){
  const ended=game,current=run,quit=ended.reason===QUIT;dying=false;document.body.classList.remove('dying');audio.stopAmbient();
  document.body.classList.add('has-result');if(document.pointerLockElement===canvas)document.exitPointerLock();keys.clear();touch={x:0,y:0};const row={name:safeName(),character:ended.originalCharacter,duration:Math.round(ended.time*1000)/1000};const localBest=saveLocal(row);
  $('#result').hidden=false;$('#final-time').textContent=`${ended.time.toFixed(1)}s`;$('#result-title').textContent=quit?'你上岸了（暂时）':pick(DEATH_TITLES);$('#result-reason').textContent=quit?'西格玛目送你离开。他会记住你的脸。':`${ended.reason}${pick(DEATH_TAILS)}`;$('#save-state').textContent=saveText('本机记录',row.duration,localBest);$('#pause-overlay').hidden=true;
  if(session?.token&&!quit){
    $('#save-state').textContent='正在把你刻上墓碑…';try{const data=await request({action:'finish',token:session.token,duration:row.duration});if(current!==run)return;$('#save-state').textContent=!data.enabled?'全站榜没连上，成绩已保存到本机。':data.replay?'这一局已经交过了。':`${data.saved?saveText('幸存者榜',row.duration,data.previous):saveText('幸存者榜',row.duration,data.best)}${data.rank?` 你现在全站第 ${data.rank} 名（共 ${data.total} 只奶蛙）${data.rank>TOP?`，前 ${TOP} 名才会显示在榜上。`:'。'}`:''}`;}catch{if(current===run)$('#save-state').textContent='全站榜暂时连不上，成绩已保存在本机。';}}
  await loadBoard();
}
function caught(e){
  const current=run;dying=true;document.body.classList.add('dying');renderer3d.kill(e.captor);audio.stopAmbient();audio.bigLaugh();
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  $('#scare').className='on';setTimeout(()=>{if(current===run&&dying)finish();},SCARE_MS);
}
function events(){for(const e of game.drain()){if(e.type==='message')message(e.text);if(e.type==='egg')audio.landEgg(e,game.player);if(e.type==='plop')audio.plop(e,game.player);if(e.type==='water'&&!game.moving)audio.water(e,game.player);if(e.type==='laugh')audio.play('laugh',e,game.player);if(e.type==='pickup')message(e.kind==='egg'?'捡到奶蛋 +1 · 还是温的':'捡到奶屎 +1 · 别问');if(e.type==='caught')caught(e);}}
const hudCache=new Map(),coarse=matchMedia('(pointer:coarse)');
function put(el,key,value){const id=el+'|'+key;if(hudCache.get(id)===value)return;hudCache.set(id,value);const node=typeof el==='string'?$(el):el;if(key==='text')node.textContent=value;else node[key]=value;}
function updateHUD(){
 const g=game;put('#timer','text',timeText(g.time));
 if(owned(equipped)===0){const other=ITEM_ORDER.find(k=>owned(k)>0);if(other)equipped=other;}
 for(const kind of ITEM_ORDER){const {slot,count}=slots[kind],n=owned(kind);put(count,'text',String(n));put(slot,'className',`slot${kind===equipped?' active':''}${n===0?' empty':''}`);}
 renderer3d.hold(g.alive&&owned(equipped)>0?equipped:null);
 const left=Math.max(0,g.cooldown-g.time),c=CHARACTERS.find(c=>c.id===g.character),active=['small','bean','pink'].includes(g.character);
 put('#skill-hint','hidden',!active);put('#skill-state','text',g.character==='pink'?(g.pinkUsed?'装死 · 用掉了':'装死 · 仅一次'):`${c.tag} · ${left>0?left.toFixed(1)+'s':'就绪'}`);
 put('#passive-state','text',active?'':c.tag);
 put('#skill-touch','hidden',!active);put('#skill-touch','disabled',left>0||(g.character==='pink'&&g.pinkUsed));
 put('#throw-touch','disabled',owned(equipped)<=0);
 put('#look-hint','hidden',paused||!g.alive||document.pointerLockElement===canvas||coarse.matches);
}
let last=performance.now(),acc=0,before=null;
function frame(now){
 const elapsed=Math.min((now-last)/1000,.1);last=now;
 if(game){if(game.alive&&!paused){acc+=elapsed;while(acc>=1/60){
   const strafe=Number(keys.has('d'))-Number(keys.has('a'))+touch.x,forward=Number(keys.has('w'))-Number(keys.has('s'))-touch.y;
   before={x:game.player.x,y:game.player.y,h:game.jumpHeight};game.update(1/60,{...renderer3d.movement(strafe,forward),look:renderer3d.facing(),jump:keys.has(' ')});events();acc-=1/60;if(!game.alive){acc=0;break;}
 }}else acc=0;updateHUD();
 const t=game.alive&&!paused&&before?acc*60:1,p=game.player,at=before?{x:before.x+(p.x-before.x)*t,y:before.y+(p.y-before.y)*t,h:before.h+(game.jumpHeight-before.h)*t}:null;
 renderer3d.draw(game,at);if(renderer3d.buzz)audio.flicker();}
 if(now>noticeUntil)$('#notice').style.opacity=0;requestAnimationFrame(frame);
}requestAnimationFrame(frame);
function action(kind){
  if(!game?.alive||paused)return;
  if(kind==='skill')game.skill(renderer3d.skillAim(game.player));
  else if(game.throw(equipped,renderer3d.throwAim())){renderer3d.threw();audio.throw(equipped);}
  events();
}
window.addEventListener('keydown',e=>{
 if(['INPUT','TEXTAREA'].includes(e.target.tagName)||!game?.alive)return;const key=e.key.toLowerCase();
 if(['w','a','s','d','e',' ','escape'].includes(key))e.preventDefault();
 if(key==='escape'&&!e.repeat){togglePause(true);return;}if(paused)return;keys.add(key);if(key==='e'&&!e.repeat)action('skill');
 const slot=Number(key)-1;if(ITEM_ORDER[slot])equip(ITEM_ORDER[slot]);
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{if(game?.alive&&!paused)togglePause(true);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.alive)togglePause(true);});
document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===canvas;if(wasLocked&&!locked&&game?.alive&&!paused)togglePause(true);wasLocked=locked;});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas&&game?.alive&&!paused)renderer3d.look(e.movementX,e.movementY);});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
// Wheel switches items. Trackpads fire many small events, so accumulate and rate-limit.
canvas.addEventListener('wheel',e=>{
 if(!game?.alive||paused)return;e.preventDefault();const now=performance.now();
 if(now-lastWheel>200)wheel=0;lastWheel=now;wheel+=e.deltaMode===1?e.deltaY*33:e.deltaY;
 if(Math.abs(wheel)>=40&&now-lastSwitch>140){cycleItem(Math.sign(wheel));wheel=0;lastSwitch=now;}
},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(!game?.alive||paused)return;
 if(e.pointerType==='touch'){lookTouch={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button===2){if(document.pointerLockElement===canvas)cycleItem();return;}
 if(e.button===0){if(document.pointerLockElement===canvas)action('throw');else requestLook();}
});
canvas.addEventListener('pointermove',e=>{
 if(!game?.alive||paused)return;
 const tracking=e.pointerType==='touch'&&lookTouch?.id===e.pointerId?lookTouch:null;
 if(tracking){renderer3d.look(e.clientX-tracking.x,e.clientY-tracking.y);tracking.x=e.clientX;tracking.y=e.clientY;}
});
canvas.addEventListener('pointerup',e=>{if(lookTouch?.id===e.pointerId){if(Math.hypot(e.clientX-lookTouch.startX,e.clientY-lookTouch.startY)<8)action('throw');lookTouch=null;}});
canvas.addEventListener('pointercancel',()=>{lookTouch=null;});
const stick=$('#stick');let stickPointer=null;
function moveStick(e){if(e.pointerId!==stickPointer)return;const r=stick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,l=Math.max(30,Math.hypot(dx,dy));touch={x:dx/l,y:dy/l};stick.firstElementChild.style.transform=`translate(${touch.x*27}px,${touch.y*27}px)`;}
stick.addEventListener('pointerdown',e=>{stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);moveStick(e);});stick.addEventListener('pointermove',moveStick);
for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,()=>{stickPointer=null;touch={x:0,y:0};stick.firstElementChild.style.transform='';});
$('#start').onclick=dive;$('#again').onclick=dive;
$('#choose').onclick=()=>{run++;dying=false;$('#scare').className='';$('#result').hidden=true;$('#arena').hidden=true;$('#lobby').hidden=false;game=null;document.body.classList.remove('playing','has-result');if(document.pointerLockElement===canvas)document.exitPointerLock();audio.stop();};
$('#pause').onclick=()=>togglePause();$('#resume').onclick=()=>{togglePause(false);requestLook();};
$('#quit').onclick=()=>{game.alive=false;game.reason=QUIT;finish();};
$('#jump-touch').onclick=()=>{if(game?.alive&&!paused)game.jump();};
$('#throw-touch').onclick=()=>action('throw');$('#skill-touch').onclick=()=>action('skill');
$('#refresh').onclick=loadBoard;$('#sound').onclick=()=>{audio.setMuted(!audio.muted);$('#sound').textContent=`声音 ${audio.muted?'关':'开'}`;};
if(import.meta.env?.DEV)window.__naiwa={get game(){return game;},get renderer(){return renderer3d;},audio,start};
loadBoard();
