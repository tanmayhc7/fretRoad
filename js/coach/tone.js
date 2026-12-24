/* Coach, part 1b: what a recorded take sounds like, beyond timing. Pure signal code (no DOM), run after ctAnalyze has found the
   strums, on the same recording. Three estimates, each stated as "likely" because a phone microphone in a room is not a lab:
   - Strum direction: a down-strum reaches the low strings first, an up-strum the high ones. Inside the first few tens of ms of each
     strum, the low band (under ~180 Hz: the low E, A and D strings) and the high band (240 to 420 Hz: the B and high E strings) start
     at different moments; which one comes first gives the direction.
   - Strings that did not ring (muted or dead): for each strum on a known chord, the strings of its usual shape are looked up in the
     spectrum. Only strings whose note is not an octave or harmonic of a lower string in the same chord can be told apart, so only
     those are judged.
   - Fret buzz: a buzzing string rattles against the fret and leaves bright, noisy energy (2.5 to 4 kHz and 6 to 8 kHz, clear of the
     click's 4.4 and 5.2 kHz) long after the pick attack has died away. A chord whose strums carry much more of it than the rest of
     the take is flagged.
   Only the summary text ever leaves the device. */
var CTT={lowHz:180,hiLo:240,hiHi:420,dirMs:2.5};

function cttBand(seg,sr,lo,hi){ var y=seg; if(lo) y=ctFiltfilt(y,'hp',lo,.707,sr); if(hi){ y=ctFiltfilt(y,'lp',hi,.707,sr); y=ctFiltfilt(y,'lp',hi,.707,sr); } return y; }
/* smoothed loudness of a band (rectify, then a zero-phase low-pass), so both bands are delayed the same way */
function cttEnv(y,sr){ var r=new Float32Array(y.length); for(var i=0;i<y.length;i++) r[i]=Math.abs(y[i]); return ctFiltfilt(r,'lp',60,.707,sr); }
function cttRise(e,i0,i1,frac){ var p=i0,i; for(i=i0;i<i1;i++) if(e[i]>e[p]) p=i; var base=e[i0],th=base+frac*(e[p]-base); for(i=i0;i<=p;i++) if(e[i]>=th) return {i:i,peak:e[p],base:base}; return {i:p,peak:e[p],base:base}; }

