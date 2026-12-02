export class GameAudio {
  constructor(){this.context=null;this.buffers={};this.muted=false;this.ready=null;this.active=new Set();}
  async unlock(){
    this.context??=new (window.AudioContext||window.webkitAudioContext)();await this.context.resume();
    this.ready??=Promise.all([['start','嘎嘎滴啦虾.mp3'],['egg','安迪.mp3'],['laugh','奶蛙-桌宠笑声.wav']].map(async([key,file])=>{try{const r=await fetch(`/assets/voices/${encodeURIComponent(file)}`);if(!r.ok)throw Error('audio');this.buffers[key]=await this.context.decodeAudioData(await r.arrayBuffer());}catch{}}));
    await this.ready;
  }
  play(key,pos,listener,rate=1){
    if(this.muted||!this.context||this.context.state!=='running'||!this.buffers[key])return;
    const source=this.context.createBufferSource();source.buffer=this.buffers[key];source.playbackRate.value=rate;
    const gain=this.context.createGain();gain.gain.value=pos&&listener?.x!==undefined?Math.max(.18,1-Math.hypot(pos.x-listener.x,pos.y-listener.y)/1400):.6;
    source.connect(gain);
    if(pos&&listener){const panner=this.context.createPanner();panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=2;panner.maxDistance=100;panner.rolloffFactor=.35;panner.positionX.value=(pos.x-listener.x)/80;panner.positionY.value=0;panner.positionZ.value=(pos.y-listener.y)/80;gain.connect(panner);panner.connect(this.context.destination);}else gain.connect(this.context.destination);
    this.active.add(source);source.onended=()=>this.active.delete(source);source.start();
  }
  stop(){for(const source of this.active){try{source.stop();}catch{}}this.active.clear();}
  water(pos,listener){if(this.muted||!this.context||this.context.state!=='running')return;const c=this.context;const length=Math.floor(c.sampleRate*.13);const b=c.createBuffer(1,length,c.sampleRate),data=b.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length)**2*.15;const source=c.createBufferSource();source.buffer=b;const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=900;const pan=c.createStereoPanner();pan.pan.value=Math.max(-1,Math.min(1,(pos.x-listener.x)/500));source.connect(filter);filter.connect(pan);pan.connect(c.destination);source.start();}
}
