// Headless balance simulator for 奶蛙水上逃生 (src/survival/engine.js).
// Bots play the real engine knowing only what a player can see (fog ≈ 1000 units, 78° view),
// with reaction delay, limited turning and aim error. Skill runs from 0 (novice) to 1 (expert).
//
//   node scripts/survival-sim.mjs                           current RULES, three skill levels
//   node scripts/survival-sim.mjs --base 260 --ramp 3 --max 520
//   node scripts/survival-sim.mjs --calibrate 17            skill whose median matches a real median
//   node scripts/survival-sim.mjs --sweep --skill 0.5       grid of base × ramp
//   options: --runs N  --character frog  --skill s
import {SurvivalGame,distance} from '../src/survival/engine.js';
import {RULES as R} from '../src/survival/config.js';

const DT=1/60,CAP=600,FOV_HALF=.68+.25; // half of 78° plus glances to the side
const NOVICE={reaction:.38,turn:3,aimNoise:.4,vision:800,leaveAt:3.5,eggs:0,poop:0,aware:0,pickNoise:220,hesitate:.06,jump:.15,jumpError:30};
const EXPERT={reaction:.2,turn:7,aimNoise:.1,vision:1000,leaveAt:3.8,eggs:1,poop:.9,aware:1,pickNoise:30,hesitate:0,jump:1,jumpError:8};
export const skill=s=>Object.fromEntries(Object.keys(NOVICE).map(k=>[k,NOVICE[k]+(EXPERT[k]-NOVICE[k])*s]));
export const rng=seed=>{let s=(seed*2654435761)>>>0||1;return ()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

const inside=(b,p)=>{const dx=p.x-b.x,dy=p.y-b.y,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0);return Math.abs(dx*c+dy*s)<=R.board/2&&Math.abs(-dx*s+dy*c)<=R.board/2;};
const edge=(b,inset,step=8)=>{const h=R.board/2-inset,c=Math.cos(b.angle||0),s=Math.sin(b.angle||0),out=[];
  for(let t=-h;t<=h;t+=step)for(const [u,v] of [[t,-h],[t,h],[-h,t],[h,t]])out.push({x:b.x+u*c-v*s,y:b.y+u*s+v*c});return out;};
// Shortest hop: take off just inside `here`'s edge, land a little inside `to`.
function hop(here,to){let best=null;const B=edge(to,14);for(const a of edge(here,6))for(const b of B){const d=distance(a,b);if(!best||d<best.d)best={A:a,B:b,d};}
  const ux=(best.B.x-best.A.x)/best.d,uy=(best.B.y-best.A.y)/best.d;return {...best,ux,uy};}
const jumpRange=character=>{const v=R.jumpSpeed*(character==='cat'?R.catJumpMultiplier:1);return 2*v/R.gravity*R.playerSpeed*(character==='mouse'?R.mouseSpeedMultiplier:1);};

