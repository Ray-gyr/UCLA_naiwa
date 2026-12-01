// 用 canvas 手绘导出签图（1080×1440，3:4，适配小红书/朋友圈）
// 画字前必须等字体加载完，否则导出的是系统默认字体。

const W = 1080;
const H = 1440;
const FONT = '"ZCOOL KuaiLe", "PingFang SC", "Microsoft YaHei", sans-serif';

const imgCache = new Map();
function loadImage(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
  imgCache.set(src, p);
  return p;
}

const NO_LINE_START = '，。！？、；：）」』”’…—·,.!?;:)%';

// 中英混排换行：英文单词不拆开，行首不出现标点
function wrap(ctx, text, maxW) {
  const tokens = text.match(/[A-Za-z0-9][A-Za-z0-9.'’\-]*|\s+|./gu) || [];
  const lines = [];
  let line = '';
  for (const tok of tokens) {
    const candidate = line + tok;
    if (ctx.measureText(candidate).width <= maxW || !line.trim()) {
      line = candidate;
      continue;
    }
    if (NO_LINE_START.includes(tok[0])) {
      // 标点挂在行尾（允许轻微超出）
      line = candidate;
      continue;
    }
    lines.push(line.trimEnd());
    line = /^\s+$/.test(tok) ? '' : tok;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 粗黑边 + 硬阴影的「新粗野主义」方块
function brutalBox(ctx, x, y, w, h, fill, { r = 24, shadow = 12, line = 6 } = {}) {
  ctx.save();
  roundRect(ctx, x + shadow, y + shadow, w, h, r);
  ctx.fillStyle = '#111';
  ctx.fill();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = '#111';
  ctx.stroke();
  ctx.restore();
}

function rainbow(ctx, x0, x1) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  ['#ff2bd6', '#ff8a00', '#ffe600', '#29e06b', '#2bb8ff', '#8b5cff'].forEach((c, i, a) =>
    g.addColorStop(i / (a.length - 1), c),
  );
  return g;
}

export async function renderCard(fortune, extras) {
  const { no, yi, ji, place, absurdity, host, date } = extras;
  const theme = fortune.theme;
  const isSSR = theme.vibe === 'ssr';
  const isDoom = theme.vibe === 'doom';

  const allText =
    'UCLA奶蛙神社求签结果No.宜忌幸运地点抽象指数本签文不构成任何选课建议奶蛙认证假一赔十自己去抽' +
    fortune.title +
    fortune.text +
    theme.mood +
    yi +
    ji +
    place +
    host +
    date +
    '0123456789%';
  try {
    await Promise.all([
      document.fonts.load(`120px "ZCOOL KuaiLe"`, allText),
      document.fonts.ready,
    ]);
  } catch {}

  const img = await loadImage(fortune.image.src);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';

  // ---- 背景：黄色 + 网点 ----
  ctx.fillStyle = isDoom ? '#c9b8ff' : '#ffe14a';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = isDoom ? 'rgba(43,10,61,0.18)' : 'rgba(255,140,0,0.22)';
  for (let y = 0; y < H; y += 36) {
    for (let x = (y / 36) % 2 ? 18 : 0; x < W; x += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- 主面板 ----
  brutalBox(ctx, 44, 40, W - 100, 1330, '#fffbea', { r: 36, shadow: 18, line: 8 });

  // 页眉
  ctx.fillStyle = '#111';
  ctx.font = `40px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('UCLA 奶蛙神社 · 求签结果', 88, 122);
  ctx.textAlign = 'right';
  ctx.fillText(`No.${String(no).padStart(5, '0')}`, W - 100, 122);
  ctx.fillRect(88, 146, W - 188, 6);

  // 等级徽章
  ctx.font = `64px ${FONT}`;
  ctx.textAlign = 'left';
  const badgeW = ctx.measureText(theme.label).width + 80;
  brutalBox(ctx, 88, 176, badgeW, 100, theme.color, { r: 50, shadow: 8, line: 6 });
  if (isSSR) {
    roundRect(ctx, 88, 176, badgeW, 100, 50);
    ctx.fillStyle = rainbow(ctx, 88, 88 + badgeW);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#111';
    ctx.stroke();
  }
  ctx.fillStyle = isSSR ? '#111' : theme.ink;
  ctx.fillText(theme.label, 128, 250);

  // 心情小字（歪的）
  ctx.save();
  ctx.translate(88 + badgeW + 40, 240);
  ctx.rotate(-0.08);
  ctx.font = `52px ${FONT}`;
  ctx.fillStyle = isDoom ? '#7a1fa2' : '#ff2b6a';
  ctx.fillText(`「${theme.mood}」`, 0, 0);
  ctx.restore();

  // 签名：艺术字
  let nameSize = 128;
  ctx.font = `${nameSize}px ${FONT}`;
  while (ctx.measureText(fortune.name).width > W - 220 && nameSize > 60) {
    nameSize -= 6;
    ctx.font = `${nameSize}px ${FONT}`;
  }
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  const nameY = 410;
  ctx.fillStyle = '#111';
  ctx.fillText(fortune.name, W / 2 + 8, nameY + 8);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#111';
  ctx.strokeText(fortune.name, W / 2, nameY);
  const nameW = ctx.measureText(fortune.name).width;
  ctx.fillStyle = isSSR
    ? rainbow(ctx, W / 2 - nameW / 2, W / 2 + nameW / 2)
    : isDoom
      ? theme.ink
      : theme.color;
  ctx.fillText(fortune.name, W / 2, nameY);

  // ---- 奶蛙图（拍立得，歪着贴）----
  ctx.save();
  ctx.translate(330, 700);
  ctx.rotate(-0.05);
  brutalBox(ctx, -250, -250, 500, 540, '#fff', { r: 12, shadow: 12, line: 6 });
  const box = 460;
  const s = Math.max(box / img.width, box / img.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-230, -230, box, box);
  ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(-230, -230, box, box);
  ctx.drawImage(img, -230 + (box - img.width * s) / 2, -230 + (box - img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
  ctx.font = `30px ${FONT}`;
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center';
  ctx.fillText(fortune.image.alt, 0, 270);
  // 胶带（竖着贴在左边框上，避开签名）
  ctx.translate(-250, -40);
  ctx.rotate(1.35);
  ctx.fillStyle = 'rgba(255,90,160,0.8)';
  ctx.fillRect(-75, -22, 150, 44);
  ctx.restore();

  // ---- 右侧：宜 / 忌 / 幸运地点 / 抽象指数 ----
  const colX = 620;
  const colW = W - 100 - colX;
  let cy = 470;
  const tag = (label, color, text) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(colX + 30, cy - 14, 30, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#111';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `36px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, colX + 30, cy);
    ctx.restore();
    ctx.font = `34px ${FONT}`;
    ctx.fillStyle = '#111';
    ctx.textAlign = 'left';
    const lines = wrap(ctx, text, colW - 76);
    lines.forEach((l, i) => ctx.fillText(l, colX + 76, cy + i * 44));
    cy += Math.max(1, lines.length) * 44 + 34;
  };
  tag('宜', '#20c46b', yi);
  tag('忌', '#ff3b30', ji);

  ctx.font = `30px ${FONT}`;
  ctx.fillStyle = '#666';
  ctx.textAlign = 'left';
  ctx.fillText('幸运地点', colX, cy);
  cy += 44;
  ctx.font = `34px ${FONT}`;
  ctx.fillStyle = '#111';
  const pl = wrap(ctx, place, colW);
  pl.forEach((l, i) => ctx.fillText(l, colX, cy + i * 44));
  cy += pl.length * 44 + 30;

  ctx.font = `30px ${FONT}`;
  ctx.fillStyle = '#666';
  ctx.fillText('抽象指数', colX, cy);
  ctx.font = `44px ${FONT}`;
  ctx.fillStyle = '#ff2b6a';
  ctx.textAlign = 'right';
  ctx.fillText(`${absurdity}%`, colX + colW, cy + 4);
  cy += 22;
  roundRect(ctx, colX, cy, colW, 30, 15);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#111';
  ctx.stroke();
  ctx.save();
  roundRect(ctx, colX, cy, colW, 30, 15);
  ctx.clip();
  ctx.fillStyle = rainbow(ctx, colX, colX + colW);
  ctx.fillRect(colX, cy, (colW * Math.min(absurdity, 100)) / 100, 30);
  ctx.restore();
  if (absurdity > 100) {
    ctx.font = `26px ${FONT}`;
    ctx.fillStyle = '#ff2b6a';
    ctx.textAlign = 'left';
    ctx.fillText('（已爆表）', colX, cy + 66);
  }

  // ---- 神谕 ----
  let textSize = 46;
  let textLines;
  for (;;) {
    ctx.font = `${textSize}px ${FONT}`;
    textLines = wrap(ctx, fortune.text, W - 280);
    if (textLines.length <= 3 || textSize <= 32) break;
    textSize -= 4;
  }
  const lineH = Math.round(textSize * 1.42);
  const boxY = 1030;
  const boxH = Math.max(190, 60 + textLines.length * lineH);
  brutalBox(ctx, 96, boxY, W - 208, boxH, isDoom ? '#2b0a3d' : '#fff', { r: 24, shadow: 10, line: 6 });
  ctx.fillStyle = isDoom ? '#b6ff3b' : '#111';
  ctx.textAlign = 'left';
  textLines.forEach((l, i) => ctx.fillText(l, 136, boxY + 30 + textSize + i * lineH));

  // ---- 印章（右上角）----
  ctx.save();
  ctx.translate(W - 175, 232);
  ctx.rotate(-0.25);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#e0001b';
  ctx.fillStyle = '#e0001b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 70, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `34px ${FONT}`;
  ctx.fillText('奶蛙认证', 0, 2);
  ctx.font = `22px ${FONT}`;
  ctx.fillText('假一赔十', 0, 34);
  ctx.restore();

  // ---- 页脚 ----
  ctx.textAlign = 'left';
  ctx.font = `32px ${FONT}`;
  ctx.fillStyle = '#111';
  ctx.fillText(`自己去抽 → ${host}`, 88, 1336);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#666';
  ctx.fillText(date, W - 100, 1336);

  ctx.textAlign = 'center';
  ctx.font = `28px ${FONT}`;
  ctx.fillStyle = '#111';
  ctx.fillText('本签文不构成任何选课建议 · 奶蛙享年四日', W / 2, 1418);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'),
  );
}
