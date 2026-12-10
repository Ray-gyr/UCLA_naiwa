import {STEP_SOUNDS,STEP_SLOT} from './config.js';
const rand=(a,b)=>a+Math.random()*(b-a);
export class GameAudio {
  constructor(){this.context=null;this.buffers={};this.muted=false;this.ready=null;this.active=new Set();this.ambient=null;this.whiteBuffer=null;}
  async unlock(){
    this.context??=new (window.AudioContext||window.webkitAudioContext)();await this.context.resume();
    const load=async(key,url)=>{try{const r=await fetch(url);if(!r.ok)throw Error('audio');this.buffers[key]=await this.context.decodeAudioData(await r.arrayBuffer());}catch{}};
    this.ready??=Promise.all([...[['start','嘎嘎滴啦虾.mp3'],['egg','安迪.mp3'],['laugh','奶蛙-桌宠笑声.wav']].map(([key,file])=>load(key,`/assets/voices/${encodeURIComponent(file)}`)),...Object.entries(STEP_SOUNDS).map(([surface,url])=>load(`step-${surface}`,url))]);
    await this.ready;
  }
  get live(){return !this.muted&&this.context&&this.context.state==='running';}
  play(key,pos,listener,rate=1,volume){
    if(!this.live||!this.buffers[key])return;
    const source=this.context.createBufferSource();source.buffer=this.buffers[key];source.playbackRate.value=rate;
    const gain=this.context.createGain();gain.gain.value=volume??(pos&&listener?.x!==undefined?Math.max(.18,1-Math.hypot(pos.x-listener.x,pos.y-listener.y)/2200):.6);
    source.connect(gain);
    if(pos&&listener){const panner=this.context.createPanner();panner.panningModel='HRTF';panner.rolloffFactor=0;panner.positionX.value=(pos.x-listener.x)/80;panner.positionY.value=0;panner.positionZ.value=(pos.y-listener.y)/80;gain.connect(panner);panner.connect(this.context.destination);}else gain.connect(this.context.destination);
    this.track(source);source.start();return source;
  }
  track(source){this.active.add(source);source.onended=()=>this.active.delete(source);}
  stop(){for(const source of this.active){try{source.stop();}catch{}}this.active.clear();this.stopAmbient();}
  noiseBuffer(seconds,shape=2){const c=this.context,length=Math.floor(c.sampleRate*seconds),b=c.createBuffer(1,length,c.sampleRate),data=b.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length)**shape;return b;}
  white(){if(!this.whiteBuffer){const c=this.context,b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.whiteBuffer=b;}return this.whiteBuffer;}
  // Footstep from the recorded clips: a random slot (never the same one twice in a row), slightly
  // varied speed and level, panned a touch towards the foot that lands. surface: 'water' | 'slab'.
  step(surface,{foot=0,volume=1,pos=null,listener=null}={}){
    const buffer=this.buffers[`step-${surface}`];if(!this.live||!buffer)return;
    const c=this.context,slots=Math.max(1,Math.floor(buffer.duration/STEP_SLOT+.01)),last=this.lastStep?.[surface];
    let slot=Math.floor(Math.random()*slots);if(slots>1&&slot===last)slot=(slot+1+Math.floor(Math.random()*(slots-1)))%slots;(this.lastStep??={})[surface]=slot;
    const source=c.createBufferSource();source.buffer=buffer;source.playbackRate.value=rand(.93,1.07);
    const d=pos&&listener?Math.hypot(pos.x-listener.x,pos.y-listener.y):0,gain=c.createGain();gain.gain.value=(surface==='water'?.62:.5)*volume*rand(.85,1)*Math.max(.15,1-d/2200);
    const pan=c.createStereoPanner();pan.pan.value=Math.max(-1,Math.min(1,pos&&listener?(pos.x-listener.x)/500:foot*.14));
    source.connect(gain);gain.connect(pan);pan.connect(c.destination);this.track(source);source.start(c.currentTime,slot*STEP_SLOT,STEP_SLOT);
  }
  // A splash while standing still in the water (the engine's idle "you made noise" event).
  water(pos,listener){this.step('water',{pos,listener,volume:.8});}
  // Like knocking the shrine frog: every throw picks a random pitch/speed, so it never sounds the same twice.
  throw(kind){
    if(!this.live)return;const c=this.context,now=c.currentTime;
    const whoosh=c.createBufferSource();whoosh.buffer=this.noiseBuffer(.22,1.5);whoosh.playbackRate.value=rand(.8,1.3);
    const band=c.createBiquadFilter();band.type='bandpass';band.Q.value=1.4;band.frequency.setValueAtTime(rand(500,800),now);band.frequency.exponentialRampToValueAtTime(rand(1800,2600),now+.18);
    const g=c.createGain();g.gain.value=.35;whoosh.connect(band);band.connect(g);g.connect(c.destination);whoosh.start(now);
    const voice=kind==='poop'?(Math.random()<.5?'start':'egg'):(Math.random()<.7?'egg':'start');
    this.play(voice,null,null,rand(.75,1.45),.42);
  }
  landEgg(pos,listener){this.play('egg',pos,listener,rand(1.6,2.4));}
  plop(pos,listener){if(!this.live)return;const c=this.context,now=c.currentTime,o=c.createOscillator(),g=c.createGain(),d=Math.hypot(pos.x-listener.x,pos.y-listener.y);o.type='sine';o.frequency.setValueAtTime(rand(260,340),now);o.frequency.exponentialRampToValueAtTime(70,now+.16);g.gain.setValueAtTime(Math.max(.08,.5-d/2400),now);g.gain.exponentialRampToValueAtTime(.001,now+.2);o.connect(g);g.connect(c.destination);o.start(now);o.stop(now+.22);}
  // Caught: a loud naiwa belly laugh right in your ear, doubled for good measure.
  bigLaugh(){
    if(!this.live||!this.buffers.laugh)return;
    this.play('laugh',null,null,1,.95);const c=this.context,s=c.createBufferSource(),g=c.createGain();s.buffer=this.buffers.laugh;s.playbackRate.value=.88;g.gain.value=.5;s.connect(g);g.connect(c.destination);this.track(s);s.start(c.currentTime+.14);
  }
  // Fluorescent mains hum plus a quiet low drone. `flicker()` adds a buzz spike when a ceiling panel stutters.
  startAmbient(){
    if(this.ambient||!this.context)return;const c=this.context,master=c.createGain();master.gain.value=this.muted?0:1;master.connect(c.destination);
    const hum=c.createOscillator();hum.type='sawtooth';hum.frequency.value=60;const hf=c.createBiquadFilter();hf.type='bandpass';hf.frequency.value=120;hf.Q.value=6;const hg=c.createGain();hg.gain.value=.03;hum.connect(hf);hf.connect(hg);hg.connect(master);
    const drone=c.createOscillator();drone.type='triangle';drone.frequency.value=43;const dg=c.createGain();dg.gain.value=.018;drone.connect(dg);dg.connect(master);
    const wobble=c.createOscillator(),wg=c.createGain();wobble.frequency.value=.13;wg.gain.value=2.2;wobble.connect(wg);wg.connect(drone.frequency);
    for(const o of [hum,drone,wobble])o.start();this.ambient={master,nodes:[hum,drone,wobble],hum:hg};
  }
  flicker(){if(!this.ambient||!this.live)return;const t=this.context.currentTime,g=this.ambient.hum.gain;g.cancelScheduledValues(t);g.setValueAtTime(.11,t);g.exponentialRampToValueAtTime(.03,t+.25);}
  setMuted(muted){this.muted=muted;if(this.ambient)this.ambient.master.gain.value=muted?0:1;if(muted)for(const source of this.active){try{source.stop();}catch{}}}
  stopAmbient(){if(!this.ambient)return;for(const o of this.ambient.nodes){try{o.stop();}catch{}}this.ambient.master.disconnect();this.ambient=null;}
}
