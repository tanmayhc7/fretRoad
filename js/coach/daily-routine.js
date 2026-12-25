/* Daily routine from the coach's plan. Once the player agrees to a practice plan in the coach chat, the coach sends it as a
   ```week block (see coach-extras.js), and the Daily screen turns today's day of that plan into a routine: each part with its
   minutes, a timer that runs part by part (and keeps running when a part's link opens another screen), and ticks that are kept
   per day. When the seven days are over, the routine repeats the same week until the coach makes a new one, so the player never
   has to pick what to practise. The player can set the routine aside and get the plain Daily screen back. */
var DR={timer:0,day:'',idx:-1,left:0,secs:0,paused:false,last:0};

/* today's part of the plan: {w, day, i (0-6), cycle (0 = the plan's own week), key} or null */
function drToday(){
  if(typeof cxWeek!=='function') return null; var w=cxWeek(); if(!w||w.routineOff) return null;
  var n=cxWeekIdx(w); if(n<0) return null; var L=Math.min(7,w.days.length),i=n%L;
  return {w:w,day:w.days[i],i:i,len:L,cycle:Math.floor(n/L),key:cxDay()};
}
/* "5 min: do this" -> {mins:5, text:'do this'} (also "5 minutes -", "5m ·") */
function drStep(s){
  var m=/^\s*\**\s*(?:(?:about|around|approx\.?|~)\s*)?(\d{1,3})(?:\s*(?:-|–|to)\s*\d{1,3})?\s*(?:min(?:ute)?s?|m)\b\.?\s*\**\s*[:\-–—·]?\s*(?:\*\*(?=\s)\s*)?/i.exec(s);
  return m?{mins:Math.min(120,+m[1]),text:s.slice(m[0].length)}:{mins:0,text:s};
}
function drSteps(day){
  var st=(day.steps||[]).map(drStep);
  if(!st.length) st=[{mins:day.minutes||0,text:day.focus}];
  return st;
}
function drTicks(t){ var w=t.w; if(!w.ticks||typeof w.ticks!=='object') w.ticks={};
  /* keep only the last two weeks of ticks */
  Object.keys(w.ticks).forEach(function(k){ if(k<cxDayAdd(t.key,-14)) delete w.ticks[k]; });
  if(!Array.isArray(w.ticks[t.key])) w.ticks[t.key]=[]; return w.ticks[t.key]; }
function drIsWarm(s){ return /\[\[open:warmup\b/i.test(s.text)||/^\s*(daily )?warm[- ]?up\b/i.test(s.text); }
function drPlain(s){ return String(s).replace(/\[\[open:[^\]|]*\|?([^\]]*)\]\]/g,'$1').replace(/\*\*/g,'').trim(); }
function drFmt(s){ return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2); }

/* whole seconds of real time since the last tick, at least one: a phone that slept or a throttled tab must not stretch the timer */
function drElapsed(o){ var now=Date.now(),n=Math.round((now-o.last)/1000); if(!o.last||n<0){ o.last=now; return 1; } n=Math.max(1,n); o.last+=n*1000; return n; }
/* Daily left open past midnight: show the new day (not in the middle of a warm-up timer or while something is being typed) */
function drNewDay(){
  if(!drOnDaily()||!W.day||W.day===dayKey()||W.timer) return false; var f=document.activeElement; if(f&&/^(TEXTAREA|INPUT)$/.test(f.tagName)&&$('#v-warm').contains(f)&&f.value) return false;
  if(DR.idx>=0&&DR.day!==cxDay()) drTimerStop(); sdStop(); W.bump=0;
  if(W.month&&ymd(W.month).slice(0,7)===String(W.day).slice(0,7)){ W.month=new Date(); W.month.setDate(1); }   /* the calendar was on this month: turn its page too */
  warmRender(); return true;
}
setInterval(drNewDay,20000);
document.addEventListener('visibilitychange',function(){ if(!document.hidden) drNewDay(); });
/* a button on yesterday's card was pressed */
function drStale(t){ if(t.key===cxDay()) return false; if(!drNewDay()) drRefresh(); toast('It is a new day, so here is today\'s routine.'); return true; }

