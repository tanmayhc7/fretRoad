/* Bend Check (#practice-bends): the app names a note and how far to bend it, follows the pitch from the mic while the string is
   pushed, and says whether the bend got there: in tune, flat or sharp, and by how much. A bend is judged where it is held, and
   measured from the player's own fretted note, so a guitar that is a little out of tune does not matter.
   Runs inside the play screen (play.js). save.bend = {off: [the last 12 bends, cents from the target]} */
var BN={timer:0,it:null,phase:'',b0:0,base:[],rel:[],quiet:0,back:0,busy:false,t:0,muteUntil:0,odd:0},BN_OK=20;
/* s = string (2 = G), f = fret, b = semitones to bend */
var BN_SET=[{s:2,f:7,b:1},{s:2,f:7,b:2},{s:1,f:8,b:1},{s:1,f:8,b:2},{s:2,f:5,b:.5},{s:0,f:8,b:2}],BN_NAME={'0.5':'a quarter step','1':'a half step','2':'a whole step'};
PRACTICE.push({id:'bends',name:'Bend Check',desc:'Bend a string and see whether it reaches the pitch.',needs:6,kind:'bend',type:'play',tier:'Intermediate',rounds:BN_SET.length,
  primer:['A bend is only as good as the note it lands on. Here you pick a note, push the string, and hold it at the top while the app measures the pitch.','Use two or three fingers, and turn the wrist instead of pushing with one fingertip. Play "Hear the target" first and sing it, then bend up to what you sang.','A half step sounds like the next fret, a whole step like two frets up. A quarter step is the small bluesy curl in between. Within 20 cents counts as in tune.']});
