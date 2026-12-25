/* Coach, part 2b: live, beat-by-beat feedback while a take records. Needs rec.js (which hands every chunk of microphone sound to
   CR.onChunk as it arrives). A light detector runs on the bright band of the guitar's attack (1 to 2.4 kHz, the same band the full
   analysis uses, and clear of the 4.4 kHz click), finds each strum within a few ms, and lines it up with the beat while you play:
   a strip of the last bars (one cell per beat, coloured by how close the strum landed), the last strum's offset, and a short cue
   ("Rushing: ease back"). It is an approximation for your eyes; the report after the take is the exact measurement. Nothing here
   leaves the device. */
var LV={ratio:3.5,pend:null,hist:null,on:false,sr:44100,q:null,ef:0,es:0,floor:0,warm:0,lastI:-1e9,strums:[],grid:null,drawn:-1,lagMs:1.2};
function lvCoef(type,f,q,sr){
  var w=2*Math.PI*f/sr,c=Math.cos(w),s=Math.sin(w),al=s/(2*q),b0,b1,b2,a0=1+al,a1=-2*c,a2=1-al;
  if(type==='lp'){ b0=(1-c)/2; b1=1-c; b2=(1-c)/2; } else if(type==='notch'){ b0=1; b1=-2*c; b2=1; } else { b0=(1+c)/2; b1=-(1+c); b2=(1+c)/2; }
  return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0,x1:0,x2:0,y1:0,y2:0};
}
function lvStep(f,v){ var o=f.b0*v+f.b1*f.x1+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2; f.x2=f.x1; f.x1=v; f.y2=f.y1; f.y1=o; return o; }
/* g = {beatT0 (audio-clock time of beat 1), spb, bpb, nBeats, mode, lat, t0 (audio-clock time of the recording's first sample)} */
function lvStart(g,sr){
  LV.sr=sr||(typeof ac!=='undefined'&&ac?ac.sampleRate:44100); /* the click through speakers must not count as a strum: on top of the band filter, notches at both click pitches and two more
     low-pass stages (the full analysis gets the same depth by filtering forwards and backwards, which can't be done live) */
  LV.q=[lvCoef('hp',1000,.707,LV.sr),lvCoef('lp',CTA.lp,.707,LV.sr),lvCoef('lp',CTA.lp,.707,LV.sr),lvCoef('lp',CTA.lp,.707,LV.sr),lvCoef('lp',CTA.lp,.707,LV.sr),lvCoef('notch',CTA.tick,2,LV.sr),lvCoef('notch',CTA.tickHi,2,LV.sr)];
  LV.af=Math.exp(-1/(.0008*LV.sr)); LV.as=Math.exp(-1/(.08*LV.sr)); LV.hist=new Float32Array(Math.round(.1*LV.sr)); LV.pend=null; LV.an=Math.exp(-1/(1.5*LV.sr));
  LV.ef=0; LV.es=0; LV.floor=0; LV.warm=Math.round(.15*LV.sr); LV.lastI=-1e9; LV.strums=[]; LV.grid=g; LV.drawn=-1; LV.on=true;
}
function lvStop(){ LV.on=false; }
/* feed one chunk of samples; i0 is the index of its first sample in the whole recording. A jump of the fast loudness over the
   recent average marks a strum; 15 ms later, once its first attack has peaked, the start is placed where the loudness had climbed
   10% of the way from the quiet before it to that peak (as the full analysis does), from a short history of the loudness. */