/* tick or untick part k of today; the whole day counts as practised when every part is ticked */
function drTick(k,on){
  var t=drToday(); if(!t) return; var a=drTicks(t),has=a.indexOf(k)>=0,cnt=drSteps(t.day).length,full=function(){ return a.filter(function(x){ return x<cnt; }).length>=cnt; },was=full(); if(on!==false&&!has) sdTicked(k);
  if(on===undefined) on=!has; if(on&&!has) a.push(k); if(!on&&has) a.splice(a.indexOf(k),1);
  /* on the coach's Daily screen the warm-up step is the only place to log the warm-up, so its tick does it */
  var st=drSteps(t.day)[k],wx=st&&sdIsPlainWarm(st)&&warmCoached()?sdWarmEx():null,dd=warmData().days;
  if(wx){ if(on){ if(!dd.hasOwnProperty(t.key)) dd[t.key]=wx.id; } else if(dd[t.key]===wx.id) delete dd[t.key]; }
  var all=full();
  if(all){ t.w.done=t.w.done&&typeof t.w.done==='object'?t.w.done:{}; t.w.done[t.key]=true;
    var wd=warmData(); if(!wd.days.hasOwnProperty(t.key)){ wd.days[t.key]=(W.ex&&W.ex.id)||''; t.w.logged=t.key; } }
  else if(was){ if(t.w.done) delete t.w.done[t.key]; if(t.w.logged===t.key){ delete dd[t.key]; delete t.w.logged; } }   /* a tick taken back takes the finished day back too */
  persist(); return all;
}
/* the player ticks a part, or takes the tick back */
function drStepDone(k){ var all=drTick(k); if(all) toast('Routine done for today. Nice work.'); if(warmCoached()&&$('#drCard')){ warmCoachTicked(k); return; } drRefresh(); if(all&&typeof warmRender==='function') setTimeout(warmRender,0); }
/* the Daily warm-up was logged: tick the routine's warm-up part */
function drWarmLogged(){ var t=drToday(); if(!t) return; drSteps(t.day).forEach(function(s,k){ if(!drIsWarm(s)) return; if(DR.idx===k&&DR.day===t.key) drTimerStop(); if(drTicks(t).indexOf(k)<0) drTick(k,true); }); }

