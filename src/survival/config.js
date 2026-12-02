export const CHARACTERS = [
  {id:'frog',name:'奶蛙',tag:'基础角色',description:'没有技能，靠走位活下去。',color:'#f6d44c'},
  {id:'small',name:'小奶蛙',tag:'静步',description:'静步 2 秒，期间踩水不发声。冷却 10 秒。',color:'#ffe477'},
  {id:'mouse',name:'奶鼠',tag:'移速 +20%',description:'移速 +20%。每 20 秒有 5% 概率引来奶粉追捕，浮板无法阻止奶粉。',color:'#f6d44c'},
  {id:'bean',name:'奶豆',tag:'滚动',description:'向瞄准方向的另一块浮板快速滚动。冷却 15 秒。',color:'#ffe66e'},
  {id:'pink',name:'奶粉',tag:'最后的戏法',description:'仅一次：开启 2 秒逃脱窗口，被抓时大笑脱身；窗口结束变回基础奶蛙。',color:'#f4a6bb'},
  {id:'chicken',name:'奶鸡',tag:'下蛋专家',description:'每 15 秒产生 1 颗奶蛋，携带上限 5。',color:'#f5cf4c'},
  {id:'cat',name:'奶猫',tag:'高跳',description:'按空格跳跃，跳跃高度为其他角色的 1.8 倍。',color:'#ffe879'},
  ...[['dog','奶狗'],['rabbit','奶兔'],['fish','奶鱼'],['soy','豆奶']].map(([id,name])=>({id,name,locked:true,tag:'未拥有',description:'你还没有拥有这个角色。',color:'#adafa2'})),
];
export const PLAYABLE = CHARACTERS.filter(c=>!c.locked);
export const RULES = Object.freeze({width:1800,height:1400,board:100,spacing:175,initialBoardChance:.55,collapse:5,warning:2,regenerate:30,regenerateRadius:200,playerSpeed:165,mouseSpeedMultiplier:1.2,pinkCheckInterval:20,pinkChance:.05,pinkSpeed:350,pinkDuration:8,monsterSpeed:200,arm:48,itemInterval:6,itemLifetime:30,eggSeparation:235,throwSpeed:430,throwLift:110,gravity:980,jumpSpeed:310,catJumpMultiplier:1.342,idleSplash:5});

export const PORTRAITS = {
  frog:new URL('../../references/originals/02-frog.png',import.meta.url).href,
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
