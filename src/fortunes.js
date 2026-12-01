// 签文唯一来源：assets/txt/ucla_naiwa_fortunes.csv（改 CSV 就能改签文）
import raw from '../assets/txt/ucla_naiwa_fortunes.csv?raw';
import {
  TIER_ODDS,
  DEFAULT_SIGN_ODDS,
  MIX_SFX,
  SIGN_MEDIA,
  TIER_DEFAULT_MEDIA,
  FALLBACK_MEDIA,
  IMAGES,
  TIER_THEME,
  DEFAULT_THEME,
} from './config.js';

// 最小 CSV 解析：支持双引号包裹和 "" 转义
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim()));
}

// 【大凶 · 爬坡绝望】 -> { tier: '大凶', name: '爬坡绝望' }
function parseTitle(title) {
  const inner = title.replace(/^[【\[]\s*|\s*[】\]]$/g, '');
  const parts = inner.split(/\s*[·・•]\s*/);
  if (parts.length >= 2) return { tier: parts[0].trim(), name: parts.slice(1).join(' · ').trim() };
  return { tier: '', name: inner.trim() };
}

const rows = parseCSV(raw.replace(/^﻿/, ''));
const body = rows[0] && /签文|标题/.test(rows[0][0]) ? rows.slice(1) : rows;

export const FORTUNES = body
  .filter((r) => r[0] && r[1])
  .map((r) => {
    const title = r[0].trim();
    const { tier, name } = parseTitle(title);
    const imageKey = SIGN_MEDIA[name] || TIER_DEFAULT_MEDIA[tier] || FALLBACK_MEDIA;
    const image = IMAGES[imageKey] || IMAGES[FALLBACK_MEDIA];
    return {
      id: name || title,
      title,
      tier,
      name,
      text: r.slice(1).join(',').trim(),
      imageKey,
      image,
      theme: TIER_THEME[tier] || DEFAULT_THEME,
      weight: 0,
    };
  });

// 等级总概率平均分给等级内每支签
const tierCount = {};
FORTUNES.forEach((f) => (tierCount[f.tier] = (tierCount[f.tier] || 0) + 1));
FORTUNES.forEach((f) => {
  f.weight = f.tier in TIER_ODDS ? TIER_ODDS[f.tier] / tierCount[f.tier] : DEFAULT_SIGN_ODDS;
});

const TOTAL = FORTUNES.reduce((s, f) => s + f.weight, 0);

export function chance(f) {
  return f.weight / TOTAL;
}

// 每次出签决定放哪个音效（'mix' 的在安迪 / 嘎嘎滴啦虾里随机）
export function pickSfx(f) {
  const s = f.image.sfx;
  return s === 'mix' ? MIX_SFX[Math.floor(Math.random() * MIX_SFX.length)] : s;
}

// 必中 SSR：优先没抽到过的，全抽到过就排除上一次的
export function drawGuaranteedSSR(seen = [], lastSSR = null) {
  const ssr = FORTUNES.filter((f) => f.tier === 'SSR');
  if (!ssr.length) return null;
  let pool = ssr.filter((f) => !seen.includes(f.id));
  if (!pool.length) pool = ssr.filter((f) => f.id !== lastSSR);
  if (!pool.length) pool = ssr;
  return pool[Math.floor(Math.random() * pool.length)];
}

// 加权随机；尽量避免连续两次抽到同一支
export function drawFortune(prevId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let r = Math.random() * TOTAL;
    for (const f of FORTUNES) {
      r -= f.weight;
      if (r < 0) {
        if (f.id !== prevId || attempt === 2) return f;
        break;
      }
    }
  }
  return FORTUNES[FORTUNES.length - 1];
}

export function findFortune(id) {
  return FORTUNES.find((f) => f.id === id || f.title === id);
}