class Bot{
  constructor(g,P,random){this.g=g;this.P=P;this.r=random;this.face=-Math.PI/2;this.want=null;this.target=null;this.next=0;this.pauseUntil=0;
    this.sigma=null;this.leaveAt=null;this.goAt=0;this.thrownOn=null;this.poopedOn=null;this.lastThrow=-9;}
  gauss(){return (this.r()+this.r()+this.r()-1.5)*1.4;}
  see(){const g=this.g,e=g.enemy,p=g.player,d=distance(e,p);
    const onBoard=!!g.boardAt(p),ang=Math.abs(wrap(Math.atan2(e.y-p.y,e.x-p.x)-this.face));
    // On a board players stop and look around; while running they only see what is ahead.
    if(d<this.P.vision&&(onBoard||ang<FOV_HALF))this.sigma={x:e.x,y:e.y,t:g.time};}
  sigmaNear(within,age=3){return this.sigma&&this.g.time-this.sigma.t<age&&distance(this.sigma,this.g.player)<within;}
  pick(current){const g=this.g,p=g.player,P=this.P;let best=null;
    for(const b of g.boards){if(!b.active||b===current)continue;const d=distance(b,p);if(d>P.vision)continue;
      const travel=Math.max(0,d-R.board/2);
      if(b.steppedAt!==null&&g.time-b.steppedAt>R.collapse-1.5-travel/R.playerSpeed)continue;
      let cost=travel+(b.steppedAt!==null?400:0)+this.r()*P.pickNoise;
      if(current&&d<330&&P.jump>.5&&hop(current,b).d<jumpRange(g.character)-4)cost-=260*P.aware;
      if(g.items.some(i=>i.boardId===b.id)&&g.count()<g.capacity())cost-=80*P.aware;
      if(this.sigma&&g.time-this.sigma.t<5){const s=this.sigma,ds=distance(b,s);cost+=P.aware*700*Math.max(0,1-ds/550);
        // Avoid running past him: distance from sigma to the path p→b.
        const vx=b.x-p.x,vy=b.y-p.y,u=Math.max(0,Math.min(1,((s.x-p.x)*vx+(s.y-p.y)*vy)/(vx*vx+vy*vy||1)));
        cost+=P.aware*500*Math.max(0,1-Math.hypot(p.x+vx*u-s.x,p.y+vy*u-s.y)/300);}
      if(!best||cost<best.cost)best={b,cost};}
    return best?.b||null;}
  throwAt(kind,pt){const g=this.g,p=g.player,P=this.P,a=Math.atan2(pt.y-p.y,pt.x-p.x)+this.gauss()*P.aimNoise,d=Math.min(290,distance(pt,p))*(1+this.gauss()*P.aimNoise*.5);
    if(g.throw(kind,{x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d}))this.lastThrow=g.time;}
  // Lure: land the egg far from him and far from where we are heading.
  lure(){const g=this.g,p=g.player,s=this.sigma||g.enemy,to=this.target||p;let best=null;
    for(let i=0;i<8;i++){const a=i*Math.PI/4,L={x:p.x+Math.cos(a)*290,y:p.y+Math.sin(a)*290},v=distance(L,s)+distance(L,to);if(!best||v>best.v)best={L,v};}
    this.throwAt('egg',best.L);}
  think(){const g=this.g,p=g.player,P=this.P,t=g.time;this.see();
    if(this.r()<P.hesitate){this.pauseUntil=t+.6;return;}
    const board=g.boardAt(p);
    if(board){
      if(this.target===board||!this.target){this.target=null;
        if(this.leaveAt===null||this.leaveBoard!==board){this.leaveBoard=board;this.leaveAt=board.steppedAt+P.leaveAt+this.gauss()*.3;this.goAt=Infinity;this.watching=this.r()<P.aware;}
        // Watching him: go as soon as he is far away, instead of waiting for the board to flash.
        if(this.watching&&t-board.steppedAt>1.2&&t<this.leaveAt&&!this.sigmaNear(480,.6))this.leaveAt=t;
        // Poop on him while he waits at the edge.
        if(this.poopedOn!==board&&g.poops>0&&this.sigmaNear(260,.5)&&this.r()<P.poop){this.poopedOn=board;this.throwAt('poop',this.sigma);}
        if(t>=this.leaveAt){
          if(this.thrownOn!==board&&g.eggs>0&&this.r()<P.eggs*(this.sigmaNear(700)?1:.4)){this.thrownOn=board;this.target=this.pick(board);this.lure();this.target=null;this.goAt=t+.6;}
          else if(this.goAt===Infinity)this.goAt=t;
          if(t>=this.goAt){this.target=this.pick(board);this.plan=null;
            // Walk to the nearest corner, take a short run-up and jump: no splash at all.
            if(this.target&&distance(this.target,p)<330&&this.r()<P.jump){const h=hop(board,this.target);
              if(h.d<jumpRange(g.character)-4){let back=30;while(back>0&&!inside(board,{x:h.A.x-h.ux*back,y:h.A.y-h.uy*back}))back-=5;
                this.plan={stage:'walk',start:{x:h.A.x-h.ux*back,y:h.A.y-h.uy*back},ux:h.ux,uy:h.uy,at:Math.max(0,back+this.gauss()*P.jumpError)};}}}
        }
        if(!this.target){const d=distance(board,p);this.want=d>25?Math.atan2(board.y-p.y,board.x-p.x):null;return;}
      }
    }
    if(this.target&&(!this.target.active||(this.target.steppedAt!==null&&t-this.target.steppedAt>R.collapse-R.warning)))this.target=this.pick(board);
    if(!this.target&&!board)this.target=this.pick(null);
    // In the water and he is coming: egg him away or drop poop in his path.
    if(!board&&this.sigmaNear(380,.4)&&t-this.lastThrow>1.2){
      if(g.eggs>0&&this.r()<P.eggs)this.lure();else if(g.poops>0&&this.r()<P.poop)this.throwAt('poop',{x:(this.sigma.x+p.x)/2,y:(this.sigma.y+p.y)/2});}
    const pl=this.plan;if(pl&&board){this.want=pl.stage==='walk'?Math.atan2(pl.start.y-p.y,pl.start.x-p.x):Math.atan2(pl.uy,pl.ux);return;}
    const goal=this.target||(this.wanderTo??={x:R.width*(.2+.6*this.r()),y:R.height*(.2+.6*this.r())});
    if(!this.target&&distance(goal,p)<60)this.wanderTo=null;
    this.want=Math.atan2(goal.y-p.y,goal.x-p.x)+(this.plan?0:this.gauss()*P.aimNoise*.35);}
  input(){const g=this.g;if(g.time>=this.next){this.think();this.next=g.time+this.P.reaction*(.7+.6*this.r());}
    if(this.want===null||g.time<this.pauseUntil)return {x:0,y:0};
    const diff=wrap(this.want-this.face),turn=this.P.turn*DT;this.face+=Math.max(-turn,Math.min(turn,diff));
    // Hold W and steer with the mouse: you only run once roughly facing the way.
    if(Math.abs(diff)>1.2)return {x:0,y:0};
    let jump=false;const p=g.player,pl=this.plan;
    if(pl?.stage==='walk'&&distance(p,pl.start)<6){pl.stage='run';this.want=Math.atan2(pl.uy,pl.ux);}
    // Late press still jumps, but the first step in the water has already splashed.
    if(pl?.stage==='run'&&!g.airborne&&((p.x-pl.start.x)*pl.ux+(p.y-pl.start.y)*pl.uy>=pl.at||!g.boardAt(p))){jump=true;this.plan=null;}
    return {x:Math.cos(this.face),y:Math.sin(this.face),jump};}
}

