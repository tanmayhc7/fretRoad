/* Daily practice (with the coach plan's routine on top when there is one, see js/coach/daily-routine.js): one finger exercise a day for the player's level (a 13-day cycle with the three Fingerstyle Lab patterns mixed in, reshuffled each cycle, so none repeats within thirteen days), a five-minute timer, and a calendar of practised and missed days. */
var W={ex:null,bump:0,timer:0,left:300,month:null,lvlTip:false};
function ymd(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function dayKey(){return ymd(new Date());}
function dayIndex(d){return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5);}
function srand(seed){var s=seed>>>0||1; return function(){s=(s*1664525+1013904223)>>>0; return s/4294967296;};}
function sshuffle(a,r){a=a.slice(); for(var i=a.length-1;i>0;i--){var j=Math.floor(r()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;} return a;}
var WARM_DO=[
 {id:'spider',name:'Spider walk',secs:45,text:function(r){return 'Slowly at 60 bpm, play frets 1-2-3-4 on the low E string, then the same on the A string, and so on up to the high E, one finger per fret. Keep your thumb behind the neck.'}},
 {id:'chrom',name:'Chromatic climb',secs:40,text:function(r){return 'On the B string, play every fret from 1 to 12 with alternate picking, then come back down. Even volume, no rushing. 70 bpm.'}},
 {id:'chg',name:'Chord change sprint',secs:50,chords:true,text:function(r){return 'Switch between the two chords every four beats. Strum once per beat and keep the rhythm going even if a change is messy.'}},
 {id:'pent',name:'Pentatonic box',secs:45,text:function(r){var k=NAMES[Math.floor(r()*12)]; return 'Play the '+k+' minor pentatonic box 1 up and down in eighth notes at 72 bpm. Say each note name out loud as you play it.'}},
 {id:'skip',name:'String skipping',secs:40,text:function(r){return 'Pick the low E, then the D, then the A, then the G, then the D, then the B. Skipping strings trains your picking hand to aim. 66 bpm.'}},
 {id:'alt',name:'Alternate picking',secs:40,text:function(r){return 'On the open G string, play eighth notes strictly down-up-down-up for the whole timer. Start at 60 bpm and add 4 bpm if it feels easy.'}},
 {id:'barre',name:'Barre hold',secs:40,text:function(r){return 'Hold an F barre chord (1st fret) for 10 seconds, rest for 5, repeat. Roll your index finger slightly onto its bony edge and keep your wrist low.'}},
 {id:'strum',name:'Strum pattern',secs:50,text:function(r){var c=['G','C','D','Em','Am'][Math.floor(r()*5)]; return 'Hold '+c+' and strum down, rest, down-up, rest, up-down-up. Count "1 and 2 and 3 and 4 and" and keep your hand moving like a pendulum. 80 bpm.'}},
 {id:'scale',name:'Major scale',secs:45,text:function(r){var k=NAMES[Math.floor(r()*12)]; return 'Play the '+k+' major scale for one octave, up and down, starting on the A string or the low E string. Name the notes as you go.'}},
 {id:'arp',name:'Arpeggio picking',secs:45,text:function(r){return 'Hold Am and pick the strings in the order 5, 3, 2, 1, 2, 3 at a steady 76 bpm. Let the notes ring into each other.'}}
];
function warmData(){
  var w=save.warm||(save.warm={}); if(!w.days){ w.days={}; if(w.last) w.days[w.last]='';  /* migrate the first version */ delete w.streak; delete w.total; }
  if(!w.start){ var ks=Object.keys(w.days).sort(); w.start=ks[0]||dayKey(); }
  return w;
}
/* the exercise for a date: cycle number picks the shuffle, position in the cycle picks the exercise */
/* the two Daily tracks: strumming with a pick, or fingerpicking. Each has three levels. */
var WARM_TRACKS={
  strum: {name:'Strumming with a pick',blurb:'Down and up strokes, accents and chucks, with your fretting-hand exercises mixed in.'},
  finger:{name:'Fingerpicking',        blurb:'Thumb and fingers on the right strings, with your fretting-hand exercises mixed in.'}
};
function warmTrack(){ var t=warmData().track; return WARM_TRACKS[t]?t:null; }
var WARM_TIP={strum:'Down on the numbers, up on the &. Keep the hand moving even when a slot is skipped.',finger:'Thumb (p) on the bass strings, index (i) on G, middle (m) on B, ring (a) on the high E.'};
var WARM_KEY={strum:'D down, U up, \u00b7 skip (hand still moves), \u2715 muted chuck, bold slot = accent.',finger:'p thumb, i index, m middle, a ring. "p+a" means pinch: both together.'};
/* the day's pool for a level and track: the ten fretting-hand exercises plus that track's three picking patterns for the level */
function warmPickEx(lvl,track){
  var tier=FINGER_LEVELS[lvl].name;
  return (window.PICK_DRILLS||[]).filter(function(m){return m.family===track&&m.tier===tier}).map(function(m){
    var strum=m.family==='strum', bpm=m.per>=3?60:(tier==='Beginner'?(strum?70:56):(strum?76:64));
    return {id:'p-'+m.id,name:(strum?'Strumming: ':'Fingerpicking: ')+m.name,bpm:bpm,pick:{kind:m.mode,per:m.per,pattern:m.pattern,chords:m.chords},
      text:m.desc+(strum?' Pattern over '+m.chords.join(', ')+'. Watch the pick, then play along: down on the numbers, up on the &, and keep the hand moving through skipped slots.':' Right-hand pattern over '+m.chords.join(', ')+'. Watch which finger plays which string, then play along: thumb (p) on the bass strings, index (i) on G, middle (m) on B, ring (a) on the high E.'),
      tab:['Pattern: '+m.pattern+(strum?'   (D down, U up, - skip, X chuck, ! accent)':'   (r root bass, a alternate bass, 1-6 strings, + together)')],
      plan:['Minute 1 to 2: watch the animation and play only the first chord, very slowly.','Minute 3 to 4: follow the chords, one bar each.','Minute 5: nudge the metronome up a few bpm if it stays clean.']};
  });
}
function warmPool(lvl,track){ return FINGER_EX[lvl].concat(warmPickEx(lvl,track||warmTrack()||'finger')); }
function warmLevel(){ var l=warmData().level; return Object.prototype.hasOwnProperty.call(FINGER_EX,l)?l:null; }
function warmFind(id){ var f=null; Object.keys(FINGER_EX).forEach(function(k){ ['strum','finger'].forEach(function(t){ warmPool(k,t).forEach(function(x){ if(x.id===id) f=x; }); }); }); return f||WARM_DO.filter(function(x){return x.id===id})[0]||null; }
function exerciseFor(d,bump){
  var pool=warmPool(warmLevel()||'beginner'), L=pool.length, n=dayIndex(d), cyc=Math.floor(n/L), pos=((n%L)+L)%L, order=sshuffle(pool.map(function(_,i){return i}),srand(cyc*2654435761+1));
  var i=order[(pos+(bump||0))%L], x=pool[i];
  var o={id:x.id,name:x.name,secs:300,text:x.text,tab:x.tab,plan:x.plan,bpm:x.bpm,anim:x.anim,per:x.per,cue:x.cue,nofinger:x.nofinger,pick:x.pick};
  if(x.chords){ var pairs=[['G','C'],['C','Am'],['D','G'],['Em','A'],['Am','Dm'],['E','A'],['G','Em'],['D','A']]; o.pair=pairs[Math.floor(r()*pairs.length)]; }
  return o;
}
/* the exercise for today: the one the player picked from the list, else the one dealt */
function warmDeal(id){ var n=warmPool(warmLevel()||'beginner').length; for(var i=0;i<n;i++){ var x=exerciseFor(new Date(),i); if(x.id===id) return x; } return null; }
function warmToday(){ var p=warmData().pick; return (p&&p.d===dayKey()&&warmDeal(p.id))||exerciseFor(new Date(),W.bump); }
function warmPickId(id){ warmData().pick={d:dayKey(),id:id}; persist(); }
/* once a model is connected, Daily belongs to the coach: only the steps of its plan, no exercise of the app's own beside them */
function warmCoached(){ if(typeof aiConfigured!=='function'||!aiConfigured()||typeof drCard!=='function') return false;
  /* settings alone are not a coach: a model that has never answered must not leave Daily empty */
  return !!cxWeek()||aiConnected()||(coachMem().chat||[]).some(function(m){ return m&&m.role==='assistant'; }); }
/* the exercise after this one in today's order */
function warmNext(id){ var n=warmPool(warmLevel()||'beginner').length; for(var i=0;i<n;i++) if(exerciseFor(new Date(),i).id===id) return exerciseFor(new Date(),i+1); return exerciseFor(new Date(),1); }
function warmStreak(w){ var d=new Date(), n=0; if(!w.days[ymd(d)]&&w.days[ymd(d)]!=='') d.setDate(d.getDate()-1); while(w.days.hasOwnProperty(ymd(d))){n++; d.setDate(d.getDate()-1);} return n; }
function showWarm(){
  showView('warm'); W.bump=0; W.month=new Date(); W.month.setDate(1); W.lvlTip=false;
  /* once per visit to the app: point out where the level is changed */
  try{ if(!sessionStorage.getItem('fr-lvl-tip')){ sessionStorage.setItem('fr-lvl-tip','1'); W.lvlTip=true; } }catch(e){}
  if(typeof drSetupDaily==='function'&&drSetupDaily()) W.lvlTip=true;
  if(warmCoached()){ warmRender(); sdResume(); return; }
  if(!warmTrack()) warmTrackAsk(); else if(!warmLevel()) warmAsk(); else { warmRender(); sdResume(); }
}
/* first screen of Daily: strumming with a pick, or fingerpicking */
function warmTrackAsk(){
  warmStop(); faPark(); var host=$('#warmRoot'); host.innerHTML='';
  var head=document.createElement('div'); head.className='jam-head'; head.innerHTML='<button class="btn" id="wBack">Back to the map</button><div><h1>Daily practice</h1><p class="jsub">One exercise a day, five minutes. What do you want to practise?</p></div>';
  host.appendChild(head); head.querySelector('#wBack').addEventListener('click',function(){ location.hash='map'; });
  var g=document.createElement('div'); g.className='lvlpick trackpick'; host.appendChild(g);
  Object.keys(WARM_TRACKS).forEach(function(k){
    var b=document.createElement('button'); b.className='btn lvlbtn trackbtn'; b.type='button'; b.dataset.track=k; b.innerHTML='<b></b><span></span>'; b.firstChild.textContent=WARM_TRACKS[k].name; b.lastChild.textContent=WARM_TRACKS[k].blurb+' Beginner, Intermediate and Advanced.';
    b.addEventListener('click',function(){ warmData().track=k; persist(); W.bump=0; if(!warmLevel()) warmAsk(); else warmRender(); }); g.appendChild(b);
  });
}
/* the track switcher: strumming or fingerpicking, always visible on the Daily screen */
function warmTrackRow(redraw){
  var cur=warmTrack(), row=document.createElement('div'); row.className='lvlrow trackrow'; row.setAttribute('role','group'); row.setAttribute('aria-label','What you are practising');
  var l=document.createElement('span'); l.textContent='Practising'; row.appendChild(l);
  Object.keys(WARM_TRACKS).forEach(function(k){
    var b=document.createElement('button'); b.type='button'; b.className='btn lvlseg trackseg'+(k===cur?' on':''); b.textContent=WARM_TRACKS[k].name; b.title=WARM_TRACKS[k].blurb; b.setAttribute('aria-pressed',k===cur?'true':'false');
    b.addEventListener('click',function(){ if(k===cur) return; warmData().track=k; persist(); W.bump=0; (redraw||warmRender)(); toast('Switched to '+WARM_TRACKS[k].name+'. Your streak and calendar stay.'); });
    row.appendChild(b);
  });
  return row;
}
/* the level switcher: always visible on the Daily screen */
function warmLevelRow(redraw){
  var cur=warmLevel(), row=document.createElement('div'); row.className='lvlrow'+(W.lvlTip?' nudge':''); row.setAttribute('role','group'); row.setAttribute('aria-label','Your level');
  var l=document.createElement('span'); l.textContent='Your level'; row.appendChild(l);
  Object.keys(FINGER_LEVELS).forEach(function(k){
    var b=document.createElement('button'); b.type='button'; b.className='btn lvlseg'+(k===cur?' on':''); b.textContent=FINGER_LEVELS[k].name; b.title=FINGER_LEVELS[k].blurb; b.setAttribute('aria-pressed',k===cur?'true':'false');
    b.addEventListener('click',function(){ if(k===cur) return; warmData().level=k; persist(); W.bump=0; W.lvlTip=false; (redraw||warmRender)(); toast('Switched to '+FINGER_LEVELS[k].name+'. Your streak and calendar stay.'); });
    row.appendChild(b);
  });
  return row;
}
/* first time (or when changing): how comfortable are you? Decides which ten exercises you get */
function warmAsk(){
  warmStop(); faPark(); var host=$('#warmRoot'); host.innerHTML='';
  var head=document.createElement('div'); head.className='jam-head'; head.innerHTML='<button class="btn" id="wBack">Back to the map</button><div><h1>Daily practice</h1><p class="jsub">One finger exercise a day, five minutes. How comfortable are you on guitar?</p></div>';
  host.appendChild(head); head.querySelector('#wBack').addEventListener('click',function(){ location.hash='map'; });
  var g=document.createElement('div'); g.className='lvlpick'; host.appendChild(g);
  Object.keys(FINGER_LEVELS).forEach(function(k){
    var b=document.createElement('button'); b.className='btn lvlbtn'; b.type='button'; b.innerHTML='<b></b><span></span>'; b.firstChild.textContent=FINGER_LEVELS[k].name; b.lastChild.textContent=FINGER_LEVELS[k].blurb;
    b.addEventListener('click',function(){ var first=!warmLevel(); warmData().level=k; persist(); W.bump=0; if(first) W.lvlTip=true; warmRender(); }); g.appendChild(b);
  });
  var cur=warmLevel(); if(cur){ var n=document.createElement('p'); n.className='jsub'; n.textContent='You can change this any time. Your streak and calendar stay.'; host.appendChild(n); }
}
function warmStop(){ if(W.timer&&W.go) W.go.textContent='Resume'; clearInterval(W.timer); W.timer=0; if(typeof BK!=='undefined'&&BK.on) bkStop(); if(typeof faPause==='function') faPause(); if(typeof pkPause==='function'&&window.PK&&PK.built) pkPause(); }
/* Daily with a model connected: the coach's routine for today and the calendar */
function warmCoachLine(rt,st){ return (rt?'Picked for today by your coach. ':'Your coach picks what you practise each day. ')+(st?st+(st===1?' day':' days')+' in a row.':'Start a streak today.'); }
/* a step was ticked: the card, the streak and the calendar, leaving a half-written question to the coach and the focus alone */
function warmCoachTicked(k){
  var had=document.activeElement&&document.activeElement.classList.contains('dr-tick'),w=warmData(),sub=$('#warmRoot .jam-head .jsub'),grid=$('#warmRoot .dr-cal'); drRefresh();
  if(had){ var b=$('#drCard').querySelectorAll('.dr-step')[k]; b=b&&b.querySelector('.dr-tick'); if(b) b.focus({preventScroll:true}); }
  if(sub) sub.textContent=warmCoachLine(drToday(),warmStreak(w)); if(grid){ grid.innerHTML=''; grid.appendChild(warmCalendar(w)); }
}
function warmCoachRender(){
  W.day=dayKey();
  warmStop(); faPark(); var host=$('#warmRoot'),w=warmData(),st=warmStreak(w),rt=drToday(),plan=cxWeek(); host.innerHTML='';
  W.ex=warmLevel()&&warmTrack()?warmToday():null;
  var head=document.createElement('div'); head.className='jam-head'; head.innerHTML='<button class="btn" id="wBack">Back to the map</button><div><h1>Daily practice</h1><p class="jsub"></p></div>'; host.appendChild(head);
  head.querySelector('#wBack').addEventListener('click',function(){ location.hash='map'; });
  head.querySelector('.jsub').textContent=warmCoachLine(rt,st);
  if(typeof chMount==='function') chMount('warm',host);
  if(rt) host.appendChild(drCard());
  else { var c=document.createElement('div'); c.className='gcard dr-card dr-none'; host.appendChild(c); var h=document.createElement('h2'),p=document.createElement('p'),r=document.createElement('div'); r.className='row'; c.appendChild(h); c.appendChild(p); c.appendChild(r);
    if(plan&&plan.routineOff){ h.textContent='Your coach plan is set aside'; p.textContent='Bring it back to see today\'s steps, or ask your coach for a new one.'; mkBtn(r,'Use my coach plan','primary',function(){ var cw=cxWeek(); if(cw){ delete cw.routineOff; persist(); } showWarm(); }); mkBtn(r,'Make a new plan','',function(){ drAskCoach(CX_WEEK_NEW); }); }
    else if(plan&&cxWeekIdx(plan)<0){ h.textContent='Your plan has not started yet'; p.textContent='Its first day is '+plan.start+'. Until then, ask your coach if you want something for today.'; mkBtn(r,'Ask my coach','primary',function(){ location.hash='coach'; }); }
    else { h.textContent='No plan yet'; p.textContent='Ask your coach for one. It asks how long you have each day and what you want to play, then this screen shows each day\'s steps, how to play them and how they should sound.'; mkBtn(r,'Make my practice plan','primary',function(){ drAskCoach(CX_WEEK_NEW); }); } }
  var grid=document.createElement('div'); grid.className='warmgrid dr-cal'; host.appendChild(grid); grid.appendChild(warmCalendar(w));
}
function warmRender(){
  if(warmCoached()){ warmCoachRender(); return; }
  if(!warmTrack()){ warmTrackAsk(); return; } if(!warmLevel()){ warmAsk(); return; }
  W.day=dayKey(); warmStop(); faPark(); var host=$('#warmRoot'), w=warmData(), today=new Date(), tk=ymd(today), done=w.days.hasOwnProperty(tk); host.innerHTML='';
  var ex=W.ex=warmToday(), st=warmStreak(w), lvl=warmLevel(), lvName=FINGER_LEVELS[lvl].name;
  var top=document.createElement('div'); top.className='dr-top'; host.appendChild(top);
  var left=document.createElement('div'); top.appendChild(left); var mslot=document.createElement('div'); mslot.id='wMetroSlot'; top.appendChild(mslot);
  var head=document.createElement('div'); head.className='jam-head'; head.innerHTML='<button class="btn" id="wBack">Back to the map</button><div><h1>Daily practice</h1><p class="jsub">One exercise a day, five minutes. '+(st?st+(st===1?' day':' days')+' in a row.':'Start a streak today.')+'</p></div>';
  left.appendChild(head); head.querySelector('#wBack').addEventListener('click',function(){warmStop(); location.hash='map'});
  if(typeof chMount==='function') chMount('warm',left);
  /* the coach plan's routine for today comes first, when the player agreed to one (js/coach/daily-routine.js) */
  var rt=typeof drToday==='function'?drToday():null;
  if(rt){ left.appendChild(drCard()); head.querySelector('.jsub').textContent='Your routine for today is set by your coach plan; the warm-up exercise below is part of it. '+(st?st+(st===1?' day':' days')+' in a row.':'Start a streak today.'); }
  left.appendChild(warmTrackRow()); left.appendChild(warmLevelRow());
  if(W.lvlTip){
    var tip=document.createElement('div'); tip.className='lvltip'; tip.setAttribute('role','note');
    tip.innerHTML='<p><b>You are on the '+lvName+' level.</b> '+FINGER_LEVELS[lvl].blurb+' If today feels too easy or too hard, switch with the <b>Your level</b> buttons above, any time. You can also switch between strumming and fingerpicking in the row above them. Your streak and calendar stay.</p><div class="row"></div>';
    mkBtn(tip.querySelector('.row'),'Got it','primary',function(){ W.lvlTip=false; tip.remove(); var r=host.querySelector('.lvlrow'); if(r) r.classList.remove('nudge'); });
    left.appendChild(tip);
  }
  if(!rt&&typeof cxWeek==='function'&&cxWeek()&&cxWeek().routineOff){ var bk=document.createElement('div'); bk.className='row dr-back'; host.appendChild(bk);
    mkBtn(bk,'Use my coach plan as my daily routine','quiet',function(){ var cw=cxWeek(); if(cw){ delete cw.routineOff; persist(); } warmRender(); }); }
  var grid=document.createElement('div'); grid.className='warmgrid wide'; host.appendChild(grid);
  var card=document.createElement('div'); card.className='gcard wcard'; grid.appendChild(card);
  var doneEx=done?warmFind(w.days[tk]):null;
  card.innerHTML='<span class="lab">'+(done?'Done for today'+(doneEx&&doneEx.id!==ex.id?': '+doneEx.name:''):"Today's exercise")+' · '+lvName+'</span><h2></h2><p class="wtext"></p><div class="wanim" id="wAnim"></div><div class="wchords"></div><div class="wtimer" id="wTimer"></div><div class="row"></div><pre class="wtab" hidden></pre><ol class="wplan" hidden></ol>';
  card.querySelector('h2').textContent=ex.name;   /* always the exercise whose text, tab and neck are below */
  card.querySelector('.wtext').textContent=ex.text;
  if(ex.tab){ var tb=card.querySelector('.wtab'); tb.hidden=false; tb.textContent=ex.tab.join('\n'); tb.setAttribute('aria-label','Tab: '+ex.tab.join(', ')); }
  if(ex.plan){ var pl=card.querySelector('.wplan'); pl.hidden=false; ex.plan.forEach(function(t){ var li=document.createElement('li'); li.textContent=t; pl.appendChild(li); }); }
  if(ex.pair){ var cc=card.querySelector('.wchords'); ex.pair.forEach(function(c){var d=document.createElement('div'); d.innerHTML='<b>'+c+'</b>'+chordDiagram(c,{w:92}); cc.appendChild(d)}); card.querySelector('.wtext').textContent+=' '+changeInfo(ex.pair[0],ex.pair[1]).tip; }
  var tm=card.querySelector('#wTimer'), row=card.querySelector('.row'); W.left=ex.secs;
  function fmt(s){return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2)} tm.textContent=fmt(W.left);
  var bpm=ex.bpm!==undefined?ex.bpm:(ex.pair?72:(/\b(\d\d) bpm/.test(ex.text)?+/\b(\d\d) bpm/.exec(ex.text)[1]:70));
  bpm=tpStart('w:'+ex.id,bpm); /* where the player got to last time (js/coach/tempo-log.js) */
  /* the animated neck and the metronome box (top right): this exercise's notes, walked one at a time */
  var phrases=[]; try{ phrases=ex.anim?faParse(ex.anim,{nofinger:ex.nofinger}):[]; }catch(e){ phrases=[]; }
  var pk=ex.pick; if(pk) phrases=[]; var anim=phrases.length||pk;
  if(bpm&&anim) metroSet('bpm',bpm);
  if(pk) pkMount(card.querySelector('#wAnim'),mslot,{id:ex.id,kind:pk.kind,chords:pk.chords,pattern:pk.pattern,per:pk.per,noPlay:true,tip:WARM_TIP[pk.kind==='strum'?'strum':'finger'],legend:WARM_KEY[pk.kind==='strum'?'strum':'finger']});
  else if(phrases.length) faMount(card.querySelector('#wAnim'),mslot,{id:ex.id,phrases:phrases,per:ex.per||1,loop:true,noPlay:true,slow:!bpm,tip:ex.cue||''});
  var go=mkBtn(row,'Start the timer','primary',function(){
    if(W.timer){ warmStop(); go.textContent='Resume'; return; }
    /* one exercise sounds at a time */
    if(DR.idx>=0&&!DR.paused) drTimerPause(); sdStop(); go.textContent='Pause'; initAudio();
    if(pk) pkPlay(); else if(phrases.length) faPlay(); else if(bpm) bkStart({bpm:bpm,bpc:4,bpb:4,style:'click',seq:ex.pair||['C'],loop:true,countIn:0,vol:.6});
    W.last=Date.now(); W.timer=setInterval(function(){ W.left-=drElapsed(W); tm.textContent=fmt(Math.max(0,W.left)); if(W.left<=0){ warmStop(); tm.textContent='Time'; warmMark(ex); } },1000);
  });
  W.go=go;
  var mk2=mkBtn(row,done?'Practised today':'Mark as practised','',function(){ warmStop(); warmMark(ex); });
  if(done) mk2.disabled=true;
  if(!done) mkBtn(row,'Try a different one','quiet',function(){warmPickId(warmNext(ex.id).id); W.bump=0; warmRender()});
  var hint=bpm&&!done?tpHint('w:'+ex.id):''; if(hint){ var hp=document.createElement('p'); hp.className='tp-hint'; hp.textContent=hint; card.insertBefore(hp,card.querySelector('.wanim')); }
  /* without a routine the tempo question sits here; with one it is on the routine's warm-up step */
  var pl0=doneEx||ex; if(done&&bpm&&!rt) card.insertBefore(tpAsk('w:'+pl0.id,pl0.name,W.played&&W.played.id===pl0.id?W.played.bpm:tpStart('w:'+pl0.id,pl0.bpm||bpm),warmRender),card.querySelector('.wtab'));
  var metro=document.createElement('p'); metro.className='jsub'; metro.textContent=(anim?(bpm?'The metronome box at the top right is set to '+bpm+' bpm for this one. ':'This one has no click. Go slowly. '):(bpm?'The click runs at '+bpm+' bpm. ':'This one has no click. Go slowly. '))+(bpm?'Start slower if it is not clean, and only speed up when it is. ':'')+'The timer starts the animation and the click together; pause it any time. Tap "Mark as practised" any time, even if you played without the timer.'; card.insertBefore(metro,card.querySelector('.wtab'));
  var tvb=mkBtn(card.querySelector('.row'),'Show on TV','quiet',function(){ if(window.castDaily) castDaily(); toast('Sent to the TV. The timer starts in three seconds.'); }); tvb.classList.add('cast-only'); tvb.hidden=!(window.castConnected&&castConnected());
  var rb=mkBtn(card.querySelector('.row'),'Daily reminder','quiet',function(){openPrefs()}); rb.setAttribute('aria-label','Set a daily reminder');
  grid.appendChild(warmCalendar(w)); if(!done) card.appendChild(warmList(ex));
}
/* every exercise of this level and track; one is dealt at random each day, and any of them can be picked instead */
function warmList(ex,onPick){
  var pool=warmPool(warmLevel()),d=document.createElement('details'); d.className='wlist'; d.open=!!W.listOpen; d.addEventListener('toggle',function(){ W.listOpen=d.open; });
  var s=document.createElement('summary'); s.textContent='All '+pool.length+' warm-ups on this level'; d.appendChild(s);
  var p=document.createElement('p'); p.className='jsub'; p.textContent='A random one is dealt each day, and none comes back until you have seen them all. Tap one to do it today instead.'; d.appendChild(p);
  var ol=document.createElement('ol'); d.appendChild(ol);
  pool.forEach(function(x){ var li=document.createElement('li'),r=tpGet('w:'+x.id),l=r&&r.log[r.log.length-1],b=mkBtn(li,x.name,'quiet wpick'+(x.id===ex.id?' on':''),function(){ warmPickId(x.id); (onPick||warmRender)(); }); if(x.id===ex.id) b.setAttribute('aria-current','true');
    var n=document.createElement('span'); n.className='jsub'; n.textContent=(x.id===ex.id?'today':'')+(l?(x.id===ex.id?', ':'')+l.b+' bpm, '+TP_FEEL[l.f]:''); li.appendChild(n); ol.appendChild(li); });
  return d;
}
function warmMark(ex){ W.played={id:ex.id,bpm:MT.bpm}; var w=warmData(), tk=dayKey(), rt=typeof drToday==='function'&&drToday(); if(!w.days.hasOwnProperty(tk)){ w.days[tk]=ex.id; persist(); toast(rt?'Warm-up logged. On to the next part of your routine.':'Practice logged. See you tomorrow.'); } if(rt) drWarmLogged(); W.bump=0; warmRender(); }
function warmCalendar(w){
  var c=document.createElement('div'); c.className='gcard cal', m=W.month, y=m.getFullYear(), mo=m.getMonth(), first=new Date(y,mo,1), days=new Date(y,mo+1,0).getDate(), tk=dayKey();
  c.innerHTML='<div class="calhead"><button class="btn" aria-label="Previous month">&lsaquo;</button><b></b><button class="btn" aria-label="Next month">&rsaquo;</button></div><div class="calgrid" role="grid"></div><p class="legend"><i class="d ok"></i> practised <i class="d no"></i> missed <i class="d today"></i> today</p><p class="jsub calsum"></p>';
  c.querySelector('b').textContent=first.toLocaleString(undefined,{month:'long',year:'numeric'});
  var btns=c.querySelectorAll('.calhead .btn'); btns[0].addEventListener('click',function(){W.month=new Date(y,mo-1,1); warmRender()}); btns[1].addEventListener('click',function(){W.month=new Date(y,mo+1,1); warmRender()});
  var g=c.querySelector('.calgrid'), off=(first.getDay()+6)%7; 'MTWTFSS'.split('').forEach(function(l){var e=document.createElement('span'); e.className='dow'; e.textContent=l; g.appendChild(e)});
  for(var i=0;i<off;i++) g.appendChild(document.createElement('span'));
  var practised=0, missed=0;
  for(var d=1;d<=days;d++){
    var dt=new Date(y,mo,d), k=ymd(dt), e=document.createElement('span'); e.className='day'; e.textContent=d;
    var did=w.days.hasOwnProperty(k), past=k<tk, since=k>=w.start;
    if(did){e.classList.add('ok'); e.title='Practised'+(w.days[k]?': '+(warmFind(w.days[k])||{name:''}).name:''); practised++;}
    else if(past&&since){e.classList.add('no'); e.title='Missed'; missed++;}
    if(k===tk) e.classList.add('today'); g.appendChild(e);
  }
  c.querySelector('.calsum').textContent=practised+(practised===1?' day':' days')+' practised this month'+(missed?', '+missed+' missed.':'.');
  return c;
}
/* a gentle daily prompt: once per visit, on the map, if today's finger exercise is not done yet */
setTimeout(function(){
  try{ if(!save.warm||!warmLevel()) return; var w=warmData(); if(w.days.hasOwnProperty(dayKey())) return; if(window.__FRETROAD_TEST) return;
    if(sessionStorage.getItem('fr-fx-prompt')) return; var m=$('#v-map'); if(!m||m.hidden) return; sessionStorage.setItem('fr-fx-prompt','1');
    var rt=typeof drToday==='function'&&drToday(); if(!rt&&warmCoached()) return;
    toast(rt?"Today's routine: "+rt.day.focus+(rt.day.minutes?' ('+rt.day.minutes+' min)':'')+'. Open Daily when you are ready.':"Today's 5-minute finger exercise: "+warmToday().name+". Open Daily when you are ready."); }catch(e){}
},4000);
