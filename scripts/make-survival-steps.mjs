// Cut single footsteps out of the two walking recordings for the survival game.
//
//   node scripts/make-survival-steps.mjs   ->  src/survival/media/steps-{water,slab}.wav
//
// Each output is a row of equal-length slots (STEP_SLOT seconds), one footstep per slot,
// loudness-matched, starting right on the footfall. The game plays one random slot per step.
// MP3 decoding uses the installed Chrome (headless, Web Audio), so no ffmpeg is needed.
import {spawn} from 'node:child_process';
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const root = new URL('../', import.meta.url);
const RATE = 22050, SLOT = 0.4; // keep SLOT in sync with STEP_SLOT in src/survival/config.js
const SOURCES = {
  slab: {file: 'freeeverythingxx-walking-on-concrete-ver-2-268513.mp3', count: 11},
  water: {file: 'morganfilm-walking-fast-in-water-168151.mp3', count: 12},
};
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

async function decodeAll(files) {
  const profile = await mkdtemp(join(tmpdir(), 'steps-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank']);
  try {
    let targets;
    for (let i = 0; i < 60 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await new Promise(r => setTimeout(r, 250)); } }
    const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);
    let id = 0; const pending = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); };
    const evaluate = expression => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({id: i, method: 'Runtime.evaluate', params: {expression, awaitPromise: true, returnByValue: true}})); });
    const out = [];
    for (const file of files) {
      const b64 = (await readFile(new URL(`assets/voices/${file}`, root))).toString('base64');
      // Decode at RATE, mix to mono, return as base64 float32.
      const r = await evaluate(`(async()=>{const bin=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0));const buf=await new OfflineAudioContext(1,1,${RATE}).decodeAudioData(bin.buffer);const n=buf.length,m=new Float32Array(n);for(let c=0;c<buf.numberOfChannels;c++){const d=buf.getChannelData(c);for(let i=0;i<n;i++)m[i]+=d[i]/buf.numberOfChannels;}const u=new Uint8Array(m.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s);})()`);
      const bytes = Buffer.from(r.result.result.value, 'base64');
      out.push(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4));
    }
    ws.close();
    return out;
  } finally { chrome.kill(); await rm(profile, {recursive: true, force: true}).catch(() => {}); }
}

// Onsets: rise in loudness of the high-passed signal (footfalls are sharp, the room tone is not).
function onsets(x, count) {
  const hop = Math.round(RATE * .01), frames = Math.floor(x.length / hop) - 1, db = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let e = 0; for (let i = f * hop + 1; i < (f + 1) * hop; i++) { const d = x[i] - x[i - 1]; e += d * d; } db[f] = 10 * Math.log10(e / hop + 1e-12); }
  const rise = new Float32Array(frames);
  for (let f = 4; f < frames; f++) rise[f] = Math.max(0, db[f] - Math.min(db[f - 4], db[f - 3], db[f - 2]));
  const peaks = [];
  for (let f = 5; f < frames - 1; f++) if (rise[f] > 0 && rise[f] >= rise[f - 1] && rise[f] > rise[f + 1]) peaks.push({f, strength: rise[f]});
  // Strongest first, at least 0.35 s apart, and room for a full slot after it.
  const chosen = [];
  for (const p of peaks.sort((a, b) => b.strength - a.strength)) {
    const t = p.f * hop;
    if (t / RATE < .15 || t + SLOT * RATE >= x.length) continue;
    if (chosen.every(c => Math.abs(c - t) > .35 * RATE)) chosen.push(t);
    if (chosen.length === count) break;
  }
  return chosen.sort((a, b) => a - b);
}

function cut(x, at) {
  // Start a few ms before the transient; fade in 4 ms, hold, then a cosine fade over the last 55%.
  const start = Math.max(0, at - Math.round(RATE * .012)), n = Math.round(SLOT * RATE), s = x.slice(start, start + n);
  const fadeIn = Math.round(RATE * .004), fadeFrom = Math.round(n * .45);
  for (let i = 0; i < n; i++) {
    if (i < fadeIn) s[i] *= i / fadeIn;
    if (i >= fadeFrom) s[i] *= .5 + .5 * Math.cos(Math.PI * (i - fadeFrom) / (n - fadeFrom));
  }
  // Loudness-match on the first 150 ms (the footfall), cap the peak.
  let e = 0; const head = Math.round(RATE * .15); for (let i = 0; i < head; i++) e += s[i] * s[i];
  const rms = Math.sqrt(e / head) || 1e-6; let peak = 0; for (const v of s) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(.18 / rms, .9 / peak);
  for (let i = 0; i < n; i++) s[i] *= gain;
  return s;
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const names = Object.keys(SOURCES), decoded = await decodeAll(names.map(n => SOURCES[n].file));
for (const [i, name] of names.entries()) {
  const x = decoded[i], at = onsets(x, SOURCES[name].count), slot = Math.round(SLOT * RATE), all = new Float32Array(at.length * slot);
  at.forEach((t, k) => all.set(cut(x, t), k * slot));
  await writeFile(new URL(`src/survival/media/steps-${name}.wav`, root), wav(all));
  console.log(`steps-${name}.wav: ${at.length} steps from ${SOURCES[name].file} at`, at.map(t => (t / RATE).toFixed(2)).join(' '));
}
