// Does the sound start, stop and come back as it should? Without a browser, with a stand-in for the sound engine that behaves like Safari's: it starts asleep, wakes only
// from inside a finished touch or a click, and takes a moment to stop. tests/phone.py uses the same one in the real page. Run: node tests/sound.js   (part of npm test)
const FAKE = `(()=>{let hand=0;for(const t of ['touchend','click','keydown'])addEventListener(t,()=>{hand=1;setTimeout(()=>hand=0,0)},true);
const node=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k in t?t[k]:(t[k]=['gain','frequency','Q','pan','playbackRate','detune','threshold','knee','ratio','attack','release','delayTime','offset'].includes(k)?par():typeof k==='string'?()=>node():undefined),set:(t,k,v)=>{t[k]=v;return true}}),par=()=>({value:0,setValueAtTime(){return this},linearRampToValueAtTime(){return this},exponentialRampToValueAtTime(){return this},setTargetAtTime(){return this},cancelScheduledValues(){return this}});
class A{constructor(){window.CTX=this;this.state='suspended';this.sampleRate=48000;this.destination=node();this.listener=node();this.t0=performance.now();this.woke=0}get currentTime(){return (performance.now()-this.t0)/1000}
to(s,ms){return new Promise(r=>setTimeout(()=>{if(this.state!==s){this.state=s;this.onstatechange&&this.onstatechange()}r()},ms))}resume(){if(!hand&&!this.woke)return new Promise(()=>{});this.woke=1;return this.to('running',5)}suspend(){return this.to('suspended',60)}
createBuffer(c,n,r){return{numberOfChannels:c,length:n,sampleRate:r,duration:n/r,getChannelData:()=>new Float32Array(n),copyToChannel(){}}}}
A.prototype.createPeriodicWave=()=>({});for(const k of ['Gain','BiquadFilter','BufferSource','Oscillator','StereoPanner','Panner','DynamicsCompressor','Convolver','Delay','WaveShaper','ChannelMerger','ChannelSplitter','Analyser','ConstantSource'])A.prototype['create'+k]=()=>node();window.AudioContext=window.webkitAudioContext=A})()`;
const fs = require('fs'), L = {}, wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; const ok = (name, v, want) => { if (v !== want) bad++; console.log(`${v === want ? 'ok  ' : 'FAIL'} ${name}: ${v}`); };
globalThis.window = globalThis.self = globalThis; globalThis.document = {}; globalThis.addEventListener = (k, f) => (L[k] = L[k] || []).push(f); const touch = () => (L.touchend || []).slice().forEach(f => f({}));
(0, eval)(FAKE); (0, eval)(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound');
(async () => {
  const start = () => Sound.start(false); addEventListener('touchend', start); touch(); await wait(60); L.touchend.splice(L.touchend.indexOf(start), 1); ok('first finger-up', CTX.state, 'running');
  Sound.pause(true); await wait(150); ok('game left', CTX.state, 'suspended'); Sound.pause(false); await wait(100); ok('game back', CTX.state, 'running');
  Sound.pause(true); Sound.pause(false); await wait(250); ok('left and back within a blink', CTX.state, 'running');
  CTX.state = 'interrupted'; CTX.onstatechange(); touch(); await wait(100); ok('touched after a phone call', CTX.state, 'running');
  Sound.mute(true); await wait(450); ok('switched off', CTX.state, 'suspended'); Sound.pause(true); Sound.pause(false); touch(); await wait(200); ok('switched off, left and back', CTX.state, 'suspended');
  Sound.mute(false); await wait(100); ok('switched on', CTX.state, 'running'); Sound.mute(true); await wait(270); Sound.mute(false); await wait(200); ok('off and on again at once', CTX.state, 'running');
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})();