/* direction of one strum starting at time t (s): 'D', 'U' or '' (unclear), with the gap between the two bands in ms */
function cttDir(x,sr,t){
  var a=Math.round((t-.03)*sr),b=Math.round((t+.09)*sr); if(a<0||b>x.length) return {d:'',ms:0};
  var seg=x.subarray(a,b),lo=cttEnv(cttBand(seg,sr,50,CTT.lowHz),sr),hi=cttEnv(cttBand(seg,sr,CTT.hiLo,CTT.hiHi),sr);
  var i0=Math.round(.022*sr),i1=Math.round(.085*sr),rl=cttRise(lo,i0,i1,.5),rh=cttRise(hi,i0,i1,.5);
  /* a band that hardly moved says nothing */
  if(rl.peak<rl.base*1.3||rh.peak<rh.base*1.3) return {d:'',ms:0};
  var ms=(rh.i-rl.i)/sr*1000; return {d:ms>=CTT.dirMs?'D':(ms<=-CTT.dirMs?'U':''),ms:ms};
}
/* magnitude spectrum of x from t1 to t2 (s), zero-padded to N */
/* transform size: the usual one, doubled for sound cards running at 88 kHz and up, so the window still covers the whole ring */
function cttN(sr){ var n=8192; while(sr>50000){ n*=2; sr/=2; } return n; }
function cttSpec(x,sr,t1,t2,N){
  var a=Math.max(0,Math.round(t1*sr)),b=Math.min(x.length,Math.round(t2*sr)),len=Math.min(N,b-a); if(len<sr*.05) return null;
  var re=new Float32Array(N),im=new Float32Array(N),i; for(i=0;i<len;i++) re[i]=x[a+i]*(.5-.5*Math.cos(2*Math.PI*i/(len-1)));
  anFft(re,im); var m=new Float32Array(N/2); for(i=0;i<N/2;i++) m[i]=Math.sqrt(re[i]*re[i]+im[i]*im[i]); return m;
}
function cttPeak(m,sr,N,f,tol){ var lo=Math.max(1,Math.floor(f*(1-tol)*N/sr)),hi=Math.min(m.length-1,Math.ceil(f*(1+tol)*N/sr)),v=0; for(var k=lo;k<=hi;k++) if(m[k]>v) v=m[k]; return v; }
function cttMidiHz(m){ return 440*Math.pow(2,(m-69)/12); }
/* the strings of a chord's usual shape: [{s (0 = low E), name, hz, testable}] (capo raises every fretted note) */
var CTT_SNAME=['low E','A','D','G','B','high E'];
function cttStrings(sym,capo){
  if(typeof chordShapeOptions!=='function'||typeof LOW_OPEN==='undefined') return null; var pc=parseChord(sym),sh=pc&&pc.bass!==null&&pc.bass!==undefined&&pc.bass!==pc.root?chordShape(sym):chordShapeOptions(sym)[0]; if(!sh) return null;
  var out=[]; sh.frets.forEach(function(f,i){ if(f<0) return; var m=LOW_OPEN[i]+f+(capo||0); out.push({s:i,name:CTT_SNAME[i],note:NAMES[m%12],hz:cttMidiHz(m)}); });
  /* a string whose note is a harmonic (2x to 6x) of a lower string's note can't be told apart from that string's overtones */
  /* a hard chord is often played as an easier version (top four strings, a capo, a swap): judge only the strings every version
     plays the same way, so a string the player leaves out on purpose is never called muted */
  var alt=typeof easyVersions==='function'?easyVersions(sym,sh.frets):[];
  out.forEach(function(o){ o.same=alt.every(function(v){ return v.frets[o.s]===sh.frets[o.s]; }); });
  out.forEach(function(o){ o.testable=o.same&&!out.some(function(p){ if(p.hz>=o.hz*.99) return false; for(var h=2;h<=6;h++) if(Math.abs(o.hz/(p.hz*h)-1)<.02) return true; return false; }); });
  return out;
}
/* which strings of the chord rang: {weak:[s...], judged:[s...]} */
function cttRing(x,sr,t,tNext,strs){
  var N=cttN(sr),m=cttSpec(x,sr,t+.06,Math.min(tNext-.005,t+.3),N); if(!m) return null;
  /* a short window smears every partial over a few Hz: keep the background clear of them by that much */
  var len=Math.min(tNext-.005,t+.3)-(t+.06),smear=Math.max(3,2.5/len),all=strs.map(function(o){ return o.hz; }),weak=[],judged=[];
  strs.forEach(function(o){ if(!o.testable) return;
    var pk=cttPeak(m,sr,N,o.hz,Math.max(.012,1.2/len/o.hz)),lo=Math.floor(o.hz*.75*N/sr),hi=Math.ceil(o.hz*1.33*N/sr),bg=[];
    for(var k=lo;k<=hi;k++){ var f=k*sr/N,near=all.some(function(h){ for(var q=1;q<=8;q++) if(Math.abs(f-h*q)<Math.max(smear,h*q*.025)) return true; return false; }); if(!near) bg.push(m[k]); }
    if(bg.length<3) return; var base=ctPct(bg,.5); judged.push(o.s); if(!(pk>base*4)) weak.push(o.s); });
  return {weak:weak,judged:judged};
}
/* rattle left after the attack, relative to the upper body of the sound (400 Hz to 2.5 kHz: steady across voicings, unlike the low end, which drops on 4- and 5-string chords) */
function cttBuzz(x,sr,t,tNext){
  var N=cttN(sr),m=cttSpec(x,sr,t+.07,Math.min(tNext-.005,t+.26),N); if(!m) return null;
  function band(f1,f2){ var s=0,a=Math.floor(f1*N/sr),b=Math.min(m.length-1,Math.ceil(f2*N/sr)); for(var k=a;k<=b;k++) s+=m[k]*m[k]; return s; }
  /* noise, not partials: how flat the bright bands are (1 = pure noise, near 0 = clean harmonics), times how much of it there is */
  function flat(f1,f2){ var a=Math.floor(f1*N/sr),b=Math.min(m.length-1,Math.ceil(f2*N/sr)),lg=0,ar=0,n=0; for(var k=a;k<=b;k++){ var v=m[k]*m[k]+1e-20; lg+=Math.log(v); ar+=v; n++; } return Math.exp(lg/n)/(ar/n); }
  var body=band(400,2500); if(!(body>0)) return null; return Math.sqrt((band(2500,4000)+band(6000,8000))/body)*(flat(2500,4000)+flat(6000,8000))/2;
}

