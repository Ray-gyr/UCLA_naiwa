import { RULES as R } from './config.js';
import {launchProjectile,projectilePosition} from './motion.js';
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export class SurvivalGame {
  constructor(character='frog',random=Math.random){
    this.random=random;this.time=0;this.events=[];this.alive=true;this.reason='';this.character=character;this.originalCharacter=character;
    this.player={x:R.width/2,y:R.height/2,r:15};this.enemy={x:160,y:170,stunUntil:0,target:null,angle:0};
    this.boards=[];this.sites=[];this.items=[];this.projectiles=[];this.traps=[];this.noises=[];this.eggs=1;this.poops=0;
    this.cooldown=0;this.quietUntil=0;this.pinkUsed=false;this.pinkUntil=0;this.invulnerableUntil=3;this.roll=null;this.jumpHeight=0;this.jumpVelocity=0;this.airborne=false;this.jumpHeld=false;this.nextIdleSplash=5;
    this.pinkHunter=null;this.nextPinkCheck=R.pinkCheckInterval;this.lookDirection={x:0,y:-1};
    this.tuning={base:R.monsterSpeed,ramp:R.monsterRamp,max:R.monsterSpeedMax};
    this.wasWater=false;this.nextRegen=30;this.nextItem=2;this.nextEgg=15;this.nextStep=0;this.boardId=null;this.boardSince=0;this.lastDirection={x:1,y:0};this.id=0;
    for(let y=76;y<R.height;y+=R.spacing) for(let x=120;x<R.width;x+=R.spacing)this.sites.push({x,y});
    // Always begin safely on a board.
    this.sites.push({x:this.player.x,y:this.player.y});
    for(const site of this.sites)if(distance(site,this.player)>R.board&&this.random()<R.initialBoardChance)this.addBoard(site);
    if(!this.boards.some(b=>distance(b,this.player)<R.spacing*1.3))this.addBoard({x:this.player.x+R.spacing,y:this.player.y});
    this.addBoard(this.player);for(let i=0;i<4;i++)this.spawnItem('egg');this.spawnItem('poop');
  }
  emit(type,data={}){this.events.push({type,...data});}
  drain(){return this.events.splice(0);}
  addBoard(p){this.boards.push({id:++this.id,x:p.x,y:p.y,steppedAt:null,active:true,angle:this.random()*Math.PI*2});}
  boardAt(p){return this.boards.find(b=>{if(!b.active)return false;const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0);return Math.abs(dx*c+dy*s)<=R.board/2&&Math.abs(-dx*s+dy*c)<=R.board/2;});}
  // Sigma stays in the water: the live slab whose square (grown by `pad`) contains p.
  slabAt(p,pad=R.monsterRadius){const h=R.board/2+pad;return this.boards.find(b=>{if(!b.active)return false;const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0);return Math.abs(dx*c+dy*s)<h&&Math.abs(-dx*s+dy*c)<h;});}
  onSlab(p,pad=R.monsterRadius){return !!this.slabAt(p,pad);}
  // Push a point out of every live slab to the nearest edge (sigma can stand at the edge, not on top).
  pushOffSlabs(p){
    const h=R.board/2+R.monsterRadius;
    for(let pass=0;pass<2;pass++)for(const b of this.boards){
      if(!b.active)continue;const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0);let u=dx*c+dy*s,v=-dx*s+dy*c;
      if(Math.abs(u)>=h||Math.abs(v)>=h)continue;
      if(h-Math.abs(u)<h-Math.abs(v))u=(u<0?-1:1)*h;else v=(v<0?-1:1)*h;
      p.x=b.x+u*c-v*s;p.y=b.y+u*s+v*c;
    }
    p.x=clamp(p.x,20,R.width-20);p.y=clamp(p.y,20,R.height-20);return p;
  }
  // Walk towards a point. Straight ahead only counts if it is (nearly) unblocked; otherwise
  // follow the slab edge, sticking to one side so he goes round instead of dithering.
  moveEnemy(e,target,step){
    const base=Math.atan2(target.y-e.y,target.x-e.x);
    // Target on a slab (an egg landed there, or you are standing there): wait at its edge.
    const slab=this.slabAt(target);if(slab&&this.slabAt(e,R.monsterRadius+3)===slab){e.angle=base;return 0;}
    const side=e.side||1,q=Math.PI/4;let best=null;
    for(const off of [0,side*q,side*2*q,side*3*q,-side*q,-side*2*q,-side*3*q]){
      const p=this.pushOffSlabs({x:e.x+Math.cos(base+off)*step,y:e.y+Math.sin(base+off)*step}),moved=Math.hypot(p.x-e.x,p.y-e.y);
      const ok=off===0?moved>=step*.9:moved>=step*.5;
      if(ok){best={p,moved,off};break;}
      if(!best||moved>best.moved)best={p,moved,off};
    }
    if(best.off)e.side=Math.sign(best.off);
    if(best.moved<step*.5)e.side=-(e.side||1);
    e.angle=best.moved>1e-6?Math.atan2(best.p.y-e.y,best.p.x-e.x):base;
    e.x=best.p.x;e.y=best.p.y;return best.moved;
  }
  // Sigma gets hungrier: chase speed starts at `base` and climbs `ramp` per second up to `max`.
  // `tuning` is per game so the balance simulator can try other values (RULES is frozen).
  monsterSpeed(){const t=this.tuning;return Math.min(t.max,t.base+t.ramp*this.time);}
  capacity(){return this.character==='chicken'?5:3;}
  count(){return this.eggs+this.poops;}
  spawnItem(kind){
    const candidates=this.boards.filter(b=>b.active&&b.steppedAt===null&&!this.items.some(i=>i.boardId===b.id||(kind==='egg'&&i.kind==='egg'&&distance(i,b)<R.eggSeparation)));
    if(!candidates.length)return false;const b=candidates[Math.floor(this.random()*candidates.length)];
    this.items.push({x:b.x,y:b.y,kind,boardId:b.id,expires:this.time+R.itemLifetime});return true;
  }
  noise(p,strength=1,kind='water'){
    this.noises.push({x:p.x,y:p.y,born:this.time,kind});
    const target=this.enemy.target;
    // An egg is louder than footsteps, so a live lure has priority.
    if(!target||strength>=target.strength||target.until<=this.time){this.enemy.target={x:p.x,y:p.y,strength,until:this.time+(kind==='egg'?6:3)};}
    this.enemy.wanderAnchor=null;this.enemy.wander=null;this.emit(kind,{x:p.x,y:p.y});
  }
  throw(kind,aim){
    if(!this.alive||(kind==='egg'?this.eggs:this.poops)<=0)return false;
    if(kind==='egg')this.eggs--;else this.poops--;
    this.projectiles.push(launchProjectile(this.player,aim,kind,this.time));this.emit('throw');return true;
  }
  jump(){
    if(!this.alive||this.airborne||this.roll)return false;
    this.jumpVelocity=R.jumpSpeed*(this.character==='cat'?R.catJumpMultiplier:1);this.airborne=true;return true;
  }
  skill(aim){
    if(!this.alive||this.time<this.cooldown)return false;
    if(this.character==='small'){this.quietUntil=this.time+2;this.cooldown=this.time+10;this.emit('message',{text:'憋气中 · 2 秒内踩水没声音'});return true;}
    if(this.character==='bean'){
      const boards=this.boards.filter(b=>b.active&&distance(b,this.player)>R.board*.75&&distance(b,this.player)<R.spacing*2.1).sort((a,b)=>distance(a,aim)-distance(b,aim));
      if(!boards.length){this.emit('message',{text:'附近没有能滚过去的浮板。你原地滚了一下，很尴尬。'});return false;}
      this.roll={from:{...this.player},to:{x:boards[0].x,y:boards[0].y},start:this.time,duration:.42};this.cooldown=this.time+15;this.emit('message',{text:'咕噜咕噜咕噜——'});return true;
    }
    if(this.character==='pink'&&!this.pinkUsed){this.pinkUsed=true;this.pinkUntil=this.time+2;this.emit('message',{text:'装死中 · 2 秒内被抓会笑着逃走'});return true;}
    return false;
  }
  transform(caught=false){
    this.character='frog';this.pinkUntil=0;
    if(caught){this.invulnerableUntil=this.time+2;this.enemy.stunUntil=Math.max(this.enemy.stunUntil,this.time+1.5);this.enemy.target=null;this.emit('laugh',{x:this.player.x,y:this.player.y});this.emit('message',{text:'奶粉笑得太大声，西格玛被吓退了。你现在是一只普通奶蛙。'});}
    else this.emit('message',{text:'装死结束 · 你现在是一只普通奶蛙了'});
  }
  catch(reason,captor=this.enemy,ignoreBoard=false){
    if(!this.alive||this.time<this.invulnerableUntil||(!ignoreBoard&&this.boardAt(this.player)))return;
    if(this.character==='pink'&&this.pinkUntil>this.time){this.transform(true);return;}
    this.alive=false;this.reason=reason;this.emit('caught',{player:{...this.player},enemy:{...captor},captor:captor===this.enemy?'sigma':'pink'});
  }
  spawnPinkHunter(){
    const p=this.player,d=this.lookDirection;
    const spots=[{x:p.x+d.x*300,y:p.y+d.y*300},{x:p.x-d.x*300,y:p.y-d.y*300},{x:p.x+300,y:p.y},{x:p.x-300,y:p.y}];
    const spot=spots.find(s=>s.x>20&&s.x<R.width-20&&s.y>20&&s.y<R.height-20)||{x:clamp(p.x+250,20,R.width-20),y:p.y};
    this.pinkHunter={...spot,born:this.time,expires:this.time+R.pinkDuration,angle:Math.atan2(p.y-spot.y,p.x-spot.x)};
    this.emit('message',{text:'奶粉嘎嘎笑着朝你跑过来了！！'});
  }
  regenerate(){
    // Scan fixed candidate centres; add only where the live-board radius is empty.
    for(const site of this.sites)if(!this.boards.some(b=>b.active&&distance(site,b)<=R.regenerateRadius))this.addBoard(site);
    this.boards=this.boards.filter(b=>b.active);
  }
  update(dt,input={x:0,y:0}){
    if(!this.alive)return;this.time+=dt;
    if(this.pinkUntil&&this.time>=this.pinkUntil)this.transform();
    const p=this.player;let mx=input.x||0,my=input.y||0;const len=Math.hypot(mx,my);if(len>1){mx/=len;my/=len;}
    const moving=Math.hypot(mx,my)>.05;this.moving=moving||!!this.roll;if(moving)this.lastDirection={x:mx,y:my};
    if(input.look)this.lookDirection={...input.look};
    if(input.jump&&!this.jumpHeld)this.jump();this.jumpHeld=!!input.jump;
    if(this.roll){const u=clamp((this.time-this.roll.start)/this.roll.duration,0,1);p.x=this.roll.from.x+(this.roll.to.x-this.roll.from.x)*u;p.y=this.roll.from.y+(this.roll.to.y-this.roll.from.y)*u;if(u>=1)this.roll=null;}
    else {const speed=R.playerSpeed*(this.character==='mouse'?R.mouseSpeedMultiplier:1);p.x=clamp(p.x+mx*speed*dt,18,R.width-18);p.y=clamp(p.y+my*speed*dt,18,R.height-18);}
    if(this.airborne){this.jumpHeight+=this.jumpVelocity*dt-R.gravity*dt*dt/2;this.jumpVelocity-=R.gravity*dt;if(this.jumpHeight<=0){this.jumpHeight=0;this.jumpVelocity=0;this.airborne=false;}}
    const board=this.airborne?null:this.boardAt(p);
    if(board){if(this.boardId!==board.id){this.boardId=board.id;this.boardSince=this.time;}if(board.steppedAt===null)board.steppedAt=this.time;
    }else if(!this.airborne){this.boardId=null;this.boardSince=this.time;}
    for(const b of this.boards)if(b.active&&b.steppedAt!==null&&this.time-b.steppedAt>=R.collapse)b.active=false;
    const onWater=!this.airborne&&!this.roll&&!this.boardAt(p);
    if(!onWater||moving)this.nextIdleSplash=this.time+R.idleSplash;
    if(onWater&&(!this.wasWater||(moving&&this.time>=this.nextStep)||(!moving&&this.time>=this.nextIdleSplash))){
      this.nextStep=this.time+.38;this.nextIdleSplash=this.time+R.idleSplash;
      if(this.time>=this.quietUntil)this.noise({x:p.x,y:p.y});
    }
    this.wasWater=onWater;
    this.projectiles=this.projectiles.filter(shot=>{const pos=projectilePosition(shot,this.time),floor=this.boardAt(pos)?7.5:0;
      if(!pos.falling||pos.height>floor+.001)return true;
      if(shot.kind==='egg')this.noise(pos,3,'egg');else {this.traps.push({x:pos.x,y:pos.y,expires:this.time+35});this.emit('plop',{x:pos.x,y:pos.y});}return false;});
    this.items=this.items.filter(i=>{const b=this.boards.find(b=>b.id===i.boardId);if(!b?.active||i.expires<=this.time)return false;if(distance(i,p)<30&&this.count()<this.capacity()){if(i.kind==='egg')this.eggs++;else this.poops++;this.emit('pickup',{kind:i.kind});return false;}return true;});
    if(this.time>=this.nextItem){this.nextItem+=R.itemInterval;this.spawnItem(this.random()<.8?'egg':'poop');}
    if(this.time>=this.nextEgg){this.nextEgg+=15;if(this.character==='chicken'&&this.count()<5){this.eggs++;this.emit('message',{text:'奶鸡下了一颗蛋 · 别问从哪'});}}
    if(this.time>=this.nextRegen){this.nextRegen+=30;this.regenerate();}
    while(this.time>=this.nextPinkCheck){this.nextPinkCheck+=R.pinkCheckInterval;if(this.character==='mouse'&&!this.pinkHunter&&this.random()<R.pinkChance)this.spawnPinkHunter();}
    if(this.pinkHunter){const h=this.pinkHunter;if(this.time>=h.expires)this.pinkHunter=null;else {const d=distance(h,p)||1,step=Math.min(d,R.pinkSpeed*dt);h.angle=Math.atan2(p.y-h.y,p.x-h.x);h.x+=(p.x-h.x)/d*step;h.y+=(p.y-h.y)/d*step;if(distance(h,p)<=p.r+18)this.catch('奶粉追上了你，并且笑得很开心。',h,true);}}
    const e=this.enemy;
    if(this.time>=3&&this.time>=e.stunUntil){
      if(e.target&&(e.target.until<=this.time||distance(e,e.target)<14))e.target=null;
      if(!e.target){
        e.wanderAnchor??={x:e.x,y:e.y};
        // Patrol points are picked in the water; give up on one he cannot reach.
        if(!e.wander||distance(e,e.wander)<12||this.time-(e.wanderSince??0)>8){
          for(let i=0;i<8;i++){e.wander={x:clamp(e.wanderAnchor.x+(this.random()-.5)*R.board*3,20,R.width-20),y:clamp(e.wanderAnchor.y+(this.random()-.5)*R.board*3,20,R.height-20)};if(!this.onSlab(e.wander))break;}
          e.wanderSince=this.time;
        }
      }
      const target=e.target||e.wander;const d=distance(e,target)||1;const speed=this.monsterSpeed()*(e.target?1:.45);this.moveEnemy(e,target,Math.min(d,speed*dt));
      const trap=this.traps.find(t=>distance(t,e)<42);if(trap){e.stunUntil=this.time+3;this.traps=this.traps.filter(t=>t!==trap);this.emit('message',{text:'西格玛踩到奶屎，摔了个大马趴（3 秒）'});this.emit('fall',{x:e.x,y:e.y});}
      if(this.time>=e.stunUntil&&distance(e,p)<=R.arm+p.r)this.catch('西格玛奶蛙给了你一个温暖的拥抱。你没撑住。');
    }
    this.traps=this.traps.filter(t=>t.expires>this.time);this.noises=this.noises.filter(n=>this.time-n.born<1.8);
  }
}
