/* Microphone pitch detection */
/* ======== listening: pitch from the microphone ======== */
var DSP=(function(){
  var NN=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  function yin(buf,sr){
    var n=buf.length, half=n>>1, tauMin=Math.floor(sr/1000), tauMax=Math.min(half-1,Math.floor(sr/70));
    var e=0; for(var i=0;i<n;i++) e+=buf[i]*buf[i];
    var rms=Math.sqrt(e/n);
    var d=new Float32Array(tauMax+1), cm=new Float32Array(tauMax+1), run=0;
    for(var t=1;t<=tauMax;t++){
      var s=0; for(var j=0;j<half;j++){var x=buf[j]-buf[j+t]; s+=x*x;}
      d[t]=s; run+=s; cm[t]=run>0?s*t/run:1;
    }
    var best=-1;
    for(var k=tauMin;k<=tauMax;k++){
      if(cm[k]<0.15){ while(k+1<=tauMax&&cm[k+1]<cm[k]) k++; best=k; break; }
    }
    if(best<0){ var mv=2; for(var q=tauMin;q<=tauMax;q++) if(cm[q]<mv){mv=cm[q]; best=q;} if(mv>0.3) return {f:0,clarity:1-mv,rms:rms}; }
    var a=cm[best-1]!==undefined&&best>1?cm[best-1]:cm[best], b=cm[best], c=best<tauMax?cm[best+1]:cm[best];
    var den=a+c-2*b, shift=den!==0?(a-c)/(2*den):0; if(Math.abs(shift)>1) shift=0;
    var tau=best+shift;
    return {f:sr/tau,clarity:1-cm[best],rms:rms};
  }
  function toNote(f){
    var m=69+12*Math.log2(f/440), r=Math.round(m);
    return {midi:r,pc:((r%12)+12)%12,cents:Math.round((m-r)*100),name:NN[((r%12)+12)%12]};
  }
  return {yin:yin,toNote:toNote,NN:NN};
})();

var Mic={on:false,stream:null,an:null,buf:null,gate:.012,src:null,gen:0,pending:false,waiters:[],cal:null};
if(window.__FRETROAD_TEST) window.__FRETROAD_TEST.Mic=Mic;
/* refused: where to allow it. The iPhone and Android apps have no browser settings, and do not ask twice */
function micBlocked(){ return IN_APP==='ios'?'The microphone is off for fretRoad. Open the Settings app, find fretRoad and turn on Microphone.':(IN_APP?'The microphone is off for fretRoad. Allow it in your phone\'s settings, under Apps.':'The microphone is blocked for this page. Allow it in your browser.'); }
function micStart(cb){
  if(Mic.on) return cb(true);
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia) return cb(false,'This page cannot reach a microphone here. Open the standalone version.');
  initAudio(); if(!ac) return cb(false,'Audio is not available in this browser.');
  audioWake();
  if(Mic.pending){ Mic.waiters.push(cb); return; }  /* a second tap while the first request is open */
  Mic.pending=true; Mic.waiters=[cb]; var gen=++Mic.gen;
  function done(ok,msg){ var w=Mic.waiters; Mic.waiters=[]; Mic.pending=false; w.forEach(function(f){f(ok,msg)}); }
  navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}).then(function(st){
    if(gen!==Mic.gen){ st.getTracks().forEach(function(t){t.stop()}); return; }  /* stopped while the permission prompt was open */
    st.getTracks().forEach(function(t){ t.addEventListener('ended',function(){ if(Mic.stream!==st) return; micStop(); document.dispatchEvent(new Event('miclost')); }); });   /* unplugged, or permission taken back */
    Mic.stream=st; Mic.src=ac.createMediaStreamSource(st); Mic.an=ac.createAnalyser(); Mic.an.fftSize=4096; Mic.an.smoothingTimeConstant=0;
    Mic.src.connect(Mic.an); Mic.buf=new Float32Array(4096); Mic.on=true;
    var lows=[],n=0,t=Mic.cal=setInterval(function(){
      if(gen!==Mic.gen||!Mic.an){clearInterval(t); return;}
      Mic.an.getFloatTimeDomainData(Mic.buf); var e=0; for(var i=0;i<2048;i++) e+=Mic.buf[4095-i]*Mic.buf[4095-i]; lows.push(Math.sqrt(e/2048));
      if(++n>=10){clearInterval(t); lows.sort(function(a,b){return a-b}); var floor=lows[2]; Mic.gate=Math.min(.02,Math.max(.006,floor*3)); Mic.cal=null; done(true);}
    },60);
  }).catch(function(e){
    if(gen!==Mic.gen) return;
    done(false,(e&&e.name==='NotAllowedError')?micBlocked():'No microphone was found.');
  });
}
function micStop(){
  var w=Mic.waiters; Mic.gen++; Mic.pending=false; Mic.waiters=[]; clearInterval(Mic.cal); Mic.cal=null;
  if(Mic.stream) Mic.stream.getTracks().forEach(function(t){t.stop()});
  try{if(Mic.src) Mic.src.disconnect()}catch(e){}
  Mic.on=false; Mic.stream=null; Mic.an=null; Mic.src=null;
  w.forEach(function(f){ f(false,'The microphone was turned off before it was ready. Try again.'); });   /* whoever was waiting for it must not wait forever */
}
function micRead(){
  Mic.an.getFloatTimeDomainData(Mic.buf);
  var b=Mic.buf,e=0; for(var i=0;i<2048;i++) e+=b[4095-i]*b[4095-i];
  var rms=Math.sqrt(e/2048),r={rms:rms,note:null,clarity:0};
  if(rms>Mic.gate){var y=DSP.yin(b,ac.sampleRate); if(y.f>60&&y.f<1100&&y.clarity>.78){r.note=DSP.toNote(y.f); r.note.f=y.f; r.clarity=y.clarity;}}
  return r;
}