/* ---------- the part-by-part timer ---------- */
function drTimerStop(){ sdStop(); clearInterval(DR.timer); DR.timer=0; DR.idx=-1; DR.paused=false; drPill(); }
function drTimerStart(k){
  var t=drToday(); if(!t) return; var s=drSteps(t.day)[k]; if(!s||!s.mins) return;
  if(W.timer) warmStop(); clearInterval(DR.timer); DR.day=t.key; DR.last=Date.now(); DR.idx=k; DR.secs=s.mins*60; DR.left=DR.secs; DR.paused=false; initAudio();
  DR.timer=setInterval(drTickSecond,1000); drPill(); drRefresh(); sdTimer(k,true);
}
function drTimerPause(){ if(DR.idx<0) return; if(DR.paused){ if(W.timer) warmStop(); DR.paused=false; DR.last=Date.now(); DR.timer=setInterval(drTickSecond,1000); } else { DR.paused=true; clearInterval(DR.timer); DR.timer=0; } drPill(); drRefresh(); sdTimer(DR.idx,!DR.paused); }
function drTickSecond(){
  /* a new day, or the plan was forgotten or set aside: stop instead of counting on unseen */
  if(DR.day!==cxDay()||!drToday()){ drTimerStop(); drRefresh(); return; }
  DR.left-=drElapsed(DR); if(DR.left>0){ drPill(); drLive(); return; }
  var k=DR.idx,t=drToday(); clearInterval(DR.timer); DR.timer=0; DR.idx=-1;
  try{ niMute(1500,[64,67,72,76]); strum([64,67,72,76],.09); }catch(e){} if(navigator.vibrate) try{ navigator.vibrate(200); }catch(e){}
  var all=drTick(k,true),st=t?drSteps(t.day):[],next=-1,a=t?drTicks(t):[];
  for(var j=k+1;j<st.length;j++) if(a.indexOf(j)<0){ next=j; break; }
  toast(all?'Routine done for today. Nice work.':(next>=0?'Time. Next: '+drPlain(st[next].text).slice(0,60):'Time. Part done.'));
  drPill(); if(warmCoached()&&drOnDaily()&&$('#drCard')) warmCoachTicked(k); else if(all&&drOnDaily()&&typeof warmRender==='function') warmRender(); else drRefresh();
}
/* a small bar at the bottom while a part runs, so a link to another screen keeps the routine going */
function drPill(){
  var p=$('#drPill');
  if(DR.idx<0){ if(p) p.remove(); return; }
  var t=drToday(),s=t&&drSteps(t.day)[DR.idx]; if(!s){ if(p) p.remove(); return; }
  if(!p){ p=document.createElement('div'); p.id='drPill'; p.className='dr-pill'; p.setAttribute('role','status');
    p.innerHTML='<span class="dr-pt"></span><b class="dr-pc"></b><button type="button" class="btn quiet dr-pp"></button><button type="button" class="btn dr-pb">My routine</button>';
    p.querySelector('.dr-pp').addEventListener('click',drTimerPause);
    p.querySelector('.dr-pb').addEventListener('click',function(){ location.hash='warmup'; });
    document.body.appendChild(p); }
  p.querySelector('.dr-pt').textContent=drPlain(s.text).slice(0,48);
  p.querySelector('.dr-pc').textContent=drFmt(Math.max(0,DR.left));
  p.querySelector('.dr-pp').textContent=DR.paused?'Resume':'Pause';
  p.classList.toggle('home',drOnDaily());
}
function drOnDaily(){ var v=$('#v-warm'); return !!(v&&!v.hidden); }
/* the bar shows on every screen but Daily, also while paused, so recheck on each change of screen */
addEventListener('hashchange',function(){ setTimeout(drPill,0); });
function drLive(){ var c=document.querySelector('#drCard .dr-step.run .dr-clock'); if(c) c.textContent=drFmt(Math.max(0,DR.left)); var b=$('#sdPanel .sd-clock'); if(b&&SD.run) b.textContent=drFmt(Math.max(0,DR.left)); }
function drRefresh(){ var c=$('#drCard'); if(c&&c.parentNode){ c.parentNode.replaceChild(drCard(),c); } }

