/* One listener for played single notes, shared by the quiz mic, call and response and the solo coach. It reads the microphone
   (mic.js) 25 times a second and reports each note once, when its pitch has held still for a moment. The mic must already be on.
   niStart(cb, {hold: ms}) -> cb({midi, pc, name, cents, t}); t = when the note began (performance.now) */
var NI={cb:null,hold:90,timer:0,mid:-1,run:0,since:0,fired:false,quiet:0,low:0,muteUntil:0,old:[],tail:Infinity,last:-1};
function niStart(cb,o){ niStop(); NI.cb=cb; NI.hold=(o&&o.hold)||90; niReset(); NI.old=[]; NI.last=-1; NI.timer=setInterval(function(){ if(Mic.on&&Mic.an) niFeed(micRead(),performance.now()); },40); }
function niStop(){ clearInterval(NI.timer); NI.timer=0; NI.cb=null; niReset(); }
function niReset(){ NI.mid=-1; NI.run=0; NI.fired=false; NI.quiet=0; NI.low=0; }
/* deaf for a while: the app itself is making sound. notes = the pitches it plays, which ring on for longer than that */
function niMute(ms,notes){ NI.muteUntil=Math.max(NI.muteUntil,performance.now()+ms); niOld(notes||[]); }
/* a string still ringing from before must be plucked again to count */
function niSkip(){ NI.fired=true; if(NI.last>-1) niOld([NI.last]); }
/* pitches (any octave) that may still be sounding: they count again after a silence, or when they get louder at once, as a new pluck does */
function niOld(list){ list.forEach(function(m){ var p=m%12; if(NI.old.indexOf(p)<0) NI.old.push(p); }); NI.tail=Infinity; }
function niFeed(r,now){
  if(now<NI.muteUntil){ niReset(); return; }
  var n=r.note; if(!n||Math.abs(n.cents)>45){ if(++NI.quiet>=2){ NI.mid=-1; NI.run=0; NI.fired=false; if(r.rms<=Mic.gate) NI.old=[]; } return; }
  NI.quiet=0;
  if(NI.old.length){ NI.tail=Math.min(NI.tail,r.rms); if(NI.old.indexOf(n.pc)>-1){ if(r.rms>NI.tail*1.4&&r.rms>Mic.gate*2){ NI.old=[]; NI.mid=-1; } else { NI.mid=-1; return; } } }
  if(n.midi!==NI.mid){ NI.mid=n.midi; NI.since=now; NI.run=1; NI.fired=false; NI.low=r.rms; } else NI.run++;
  if(NI.fired){ NI.low=Math.min(NI.low,r.rms); if(r.rms>NI.low*1.4&&r.rms>Mic.gate*2){ NI.fired=false; NI.since=now; NI.run=1; NI.low=r.rms; } }   /* plucked again */
  if(!NI.fired&&NI.run>=3&&now-NI.since>=NI.hold){ NI.fired=true; NI.low=r.rms; NI.old=[]; NI.last=n.midi; if(NI.cb) NI.cb({midi:n.midi,pc:n.pc,name:NAMES[n.pc],cents:n.cents,t:NI.since}); }
}
/* a place on the neck for a heard pitch, on string s when it can be played there; null when it is off this 12-fret neck */
function niCell(midi,s){
  if(s!==undefined&&midi-OPEN[s]>=0&&midi-OPEN[s]<=FRETS) return {s:s,f:midi-OPEN[s]};
  for(var i=5;i>=0;i--){ var f=midi-OPEN[i]; if(f>=0&&f<=(i?4:FRETS)) return {s:i,f:f}; }
  return null;
}
