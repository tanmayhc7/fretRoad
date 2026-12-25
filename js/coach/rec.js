/* Coach, part 2: record the microphone sample-exactly against the audio clock, play the coach's high click, and measure this
   device's audio delay (speaker to microphone) so "ahead of the click" means ahead of the click you heard. Recordings stay in
   memory on this device. */
var CR={onChunk:null,gen:0,on:false,node:null,sink:null,chunks:[],n:0,t0:null,modP:null,bus:null,latKey:(typeof TESTER!=='undefined'&&TESTER)?'fretroad-tester-coachlat':'fretroad-coachlat'};
var CR_WORKLET="class FrTake extends AudioWorkletProcessor{constructor(){super();this.on=true;this.t0=-1;this.buf=new Float32Array(8192);this.n=0;this.port.onmessage=e=>{if(e.data==='stop'){this.flush();this.on=false;}};}"+
  "flush(){if(this.n){this.port.postMessage(this.buf.slice(0,this.n));this.n=0;}}"+
  "process(inp){if(!this.on)return false;var c=inp[0]&&inp[0][0];if(this.t0<0){if(!c)return true;this.t0=currentTime;this.port.postMessage({t0:currentTime});}"+
  "if(!c)c=new Float32Array(128);if(this.n+c.length>this.buf.length)this.flush();this.buf.set(c,this.n);this.n+=c.length;if(this.n>=4096)this.flush();return true;}}"+
  "registerProcessor('fr-take',FrTake);";
