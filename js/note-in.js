/* One listener for played single notes, shared by the quiz mic, call and response and the solo coach. It reads the microphone
   (mic.js) 25 times a second and reports each note once, when its pitch has held still for a moment. The mic must already be on.
   niStart(cb, {hold: ms}) -> cb({midi, pc, name, cents, t}); t = when the note began (performance.now) */
var NI={cb:null,hold:90,timer:0,mid:-1,run:0,since:0,fired:false,quiet:0,low:0,muteUntil:0};
function niStart(cb,o){ niStop(); NI.cb=cb; NI.hold=(o&&o.hold)||90; niReset(); NI.timer=setInterval(function(){ if(Mic.on&&Mic.an) niFeed(micRead(),performance.now()); },40); }
function niStop(){ clearInterval(NI.timer); NI.timer=0; NI.cb=null; niReset(); }
function niReset(){ NI.mid=-1; NI.run=0; NI.fired=false; NI.quiet=0; NI.low=0; }
/* deaf for a while: the app itself is making sound */
function niMute(ms){ NI.muteUntil=Math.max(NI.muteUntil,performance.now()+ms); }
/* a string still ringing from before must be plucked again to count */
function niSkip(){ NI.fired=true; }
function niFeed(r,now){
  if(now<NI.muteUntil){ niReset(); return; }
  var n=r.note; if(!n||Math.abs(n.cents)>45){ if(++NI.quiet>=2){ NI.mid=-1; NI.run=0; NI.fired=false; } return; }
  NI.quiet=0;
  if(n.midi!==NI.mid){ NI.mid=n.midi; NI.since=now; NI.run=1; NI.fired=false; NI.low=r.rms; } else NI.run++;
  if(NI.fired){ NI.low=Math.min(NI.low,r.rms); if(r.rms>NI.low*1.7&&r.rms>Mic.gate*2){ NI.fired=false; NI.since=now; NI.run=1; NI.low=r.rms; } }   /* plucked again */
  if(!NI.fired&&NI.run>=3&&now-NI.since>=NI.hold){ NI.fired=true; NI.low=r.rms; if(NI.cb) NI.cb({midi:n.midi,pc:n.pc,name:NAMES[n.pc],cents:n.cents,t:NI.since}); }
}
/* a place on the neck for a heard pitch, on string s when it can be played there; null when it is off this 12-fret neck */
function niCell(midi,s){
  if(s!==undefined&&midi-OPEN[s]>=0&&midi-OPEN[s]<=FRETS) return {s:s,f:midi-OPEN[s]};
  for(var i=5;i>=0;i--){ var f=midi-OPEN[i]; if(f>=0&&f<=(i?4:FRETS)) return {s:i,f:f}; }
  return null;
}
