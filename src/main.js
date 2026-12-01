import './style.css';
// 字体 CSS 很大（几百个 unicode-range 分片），异步加载，不挡首屏
import('@fontsource/zcool-kuaile/index.css');

import { FORTUNES, drawFortune, drawGuaranteedSSR, findFortune, chance, pickSfx } from './fortunes.js';
import {
  IMAGES,
  TIER_ODDS,
  TIER_THEME,
  MARQUEE,
  LOADING_LINES,
  YI,
  JI,
  LUCKY_PLACES,
  DROP_LINES,
  FRIEND_BANNER,
  MEME_ABSURDITY,
  SSR_ABSURDITY,
  MERIT_MILESTONES,
  XHS_URL,
  XHS_SHARE_TEXT,
} from './config.js';
import { unlockAudio, playSfx, playRattle, playDing, playWoodFish, isMuted, setMuted } from './audio.js';
import { renderCard } from './card.js';
import { shareCard, platformLinks, downloadBlob, fileName, isWeChat, isMobile, copyText } from './share.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- 本地统计 ----------------
const STATS_KEY = 'naiwa:stats';
// guarantee：下一发必中 SSR；ssrSeen / lastSSR：必中时不重复
// vid：匿名访客 id，只用来让全站统计按人去重（不用 crypto.randomUUID，局域网 http 下没有）
const stats = { draws: 0, merit: 0, ssr: 0, guarantee: false, ssrSeen: [], lastSSR: null, vid: '' };
try {
  Object.assign(stats, JSON.parse(localStorage.getItem(STATS_KEY) || '{}'));
} catch {}
if (!/^[a-z0-9]{8,40}$/.test(stats.vid)) {
  stats.vid = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24);
}
function saveStats() {
  $('statDraws').textContent = stats.draws;
  $('statMerit').textContent = stats.merit;
  $('statSSR').textContent = stats.ssr;
  $('guarantee').hidden = !stats.guarantee;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {}
}
saveStats();