export function play(seed,P,tuning={},character='frog'){
  const g=new SurvivalGame(character,rng(seed*7+1));Object.assign(g.tuning,tuning);const bot=new Bot(g,P,rng(seed*13+5));
  while(g.alive&&g.time<CAP)g.update(DT,bot.input());return g.time;}
export function stats(times){const s=[...times].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];
  return {p10:q(.1),p25:q(.25),median:q(.5),p75:q(.75),p90:q(.9),capped:s.filter(x=>x>=CAP).length/s.length};}
export const run=(P,tuning,runs,character)=>stats(Array.from({length:runs},(_,i)=>play(i+1,P,tuning,character)));
const fmt=x=>x.toFixed(0).padStart(4);
const line=(label,st)=>`${label.padEnd(16)} p10${fmt(st.p10)}  p25${fmt(st.p25)}  median${fmt(st.median)}  p75${fmt(st.p75)}  p90${fmt(st.p90)}${st.capped?`  (${(st.capped*100).toFixed(0)}% hit ${CAP}s cap)`:''}`;

if(import.meta.url===`file:///${process.argv[1].replace(/\\/g,'/')}`||import.meta.url===`file://${process.argv[1]}`){
  const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:(process.argv[i+1]??true);};
  const runs=+arg('runs',300),character=arg('character','frog');
  const tuning={base:+arg('base',R.monsterSpeed),ramp:+arg('ramp',R.monsterRamp),max:+arg('max',R.monsterSpeedMax)};
  if(arg('calibrate',null)){const goal=+arg('calibrate');let lo=0,hi=1;
    for(let i=0;i<7;i++){const s=(lo+hi)/2,m=run(skill(s),tuning,runs,character).median;console.log(`skill ${s.toFixed(3)} → median ${m.toFixed(1)}s`);if(m<goal)lo=s;else hi=s;}
    console.log(`skill ≈ ${((lo+hi)/2).toFixed(3)} gives a median of ${goal}s at base ${tuning.base}, ramp ${tuning.ramp}`);}
  else if(arg('sweep',null)){const s=+arg('skill',.5);
    console.log(`skill ${s}, ${runs} runs each, max ${tuning.max}`);
    for(const base of String(arg('bases','200,230,260,290,320')).split(',').map(Number))for(const ramp of String(arg('ramps','0,1,2,3,4,6')).split(',').map(Number))
      console.log(line(`base ${base} +${ramp}/s`,run(skill(s),{...tuning,base,ramp},runs,character)));}
  else{console.log(`base ${tuning.base}, ramp ${tuning.ramp}/s, max ${tuning.max}, ${character}, ${runs} runs`);
    for(const [name,s] of [['novice 0',0],['normal 0.5',.5],['expert 1',1]])console.log(line(name,run(skill(s),tuning,runs,character)));}
}