function bnStart(M0){ bnStop();
  var std=typeof tuningId!=='function'||tuningId()==='std'; PL.state='bend'; PL.items=std?BN_SET.slice():BN_SET.filter(function(x){ return x.s===2; });   /* in DADGAD only the G string keeps its pitch here */
  PL.items=PL.items.map(function(x){ return {s:x.s,f:x.f,b:x.b,tries:0}; });
  clearInterval(BN.timer); BN.timer=setInterval(function(){ if(Mic.on&&Mic.an) bnFeed(micRead(),performance.now()); },40); bnRound();
}
function bnStop(){ clearInterval(BN.timer); BN.timer=0; clearTimeout(BN.t); BN.busy=true; if(typeof sdStop==='function'&&BN.it) sdStop(); BN.it=null; }
function bnMidi(){ return OPEN[BN.it.s]+BN.it.f; }
function bnRound(){
  var it=BN.it=PL.items[PL.i],d='',m=bnMidi(),to=it.b===.5?'':', up to '+NAMES[(m+it.b)%12]; BN.busy=false; bnReset(); if(PL.i) bnRest(); if(typeof sdStop==='function') sdStop(); BN.muteUntil=Math.min(BN.muteUntil,performance.now()+300);   /* the target of the bend before */
  $('#pStep').textContent='Bend '+(PL.i+1)+' of '+PL.items.length; PL.items.forEach(function(_,i){ d+='<i class="'+(i<PL.i?'ok':(i===PL.i?'on':''))+'"></i>'; }); $('#pDots').innerHTML=d;
  $('#pPrompt').textContent='Bend '+NAMES[m%12]+' '+BN_NAME[it.b]+to; boardP.clearOrbs(); boardP.clearLinks(); boardP.orb('b',{s:it.s,f:it.f,kind:'root',label:NAMES[m%12]}); if(it.b>=1) boardP.orb('t',{s:it.s,f:it.f+it.b,kind:'ghost',label:NAMES[(m+it.b)%12]}); boardP.see();
  $('#pSeq').innerHTML='<div class="bn" aria-hidden="true"><i class="bn-zone"></i><i class="bn-dot"></i><span class="bn-a">'+NAMES[m%12]+'</span><span class="bn-b">target</span></div>'; bnDot(0);
  var a=$('#pActs'); a.innerHTML=''; mkBtn(a,'Hear the target','',bnPlay); mkBtn(a,'I bent it in tune','',function(){ if(!BN.busy) bnNext(); }); mkBtn(a,'Skip','quiet',function(){ if(!BN.busy){ it.bad=true; bnNext(); } });
  playSetFb(Mic.on?'Pick the note, bend, and hold it at the top.':'Turn on the mic to have your bend measured, or compare it with the target by ear.');
  typeInto($('#pBubble'),'Fret '+it.f+' on the '+SNAME[it.s]+' string. '+(it.b===.5?'Just a small curl, not all the way to the next fret.':'Aim for the sound of fret '+(it.f+it.b)+' on the same string.'));
}
function bnReset(){ BN.phase='wait'; BN.base=[]; BN.rel=[]; BN.quiet=0; BN.back=0; BN.odd=0; }
/* the last note is still ringing or being let go: wait for silence or a new pick, so it is not taken for the next try */
function bnRest(){ BN.phase='rest'; BN.low=1e9; }
/* the zone sits at 72% of the track, so a bend that goes too far still shows */
function bnDot(rel){ var it=BN.it,x=$('#pSeq .bn-dot'),z=$('#pSeq .bn-zone'); if(!x||!it) return; var w=72/it.b; x.style.left=Math.max(0,Math.min(100,rel*w))+'%'; z.style.left=(72-BN_OK/100*w)+'%'; z.style.width=(BN_OK/50*w)+'%'; x.classList.toggle('in',Math.abs(rel-it.b)*100<=BN_OK); }
function bnPlay(){
  if(BN.busy||!BN.it) return; initAudio(); if(!ac) return; if(!soundOn){ toast('Sound is off. Turn it on in the top bar to hear the target.'); return; } audioWake(); sdStop();
  BN.muteUntil=performance.now()+3000; bnReset(); sdVoice(bnMidi(),ac.currentTime+.06,2.2,.75,[{e:{bend:BN.it.b,rel:false,vib:0,t:''},x:0,d:2.2,off:0}]);
}
/* one reading: r = micRead(). Pitches are followed in semitones above the fretted note */
function bnFeed(r,now){
  var it=BN.it; if(!it||BN.busy||PL.state!=='bend') return; if(now<BN.muteUntil) return;
  if(BN.phase==='rest'){ BN.quiet=r.note?0:BN.quiet+1; if(BN.quiet>=3||r.rms>BN.low*1.4) bnReset(); else BN.low=Math.min(BN.low,r.rms); if(BN.phase==='rest'||!r.note) return; }
  if(!r.note){ if(BN.phase==='bend'&&++BN.quiet>=4) bnJudge(); else if(BN.phase==='wait'){ BN.base=[]; BN.odd=0; } return; }
  BN.quiet=0; var x=69+12*Math.log2(r.note.f/440)-bnMidi();
  if(BN.phase==='wait'){
    if(Math.abs(x)<.4){ BN.odd=0; BN.base.push(x); if(BN.base.length>=3){ BN.b0=BN.base.slice().sort(function(a,b){ return a-b; })[1]; BN.phase='bend'; BN.rel=[]; playSetFb('Got the note. Bend it, and hold.'); } return; }
    if(x>0&&x<it.b+1.2&&BN.base.length){ BN.b0=BN.base[0]; BN.phase='bend'; BN.rel=[]; }   /* bent straight away */
    else { BN.base=[]; if(++BN.odd===8) playSetFb('I hear '+r.note.name+'. Start on '+NAMES[bnMidi()%12]+', fret '+it.f+' of the '+SNAME[it.s]+' string.'); return; }
  }
  var rel=x-BN.b0; if(rel<-1.5||rel>it.b+3) return;   /* another string, or a stray octave */
  BN.rel.push(rel); bnDot(rel);
  var top=Math.max.apply(null,BN.rel),n=BN.rel.length,last=BN.rel.slice(-10);
  if(n>=10&&last.every(function(v){ return Math.abs(v-it.b)*100<=BN_OK; })) return bnJudge(last);   /* held in tune: no need to wait for it to fade */
  if(top>it.b*.4&&rel<it.b*.2){ if(++BN.back>=3) return bnJudge(); } else BN.back=0;             /* let go */
  if(n>=125) bnJudge();                                                                         /* five seconds is plenty */
}
/* where the bend was held: the quarter second with the steadiest pitch among the bent part */
function bnHold(rel,b){
  var best=null; for(var i=0;i+6<=rel.length;i++){ var w=rel.slice(i,i+6),hi=Math.max.apply(null,w),lo=Math.min.apply(null,w),mid=w.slice().sort(function(p,q){ return p-q; })[3]; if(mid<b*.4||hi-lo>.35) continue; if(!best||hi-lo<best.w) best={w:hi-lo,at:mid}; }
  return best?best.at:null;
}
/* held = the readings of a bend that already sat in tune long enough: those count, not a stop on the way up */
function bnJudge(held){
  var it=BN.it,rel=BN.rel,top=rel.length?Math.max.apply(null,rel):0,h=held?held.slice().sort(function(a,b){ return a-b; })[held.length>>1]:bnHold(rel,it.b); bnReset(); bnRest();
  if(top<it.b*.4){ bnDot(0); playSetFb('I heard the note, but no bend yet. Pick it again and push the string.'); return; }
  if(h===null){ playSetFb('That bend did not stay in one place long enough to measure. Hold it at the top.'); return; }
  var off=Math.round((h-it.b)*100),S=save.bend&&Array.isArray(save.bend.off)?save.bend:(save.bend={off:[]}); S.off=S.off.concat([off]).slice(-12); persist(); bnDot(h); it.tries++;
  if(Math.abs(off)<=BN_OK){ BN.busy=true; playSetFb('In tune'+(Math.abs(off)<=5?', dead on.':', '+Math.abs(off)+' cents '+(off<0?'flat':'sharp')+'.'),'good'); boardP.burst(it.s,it.f,'#63d8c3'); clearTimeout(BN.t); BN.t=setTimeout(bnNext,1400); return; }
  it.bad=true; playSetFb(Math.abs(off)+' cents '+(off<0?'flat: push a little further.':'sharp: ease off a little.')+(it.tries>=3?' Play the target and sing it before the next try.':' Try again.'),'bad');
}
function bnNext(){ clearTimeout(BN.t); PL.done++; if(!BN.it.bad) PL.clean++; else PL.mistakes++; PL.i++; if(PL.i>=PL.items.length){ bnStop(); showPlayResult(); } else bnRound(); }
function bnOffs(){ return save.bend&&typeof save.bend==='object'&&Array.isArray(save.bend.off)?save.bend.off.filter(function(x){ return typeof x==='number'&&isFinite(x); }):[]; }
function bnText(){ var o=bnOffs(); if(o.length<3) return ''; var a=Math.round(o.reduce(function(x,y){ return x+y; },0)/o.length); return 'Your last '+o.length+' bends average '+(Math.abs(a)<4?'right on pitch':Math.abs(a)+' cents '+(a<0?'flat':'sharp'))+'. '; }
function bnCoachText(){ var t=bnText(); return t?'Bend Check (measured by the mic): '+t.replace('Your last','the last')+Math.round(bnOffs().filter(function(x){ return Math.abs(x)<=BN_OK; }).length/bnOffs().length*100)+'% within '+BN_OK+' cents.':''; }