function lvFeed(c,i0){
  if(!LV.on||!LV.grid||LV.grid.mode!=='click') return; var q=LV.q,af=LV.af,as=LV.as,an=LV.an,ref=Math.round(Math.min(.13,.45*(LV.grid?LV.grid.spb:.5)/lvSub())*LV.sr),n=c.length,H=LV.hist,HN=H.length,wait=Math.round(.015*LV.sr);
  for(var k=0;k<n;k++){
    var y=c[k]; for(var f=0;f<q.length;f++) y=lvStep(q[f],y); var p=y*y,i=i0+k;
    LV.ef=af*LV.ef+(1-af)*p; H[i%HN]=LV.ef;
    if(LV.warm>0){ LV.warm--; LV.es=as*LV.es+(1-as)*LV.ef; LV.floor=Math.max(LV.floor*an,LV.ef); continue; }
    if(LV.pend){ if(LV.ef>LV.pend.peak) LV.pend.peak=LV.ef; if(i-LV.pend.i>=wait){ if(LV.pend.peak>=20*LV.floor) lvPlace(LV.pend,i); /* a flicker of room noise is not a strum */ LV.pend=null; } }
    else if(i-LV.lastI>ref&&LV.ef>LV.ratio*LV.es&&LV.ef>4*LV.floor+1e-10){ LV.lastI=i; LV.pend={i:i,peak:LV.ef}; }
    LV.es=as*LV.es+(1-as)*LV.ef;
    if(i-LV.lastI>ref*3) LV.floor=an*LV.floor+(1-an)*Math.min(LV.ef,LV.es);
  }
}
function lvPlace(pd,now){
  var H=LV.hist,HN=H.length,from=Math.max(now-HN+1,pd.i-Math.round(.025*LV.sr)),bi=pd.i,j;
  for(j=pd.i;j>=from;j--) if(H[j%HN]<H[bi%HN]) bi=j;
  var base=H[bi%HN],th=base+.1*(pd.peak-base); for(j=bi;j<now&&H[j%HN]<th;j++);
  lvHit(j-LV.lagMs/1000*LV.sr);
}
/* counts per beat the strums are lined up with: eighths, which come three to a beat in 6/8 and 12/8 */
function lvSub(){ return LV.grid&&LV.grid.sub===3?3:2; }
function lvHit(i){
  var g=LV.grid; if(!g) return; var t=g.t0+i/LV.sr-(g.lat||0),b=(t-g.beatT0)/g.spb; if(b<-.5||b>g.nBeats) return;
  var sub=lvSub(),p=Math.round(b*sub)/sub,dev=(b-p)*g.spb,stray=Math.abs(dev)>Math.min(.12,.35*g.spb/sub),prev=LV.strums[LV.strums.length-1];
  /* a second attack on a count already taken (a ringing chord swelling, strings beating, a loud string after a soft one) is not a new strum: drop it */
  if(prev&&!prev.stray&&prev.pos===p) return;
  LV.strums.push({t:t,b:b,pos:p,dev:dev,on:p%1===0&&!stray,stray:stray});
}
/* the last few beat strums: how it is going right now */
function lvCue(){
  var on=LV.strums.filter(function(s){ return s.on; }).slice(-8); if(on.length<4) return {text:'Listening...',cls:''};
  var d=on.map(function(s){ return s.dev; }),m=ctMean(d)*1000,sd=ctSd(d)*1000;
  if(sd>35) return {text:'Settle: lock onto the click',cls:'bad'};
  if(m<-18) return {text:'Rushing: ease back',cls:m<-35?'bad':'ok'};
  if(m>18) return {text:'Dragging: push a little',cls:m>35?'bad':'ok'};
  return {text:sd<15?'Locked in':'Steady',cls:'good'};
}
function lvDevText(dev){ var ms=Math.round(dev*1000); return Math.abs(ms)<5?'on the beat':Math.abs(ms)+' ms '+(ms<0?'early':'late'); }
/* draw into the coach screen's live panel; called every frame while recording */
function lvDraw(nowBeat){
  var host=$('#clLive'); if(!host||!LV.grid) return; var g=LV.grid;
  /* live timing needs the click to measure against: with only a count-in (or none) the player sets the tempo, which the report finds afterwards */
  if(g.mode!=='click'){ host.className='cl-live free'; if(LV.drawn!==-2){ host.innerHTML='<p class="jsub">'+(g.mode==='countin'?'Count-in only on this take':'No click on this take')+', so live timing is off. The report afterwards finds your own tempo.</p>'; LV.drawn=-2; } return; }
  var cur=Math.max(0,Math.floor(nowBeat)),key=LV.strums.length*1000+cur; if(key===LV.drawn) return; LV.drawn=key;
  if(!host.querySelector('.cl-strip')) host.innerHTML='<div class="cl-strip" id="clStrip" aria-hidden="true"></div><div class="cl-read"><b id="clDev"></b><span id="clCue"></span></div><p class="jsub cl-note">Live and approximate'+(g.calibrated?'':', and this device is not calibrated')+'. The report after the take is exact.</p>';
  /* the current bar and the ones before it: four bars, two on a narrow phone screen */
  var bpb=g.bpb||4,bars=window.matchMedia&&matchMedia('(max-width:600px)').matches?2:4,n=bpb*bars,first=Math.max(0,(Math.floor(cur/bpb)-bars+1)*bpb),strip=$('#clStrip'),by={};
  strip.style.gridTemplateColumns='repeat('+n+',1fr)';
  /* a beat the strum pattern leaves silent (the '-' on beat 3 of D-DU-UDU) is a rest, not a miss */
  var pat=String(g.strum||'').toUpperCase().replace(/[^DUX\-]/g,''),per=ctPatPer(pat,bpb,g.sub===3),rest=function(k){ return !!per&&pat[(k%bpb)*per]==='-'; };
  LV.strums.forEach(function(s){ if(s.on) by[s.pos]=s; });
  strip.innerHTML='';
  for(var k=first;k<first+n;k++){ var c=document.createElement('i'),s=by[k]; c.className='cl-cell'+(k%bpb===0?' bar':'')+(k===cur?' now':'')+(k>cur?' later':'');
    if(s){ var a=Math.abs(s.dev*1000); c.classList.add(a<15?'good':(a<30?'ok':'bad')); var dot=document.createElement('b'); dot.style.left=(50+Math.max(-45,Math.min(45,s.dev*1000)))+'%'; c.appendChild(dot); c.title=lvDevText(s.dev); }
    else if(rest(k)) c.classList.add('rest');
    else if(k<cur&&k>=0) c.classList.add('miss');
    strip.appendChild(c); }
  var last=LV.strums[LV.strums.length-1],cue=lvCue(); $('#clDev').textContent=last?(last.stray?'between the beats':lvDevText(last.dev)):''; var ce=$('#clCue'); ce.textContent=cue.text; ce.className='cl-cue '+cue.cls;
}
CR.onChunk=function(c,i0){ if(LV.on) lvFeed(c,i0); };