/* the whole take: S from ctAnalyze, x/sr the raw recording, plan the session setup */
function ctTone(x,sr,S,plan){
  var T={dirs:[],findings:[]},good=S.list.filter(function(o){ return o.in&&!o.stray&&!o.rough; });
  if(good.length<6||!x||!x.length) return T;
  var capo=plan&&plan.capo||0,bpb=S.bpb||4,ringBy={},buzzBy={};
  /* each window ends at the next sound of any kind (a stray or buried strum still adds an attack), not just the next judged strum */
  var all=S.list.map(function(o){ return o.t; }).sort(function(a,b){ return a-b; });
  good.forEach(function(o,i){
    var nx=o.t+.5; for(var j=0;j<all.length;j++) if(all[j]>o.t+.03){ nx=Math.min(nx,all[j]); break; }
    var dir=cttDir(x,sr,o.t),off=Math.abs(o.pos-Math.round(o.pos))>1e-6;
    T.dirs.push({pos:o.pos,off:off,d:dir.d,ms:dir.ms});
    var c=plan&&plan.chords&&plan.chords.length?ctChordAt(plan,Math.floor(o.pos+1e-6)):null; if(!c||nx-o.t<.2) return;
    if(off&&ctChordAt(plan,Math.ceil(o.pos)).change) return;
    /* a strum where a different chord sounded says nothing about this chord's strings */
    if(o.chord&&!o.chord.ok) return;
    if(!ringBy[c.sym]){ var st=cttStrings(c.sym,capo); ringBy[c.sym]={strs:st,n:0,weak:{},judged:{}}; }
    var R=ringBy[c.sym]; if(R.strs){ var r=cttRing(x,sr,o.t,nx,R.strs); if(r){ R.n++; r.judged.forEach(function(s){ R.judged[s]=(R.judged[s]||0)+1; }); r.weak.forEach(function(s){ R.weak[s]=(R.weak[s]||0)+1; }); } }
    var bz=cttBuzz(x,sr,o.t,nx); if(bz!==null) (buzzBy[c.sym]=buzzBy[c.sym]||[]).push(bz);
  });
  /* direction: what the player does on the beats and on the "and"s, and against the strum pattern if one was set */
  var known=T.dirs.filter(function(d){ return d.d; }),on=known.filter(function(d){ return !d.off; }),offs=known.filter(function(d){ return d.off; });
  T.dirKnown=known.length; T.dirN=T.dirs.length;
  T.onDown=on.length?on.filter(function(d){ return d.d==='D'; }).length/on.length:null; T.offUp=offs.length?offs.filter(function(d){ return d.d==='U'; }).length/offs.length:null;
  var pat=String(plan&&plan.strum||'').toUpperCase().replace(/[^DUX\-]/g,''),comp=S.prefSub===3,per=S.sub===(comp?3:2)?S.sub:0,slots=bpb*per;   /* 6/8 and 12/8: three slots a beat */
  if(pat.length===slots&&slots){ var hit=0,n=0,wrong={}; known.forEach(function(d){ var k=((Math.round(d.pos*per)%slots)+slots)%slots,want=pat[k]; if(want!=='D'&&want!=='U') return; n++; if(want===d.d) hit++; else wrong[k]=(wrong[k]||0)+1; });
    if(n>=6) T.pattern={want:pat,match:hit/n,n:n,worst:Object.keys(wrong).sort(function(a,b){ return wrong[b]-wrong[a]; })[0]}; }
  if(known.length>=6&&known.length>=T.dirs.length*.4){
    if(T.pattern&&T.pattern.match<.75){ var w=+T.pattern.worst,cnt=comp?w+1:Math.floor(w/2)+1,and=!comp&&w%2?' "and"':''; T.findings.push({sev:2,kind:'dir',text:'Your strum directions likely do not follow the pattern '+T.pattern.want+': about '+Math.round(T.pattern.match*100)+'% match, most often off on '+(comp?'count ':'beat ')+cnt+and+'. Say the pattern out loud ("down, down-up...") while you play.'}); }
    else if(T.pattern) T.findings.push({sev:0,kind:'dir',text:'Your strum directions likely follow the pattern '+T.pattern.want+' ('+Math.round(T.pattern.match*100)+'% of the strums I could tell).'});
    else if(!comp&&offs.length>=4&&T.offUp<.4) T.findings.push({sev:1,kind:'dir',text:'Most of your "and" strums sound like down-strums. Strumming up on the "and"s keeps the arm moving down and up like a pendulum, which keeps time far better.'});
    else if(!comp&&on.length>=4&&T.onDown<.5) T.findings.push({sev:1,kind:'dir',text:'Many of your strums on the beat sound like up-strums. Down on the beat, up on the "and" is the steadiest way to strum.'});
  }
  /* strings that did not ring */
  T.ring=[]; Object.keys(ringBy).forEach(function(sym){ var R=ringBy[sym]; if(!R.strs||R.n<3) return;
    R.strs.forEach(function(o){ var j=R.judged[o.s]||0,wk=R.weak[o.s]||0; if(j>=3&&wk/j>=.6) T.ring.push({chord:sym,string:o.name,note:o.note,weak:wk,of:j}); }); });
  if(T.ring.length) T.findings.push({sev:T.ring.length>2?2:1,kind:'mute',text:'Likely not ringing: '+T.ring.slice(0,4).map(function(r){ return 'the '+r.string+' string ('+r.note+') in '+r.chord+' ('+r.weak+' of '+r.of+' strums)'; }).join('; ')+'. Check that no finger leans on it, and press just behind the fret.'});
  /* buzz: a chord much buzzier than the take as a whole */
  /* each chord against the strums of the other chords: clearly more rattle, on most of its own strums */
  T.buzz=[]; T.buzzMed={}; Object.keys(buzzBy).forEach(function(k){ T.buzzMed[k]=ctPct(buzzBy[k],.5); }); Object.keys(buzzBy).forEach(function(sym){ var a=buzzBy[sym],rest=[]; if(a.length<3) return; Object.keys(buzzBy).forEach(function(k){ if(k!==sym) rest=rest.concat(buzzBy[k]); }); if(rest.length<4) return;
    var m=ctPct(a,.5),rm=ctPct(rest,.5),r75=ctPct(rest,.75),most=a.filter(function(v){ return v>r75; }).length/a.length;
    if(rm>0&&m>rm*1.25&&most>=.7) T.buzz.push({chord:sym,x:m/rm,n:a.length}); });
  if(T.buzz.length) T.findings.push({sev:1,kind:'buzz',text:'Possible fret buzz on '+T.buzz.slice(0,3).map(function(b){ return b.chord; }).join(', ')+': those strums carry much more rattle than the rest of the take. Press a little harder, right behind the fret, and check the thumb sits behind the neck.'});
  return T;
}
/* one or two lines for the take report sent to the model */
function ctToneText(T){
  if(!T||!T.dirN) return ''; var L=[];
  if(T.dirKnown){ var parts=[]; if(T.onDown!==null) parts.push(Math.round(T.onDown*100)+'% of beat strums down'); if(T.offUp!==null) parts.push(Math.round(T.offUp*100)+'% of off-beat strums up'); if(T.pattern) parts.push('matches the pattern '+T.pattern.want+' on '+Math.round(T.pattern.match*100)+'%');
    L.push('Strum direction (estimated from which strings sound first; '+T.dirKnown+' of '+T.dirN+' strums readable): '+parts.join(', ')+'.'); }
  if(T.ring&&T.ring.length) L.push('Strings likely not ringing: '+T.ring.map(function(r){ return r.string+' ('+r.note+') in '+r.chord+' '+r.weak+'/'+r.of; }).join('; ')+'.');
  if(T.buzz&&T.buzz.length) L.push('Possible fret buzz on: '+T.buzz.map(function(b){ return b.chord+' (x'+b.x.toFixed(1)+' the rattle of the other chords)'; }).join(', ')+'.');
  return L.join('\n');
}
