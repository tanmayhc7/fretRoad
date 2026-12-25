/* Coach, part 4: what the coach does outside its chat, and a few extras inside it. Needs coach-prompt.js and coach-ui.js first.
   1 Explain this stop: on a lesson step, or after answering a quiz question, ask the coach why, in plain words.
   2 Daily tip: one short tip a day on the map, from the coach's notes on the player and this week's plan.
   3 Mistake review: after a quiz, the questions missed become a five-minute drill.
   4 Weekly practice plan: seven days that each start with the Daily warm-up. A day ticks itself off when the player does the
     warm-up or records a take, and the coach adjusts the rest of the week after takes.
   5 Song-to-chart setup: name a song and the coach drafts chords by section, capo, tempo and strum, for the player to confirm,
     save to Songs for the play-along, or practise here.
   6 Progress recap: this week's takes against last week's (or the first takes of the week), worked out on this device.
   7 Read aloud: the coach's replies spoken by the browser's own speech, so the player can keep both hands on the guitar.
   As everywhere in the coach, only text goes to the model, never audio. Everything kept lives in save.coach (per player). */
var CX={qTok:0,lTok:0,tipBusy:false,tipFail:'',built:false};
var CX_EXPLAIN='Explain why the right answer is right in two to four short sentences of plain words, the way you would to a student sitting next to you. If they answered wrong, say in a few words why that answer was a natural mistake. Add one quick way to see or hear it on a guitar or on the on-screen fretboard. No questions back, no answer buttons, no notes block, no links.';
var CX_LESSON='Explain this lesson step in plain words, in three to five short sentences, as you would to a student sitting next to you: what it means, why it matters for their playing, and one way to try it on a guitar (or on the on-screen fretboard if your notes say they have no guitar). No questions back, no answer buttons, no notes block, no links.';
var CX_REVIEW='Turn the questions this player missed into one five-minute drill. Name what the misses have in common in one sentence, then give 3 to 5 numbered steps with minutes that add up to 5. Make each step concrete (which strings, frets and notes, what to say out loud), on a real guitar if your notes say they have one, otherwise on the on-screen fretboard. End with how they will know they have it. You may add up to two [[open:...]] links (the stop to review, or a matching practice drill). No questions back and no answer buttons. If the misses show a pattern worth keeping, you may save it in a remember block (for example "struggles: notes on the B string").';
var CX_TIP='Write today\'s tip for this player: one or two short sentences, under 45 words, with something they can try in today\'s practice, based on your notes, their recent takes and today\'s day of their week plan. Make it different from day to day. Plain text: no greeting, no question, no answer buttons, no notes block, at most one [[open:...]] link.';
var CX_WEEK_NEW='Make me a practice plan for the next 7 days, starting today, built around the Daily warm-up. Ask me first if you need to know anything.';
var CX_WEEK_ADJ='Look at my latest takes and adjust the rest of my week plan if it needs it.';

/* ---------- shared ---------- */
function cxDay(d){ return ymd(d||new Date()); }
function cxDayAdd(key,n){ var a=key.split('-'); return ymd(new Date(+a[0],+a[1]-1,+a[2]+n)); }
function cxSystem(extra){
  var M=coachMem(),plan=(CO.loaded&&CO.saveRef===save)?CO.plan:null;
  return COACH_PROMPT+'\n'+coachContext({plan:plan,calibrated:typeof crLat==='function'?!!crLat():undefined,links:coachLinks(),facts:M.facts.map(function(f){ return f.t; }),log:M.log.slice(-12),since:M.seen||0,week:cxWeekText()})+'\n\nTHIS REQUEST\n'+extra;
}
function cxAsk(task,user,extra){ return aiAsk({task:task,system:cxSystem(extra),cacheSystem:COACH_PROMPT.length+1,messages:[{role:'user',content:user}]}); }
/* a one-off answer is shown without the chat's machinery: hidden blocks, setup blocks and answer buttons all go */
function cxClean(t){ return ctStripPlan(coachStripMem(t)).replace(/\[\[choices\+?:[^\]]*\]\]/gi,'').replace(/\n{3,}/g,'\n\n').trim(); }
/* the JSON inside a ```name block. Models sometimes forget the closing fence or leave a comma too many: read those too. null when there is
   no block, or when it was cut off (cxBlockBad tells the two apart, so the player hears about it instead of finding nothing saved) */