/* ---------- the card on the Daily screen ---------- */
function drLinkify(host,text){
  var ok=Object.create(null); if(typeof coachLinks==='function') coachLinks().forEach(function(l){ ok[l.id]=l.name; });
  var re=/\[\[open:([^\]|]+)(?:\|([^\]]*))?\]\]/g,last=0,m,s=String(text).replace(/\*\*/g,'');
  while((m=re.exec(s))){ host.appendChild(document.createTextNode(s.slice(last,m.index))); var id=m[1].trim(),lab=(m[2]||ok[id]||id).trim();
    if(id==='warmup'&&warmCoached()) host.appendChild(document.createTextNode(lab)); /* the exercise is spelled out in the step itself */
    else if(ok[id]){ var b=document.createElement('button'); b.type='button'; b.className='btn co-link'; b.textContent=lab;
      b.addEventListener('click',function(h){ return function(){ if(h==='warmup'){ var c=document.querySelector('#warmRoot .wcard'); if(c) c.scrollIntoView({behavior:'smooth',block:'start'}); } else location.hash=h; }; }(id));
      host.appendChild(b); }
    else host.appendChild(document.createTextNode(lab)); last=m.index+m[0].length; }
  host.appendChild(document.createTextNode(s.slice(last)));
}
function drCard(){
  var t=drToday(),c=document.createElement('div'); c.className='gcard dr-card'; c.id='drCard'; setTimeout(drPill,0); if(!t) return c; sdOpenKey(t);
  var st=drSteps(t.day),a=drTicks(t),total=st.reduce(function(n,s){ return n+s.mins; },0)||t.day.minutes||0,nDone=st.filter(function(_,k){ return a.indexOf(k)>=0; }).length;
  var lab=document.createElement('span'); lab.className='lab'; lab.textContent='Today\'s routine · from your coach plan'; c.appendChild(lab);
  var h=document.createElement('h2'); h.textContent=t.day.focus; c.appendChild(h);
  var sub=document.createElement('p'); sub.className='jsub dr-sub';
  sub.textContent=(total?total+' minutes · ':'')+(t.cycle?'Day '+(t.i+1)+' of your plan, repeating':'Day '+(t.i+1)+' of '+t.len)+(t.w.goal?' · Goal: '+t.w.goal:''); c.appendChild(sub);
  var bar=document.createElement('div'); bar.className='dr-bar'; bar.setAttribute('role','progressbar'); bar.setAttribute('aria-label','Parts done today'); bar.setAttribute('aria-valuemin','0'); bar.setAttribute('aria-valuemax',String(st.length)); bar.setAttribute('aria-valuenow',String(nDone));
  bar.innerHTML='<i></i>'; bar.firstChild.style.width=Math.round(100*nDone/st.length)+'%'; c.appendChild(bar);
  var ol=document.createElement('ol'); ol.className='dr-steps'; c.appendChild(ol);
  st.forEach(function(s,k){
    var done=a.indexOf(k)>=0,run=DR.idx===k&&DR.day===t.key,li=document.createElement('li'); li.className='dr-step'+(done?' done':'')+(run?' run':'');
    var tick=document.createElement('button'); tick.type='button'; tick.className='btn quiet dr-tick'; tick.textContent=done?'✓':''; tick.setAttribute('aria-pressed',done?'true':'false'); tick.setAttribute('aria-label',(done?'Done: ':'Mark done: ')+drPlain(s.text));
    tick.addEventListener('click',function(){ if(drStale(t)) return; if(DR.idx===k) drTimerStop(); drStepDone(k); });
    li.appendChild(tick);
    var body=document.createElement('div'); body.className='dr-body';
    if(s.mins){ var mn=document.createElement('b'); mn.className='dr-min'; mn.textContent=s.mins+' min'; body.appendChild(mn); }
    var tx=document.createElement('span'); tx.className='dr-text'; drLinkify(tx,s.text); body.appendChild(tx); li.appendChild(body);
    var ctl=document.createElement('div'); ctl.className='dr-ctl'; li.appendChild(ctl);
    if(s.mins&&!done){
      if(run){ var clk=document.createElement('b'); clk.className='dr-clock'; clk.textContent=drFmt(Math.max(0,DR.left)); ctl.appendChild(clk);
        mkBtn(ctl,DR.paused?'Resume':'Pause','',drTimerPause); mkBtn(ctl,'Stop','quiet',function(){ drTimerStop(); drRefresh(); }); }
      else mkBtn(ctl,'Start '+s.mins+' min',(DR.idx<0&&k===firstOpen())?'primary':'',function(){ if(!drStale(t)) drTimerStart(k); }); }
    sdMount(li,body,ctl,t,s,k);
    ol.appendChild(li);
  });
  function firstOpen(){ for(var j=0;j<st.length;j++) if(a.indexOf(j)<0&&st[j].mins) return j; return -1; }
  var note=document.createElement('p'); note.className='jsub';
  note.textContent=nDone>=st.length?'All done for today. Your coach sees this and plans the next days around it.':'Open a part to hear it and play along on the neck. Start runs its timer with the notes and a click; tick a part off when you finish it, timer or not. A link opens that tool and the timer keeps running.';
  c.appendChild(note);
  if(nDone>=st.length) c.appendChild(rcBlock(t));
  if(t.cycle){ var rp=document.createElement('p'); rp.className='jsub'; rp.textContent='Your '+t.len+'-day plan has ended, so today repeats day '+(t.i+1)+'. Ask your coach for the next week whenever you like.'; c.appendChild(rp); }
  var row=document.createElement('div'); row.className='row'; c.appendChild(row);
  mkBtn(row,t.cycle?'Plan my next week':'Change my plan','',function(){ drAskCoach(t.cycle?CX_WEEK_NEW:'I want to change my daily routine. Ask me what to change.'); });
  if(!warmCoached()) mkBtn(row,'Set the routine aside','quiet',function(){ var w=cxWeek(); if(!w) return; drTimerStop(); w.routineOff=true; persist(); toast('Back to the plain Daily screen. Your coach can set the routine up again.'); if(typeof warmRender==='function') warmRender(); });
  return c;
}
/* open the coach screen and send it a message once it is up */
function drAskCoach(msg){
  location.hash='coach'; var n=0;
  /* the coach may still be answering something else: wait for it while its screen is open, then say so instead of dropping the request */
  (function wait(){ var v=$('#v-coach'),up=CO.built&&v&&!v.hidden; if(up&&!CO.busy){ var box=$('#coIn'),typing=box?box.value:''; coachSend(msg); if(typing) box.value=typing; return; }   /* keep what the player began to type meanwhile */ n++; if(!up&&n>=40) return; if(n<1200){ setTimeout(wait,50); return; }
    var i=$('#coIn'); if(i&&!i.value) i.value=msg; toast('Your coach is still answering. Your request is in the box: send it when the answer is in.'); })();
}
/* a player who never set up Daily: pick a track and level from the plan and the coach's notes instead of asking first, so
   "Open my daily routine" lands on the routine (both can be changed on the Daily screen; the level tip points that out) */
