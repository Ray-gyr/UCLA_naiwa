export const CHARACTERS = [
  {id:'frog',name:'奶蛙',tag:'纯靠命',description:'没有技能。只有一颗想活下去的心，和一点点脚气。',color:'#f6d44c'},
  {id:'small',name:'小奶蛙',tag:'憋气',description:'按 E 憋气 2 秒，期间踩水没有声音。冷却 10 秒。憋太久会变紫，所以只有 2 秒。',color:'#ffe477'},
  {id:'mouse',name:'奶鼠',tag:'移速 +20%',description:'跑得比别人快 20%。代价是每 20 秒有 5% 概率被奶粉盯上，浮板也救不了你。',color:'#f6d44c'},
  {id:'bean',name:'奶豆',tag:'滚',description:'按 E 朝准星方向滚到另一块浮板上。冷却 15 秒。滚完会头晕，但不影响操作。',color:'#ffe66e'},
  {id:'pink',name:'奶粉',tag:'装死一次',description:'按 E 装死 2 秒：这时被抓会大笑着逃掉。只能用一次，用完变回普通奶蛙。',color:'#f4a6bb'},
  {id:'chicken',name:'奶鸡',tag:'会下蛋',description:'每 15 秒下一颗奶蛋，最多揣 5 个。不要问是从哪里下的。',color:'#f5cf4c'},
  {id:'cat',name:'奶猫',tag:'高跳',description:'空格跳得比别人高 1.8 倍。猫有九条命，但这里只算一条。',color:'#ffe879'},
  ...[['dog','奶狗'],['rabbit','奶兔'],['fish','奶鱼'],['soy','豆奶']].map(([id,name])=>({id,name,locked:true,tag:'没敢来',description:'它说今晚有事。我们都知道它是怕了。',color:'#adafa2'})),
];
export const PLAYABLE = CHARACTERS.filter(c=>!c.locked);
export const RULES = Object.freeze({width:3000,height:2300,board:160,spacing:280,initialBoardChance:.55,collapse:5,warning:2,regenerate:30,regenerateRadius:320,playerSpeed:165,mouseSpeedMultiplier:1.2,pinkCheckInterval:20,pinkChance:.05,pinkSpeed:350,pinkDuration:8,monsterSpeed:190,monsterRamp:1,monsterSpeedMax:600,monsterRadius:22,arm:48,itemInterval:6,itemLifetime:30,eggSeparation:376,throwSpeed:430,throwLift:110,gravity:980,jumpSpeed:310,catJumpMultiplier:1.342,idleSplash:5});

export const PORTRAITS = {
  frog:new URL('../../references/views/frog/front.webp',import.meta.url).href,
  small:new URL('../../references/originals/04-small.png',import.meta.url).href,
  mouse:new URL('../../references/originals/05-mouse.png',import.meta.url).href,
  bean:new URL('../../references/originals/07-bean.png',import.meta.url).href,
  pink:new URL('../../references/originals/06-pink.png',import.meta.url).href,
  chicken:new URL('../../references/originals/09-chicken.png',import.meta.url).href,
  cat:new URL('../../references/originals/10-cat.png',import.meta.url).href,
  dog:new URL('../../references/originals/08-dog.png',import.meta.url).href,
  rabbit:new URL('../../references/originals/12-rabbit.png',import.meta.url).href,
  fish:new URL('../../references/originals/13-fish.png',import.meta.url).href,
  soy:new URL('../../references/originals/14-soy.png',import.meta.url).href,
};

// Footstep clips cut by scripts/make-survival-steps.mjs: one footfall per STEP_SLOT-second slot.
export const STEP_SOUNDS = {water:new URL('./media/steps-water.wav',import.meta.url).href,slab:new URL('./media/steps-slab.wav',import.meta.url).href};
export const STEP_SLOT = .4;
export const ITEMS = {
  egg:{name:'奶蛋',use:'扔出去吵醒他',icon:new URL('./media/egg.webp',import.meta.url).href},
  poop:{name:'奶屎',use:'让他滑一跤',icon:new URL('./media/poop.webp',import.meta.url).href},
};