function crLat(){ try{ var o=JSON.parse(localStorage.getItem(CR.latKey)||'null'); if(o&&typeof o.lat==='number'&&o.lat>=0&&o.lat<.6) return o; }catch(e){} return null; }
function crSaveLat(lat){ try{ localStorage.setItem(CR.latKey,JSON.stringify({lat:lat,at:Date.now()})); }catch(e){} }
/* best guess before calibrating: what the browser reports for the speaker side, plus a typical microphone delay */
function crGuessLat(){ return ac?Math.max(0,(ac.outputLatency||0)+(ac.baseLatency||0)+.01):.03; }
function crBus(){ if(!CR.bus){ CR.bus=ac.createGain(); CR.bus.connect(typeof master!=='undefined'&&master?master:ac.destination); } return CR.bus; }
/* the click: a short high tick (4.4 kHz, 5.2 kHz on beat 1), well above where the guitar's attack is measured */
function crTick(t,accent,vol){
  var o=ac.createOscillator(),g=ac.createGain(); o.type='sine'; o.frequency.value=accent?CTA.tickHi:CTA.tick;
  var v=Math.max(.0002,(accent?1:.75)*(vol===undefined?.7:vol)); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+.003); g.gain.exponentialRampToValueAtTime(.0001,t+.035);  /* a soft 3 ms start keeps the tick's energy up high, away from the guitar band */
  o.connect(g); g.connect(crBus()); o.start(t); o.stop(t+.045); return o;
}
function crSilence(){ if(CR.bus){ try{ CR.bus.disconnect(); }catch(e){} CR.bus=null; } }
function crStart(cb){
  micStart(function(ok,msg){
    if(!ok) return cb(false,msg||'Could not start the microphone.');
    if(CR.on) crTeardown();
    var gen=++CR.gen,off=function(){ return !CR.on||gen!==CR.gen; },gone=function(){ cb(false,'Recording stopped before it began. Try again.'); }; CR.chunks=[]; CR.n=0; CR.t0=null; CR.on=true;
    function ready(){ var tries=0; (function wait(){ if(off()) return gone(); if(CR.t0!==null) return cb(true); if(++tries>100) { crAbort(); return cb(false,'The microphone did not start sending sound.'); } setTimeout(wait,20); })(); }
    function fallback(){
      /* older browsers: ScriptProcessor. Its start time is a little less exact, which calibration absorbs. */
      var sp=ac.createScriptProcessor(4096,1,1); CR.node=sp;
      sp.onaudioprocess=function(e){ if(!CR.on) return; var d=e.inputBuffer.getChannelData(0); if(CR.t0===null) CR.t0=Math.max(0,ac.currentTime-d.length/ac.sampleRate); var c=new Float32Array(d); CR.chunks.push(c); if(CR.onChunk) CR.onChunk(c,CR.n); CR.n+=d.length; };
      Mic.src.connect(sp); CR.sink=ac.createGain(); CR.sink.gain.value=0; sp.connect(CR.sink); CR.sink.connect(ac.destination); ready();
    }
    if(!ac.audioWorklet||typeof AudioWorkletNode==='undefined'||typeof Blob==='undefined') return fallback();
    if(!CR.modP){ var url=URL.createObjectURL(new Blob([CR_WORKLET],{type:'application/javascript'})); CR.modP=ac.audioWorklet.addModule(url); }
    CR.modP.then(function(){
      if(off()) return gone(); var node=new AudioWorkletNode(ac,'fr-take',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'}); CR.node=node;
      node.port.onmessage=function(e){ if(e.data&&e.data.t0!==undefined){ CR.t0=e.data.t0; return; } if(e.data instanceof Float32Array){ CR.chunks.push(e.data); if(CR.onChunk) CR.onChunk(e.data,CR.n); CR.n+=e.data.length; } };
      Mic.src.connect(node); CR.sink=ac.createGain(); CR.sink.gain.value=0; node.connect(CR.sink); CR.sink.connect(ac.destination); ready();
    }).catch(function(){ CR.modP=null; if(off()) return gone(); fallback(); });
  });
}
/* stop and hand back {x, sr, t0}: t0 is the audio-clock time of the first sample */
function crStop(cb){
  if(!CR.on) return cb(null); var node=CR.node; CR.ending=true;   /* the last sound is still coming in: leaving the screen now must not drop the take */
  function finish(){ CR.ending=false; if(CR.node!==node) return cb(null); CR.on=false; try{ Mic.src&&Mic.src.disconnect(node); }catch(e){} try{ node.disconnect(); }catch(e){} try{ CR.sink&&CR.sink.disconnect(); }catch(e){}
    var x=new Float32Array(CR.n),o=0; CR.chunks.forEach(function(c){ x.set(c,o); o+=c.length; }); var r={x:x,sr:ac.sampleRate,t0:CR.t0}; CR.chunks=[]; CR.node=null; CR.sink=null;
    if(typeof micStop==='function') micStop();  /* the take is in memory: let the microphone go */
    cb(r); }
  if(node&&node.port){ node.port.postMessage('stop'); setTimeout(finish,120); } else finish();
}
/* drop the recording but keep the microphone (a new recording is starting) */
function crTeardown(){ CR.on=false; CR.ending=false; try{ if(CR.node){ if(CR.node.port) CR.node.port.postMessage('stop'); CR.node.disconnect(); } }catch(e){} try{ CR.sink&&CR.sink.disconnect(); }catch(e){} CR.node=null; CR.sink=null; CR.chunks=[]; }
function crAbort(){ crTeardown(); crSilence(); if(typeof micStop==='function') micStop(); }
/* measure the delay: play 8 ticks, find each one in the recording. Needs speakers (not headphones) and a quiet guitar. */
function crFindTicks(rec,times){
  var y=ctFiltfilt(rec.x,'bp',CTA.tick,6,rec.sr),n=y.length,h=Math.max(1,Math.round(rec.sr*.00025)),e=new Float32Array(n),cs=new Float64Array(n+1),i;
  for(i=0;i<n;i++) cs[i+1]=cs[i]+y[i]*y[i]; for(i=0;i<n;i++){ var a=Math.max(0,i-h),b=Math.min(n,i+h+1); e[i]=Math.sqrt((cs[b]-cs[a])/(b-a)); }
  var noise=Math.max(1e-6,ctPct(e.subarray(0,Math.min(n,Math.round(rec.sr*.3))),.5)),out=[];
  times.forEach(function(t){ var s=Math.max(0,Math.round(t*rec.sr)),f=Math.min(n,s+Math.round(.4*rec.sr)),p=s,k; if(s>=n) return;
    for(k=s;k<f;k++) if(e[k]>e[p]) p=k; if(e[p]<noise*10) return; var th=e[p]*.5; for(k=s;k<p&&e[k]<th;k++); out.push(k/rec.sr-t); });
  return out;
}
function crCalibrate(cb){
  crStart(function(ok,msg){
    if(!ok) return cb({ok:false,msg:msg});
    var t1=ac.currentTime+.5,times=[],gen=CR.gen; for(var k=0;k<8;k++){ crTick(t1+k*.5,k===0,.9); times.push(t1+k*.5); }
    setTimeout(function(){ if(gen!==CR.gen||!CR.on) return cb({ok:false,msg:'Calibration was interrupted. Press Calibrate again.'}); crStop(function(r){
      if(!r||r.t0===null) return cb({ok:false,msg:'Nothing was recorded.'});
      var lats=crFindTicks(r,times.map(function(t){ return t-r.t0; })).sort(function(a,b){return a-b});
      if(lats.length<5) return cb({ok:false,msg:'I could not hear the clicks through the microphone. Turn the speakers up and try again. With headphones on this cannot be measured; the steadiness numbers are still exact, only "ahead or behind" is approximate.'});
      var med=lats[lats.length>>1],spread=lats[lats.length-2]-lats[1];
      if(spread>.008) return cb({ok:false,msg:'The clicks came back unevenly ('+Math.round(spread*1000)+' ms apart). Keep the room quiet and try again.'});
      crSaveLat(med); cb({ok:true,lat:med});
    }); },(t1-ac.currentTime+4.2)*1000);
  });
}
/* a take recording as a WAV file, for listening back */
function crWav(x,sr){
  var n=x.length,b=new ArrayBuffer(44+n*2),v=new DataView(b),i;
  function s(o,t){ for(var k=0;k<t.length;k++) v.setUint8(o+k,t.charCodeAt(k)); }
  s(0,'RIFF'); v.setUint32(4,36+n*2,true); s(8,'WAVE'); s(12,'fmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,sr,true); v.setUint32(28,sr*2,true); v.setUint16(32,2,true); v.setUint16(34,16,true); s(36,'data'); v.setUint32(40,n*2,true);
  var pk=0; for(i=0;i<n;i++) if(Math.abs(x[i])>pk) pk=Math.abs(x[i]); var g=pk>0?Math.min(8,.9/pk):1;
  for(i=0;i<n;i++) v.setInt16(44+i*2,Math.max(-1,Math.min(1,x[i]*g))*32767,true);
  return new Blob([b],{type:'audio/wav'});
}