function drSetupDaily(){
  var t=drToday(); if(!t) return false; var w=warmData(),txt=t.w.days.map(function(d){ return d.focus+' '+(d.steps||[]).join(' '); }).join(' ')+' '+coachMem().facts.map(function(f){ return f.t; }).join(' '),first=false;
  if(!warmTrack()){ w.track=/finger ?-?(?:pick|style)|travis|arpeggio|classical/i.test(txt)?'finger':'strum'; first=true; }
  if(!warmLevel()){ w.level=/advanced/i.test(txt)?'advanced':(/intermediate/i.test(txt)?'intermediate':'beginner'); first=true; }
  if(first) persist(); return first;
}

/* ---------- routine check-in ---------- */
/* when today's routine is done: "How did today feel?" in one tap. The answer is kept per day (w.checks) and shown to the coach;
   with a model plugged in, the coach rewrites tomorrow's day of the plan to fit (and only that day), and the card says what changed. */
var RC={busy:'',fail:''};
var RC_FEEL={easy:'too easy',right:'just right',hard:'too hard'};
var CX_CHECK='The player just finished today\'s routine and told you how it felt (below). Rewrite only tomorrow\'s day of their plan to fit: if it felt too easy, step it up (a few bpm faster, a longer take, the next skill); if too hard, ease off (slower, shorter parts, more time on the basics, the easier chord versions); if just right, keep it close with one small step forward. Keep about the same total minutes, start with the Daily warm-up step linked as [[open:warmup|Daily warm-up]], start every step with its minutes ("10 min: ..."), say exactly what to play in it, and give every step but the warm-up its [[demo: ...]] as under STEP DEMOS. Reply with one short sentence saying what you changed for tomorrow, then one block fenced with ```day and ``` holding JSON like {"focus": "G to C changes", "minutes": 15, "steps": ["5 min: [[open:warmup|Daily warm-up]]", "10 min: ..."]}. No questions, no answer buttons, no notes block.';
function rcChecks(w){ if(!w.checks||typeof w.checks!=='object') w.checks={}; Object.keys(w.checks).forEach(function(k){ if(k<cxDayAdd(cxDay(),-14)) delete w.checks[k]; }); return w.checks; }
function rcBlock(t){
  var w=t.w,v=rcChecks(w)[t.key],box=document.createElement('div'); box.className='rc-box';
  var q=document.createElement('p'); q.className='rc-q'; q.textContent=v?'Today felt '+RC_FEEL[v]+'.':'How did today feel?'; box.appendChild(q);
  var row=document.createElement('div'); row.className='row rc-row'; row.setAttribute('role','group'); row.setAttribute('aria-label','How did today feel?'); box.appendChild(row);
  [['easy','Too easy'],['right','Just right'],['hard','Too hard']].forEach(function(o){
    var b=mkBtn(row,o[1],v===o[0]?'primary':'',function(){ rcPick(o[0]); }); b.setAttribute('aria-pressed',v===o[0]?'true':'false'); if(RC.busy===t.key) b.disabled=true; });
  var adj=w.adj&&w.adj.day===t.key?w.adj:null,note=document.createElement('p'); note.className='jsub rc-note'; note.setAttribute('aria-live','polite');
  var j=(t.i+1)%t.len,next=w.days[j];
  if(RC.busy===t.key) note.textContent='Your coach is adjusting tomorrow...';
  else if(adj&&adj.line) note.textContent='Tomorrow, adjusted by your coach: '+adj.line+(next?' ('+next.focus+(next.minutes?', '+next.minutes+' min':'')+')':'');
  else if(v&&RC.fail===t.key) note.textContent='Saved. Your model did not answer, so tomorrow stays as planned; your coach sees how today went next time you chat.';
  else if(v&&t.len<2) note.textContent='Saved. Your plan has a single day, so it stays as it is; your coach sees how today went next time you chat.';
  else if(v&&!aiConfigured()) note.textContent='Saved. Your coach sees this next time you chat (plug in your own model under AI settings and it adjusts tomorrow for you).';
  else if(v) note.textContent='Saved.';
  else note.textContent='Two taps and your coach tunes tomorrow to you.';
  box.appendChild(note);
  return box;
}
function rcPick(v){
  var t=drToday(); if(!t||RC.busy) return; var w=t.w,ch=rcChecks(w),same=ch[t.key]===v; ch[t.key]=v; persist();
  if(!aiConfigured()||t.len<2||(same&&w.adj&&w.adj.day===t.key)){ drRefresh(); return; }
  rcAdjust(t,v);
}
function rcDayParse(txt){ var o=cxBlock(txt,'day'); if(!o) return null; var r=cxWeekParse('```week\n'+JSON.stringify({days:[o]})+'\n```'); return r&&r.days[0]; }
function rcAdjust(t,v){
  /* a second answer on the same day (a mis-tap) starts from the day as it was planned, not from the first adjustment */
  var w=t.w,j=(t.i+1)%t.len,a=w.adj,old=a&&a.day===t.key&&a.j===j&&a.was&&a.made===w.days[j].made?a.was:w.days[j],key=t.key,ref=save; RC.busy=key; RC.fail=''; drRefresh();
  var today=drSteps(t.day).map(function(s){ return (s.mins?s.mins+' min: ':'')+drPlain(s.text); }).join('; ');
  var u='Today (day '+(t.i+1)+' of my plan) was "'+t.day.focus+'": '+today+'.\nIt felt '+RC_FEEL[v]+'.\nTomorrow is day '+(j+1)+', "'+old.focus+'"'+(old.minutes?' ('+old.minutes+' min)':'')+': '+sdFull(old).join('; ')+'.\nAdjust tomorrow.';
  cxAsk('checkin',u,CX_CHECK).then(function(txt){
    if(ref!==save) return; var d=rcDayParse(txt),W2=cxWeek(); if(!d||W2!==w) throw new Error('no plan');
    d.made=Date.now(); w.days[j]=d; w.adj={day:key,j:j,was:old,made:d.made,line:cxClean(String(txt).replace(/```day[\s\S]*?(?:```|$)/gi,'')).replace(/\s+/g,' ').slice(0,200)}; persist();
  }).catch(function(){ if(ref===save) RC.fail=key; })
  .then(function(){ RC.busy=''; if(ref===save) drRefresh(); });
}