// ---------------- 全站统计 ----------------
function renderGlobal(data) {
  if (!data || !data.enabled) return;
  $('globalStats').hidden = false;
  [
    ['gVisitors', data.visitors],
    ['gUsers', data.users],
    ['gDraws', data.draws],
    ['gSSR', data.ssr],
  ].forEach(([id, n]) => {
    const el = $(id);
    const text = (Number(n) || 0).toLocaleString('en-US');
    if (el.textContent !== text) {
      el.textContent = text;
      retrigger(el, 'bump');
    }
  });
}
function postStats(payload) {
  return fetch('/api/stats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vid: stats.vid, ...payload }),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then(renderGlobal)
    .catch(() => {});
}
// 打开页面就登记一次访问（按 vid 去重），返回的数字已经包含自己，不用刷新才看到 +1
postStats({ event: 'visit' });
function reportDraw(fortune) {
  postStats({ event: 'draw', tier: fortune.tier });
}

// ---------------- 静态内容 ----------------
$('marquee').innerHTML = [...MARQUEE, ...MARQUEE].map((t) => `<span>🐸 ${t}</span>`).join('');
$('oracleImg').src = IMAGES.think.src;
$('dvd').src = IMAGES.nap.src;

// 概率公示：按等级汇总
(function renderOdds() {
  const byTier = {};
  for (const f of FORTUNES) {
    byTier[f.tier] = byTier[f.tier] || { n: 0, p: 0 };
    byTier[f.tier].n++;
    byTier[f.tier].p += chance(f);
  }
  const order = Object.keys(TIER_ODDS);
  const tiers = Object.keys(byTier).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  // 最多两位小数、去掉末尾 0：0.91% / 6.7% / 69.69%
  const pct = (p) => `${+(p * 100).toFixed(2)}%`;
  $('oddsList').innerHTML = tiers
    .map((t) => {
      const label = (TIER_THEME[t] && TIER_THEME[t].label) || t || '？？';
      return `<li><span>${label}（${byTier[t].n} 支）</span><span>${pct(byTier[t].p)}</span></li>`;
    })
    .join('');
})();

// ---------------- 小工具 ----------------
let toastTimer;
function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function floatText(text, x, y, cls = 'merit') {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

// 撒东西（emoji 彩纸）
function confetti(emojis, count = 40, { burst = false } = {}) {
  if (reducedMotion) count = Math.min(count, 6);
  const fx = $('fx');
  const W = window.innerWidth;
  const H = window.innerHeight;
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.textContent = pick(emojis);
    s.style.fontSize = `${20 + Math.random() * 28}px`;
    fx.appendChild(s);
    const x0 = burst ? W / 2 : Math.random() * W;
    const y0 = burst ? H / 2 : -60;
    const x1 = burst ? x0 + (Math.random() - 0.5) * W * 1.4 : x0 + (Math.random() - 0.5) * 200;
    const y1 = burst ? y0 + (Math.random() - 0.3) * H * 1.2 : H + 80;
    const rot = (Math.random() - 0.5) * 1440;
    const anim = s.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${x1}px, ${y1}px) rotate(${rot}deg)`, opacity: burst ? 0 : 1 },
      ],
      {
        duration: 1400 + Math.random() * 1600,
        delay: Math.random() * 400,
        easing: burst ? 'cubic-bezier(0.1, 0.8, 0.3, 1)' : 'cubic-bezier(0.3, 0, 0.7, 1)',
        fill: 'both',
      },
    );
    anim.onfinish = () => s.remove();
  }
}

function retrigger(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// ---------------- 抽签 ----------------
let drawing = false;
let lastId = null;
let current = null; // { fortune, extras, blobPromise, blob }

function makeExtras(fortune) {
  const vibe = fortune.theme.vibe;
  let absurdity;
  if (vibe === 'ssr') absurdity = pick(SSR_ABSURDITY);
  else if (Math.random() < 0.5) absurdity = pick(MEME_ABSURDITY);
  else if (Math.random() < 0.15) absurdity = 100 + Math.floor(Math.random() * 150);
  else absurdity = Math.floor(Math.random() * 100);
  const now = new Date();
  return {
    no: 1 + Math.floor(Math.random() * 99999),
    yi: pick(YI),
    ji: pick(JI),
    place: pick(LUCKY_PLACES),
    absurdity,
    host: location.host || 'ucla-naiwa',
    date: now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }),
    drop: Math.random() < 0.1 ? pick(DROP_LINES) : '',
  };
}

async function draw() {
  unlockAudio(); // 必须同步在点击里
  if (drawing) return;
  drawing = true;
  const btn = $('drawBtn');
  btn.disabled = true;
  btn.textContent = '摇签中…';
  closeResult(false);

  let fortune = null;
  if (stats.guarantee) fortune = drawGuaranteedSSR(stats.ssrSeen, stats.lastSSR);
  const guaranteed = !!fortune;
  if (!fortune) fortune = drawFortune(lastId);
  lastId = fortune.id;
  document.documentElement.style.setProperty('--tier', fortune.theme.color);

  const tube = $('tube');
  const shakeMs = reducedMotion ? 500 : 1700;
  tube.classList.add('shaking');
  playRattle(shakeMs - 100);

  const lines = [...LOADING_LINES].sort(() => Math.random() - 0.5);
  const loading = $('loading');
  let li = 0;
  loading.textContent = lines[li++];
  const ticker = setInterval(() => (loading.textContent = lines[li++ % lines.length]), 340);

  await sleep(shakeMs);
  clearInterval(ticker);
  tube.classList.remove('shaking');
  retrigger($('flyStick'), 'fly');
  loading.textContent = guaranteed
    ? '功德兑现！奶蛙在天之灵亲自出手！'
    : fortune.theme.vibe === 'doom'
      ? '……出签了，你先坐稳。'
      : '出签了！！！';
  await sleep(reducedMotion ? 100 : 450);

  stats.draws++;
  if (fortune.tier === 'SSR') {
    stats.ssr++;
    stats.lastSSR = fortune.id;
    if (!stats.ssrSeen.includes(fortune.id)) stats.ssrSeen.push(fortune.id);
    stats.guarantee = false; // 自然出货也算兑现
  }
  saveStats();
  reportDraw(fortune);

  showResult(fortune, makeExtras(fortune));
  drawing = false;
  btn.disabled = false;
  btn.textContent = '🙏 再求一签 🙏';
}

function showResult(fortune, extras, { quiet = false } = {}) {
  const theme = fortune.theme;
  const result = $('result');
  result.dataset.vibe = theme.vibe;
  document.documentElement.style.setProperty('--tier', theme.color);
  document.documentElement.style.setProperty('--tier-ink', theme.ink);

  $('rTier').textContent = theme.label;
  $('rMood').textContent = `「${theme.mood}」`;
  $('rName').textContent = fortune.name || fortune.title;
  $('rImg').src = fortune.image.src;
  $('rImg').alt = fortune.image.alt;
  $('rText').textContent = fortune.text;
  $('rYi').textContent = extras.yi;
  $('rJi').textContent = extras.ji;
  $('rPlace').textContent = extras.place;
  $('rAbs').textContent = `${extras.absurdity}%`;
  $('rAbsBar').style.width = '0';
  $('rDrop').hidden = !extras.drop;
  $('rDrop').textContent = extras.drop ? `🐸 ${extras.drop}` : '';

  const links = platformLinks(fortune);
  $('shareX').href = links.x;
  $('shareWeibo').href = links.weibo;
  $('shareFb').href = links.facebook;

  // 从 display:none 切回来会自动重播入场动画；已经开着的话先关再开
  result.hidden = true;
  void result.offsetWidth;
  result.hidden = false;
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => {
    $('rAbsBar').style.width = `${Math.min(extras.absurdity, 100)}%`;
    $('resultCard').focus({ preventScroll: true });
  });

  // 预先生成签图：Safari 要求 navigator.share 紧跟点击，不能点了再慢慢画
  const entry = { fortune, extras, blob: null, blobPromise: null };
  entry.blobPromise = renderCard(fortune, extras)
    .then((b) => (entry.blob = b))
    .catch((e) => {
      console.error(e);
      return null;
    });
  current = entry;

  if (quiet) return;

  // 音效 + 特效
  playDing(theme.vibe === 'ssr' || theme.vibe === 'lucky');
  setTimeout(() => playSfx(pickSfx(fortune)), 180);

  if (theme.vibe === 'ssr') {
    retrigger($('ssrBanner'), 'show');
    document.body.classList.add('ssr-mode');
    setTimeout(() => document.body.classList.remove('ssr-mode'), 3500);
    confetti(['🌈', '🐸', '✨', '💎', '🧋', '👑', '🎓'], 90, { burst: true });
    setTimeout(() => confetti(['🌈', '🐸', '✨', '💎'], 60), 500);
  } else if (theme.vibe === 'lucky') {
    confetti(['🐸', '🧋', '🎓', '✨', '💯', '🍪'], 50);
  } else if (theme.vibe === 'doom') {
    if (!reducedMotion) retrigger(document.body, 'quake');
    retrigger($('jiStamp'), 'show');
    confetti(['💀', '🌧️', '📉', '🪦', '😭'], 26);
  } else {
    confetti(['🧋', '🐸', '🙂'], 20);
  }
  if (navigator.vibrate && theme.vibe !== 'meh') navigator.vibrate(theme.vibe === 'doom' ? [80, 60, 200] : 60);
}

function closeResult(returnFocus = true) {
  const result = $('result');
  if (result.hidden) return;
  result.hidden = true;
  document.body.classList.remove('modal-open');
  if (returnFocus) $('drawBtn').focus({ preventScroll: true });
}

// ---------------- 导出 & 分享 ----------------
let previewUrl = null;

async function getBlob() {
  if (!current) return null;
  return current.blob || (await current.blobPromise);
}

async function openPreview(blob, hint) {
  if (!blob) return toast('签图生成失败了，奶蛙也不知道为什么 🥲');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(blob);
  $('previewImg').src = previewUrl;
  $('previewHint').textContent = hint;
  $('preview').hidden = false;
  $('btnDownload').hidden = isWeChat; // 微信里下载没用，只能长按
  document.querySelector('.preview-inner').focus({ preventScroll: true });
}

async function onExport() {
  const blob = await getBlob();
  const hint = isWeChat
    ? '👇 长按图片 →「保存图片」或「发送给朋友」'
    : isMobile
      ? '👇 长按图片保存到相册，或点下载'
      : '右键另存为，或者点下面的下载';
  openPreview(blob, hint);
}

async function onShare() {
  if (!current) return;
  const fortune = current.fortune;
  if (isWeChat) {
    const blob = await getBlob();
    return openPreview(blob, '微信不让网页直接分享 😤 长按图片发给朋友，或点右上角 ··· 分享链接');
  }
  // 签图通常早就画好了，这里尽量不 await，保住 Safari 的点击手势
  const blob = current.blob || (await current.blobPromise);
  const result = await shareCard(fortune, blob);
  const msg = {
    shared: '分享成功，功德 +10 🙏',
    'shared-link': '链接已分享，功德 +5',
    'copied-image': '签图已复制到剪贴板，直接粘贴就行 📋',
    'copied-text': '链接和文案已复制 📋',
    downloaded: '浏览器不支持分享，已经帮你下载签图了',
    cancelled: '不分享也行，奶蛙表示理解',
    failed: '分享失败了，试试导出签图吧',
  }[result];
  if (msg) toast(msg);
  if (result === 'shared') addMerit(10);
  if (result === 'shared-link') addMerit(5);
}

$('drawBtn').addEventListener('click', draw);
$('btnAgain').addEventListener('click', draw);
$('btnExport').addEventListener('click', onExport);
$('btnShare').addEventListener('click', onShare);
$('resultClose').addEventListener('click', () => closeResult());
$('result').addEventListener('click', (e) => {
  if (e.target === $('result')) closeResult();
});
$('btnDownload').addEventListener('click', async () => {
  const blob = await getBlob();
  if (blob && current) downloadBlob(blob, fileName(current.fortune));
});
const closePreview = () => {
  $('preview').hidden = true;
  $('resultCard').focus({ preventScroll: true });
};
$('previewClose').addEventListener('click', closePreview);
$('preview').addEventListener('click', (e) => {
  if (e.target === $('preview')) closePreview();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('preview').hidden) closePreview();
  else closeResult();
});

// ---------------- 静音 ----------------
function renderMute() {
  $('mute').textContent = isMuted() ? '🔇' : '🔊';
}
renderMute();
$('mute').addEventListener('click', () => {
  unlockAudio();
  setMuted(!isMuted());
  renderMute();
  toast(isMuted() ? '已静音（奶蛙很伤心）' : '声音开了，注意周围的人');
});

// ---------------- 小红书讣告入口 ----------------
$('xhsLink').href = XHS_URL;
$('xhsLink').addEventListener('click', async (e) => {
  if (!isWeChat) return; // 手机浏览器会自己唤起小红书 App / 网页，电脑直接开网页
  e.preventDefault();
  const ok = await copyText(XHS_SHARE_TEXT);
  toast(ok ? '微信不让跳小红书 😤 口令已复制，打开小红书 App 就能看到' : '微信不让跳小红书，请点右上角 ··· 用浏览器打开', 4000);
});

// ---------------- 朋友分享进来的 ?sign= ----------------
(function friendSign() {
  const id = new URLSearchParams(location.search).get('sign');
  const f = id && findFortune(id);
  if (!f) return;
  const banner = $('friendBanner');
  banner.textContent = FRIEND_BANNER(f.title);
  banner.hidden = false;
  banner.addEventListener('click', () => {
    unlockAudio();
    showResult(f, makeExtras(f));
  });
})();

// ---------------- 彩蛋：敲奶蛙积功德 ----------------
const BUBBLES = [
  '功德 +1',
  '别敲了，在想了在想了',
  '奶蛙觉得你今天会选到好课',
  '奶蛙觉得你今天不会选到好课',
  '敲一下 GPA +0.0001',
  '你再敲我就去 Boelter 了',
  '安迪？',
  '奶蛙正在思考你的命运',
  '想不出来，再敲一下',
];
let bubbleIdx = 0;

// 气泡待机时两句循环，第二句提示可以点（不然没人知道能敲）
const IDLE_BUBBLES = ['奶蛙正在思考你的命运', '👆 点我攒功德'];
let idleIdx = 0;
let bubbleHoldUntil = 0;
function setBubble(text, holdMs = 3500) {
  $('bubble').textContent = text;
  $('oracle').classList.remove('hint');
  bubbleHoldUntil = Date.now() + holdMs;
}
setInterval(() => {
  if (Date.now() < bubbleHoldUntil) return;
  idleIdx = (idleIdx + 1) % IDLE_BUBBLES.length;
  $('bubble').textContent = IDLE_BUBBLES[idleIdx];
  const oracle = $('oracle');
  if (idleIdx === 1) retrigger(oracle, 'hint');
  else oracle.classList.remove('hint');
}, 2200);

// 加功德，并检查有没有跨过里程碑（每 100 一轮；分享一次 +10 也可能跨过）
function addMerit(n) {
  const before = stats.merit;
  stats.merit += n;
  const hit = MERIT_MILESTONES.filter(
    (m) => Math.floor((before - m.at) / 100) < Math.floor((stats.merit - m.at) / 100),
  ).pop();
  if (hit) {
    setBubble(hit.msg, 5000);
    if (hit.guarantee) {
      stats.guarantee = true;
      toast(`🌈 ${hit.msg} 🌈`, 4000);
      playSfx('laugh');
      confetti(['🌈', '🙏', '🐸', '🪷', '✨'], 70, { burst: true });
    } else {
      toast(hit.msg, 3000);
      playSfx('gaga', { volume: 0.8 });
      confetti(['🙏', '🐸', '🪷'], 30);
    }
  }
  saveStats();
  return hit;
}

$('oracle').addEventListener('click', (e) => {
  unlockAudio();
  floatText('功德 +1', e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight / 2);
  const hit = addMerit(1);
  // 平时是木鱼声，偶尔冒一句变调安迪
  if (!hit) {
    if (Math.random() < 0.08) playSfx('andy', { rate: 0.75 + Math.random() * 0.7, volume: 0.8 });
    else playWoodFish();
    // 敲的时候气泡换成吐槽，停手几秒后回到待机循环
    if (stats.merit % 3 === 0) setBubble(BUBBLES[++bubbleIdx % BUBBLES.length]);
    else bubbleHoldUntil = Date.now() + 3500;
  }
});

// ---------------- 彩蛋：狂点标题 → 倒反天罡 ----------------
let titleClicks = 0;
let titleTimer;
$('title').addEventListener('click', () => {
  titleClicks++;
  clearTimeout(titleTimer);
  titleTimer = setTimeout(() => (titleClicks = 0), 1500);
  if (titleClicks < 7) return;
  titleClicks = 0;
  toast('倒反天罡！！！');
  document.body.classList.remove('unflip');
  document.body.classList.add('flipped');
  setTimeout(() => {
    document.body.classList.replace('flipped', 'unflip');
  }, 3500);
});

// ---------------- 彩蛋：DVD 屏保式乱飞的打盹奶蛙 ----------------
(function dvd() {
  const el = $('dvd');
  const size = 78;
  let x = Math.random() * (window.innerWidth - size);
  let y = Math.random() * (window.innerHeight - size);
  let vx = 1.4;
  let vy = 1.1;
  let spin = 0;
  const place = () => (el.style.transform = `translate(${x}px, ${y}px) rotate(${spin}deg)`);
  if (reducedMotion) {
    x = window.innerWidth - size - 10;
    y = window.innerHeight - size - 10;
    place();
  } else {
    const step = () => {
      const maxX = window.innerWidth - size;
      const maxY = window.innerHeight - size;
      x += vx;
      y += vy;
      let hitX = false;
      let hitY = false;
      if (x <= 0 || x >= maxX) {
        vx = -vx;
        x = Math.max(0, Math.min(x, maxX));
        hitX = true;
      }
      if (y <= 0 || y >= maxY) {
        vy = -vy;
        y = Math.max(0, Math.min(y, maxY));
        hitY = true;
      }
      if (hitX && hitY) {
        toast('奶蛙撞到角了！！！今日运势 +1');
        confetti(['🐸', '✨'], 20);
      }
      spin += vx * 0.6;
      place();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  el.addEventListener('click', () => {
    unlockAudio();
    playSfx('andy', { rate: 0.55, volume: 0.7 });
    toast(pick(['嘘，奶蛙在睡觉 💤', '奶蛙：再睡五分钟', '奶蛙梦到了早八，吓醒了', '别戳了，在梦游讲堂']));
    vx *= 1.6;
    vy *= 1.6;
    setTimeout(() => {
      vx /= 1.6;
      vy /= 1.6;
    }, 1500);
  });
})();

// ---------------- 彩蛋：鼠标拖尾小青蛙（只在电脑上） ----------------
if (!reducedMotion && window.matchMedia('(pointer: fine)').matches) {
  let last = 0;
  window.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - last < 70) return;
    last = now;
    floatText(pick(['🐸', '🧋', '✨']), e.clientX + 6, e.clientY + 6, 'trail');
  });
}

// ---------------- 彩蛋：切走标签页 ----------------
const realTitle = document.title;
document.addEventListener('visibilitychange', () => {
  document.title = document.hidden ? '奶蛙想你了 🥺 快回来抽签' : realTitle;
});