function cxBlock(t,name){
  var m=new RegExp('```'+name+'[ \\t]*\\n?([\\s\\S]*?)(?:```|$)','i').exec(String(t||'')); if(!m) return null; var s=m[1].trim(),a=s.search(/[{\[]/),z=Math.max(s.lastIndexOf('}'),s.lastIndexOf(']'))+1;
  s=a>=0&&z>a?s.slice(a,z):s; try{ return JSON.parse(s); }catch(e){} try{ return JSON.parse(s.replace(/,(\s*[}\]])/g,'$1')); }catch(e){ return null; }
}
function cxBlockBad(t,name,parsed){ return !parsed&&new RegExp('```'+name+'\\b','i').test(String(t||'')); }
function cxPlain(t){ return String(t||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim(); }
function cxNeedAI(){ if(aiConfigured()) return false; aiOpenDialog(); return true; }
function cxRun(host,label,task,user,extra,live,remember){
  host.hidden=false; host.innerHTML=''; var l=document.createElement('span'); l.className='lab'; l.textContent=label; host.appendChild(l);
  var body=document.createElement('div'); body.className='cx-body jsub'; body.textContent='Your coach is thinking...'; host.appendChild(body); var ref=save;
  /* resolves true when the answer is shown, false when the model failed (so the caller can offer the button again) */
  return cxAsk(task,user,extra).then(function(t){ if(!live()) return true; if(remember&&ref===save) coachRemember(coachMemLines(t)); body.className='cx-body'; body.innerHTML=''; coachRender(body,cxClean(t),false); return true; })
    .catch(function(e){ if(!live()) return true; body.textContent='Your model did not answer: '+((e&&e.message)||'error')+'. Try again in a moment.'; return false; });
}

/* ---------- 1. explain this stop ---------- */
function cxQuizReset(){ CX.qTok++; var h=$('#qCoach'); if(h){ h.hidden=true; h.innerHTML=''; } }
function cxQuizExplain(acts,q,ok){
  if(!aiConfigured()) return; var tok=CX.qTok;
  var btn=mkBtn(acts,'Ask the coach why','quiet',function(){ if(CX.qTok!==tok) return; btn.disabled=true;
    var where=Q.mode==='stop'&&Q.level?'the quiz for the stop "'+Q.level.title+'"':(Q.mod?(Q.mod.coach?'the quiz you wrote for me, "'+Q.mod.name+'"':'the practice drill "'+Q.mod.name+'"'):'a quiz');
    var right=(q.choices||[]).filter(function(c){ return c.ok; }).map(function(c){ return c.label; });
    var u=['Explain this question from '+where+' in plain words.','Question: '+q.prompt];
    if(q.choices&&q.choices.length) u.push('Choices: '+q.choices.map(function(c){ return c.label; }).join(' | ')+'.');
    if(right.length) u.push('Right answer: '+right.join(' or ')+'.');
    u.push(q.picked?'I answered: '+q.picked+' ('+(ok?'right':'wrong')+').':(ok?'I got it right.':'I got it wrong.'));
    if(q.explain) u.push('The app\'s own explanation: '+q.explain);
    cxRun($('#qCoach'),'Your coach','explain',u.join('\n'),CX_EXPLAIN,function(){ return CX.qTok===tok; },false).then(function(ok){ if(!ok) btn.disabled=false; });
  });
}
function cxLessonReset(){ CX.lTok++; var h=$('#lCoach'),b=$('#lAsk'); if(h){ h.hidden=true; h.innerHTML=''; } if(b){ b.hidden=!aiConfigured(); b.disabled=false; } }
function cxLessonAsk(){
  if(cxNeedAI()) return; var st=cur&&cur.lesson&&cur.lesson[lstep]; if(!st||phase!=='lesson') return;
  var tok=++CX.lTok,b=$('#lAsk'); b.disabled=true;
  cxRun($('#lCoach'),'Your coach','explain','Explain this lesson step from the stop "'+cur.title+'".\nStep '+(lstep+1)+' of '+cur.lesson.length+': '+st.title+'\nWhat the lesson says: '+cxPlain(st.text),CX_LESSON,function(){ return CX.lTok===tok; },false)
    .then(function(){ if(CX.lTok===tok) b.disabled=false; });
}
(function(){ var b=document.getElementById('lAsk'); if(b) b.addEventListener('click',cxLessonAsk); })();

/* ---------- 3. mistake review ---------- */
function cxReviewOffer(rv){
  if(!aiConfigured()) return; var miss=Q.queue.filter(function(q){ return q.missed&&!q.retry; }); if(!miss.length) return;
  var tok=++CX.qTok,box=document.createElement('div'); box.className='cx-review'; rv.appendChild(box);
  var where=Q.mode==='stop'&&Q.level?'the stop "'+Q.level.title+'"'+(typeof isDone==='function'&&isDone(Q.level.id)?' (link id stop-'+Q.level.id+')':''):(Q.mod?(Q.mod.coach?'your own quiz "'+Q.mod.name+'"':'the practice drill "'+Q.mod.name+'" (link id practice-'+Q.mod.id+')'):'a quiz');
  var row=document.createElement('div'); row.className='acts'; box.appendChild(row); var out=document.createElement('div'); out.className='cx-ans'; out.hidden=true; out.setAttribute('aria-live','polite'); box.appendChild(out);
  var btn=mkBtn(row,'Turn my '+(miss.length===1?'miss':miss.length+' misses')+' into a 5-minute drill','',function(){ if(CX.qTok!==tok) return; btn.disabled=true;
    var u=['I just did the quiz for '+where+' and missed these questions on the first try:'];
    miss.forEach(function(q,i){ var right=(q.choices||[]).filter(function(c){ return c.ok; }).map(function(c){ return c.label; });
      u.push((i+1)+') '+q.prompt+(right.length?' Right answer: '+right.join(' or ')+'.':'')+(q.picked?' I answered: '+q.picked+'.':'')+(q.explain?' Why: '+q.explain:'')); });
    u.push('Make me a 5-minute drill for exactly these.');
    cxRun(out,'Your 5-minute drill','review',u.join('\n'),CX_REVIEW,function(){ return CX.qTok===tok; },true).then(function(ok){ if(!ok) btn.disabled=false; });
  });
}

/* ---------- 2. daily tip on the map ---------- */
function cxTipDraw(){
  cxNudgeDraw(); var box=$('#cxTip'); if(!box) return; var M=coachMem(),today=cxDay();
  if(!aiConfigured()||M.tipOff||!(M.facts.length||M.log.length||M.seen)){ box.hidden=true; return; }
  var tip=M.tip&&M.tip.day===today&&typeof M.tip.text==='string'?M.tip:null;
  if(!tip&&!CX.tipBusy&&CX.tipFail!==cxTipKey()) cxTipFetch(false);
  if(!tip&&!CX.tipBusy){ box.hidden=true; return; }
  box.hidden=false; box.innerHTML='';
  var lab=document.createElement('span'); lab.className='lab'; lab.textContent='Today\'s tip from your coach'; box.appendChild(lab);
  var body=document.createElement('div'); body.className='cx-body'; box.appendChild(body);
  if(tip) coachRender(body,tip.text,false); else { body.className='cx-body jsub'; body.textContent='Your coach is writing today\'s tip...'; }
  var w=cxWeek(),i=w?cxWeekIdx(w):-1;
  if(w&&i>=0&&i<7&&w.days[i]){ var d=w.days[i],p=document.createElement('p'); p.className='cx-today'; p.textContent='Today\'s plan: '+d.focus+(d.minutes?' ('+d.minutes+' min)':'')+(cxDayDone(w,today)?' · done':''); box.appendChild(p); }
  var row=document.createElement('div'); row.className='row'; box.appendChild(row);
  mkBtn(row,'Open the coach','',function(){ location.hash='coach'; });
  if(tip){ var an=mkBtn(row,'Another tip','quiet',function(){ an.disabled=true; cxTipFetch(true); }); an.disabled=CX.tipBusy; }
  mkBtn(row,'Hide tips','quiet',function(){ coachMem().tipOff=true; persist(); box.hidden=true; toast('Tips hidden. Turn them back on from the coach screen.'); });
}
/* a failed tip is not asked for again the same day, unless the AI settings change (a fixed key, another model) */
function cxTipKey(){ return cxDay()+'|'+JSON.stringify(aiCfg()); }
function cxTipFetch(force){
  var M=coachMem(),ref=save,today=cxDay(),old=M.tip&&M.tip.text; CX.tipBusy=true;
  cxAsk('tip','Today\'s tip, please.'+(force&&old?' Make it about something other than this one: '+old:''),CX_TIP).then(function(t){
    var txt=cxClean(t).slice(0,600); if(!txt) throw new Error('empty'); if(ref===save){ M.tip={day:today,text:txt}; persist(); }
  }).catch(function(){ if(!force) CX.tipFail=cxTipKey(); else toast('Your model did not answer. Try again in a moment.'); })
  .then(function(){ CX.tipBusy=false; if(!$('#v-map').hidden) cxTipDraw(); });
}

/* ---------- streak nudge on the map ---------- */
/* from mid-afternoon, a player who practised yesterday but not yet today gets a friendly line before the streak breaks. Built-in
   lines work without a model; with one (and once the coach has been used) the coach writes one line a day. */
var CX_NUDGE_HOUR=15;
var CX_NUDGE='Write one friendly line, under 30 words, nudging this player to practise today so they keep their Daily streak going (the numbers are in the request). Mention today\'s plan or something from your notes if it fits. Warm, never guilt-tripping. Plain text: no greeting, no question, no answer buttons, no notes block, no links.';
var CX_NUDGE_LINES=[
  'Your {n}-day streak is still going. Five minutes today keeps it alive{plan}.',
  '{n} days in a row so far. A short session today, even just the warm-up, makes it {n1}{plan}.',
  'Don\'t let {n} days slip: pick up the guitar for five minutes and the streak carries on{plan}.',
  'Your hands remember yesterday. Give them five minutes today and your streak reaches {n1}{plan}.'];
function cxStreakState(){
  var w=save.warm; if(!w||!w.days||typeof warmStreak!=='function') return null; var today=cxDay();
  if(Object.prototype.hasOwnProperty.call(w.days,today)) return null; var n=warmStreak(w); return n>0?{n:n,today:today}:null;
}
function cxNudgeLocal(st){
  var plan='',t=typeof drToday==='function'?drToday():null; if(t) plan=': today\'s routine is '+t.day.focus;
  var a=st.today.split('-'),i=(+a[2]+ +a[1])%CX_NUDGE_LINES.length;
  return CX_NUDGE_LINES[i].replace(/\{n\}/g,st.n).replace(/\{n1\}/g,st.n+1).replace('{plan}',plan);
}
function cxNudgeDraw(){
  var box=$('#cxNudge'); if(!box) return; var st=cxStreakState(),M=save.coach&&typeof save.coach==='object'?save.coach:{},hid=M.nudge&&M.nudge.hide===(st&&st.today);
  if(!st||hid||new Date().getHours()<CX_NUDGE_HOUR||M.nudgeOff){ box.hidden=true; return; }
  M=coachMem(); var mine=M.nudge&&M.nudge.day===st.today&&typeof M.nudge.text==='string'?M.nudge.text:'';
  if(!mine&&!CX.nudgeBusy&&CX.nudgeFail!==st.today&&aiConfigured()&&(M.facts.length||M.log.length||M.seen)) cxNudgeFetch(st);
  box.hidden=false; box.innerHTML='';
  var lab=document.createElement('span'); lab.className='lab'; lab.textContent='Keep your streak'; box.appendChild(lab);
  var body=document.createElement('div'); body.className='cx-body'; body.textContent=mine||cxNudgeLocal(st); box.appendChild(body);
  var row=document.createElement('div'); row.className='row'; box.appendChild(row);
  mkBtn(row,'Open Daily','primary',function(){ location.hash='warmup'; });
  mkBtn(row,'Not today','quiet',function(){ var m=coachMem(); m.nudge={day:m.nudge&&m.nudge.day,text:m.nudge&&m.nudge.text,hide:st.today}; persist(); box.hidden=true; });
}
function cxNudgeFetch(st){
  var M=coachMem(),ref=save; CX.nudgeBusy=true;
  cxAsk('nudge','My Daily streak is '+st.n+' day'+(st.n>1?'s':'')+' and I have not practised yet today. Nudge me.',CX_NUDGE).then(function(t){
    var txt=cxClean(t).replace(/\s+/g,' ').slice(0,240); if(!txt) throw new Error('empty'); if(ref===save){ M.nudge={day:st.today,text:txt,hide:M.nudge&&M.nudge.hide}; persist(); }
  }).catch(function(){ CX.nudgeFail=st.today; }).then(function(){ CX.nudgeBusy=false; if(!$('#v-map').hidden) cxNudgeDraw(); });
}

/* ---------- 4. weekly practice plan ---------- */
function cxWeek(){ var w=coachMem().week; return w&&typeof w==='object'&&Array.isArray(w.days)&&w.days.length&&/^\d{4}-\d\d-\d\d$/.test(w.start||'')?w:null; }
/* a plan made today, before the player flew west, starts "tomorrow": its first day is still today */
function cxWeekIdx(w){ var a=w.start.split('-'),t=new Date(),n=Math.round((Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())-Date.UTC(+a[0],+a[1]-1,+a[2]))/864e5); return n===-1?0:n; }
function cxDayDone(w,key){
  if(w.done&&w.done[key]) return true;
  var wd=save.warm&&save.warm.days; if(wd&&Object.prototype.hasOwnProperty.call(wd,key)) return true;
  return coachMem().log.some(function(x){ return x&&+x.d>0&&cxDay(new Date(x.d))===key; });
}
function cxWeekParse(t){
  var o=cxBlock(t,'week');
  var days=o&&Array.isArray(o.days)?o.days:null; if(!days) return null;
  days=days.slice(0,7).map(function(d){ if(!d||typeof d!=='object') d={focus:String(d||'')}; var st=Array.isArray(d.steps)?d.steps:(d.steps?[d.steps]:[]);
    return {focus:String(d.focus||d.title||'').replace(/\s+/g,' ').trim().slice(0,80)||'Practice',minutes:ctNum(d.minutes,0,240,0),steps:st}; });
  /* each step's words, and beside them its demo (see step-demo.js) */
  days.forEach(function(d){ var a=d.steps.map(sdSplit).filter(function(s){ return s.text; }).slice(0,8); d.steps=a.map(function(s){ return s.text.slice(0,300); }); if(a.some(function(s){ return s.demo; })) d.demos=a.map(function(s){ return s.demo; }); });
  return days.length?{fresh:o.new===true,goal:String(o.goal||'').replace(/\s+/g,' ').trim().slice(0,200),days:days}:null;
}
function cxWeekApply(o){
  var M=coachMem(),old=cxWeek(),had={},today=function(){ var t=typeof drToday==='function'?drToday():null; return t?JSON.stringify(t.day.steps):''; },was=today();
  /* a demo the player asked for stays with its step when the plan is sent again */
  if(old) old.days.forEach(function(d){ if(d&&Array.isArray(d.demos)&&Array.isArray(d.steps)) d.steps.forEach(function(s,k){ var c=d.demos[k]; if(c&&c.d&&(!had['s'+s]||c.how)) had['s'+s]=c; }); });
  o.days.forEach(function(d){ (d.steps||[]).forEach(function(s,k){ var c=had['s'+s],now=d.demos&&d.demos[k]; if(!c||(now&&!c.how)) return; if(!d.demos) d.demos=d.steps.map(function(){ return null; }); d.demos[k]=c; }); });
  var i=old?cxWeekIdx(old):-1,keep=old&&!o.fresh&&i>=0&&i<7;
  M.week={start:keep?old.start:cxDay(),goal:o.goal||(keep?old.goal:''),days:o.days,made:Date.now(),done:keep&&old.done&&typeof old.done==='object'?old.done:{}};
  /* the routine's ticks on the Daily screen stay with an update; a fresh plan starts clean */
  if(keep&&old.ticks&&typeof old.ticks==='object') M.week.ticks=old.ticks;
  /* how the finished routines felt is the player's history, kept with any plan; the coach's tweak of tomorrow only with an update */
  if(old&&old.checks&&typeof old.checks==='object') M.week.checks=old.checks;
  if(keep&&old.adj) M.week.adj=old.adj;
  persist();
  /* the parts of today changed: a timer still running was for one of the old parts, and an open Daily shows them */
  if(today()!==was&&typeof drTimerStop==='function'){ drTimerStop(); if(drOnDaily()) showWarm(); }
  cxCardDraw(); return keep;
}
function cxWeekText(){
  var w=cxWeek(); if(!w) return ''; var i=cxWeekIdx(w);
  if(i<0||i>=7) return 'Their last week plan (started '+w.start+') has ended'+(i>=7&&!w.routineOff?' and their Daily routine is repeating it':'')+'; offer a new one when it fits.'+cxFeltText(w);
  return 'This week\'s plan (started '+w.start+', today is day '+(i+1)+')'+(w.goal?', goal: '+w.goal:'')+': '+w.days.map(function(d,k){ var key=cxDayAdd(w.start,k),done=cxDayDone(w,key);
    return 'day '+(k+1)+' '+d.focus+(d.minutes?' ('+d.minutes+' min)':'')+(k<i?(done?' done':' missed'):(k===i?(done?' done today':' today'):'')); }).join('; ')+'.'+cxFeltText(w);
}
/* the routine check-ins of the last week ("too easy" / "just right" / "too hard"), for the coach */
function cxFeltText(w){
  var c=w.checks&&typeof w.checks==='object'?w.checks:{},F={easy:'too easy',right:'just right',hard:'too hard'},from=cxDayAdd(cxDay(),-7);
  var L=Object.keys(c).filter(function(k){ return k>=from&&F[c[k]]; }).sort().map(function(k){ return k+' '+F[c[k]]; });
  return L.length?' How the finished routine felt (the player\'s check-in): '+L.join(', ')+'.':'';
}
function cxDayLabel(key){ var a=key.split('-'); return new Date(+a[0],+a[1]-1,+a[2]).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'}); }
function cxWeekDraw(){
  var host=$('#cxWeek'); if(!host) return; host.innerHTML=''; var w=cxWeek(),i=w?cxWeekIdx(w):-1,on=w&&i>=0&&i<7;
  if(!on){ var e=document.createElement('p'); e.className='jsub'; e.textContent=w?'Last week\'s plan has ended. Ask for a new one and it picks up from your takes.':'Ask your coach for a 7-day plan. Each day starts with the Daily warm-up and ticks itself off when you do it or record a take.'; host.appendChild(e);
    var r0=document.createElement('div'); r0.className='row'; host.appendChild(r0); mkBtn(r0,'Make my week plan','primary',function(){ coachSend(CX_WEEK_NEW); }); return; }
  if(w.goal){ var g=document.createElement('p'); g.className='cx-goal'; g.textContent=w.goal; host.appendChild(g); }
  var ol=document.createElement('ol'); ol.className='cx-days'; host.appendChild(ol);
  w.days.forEach(function(d,k){ var key=cxDayAdd(w.start,k),done=cxDayDone(w,key),li=document.createElement('li'); li.className=(k===i?'today':'')+(done?' done':'')+(k<i&&!done?' missed':'');
    var head=document.createElement('div'); head.className='cx-dhead'; var b=document.createElement('b'); b.textContent=(k===i?'Today':cxDayLabel(key)); var s=document.createElement('span'); s.textContent=d.focus+(d.minutes?' · '+d.minutes+' min':''); head.appendChild(b); head.appendChild(s);
    if(k<=i){ var auto=done&&!(w.done&&w.done[key]),t=document.createElement('button'); t.type='button'; t.className='btn quiet cx-tick'; t.textContent=done?'✓':'○'; t.setAttribute('aria-pressed',done?'true':'false'); t.setAttribute('aria-label',(done?'Done: ':'Mark done: ')+d.focus);
      if(auto){ t.disabled=true; t.title='Ticked off by your Daily warm-up or a take'; }
      else t.addEventListener('click',function(){ var W=cxWeek(); if(!W) return; W.done=W.done&&typeof W.done==='object'?W.done:{}; if(W.done[key]) delete W.done[key]; else W.done[key]=true; persist(); cxCardDraw(); });
      head.appendChild(t); }
    li.appendChild(head);
    if(k===i&&d.steps.length){ var st=document.createElement('div'); st.className='cx-steps'; coachRender(st,d.steps.map(function(x){ return '- '+x; }).join('\n'),false); li.appendChild(st); }
    ol.appendChild(li); });
  var r=document.createElement('div'); r.className='row'; host.appendChild(r);
  mkBtn(r,'Open my daily routine','primary',function(){ location.hash='warmup'; }); mkBtn(r,'Adjust to my takes','',function(){ coachSend(CX_WEEK_ADJ); }); mkBtn(r,'New plan','quiet',function(){ coachSend(CX_WEEK_NEW); });
}

/* ---------- 5. song-to-chart setup ---------- */
function cxChartParse(t){
  var o=cxBlock(t,'chart');
  if(!o||typeof o!=='object') return null; var ok=function(c){ return typeof parseChord!=='function'||!!parseChord(c); };
  var secs=Array.isArray(o.sections)?o.sections:(Array.isArray(o.chords)?[{name:'Verse',chords:o.chords}]:[]);
  secs=secs.slice(0,24).map(function(s){ s=s&&typeof s==='object'?s:{}; var ch=(Array.isArray(s.chords)?s.chords:String(s.chords||'').split(/[\s|,]+/)).map(function(c){ return String(c||'').trim(); }).filter(function(c){ return c&&c.length<=12&&ok(c); }).slice(0,32);
    return {name:String(s.name||'').replace(/[\[\]{}\n\r:]/g,' ').replace(/\s+/g,' ').trim().slice(0,30)||'Part',chords:ch}; }).filter(function(s){ return s.chords.length; });
  if(!secs.length) return null; var ts=CT_METERS[o.timeSig]?o.timeSig:'4/4';
  function txt(v,n){ return String(v||'').replace(/[{}\n\r]/g,' ').replace(/\s+/g,' ').trim().slice(0,n); }
  return {title:txt(o.title,80)||'Untitled song',artist:txt(o.artist,60),key:txt(o.key,8),capo:ctNum(o.capo,0,11,0),tempo:ctNum(o.tempo!==undefined?o.tempo:o.bpm,30,260,0),timeSig:ts,bpc:ctNum(o.beatsPerChord,1,32,CT_METERS[ts].bpb),strum:txt(o.strum,24),sure:/^(high|medium|low)$/.test(o.sure)?o.sure:'',sections:secs};
}
/* chords-only chart text that the Songs importer and the play-along already read */
function cxChartText(c){
  /* the chart reader takes "capo N" from anywhere in the text, so a title or artist that says it is left to the song's own title;
     the strum is joined with dashes so a pattern like "D D D D" is never read as a line of D chords */
  var L=[],noCapo=function(v){ return v&&!/capo\s*(?:on\s*)?(?:fret\s*)?\d/i.test(v); };
  if(noCapo(c.title)) L.push('{title: '+c.title+'}'); if(noCapo(c.artist)) L.push('{artist: '+c.artist+'}'); if(c.capo) L.push('Capo '+c.capo); if(c.tempo) L.push('{tempo: '+c.tempo+'}'); if(c.strum) L.push('Strum: '+c.strum.replace(/\s+/g,'-'));
  c.sections.forEach(function(s){ if(L.length) L.push(''); L.push('['+(SECTION_RE.test('['+s.name+']')?s.name:'Interlude, '+s.name)+']'); for(var i=0;i<s.chords.length;i+=4) L.push(s.chords.slice(i,i+4).join('   ')); });
  return L.join('\n');
}
function cxChartCard(host,c){
  var box=document.createElement('div'); box.className='co-plan cx-chart';
  var h=document.createElement('p'); var b=document.createElement('b'); b.textContent='Draft chart: '+c.title+(c.artist?' ('+c.artist+')':''); h.appendChild(b); box.appendChild(h);
  var meta=document.createElement('p'); meta.className='jsub'; meta.textContent=[c.key?'key '+c.key:'',c.capo?'capo '+c.capo:'no capo',c.tempo?c.tempo+' bpm':'',c.timeSig,c.strum?'strum '+c.strum:'',c.sure?({high:'the coach is fairly sure',medium:'check it against the recording',low:'a rough guess: check it against the recording'})[c.sure]:''].filter(Boolean).join(' · '); box.appendChild(meta);
  var pre=document.createElement('pre'); pre.className='co-code'; pre.textContent=c.sections.map(function(s){ return s.name+': '+s.chords.join(' '); }).join('\n'); box.appendChild(pre);
  var text=cxChartText(c),row=document.createElement('div'); row.className='row'; box.appendChild(row);
  function inSongs(){ return songsList().filter(function(s){ return s.title===c.title&&s.text===text; })[0]||null; }
  var sv=mkBtn(row,'Save to my Songs','primary',function(){ var s=inSongs(); if(s){ location.hash='jam-'+s.id; return; }
    s={id:newId(),title:c.title,text:text,an:{bpm:c.tempo||undefined,bpb:CT_METERS[c.timeSig].bpb,bpc:c.bpc,capo:c.capo}}; s.timeSig=c.timeSig; if(c.strum) s.strum=c.strum;
    songsList().unshift(s); persist(); sv.textContent='Play along'; toast('Saved to your Songs.'); if(CO.built) coachFormFromPlan(); });
  if(inSongs()) sv.textContent='Play along';
  mkBtn(row,'Practise it here','',function(){ var all=[]; c.sections.forEach(function(s){ all=all.concat(s.chords); });
    CO.plan=ctPlan({title:c.title,chords:all,timeSig:c.timeSig,beatsPerChord:c.bpc,capo:c.capo,bpm:c.tempo||CO.plan.target,strum:c.strum,notes:c.strum?'Strum '+c.strum:''},coachFreshPlan({})); coachFormFromPlan(); toast('Practice setup updated.'); });
  mkBtn(row,'Edit before saving','quiet',function(){ var go=function(){ removeEventListener('hashchange',go); setTimeout(function(){ openImport({id:null,title:c.title,text:text}); },0); };
    if(location.hash==='#songs'){ openImport({id:null,title:c.title,text:text}); return; } addEventListener('hashchange',go); location.hash='songs'; });
  host.appendChild(box);
}
function cxDraftSong(){
  var inp=$('#cxSongIn'),name=inp.value.replace(/\s+/g,' ').trim(); if(!name||CO.busy) return;
  if(!aiConfigured()){ aiOpenDialog(); return; } inp.value='';
  coachSend('Draft the chord chart for "'+name.slice(0,120)+'" so I can play along: the chords for each section, capo, tempo and strum pattern.');
}

/* ---------- 6. progress recap ---------- */
function cxMs(v){ v=Math.round(v); return Math.abs(v)<5?'right on the beat':Math.abs(v)+' ms '+(v<0?'early':'late'); }
function cxAvg(a,f){ var s=0,n=0; a.forEach(function(x){ var v=f(x); if(typeof v==='number'&&isFinite(v)){ s+=v; n++; } }); return n?s/n:null; }
function cxRecap(now){
  now=now||Date.now(); var W=7*864e5,log=coachMem().log.filter(function(x){ return x&&+x.d>0; }).sort(function(a,b){ return a.d-b.d; });
  var curr=log.filter(function(x){ return x.d>now-W&&x.d<=now; }),prev=log.filter(function(x){ return x.d>now-2*W&&x.d<=now-W; }),R={n:curr.length,lines:[]};
  if(!curr.length) return R;
  var days={}; curr.forEach(function(x){ days[cxDay(new Date(x.d))]=1; }); var wd=save.warm&&save.warm.days||{};
  for(var k=0;k<7;k++){ var key=cxDay(new Date(now-k*864e5)); if(Object.prototype.hasOwnProperty.call(wd,key)) days[key]=1; }
  var nd=Object.keys(days).length; R.lines.push(curr.length+' take'+(curr.length>1?'s':'')+', practice on '+nd+' day'+(nd>1?'s':'')+' this week'+(prev.length?' ('+prev.length+' take'+(prev.length>1?'s':'')+' the week before).':'.'));
  var half=Math.ceil(curr.length/2),base=prev.length?prev:(curr.length>=2?curr.slice(0,half):null),late=prev.length?curr:(curr.length>=2?curr.slice(half):null),vs=prev.length?'last week':'your first takes this week';
  if(base&&late){
    var s0=cxAvg(base,function(x){ return +x.sd; }),s1=cxAvg(late,function(x){ return +x.sd; });
    if(s0!==null&&s1!==null) R.lines.push('Steadiness: ±'+Math.round(s0)+' ms → ±'+Math.round(s1)+' ms around the beat ('+(s1<s0-1?'tighter':(s1>s0+1?'looser':'about the same'))+' than '+vs+').');
    var o0=cxAvg(base,function(x){ return x.mean===null||x.mean===undefined?null:+x.mean; }),o1=cxAvg(late,function(x){ return x.mean===null||x.mean===undefined?null:+x.mean; });
    if(o0!==null&&o1!==null) R.lines.push('Against the click: '+cxMs(o0)+' → '+cxMs(o1)+' on average.');
    var pb={},pl={}; function add(set,arr){ arr.forEach(function(x){ (Array.isArray(x.ch)?x.ch:[]).forEach(function(c){ if(!c||typeof c.p!=='string'||!isFinite(+c.m)) return; var e=set[c.p]||(set[c.p]={s:0,n:0}),n=Math.max(1,+c.n||1); e.s+=c.m*n; e.n+=n; }); }); }
    add(pb,base); add(pl,late);
    Object.keys(pl).filter(function(p){ return pb[p]; }).map(function(p){ var a=pb[p].s/pb[p].n,b=pl[p].s/pl[p].n; return {p:p,a:a,b:b,gain:Math.abs(a)-Math.abs(b)}; })
      .sort(function(x,y){ return Math.abs(y.gain)-Math.abs(x.gain); }).slice(0,3)
      .forEach(function(c){ R.lines.push('Your '+c.p.replace(/\s*→\s*/,' to ')+' change went from '+cxMs(c.a)+' to '+cxMs(c.b)+(Math.abs(c.gain)<5?' (about the same).':(c.gain>0?'.':' (it slipped).'))); });
  }
  var best={},before={}; log.forEach(function(x){ if(!x.clean) return; var t=String(x.title||'untitled'),set=x.d>now-W&&x.d<=now?best:(x.d<=now-W?before:null); if(set&&(!set[t]||x.bpm>set[t])) set[t]=+x.bpm; });
  Object.keys(best).slice(0,3).forEach(function(t){ R.lines.push('Clean take of "'+t+'" at '+best[t]+' bpm'+(before[t]?(best[t]>before[t]?' (up from '+before[t]+')':''):'')+'.'); });
  R.text='My practice week in numbers, measured by fretRoad:\n- '+R.lines.join('\n- ');
  return R;
}
function cxRecapDraw(){
  var host=$('#cxRecapBody'); if(!host) return; host.innerHTML=''; var R=cxRecap();
  if(!R.n){ var e=document.createElement('p'); e.className='jsub'; e.textContent='Record a few takes this week and your recap shows here: steadiness, how far ahead or behind the click you play, and how each chord change is coming along.'; host.appendChild(e); return; }
  var ul=document.createElement('ul'); ul.className='cx-recl'; R.lines.forEach(function(l){ var li=document.createElement('li'); li.textContent=l; ul.appendChild(li); }); host.appendChild(ul);
  var r=document.createElement('div'); r.className='row'; host.appendChild(r);
  mkBtn(r,'Ask the coach about my week','',function(){ coachSend(R.text+'\n\nWhat went well, and what should I focus on next week?'); });
}

/* ---------- 7. read aloud ---------- */
function cxCanSpeak(){ return typeof window.speechSynthesis!=='undefined'&&typeof window.SpeechSynthesisUtterance==='function'; }
function cxSpeakOn(){ return !!coachMem().speak&&cxCanSpeak(); }
function cxHush(){ if(!cxCanSpeak()) return; var S=window.speechSynthesis; try{ if(S.speaking||S.pending) S.cancel(); }catch(e){} }
function cxSpeechText(t){
  var names={}; coachLinks().forEach(function(l){ names[l.id]=l.name.replace(/\s*\(.*\)$/,''); });
  t=String(t||'').replace(/\[\[demo:[^\]]*\]\]/gi,' ').replace(/\[\[open:([^\]|]*)\]\]/g,function(a,id){ id=id.trim(); return names[id]||''; });
  return cxClean(String(t||'').replace(/\[\[choices\+?:([^\]]*)\]\]/gi,function(a,o){ var x=o.split('|').map(function(s){ return s.trim(); }).filter(Boolean); return x.length?'\nYou can answer: '+x.join(', ')+'.\n':''; }))
    .replace(/```[\s\S]*?```/g,' (see the screen for this part) ').replace(/\[\[open:[^\]|]*\|?([^\]]*)\]\]/g,'$1').replace(/\*\*|__|`/g,'').replace(/^#{1,6}\s+/gm,'').replace(/^\s*[-*•]\s+/gm,'')
    .replace(/(\d)\s*ms\b/g,'$1 milliseconds').replace(/\bbpm\b/gi,'beats per minute').replace(/±/g,'plus or minus ').replace(/→/g,' to ').replace(/\s+/g,' ').trim();
}
function cxSay(t){
  if(!cxSpeakOn()||(typeof VC!=='undefined'&&VC.on)||CO.rec||CO.starting||$('#v-coach').hidden) return;  /* not over a take, and not after leaving the coach */ var s=cxSpeechText(t); if(!s) return; cxHush();
  /* long utterances get cut off in some browsers, so speak sentence by sentence */
  var parts=s.match(/[^.!?]+[.!?]*\s*/g)||[s],chunk='',out=[]; parts.forEach(function(p){ if((chunk+p).length>220&&chunk){ out.push(chunk); chunk=''; } chunk+=p; }); if(chunk.trim()) out.push(chunk);
  out.forEach(function(c){ var u=new SpeechSynthesisUtterance(c.trim()); u.lang=document.documentElement.lang||'en'; try{ window.speechSynthesis.speak(u); }catch(e){} });
}
function cxSpeakBtn(){ var b=$('#cxSpeak'); if(!b) return; b.hidden=!cxCanSpeak(); var on=cxSpeakOn(); b.setAttribute('aria-pressed',on?'true':'false'); b.textContent=on?'Reading replies aloud':'Read replies aloud'; }

/* ---------- hooks from the coach screen ---------- */
function cxBuild(){
  if(CX.built) return; CX.built=true;
  $('#cxSpeak').addEventListener('click',function(){ var M=coachMem(); M.speak=!M.speak; persist(); if(!M.speak) cxHush(); cxSpeakBtn(); toast(M.speak?'Your coach\'s replies will be read aloud.':'Read aloud is off.'); });
  $('#cxDraft').addEventListener('click',cxDraftSong);
  $('#cxSongIn').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); cxDraftSong(); } });
  $('#cxTipOn').addEventListener('change',function(){ coachMem().tipOff=!this.checked; persist(); });
}
function cxCardDraw(){ if(!CO.built||!$('#cxCard')) return; cxWeekDraw(); cxRecapDraw(); if(typeof cqDraw==='function') cqDraw(); $('#cxTipOn').checked=!coachMem().tipOff; cxSpeakBtn(); }
/* a chart card under any reply that drafted one (also when the chat is replayed) */
function cxBubbleExtras(d,text){
  var c=cxChartParse(text); if(c) cxChartCard(d,c);
  [['week',cxBlockBad(text,'week',cxWeekParse(text)),'The plan in this message did not come through whole, so it could not be saved.','Please send the whole plan again.'],
   ['chart',cxBlockBad(text,'chart',c),'The song chart in this message did not come through whole, so it could not be shown.','Please send the whole chart again.']].forEach(function(x){ if(!x[1]) return;
    var n=document.createElement('p'); n.className='co-noted'; n.textContent=x[2]; d.appendChild(n); var r=document.createElement('div'); r.className='row'; d.appendChild(r); mkBtn(r,'Ask for it again','',function(){ coachSend(x[3]); }); });
}
/* side effects of a fresh reply: a new or adjusted week plan, and reading it aloud */
function cxAfterReply(t,d){
  var w=cxWeekParse(t);
  if(w){ var kept=cxWeekApply(w); if(d){ var n=document.createElement('p'); n.className='co-noted'; n.textContent=kept?'Plan updated. Your Daily routine follows it.':'Plan saved as your daily routine. Open Daily each day and it is all set up.'; d.appendChild(n);
    var r=document.createElement('div'); r.className='row'; d.appendChild(r); mkBtn(r,'Open my daily routine','primary',function(){ location.hash='warmup'; }); } }
  cxSay(t);
}
