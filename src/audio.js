// Web Audio 播放器。
// 出签音效是点击后延迟播放的，iOS 不允许延迟的 <audio>.play()，
// 所以在第一次点击时 resume AudioContext，之后任何时候都能出声。
import { SFX } from './config.js';

const MUTE_KEY = 'naiwa:muted';

let ctx = null;
const buffers = {};
const loading = {};
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {}

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

// 必须在点击事件里同步调用
export function unlockAudio() {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') c.resume();
  // iOS 老版本：播一个空 buffer 才算真正解锁
  const b = c.createBuffer(1, 1, 22050);
  const s = c.createBufferSource();
  s.buffer = b;
  s.connect(c.destination);
  s.start(0);
  preloadAll();
}

function load(name) {
  if (buffers[name]) return Promise.resolve(buffers[name]);
  if (loading[name]) return loading[name];
  const c = getCtx();
  if (!c) return Promise.resolve(null);
  loading[name] = fetch(SFX[name])
    .then((r) => r.arrayBuffer())
    .then(
      (data) =>
        new Promise((resolve, reject) => {
          // Safari 老版本只支持回调写法
          c.decodeAudioData(data, resolve, reject);
        }),
    )
    .then((buf) => (buffers[name] = buf))
    .catch(() => null);
  return loading[name];
}

export function preloadAll() {
  Object.keys(SFX).forEach(load);
}

export async function playSfx(name, { rate = 1, volume = 1 } = {}) {
  if (muted) return;
  const c = getCtx();
  if (!c) return;
  const buf = await load(name);
  if (!buf) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.value = volume;
  src.connect(g).connect(c.destination);
  src.start();
}

// 合成的「摇签筒」咔哒声：一串带通滤波的噪声脉冲
export function playRattle(durationMs = 1600) {
  if (muted) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const len = Math.floor(c.sampleRate * 0.04);
  const noise = c.createBuffer(1, len, c.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  let t = 0;
  while (t < durationMs / 1000) {
    const src = c.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.7 + Math.random() * 0.8;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900 + Math.random() * 1800;
    f.Q.value = 4;
    const g = c.createGain();
    g.gain.value = 0.5 + Math.random() * 0.4;
    src.connect(f).connect(g).connect(c.destination);
    src.start(now + t);
    t += 0.045 + Math.random() * 0.07;
  }
}

// 抽到签时「叮」一下
export function playDing(high = false) {
  if (muted) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const notes = high ? [784, 988, 1319, 1568] : [523, 659];
  notes.forEach((freq, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, now + i * 0.08);
    g.gain.exponentialRampToValueAtTime(0.25, now + i * 0.08 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.35);
    o.connect(g).connect(c.destination);
    o.start(now + i * 0.08);
    o.stop(now + i * 0.08 + 0.4);
  });
}

// 电子木鱼「笃」：两个衰减很快的正弦叠一起
export function playWoodFish() {
  if (muted) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const base = 520 + Math.random() * 60;
  [base, base * 2.7].forEach((freq, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * 0.8, now + 0.12);
    g.gain.setValueAtTime(i ? 0.15 : 0.6, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (i ? 0.06 : 0.18));
    o.connect(g).connect(c.destination);
    o.start(now);
    o.stop(now + 0.2);
  });
}

export function isMuted() {
  return muted;
}

export function setMuted(v) {
  muted = v;
  try {
    localStorage.setItem(MUTE_KEY, v ? '1' : '0');
  } catch {}
}
