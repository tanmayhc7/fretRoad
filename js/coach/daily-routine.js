/* Daily routine from the coach's plan. Once the player agrees to a practice plan in the coach chat, the coach sends it as a
   ```week block (see coach-extras.js), and the Daily screen turns today's day of that plan into a routine: each part with its
   minutes, a timer that runs part by part (and keeps running when a part's link opens another screen), and ticks that are kept
   per day. When the seven days are over, the routine repeats the same week until the coach makes a new one, so the player never
   has to pick what to practise. The player can set the routine aside and get the plain Daily screen back. */
var DR={timer:0,day:'',idx:-1,left:0,secs:0,paused:false};

/* today's part of the plan: {w, day, i (0-6), cycle (0 = the plan's own week), key} or null */
function drToday(){
  if(typeof cxWeek!=='function') return null; var w=cxWeek(); if(!w||w.routineOff) return null;
  var n=cxWeekIdx(w); if(n<0) return null; var L=Math.min(7,w.days.length),i=n%L;
  return {w:w,day:w.days[i],i:i,len:L,cycle:Math.floor(n/L),key:cxDay()};
}
/* "5 min: do this" -> {mins:5, text:'do this'} (also "5 minutes -", "5m ·") */
function drStep(s){
  var m=/^\s*(\d{1,3})\s*(?:min(?:ute)?s?|m)\b\.?\s*[:\-–—·]?\s*/i.exec(s);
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

/* tick or untick part k of today; the whole day counts as practised when every part is ticked */
function drTick(k,on){
  var t=drToday(); if(!t) return; var a=drTicks(t),has=a.indexOf(k)>=0;
  if(on===undefined) on=!has; if(on&&!has) a.push(k); if(!on&&has) a.splice(a.indexOf(k),1);
  var n=drSteps(t.day).length,all=a.filter(function(x){ return x<n; }).length>=n;
  if(all){ t.w.done=t.w.done&&typeof t.w.done==='object'?t.w.done:{}; t.w.done[t.key]=true;
    var wd=warmData(); if(!wd.days.hasOwnProperty(t.key)){ wd.days[t.key]=(W.ex&&W.ex.id)||''; } }
  persist(); return all;
}
/* the Daily warm-up was logged: tick the routine's warm-up part */
function drWarmLogged(){ var t=drToday(); if(!t) return; drSteps(t.day).forEach(function(s,k){ if(drIsWarm(s)&&drTicks(t).indexOf(k)<0) drTick(k,true); }); }

/* ---------- the part-by-part timer ---------- */
function drTimerStop(){ clearInterval(DR.timer); DR.timer=0; DR.idx=-1; DR.paused=false; drPill(); }
function drTimerStart(k){
  var t=drToday(); if(!t) return; var s=drSteps(t.day)[k]; if(!s||!s.mins) return;
  clearInterval(DR.timer); DR.day=t.key; DR.idx=k; DR.secs=s.mins*60; DR.left=DR.secs; DR.paused=false; initAudio();
  DR.timer=setInterval(drTickSecond,1000); drPill(); drRefresh();
}
function drTimerPause(){ if(DR.idx<0) return; if(DR.paused){ DR.paused=false; DR.timer=setInterval(drTickSecond,1000); } else { DR.paused=true; clearInterval(DR.timer); DR.timer=0; } drPill(); drRefresh(); }
function drTickSecond(){
  /* a new day, or the plan was forgotten or set aside: stop instead of counting on unseen */
  if(DR.day!==cxDay()||!drToday()){ drTimerStop(); drRefresh(); return; }
  DR.left--; if(DR.left>0){ drPill(); drLive(); return; }
  var k=DR.idx,t=drToday(); clearInterval(DR.timer); DR.timer=0; DR.idx=-1;
  try{ strum([64,67,72,76],.09); }catch(e){} if(navigator.vibrate) try{ navigator.vibrate(200); }catch(e){}
  var all=drTick(k,true),st=t?drSteps(t.day):[],next=-1,a=t?drTicks(t):[];
  for(var j=k+1;j<st.length;j++) if(a.indexOf(j)<0){ next=j; break; }
  toast(all?'Routine done for today. Nice work.':(next>=0?'Time. Next: '+drPlain(st[next].text).slice(0,60):'Time. Part done.'));
  drPill(); if(all&&drOnDaily()&&typeof warmRender==='function') warmRender(); else drRefresh();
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
function drLive(){ var c=document.querySelector('#drCard .dr-step.run .dr-clock'); if(c) c.textContent=drFmt(Math.max(0,DR.left)); }
function drRefresh(){ var c=$('#drCard'); if(c&&c.parentNode){ c.parentNode.replaceChild(drCard(),c); } }

/* ---------- the card on the Daily screen ---------- */
function drLinkify(host,text){
  var ok={}; if(typeof coachLinks==='function') coachLinks().forEach(function(l){ ok[l.id]=l.name; });
  var re=/\[\[open:([^\]|]+)(?:\|([^\]]*))?\]\]/g,last=0,m,s=String(text).replace(/\*\*/g,'');
  while((m=re.exec(s))){ host.appendChild(document.createTextNode(s.slice(last,m.index))); var id=m[1].trim(),lab=(m[2]||ok[id]||id).trim();
    if(ok[id]){ var b=document.createElement('button'); b.type='button'; b.className='btn co-link'; b.textContent=lab;
      b.addEventListener('click',function(h){ return function(){ if(h==='warmup'){ var c=document.querySelector('#warmRoot .wcard'); if(c) c.scrollIntoView({behavior:'smooth',block:'start'}); } else location.hash=h; }; }(id));
      host.appendChild(b); }
    else host.appendChild(document.createTextNode(lab)); last=m.index+m[0].length; }
  host.appendChild(document.createTextNode(s.slice(last)));
}
function drCard(){
  var t=drToday(),c=document.createElement('div'); c.className='gcard dr-card'; c.id='drCard'; setTimeout(drPill,0); if(!t) return c;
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
    tick.addEventListener('click',function(){ if(DR.idx===k) drTimerStop(); var all=drTick(k); if(all) toast('Routine done for today. Nice work.'); drRefresh(); if(all&&typeof warmRender==='function') setTimeout(warmRender,0); });
    li.appendChild(tick);
    var body=document.createElement('div'); body.className='dr-body';
    if(s.mins){ var mn=document.createElement('b'); mn.className='dr-min'; mn.textContent=s.mins+' min'; body.appendChild(mn); }
    var tx=document.createElement('span'); tx.className='dr-text'; drLinkify(tx,s.text); body.appendChild(tx); li.appendChild(body);
    if(s.mins&&!done){ var ctl=document.createElement('div'); ctl.className='dr-ctl';
      if(run){ var clk=document.createElement('b'); clk.className='dr-clock'; clk.textContent=drFmt(Math.max(0,DR.left)); ctl.appendChild(clk);
        mkBtn(ctl,DR.paused?'Resume':'Pause','',drTimerPause); mkBtn(ctl,'Stop','quiet',function(){ drTimerStop(); drRefresh(); }); }
      else mkBtn(ctl,'Start '+s.mins+' min',(DR.idx<0&&k===firstOpen())?'primary':'',function(){ drTimerStart(k); });
      li.appendChild(ctl); }
    ol.appendChild(li);
  });
  function firstOpen(){ for(var j=0;j<st.length;j++) if(a.indexOf(j)<0&&st[j].mins) return j; return -1; }
  var note=document.createElement('p'); note.className='jsub';
  note.textContent=nDone>=st.length?'All done for today. Your coach sees this and plans the next days around it.':'Press Start and the timer walks you through each part; tick a part off when you finish it, timer or not. A link opens that tool and the timer keeps running.';
  c.appendChild(note);
  if(t.cycle){ var rp=document.createElement('p'); rp.className='jsub'; rp.textContent='Your '+t.len+'-day plan has ended, so today repeats day '+(t.i+1)+'. Ask your coach for the next week whenever you like.'; c.appendChild(rp); }
  var row=document.createElement('div'); row.className='row'; c.appendChild(row);
  mkBtn(row,t.cycle?'Plan my next week':'Change my plan','',function(){ drAskCoach(t.cycle?CX_WEEK_NEW:'I want to change my daily routine. Ask me what to change.'); });
  mkBtn(row,'Set the routine aside','quiet',function(){ var w=cxWeek(); if(!w) return; drTimerStop(); w.routineOff=true; persist(); toast('Back to the plain Daily screen. Your coach can set the routine up again.'); if(typeof warmRender==='function') warmRender(); });
  return c;
}
/* open the coach screen and send it a message once it is up */
function drAskCoach(msg){
  location.hash='coach'; var n=0;
  (function wait(){ var v=$('#v-coach'); if(CO.built&&v&&!v.hidden&&!CO.busy){ coachSend(msg); return; } if(++n<40) setTimeout(wait,50); })();
}
/* a player who never set up Daily: pick a track and level from the plan and the coach's notes instead of asking first, so
   "Open my daily routine" lands on the routine (both can be changed on the Daily screen; the level tip points that out) */
function drSetupDaily(){
  var t=drToday(); if(!t) return false; var w=warmData(),txt=JSON.stringify(t.w.days)+' '+coachMem().facts.map(function(f){ return f.t; }).join(' '),first=false;
  if(!warmTrack()){ w.track=/finger|travis|arpeggio|classical/i.test(txt)?'finger':'strum'; first=true; }
  if(!warmLevel()){ w.level=/advanced/i.test(txt)?'advanced':(/intermediate/i.test(txt)?'intermediate':'beginner'); first=true; }
  if(first) persist(); return first;
}
