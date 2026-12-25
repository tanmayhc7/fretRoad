/* Neck memory: what the player knows, string by string and fret by fret, and a short review of whatever is about to fade.
   Every place on the neck sits in a box. A right answer moves it up a box and sends it further away (1, 3, 7, 14, 30, 60 days);
   a miss puts it back at the start. Answering early, before a note is due, changes nothing: only remembering it after a gap counts.
   The stop quizzes and note drills feed it too. All on this device, no tokens.
   save.neck = {c: {'s,f': {b: box 0-6, d: due time, t: last answer, a: answers, m: misses}}} */
var NK_DAYS=[0,1,3,7,14,30,60],NK_N=12,NK_NEW=5,NK_KEYS=['noteAt','findNote','bNatClick','bOpenClick'],boardN=null,NK_NOTE='';
function nkData(){
  var N=save.neck; if(!N||typeof N!=='object'||Array.isArray(N)) N=save.neck={}; if(!N.c||typeof N.c!=='object'||Array.isArray(N.c)) N.c={};
  return N.c;
}
function nkGet(s,f){ var C=nkData(),k=s+','+f,e=Object.prototype.hasOwnProperty.call(C,k)?C[k]:null; if(!e) return null;
  if(typeof e!=='object'||!isFinite(e.b)||!isFinite(e.d)||e.b===null||e.d===null){ delete C[k]; return null; }   /* an imported file can hold anything */
  e.b=Math.max(0,Math.min(NK_DAYS.length-1,Math.round(+e.b))); e.d=+e.d; if(e.d>nkDueAt(61)) e.d=nkDueAt(NK_DAYS[e.b]); ['a','m'].forEach(function(k){ if(typeof e[k]!=='number'||!isFinite(e[k])) e[k]=0; });   /* the device's clock was wrong once: do not lose the note for years */ return e; }
/* due at the start of the day n days from now, so "tomorrow" means tomorrow morning */
function nkDueAt(n){ var d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()+n); return d.getTime(); }
/* slow = right, but it had to be worked out: it stays in its box */
function nkNote(s,f,ok,slow){
  var C=nkData(),now=Date.now(),e=nkGet(s,f)||(C[s+','+f]={b:0,d:0,t:0,a:0,m:0}); e.a=(+e.a||0)+1; e.t=now;
  if(!ok){ e.m=(+e.m||0)+1; e.b=0; e.d=now+6e5; }
  else if(e.b===0){ e.b=1; e.d=nkDueAt(1); }
  else if(now>=e.d){ if(!slow) e.b=Math.min(NK_DAYS.length-1,e.b+1); e.d=nkDueAt(NK_DAYS[e.b]); }
  persist();
}
function nkState(s,f){ var e=nkGet(s,f); if(!e) return 'new'; if(e.d<=Date.now()) return 'due'; return e.b>=3?'known':'learn'; }
function nkAll(){ var out=[]; for(var s=0;s<6;s++) for(var f=0;f<=FRETS;f++) out.push({s:s,f:f,st:nkState(s,f)}); return out; }
function nkCount(){ var n={'new':0,learn:0,due:0,known:0,all:0}; nkAll().forEach(function(c){ n[c.st]++; n.all++; }); return n; }
/* what is waiting: notes on the neck, and quiz topics from earlier stops (a few at a time) */
function nkReady(){ return {n:nkCount().due,t:Math.min(3,nkTopics().length)}; }
function nkReadyText(r){ return [r.n?r.n+(r.n===1?' note':' notes'):'',r.t?r.t+' older quiz topic'+(r.t===1?'':'s'):''].filter(Boolean).join(' and ')+(r.n+r.t===1?' is':' are')+' ready to review.'; }
/* called for every first answer in a quiz */
function nkSettle(q,ok){
  var c=null; if(!q||NK_KEYS.indexOf(q.key)<0) return;
  if(q.nk) c=q.nk; else if(q.kind==='click'&&q.click){ if(ok&&q.at) c=q.at; else if(q.click.f!==undefined) c={s:q.click.s,f:q.click.f}; else for(var f=0;f<=FRETS&&!c;f++) if(pcOf(q.click.s,f)===q.click.pc) c={s:q.click.s,f:f}; }
  else if(q.board&&q.board[0]) c=q.board[0];
  if(c) nkNote(c.s,c.f,ok,Date.now()-(Q.shown||0)>12000);
}
/* ---------- quiz topics that have gone quiet: right last time, but a while ago ---------- */
function nkTopics(){
  if(typeof adData!=='function') return []; var K=adData().k,weak=adWeak().map(function(w){ return w.key; }),now=Date.now();
  return Object.keys(K).map(function(key){
    var e=K[key]; if(NK_KEYS.indexOf(key)>-1||weak.indexOf(key)>-1||!adKnown(key)||!e||!Array.isArray(e.r)||!e.r.length||!isFinite(e.t)||!adLvOk(e.lv)) return null;
    var n=0; for(var i=e.r.length-1;i>=0&&e.r[i];i--) n++;
    var due=(+e.t)+NK_DAYS[Math.max(1,Math.min(NK_DAYS.length-1,n))]*864e5; return due<=now?{key:key,lv:e.lv,due:due}:null;
  }).filter(Boolean).sort(function(a,b){ return a.due-b.due; });
}
/* ---------- the review ---------- */
function nkAsk(s,f){
  var p=pcOf(s,f),q,find=f>0&&f<FRETS&&Math.random()<.5;   /* the open string and fret 12 share a name, so they are always asked by place */
  if(find) q={kind:'click',key:'findNote',prompt:'Click a '+NAMES[p]+' on the '+SNAME[s]+' string.',click:{s:s,pc:p},after:[{s:s,f:f,kind:'found',label:NAMES[p]}],explain:NAMES[p]+' is at fret '+f+' on the '+SNAME[s]+' string.'};
  else q={key:'noteAt',prompt:f?'Which note is on fret '+f+' of the '+SNAME[s]+' string?':'Which note is the open string '+(s+1)+'? String 1 is the thinnest.',
    board:[{s:s,f:f,kind:'ghost',label:'?',reveal:{kind:'found',label:NAMES[p]}}],choices:noteChoices(p),
    explain:f?'Fret '+f+' is '+f+' semitone'+(f===1?'':'s')+' above the open '+NAMES[pcOf(s,0)]+', which makes it '+NAMES[p]+'.':'Open, it is '+NAMES[p]+'.'};
  q.nk={s:s,f:f}; q.lv=1; return q;
}
/* new places come in a sensible order: the plain letter names first, from the low E string up */
function nkFresh(){
  var nat=[0,2,4,5,7,9,11]; return nkAll().filter(function(c){ return c.st==='new'; }).sort(function(a,b){
    var x=nat.indexOf(pcOf(a.s,a.f))<0?1:0,y=nat.indexOf(pcOf(b.s,b.f))<0?1:0; return x-y||b.s-a.s||a.f-b.f; });
}
function nkSession(){
  var due=nkAll().filter(function(c){ return c.st==='due'; }).sort(function(a,b){ return nkGet(a.s,a.f).d-nkGet(b.s,b.f).d; }),
    top=nkTopics().slice(0,due.length>=NK_N?2:3).map(function(t){ return adBuild(t.key,t.lv); }).filter(Boolean),
    cells=due.slice(0,NK_N-top.length),fresh=nkFresh().slice(0,Math.min(NK_NEW,NK_N-top.length-cells.length)),list=cells.concat(fresh);
  return shuffle(list.map(function(c){ return nkAsk(c.s,c.f); }).concat(top));
}
/* the places closest to slipping, for a player who wants more before anything is due */
function nkExtra(){ return shuffle(nkAll().filter(function(c){ return c.st!=='new'; }).sort(function(a,b){ var x=nkGet(a.s,a.f),y=nkGet(b.s,b.f); return x.b-y.b||x.d-y.d; }).slice(0,8)).map(function(c){ return nkAsk(c.s,c.f); }); }
function nkReview(extra){
  var list=extra?nkExtra():nkSession(); if(!list.length){ location.replace('#neck'); toast('Nothing to review right now.'); return; }
  prepQuizView(); Q.mode='neck'; Q.level=null; Q.mod=null; Q.lv=1; Q.resume=false; Q.active=true; Q.streak=0; Q.queue=list; Q.i=0; Q.first=0; Q.total=list.length; Q.marks=[];
  $('#qWhere').textContent='Your neck'; $('#qTitle').textContent=extra?'Extra practice':'Neck review';
  typeInto($('#qBubble'),extra?'Nothing is due yet, so this is a warm-up. It will not move your review dates unless you miss one.':'The notes you are about to forget, and a few new ones. Answer from memory, not by counting up.');
  renderQ();
}
function nkResult(rv){
  var n=nkCount(),rd=nkReady(),left=rd.n+rd.t; rv.innerHTML='<h3></h3><p></p><div class="acts" id="qra"></div>';
  rv.querySelector('h3').textContent=Q.first+' of '+Q.total+' remembered';
  rv.querySelector('p').textContent=(Q.first<Q.total?'The ones you missed come back today. ':'')+'You know '+n.known+' of '+n.all+' places on the neck, and '+n.learn+' are on their way. '+(left?nkReadyText(rd):nkNextText());
  var ra=$('#qra'); if(left) mkBtn(ra,'Keep going','primary',function(){ nkReview(); }); mkBtn(ra,'See your neck',left?'':'primary',function(){ location.hash='neck'; }); mkBtn(ra,'Back to the map','',function(){ location.hash='map'; });
}
function nkWhen(t){ var d=Math.round((new Date(t).setHours(0,0,0,0)-nkDueAt(0))/864e5); return d<=0?'later today':(d===1?'tomorrow':'in '+d+' days'); }
function nkNextText(){ var ds=nkAll().filter(function(c){ return c.st!=='new'&&c.st!=='due'; }).map(function(c){ return nkGet(c.s,c.f).d; }); return ds.length?'The next review is '+nkWhen(Math.min.apply(null,ds))+'.':''; }
/* ---------- the map of the neck (#neck) ---------- */
var NK_WORD={'new':'not asked yet',learn:'learning',due:'ready to review',known:'known'};
function nkShow(){
  showView('neck'); updateStat();
  if(!boardN) boardN=createBoard($('#boardN'),function(s,f){ pluck(OPEN[s]+f); boardN.vib(s); nkTell(s,f); });
  boardN.clearOrbs(); nkAll().forEach(function(c){ boardN.orb('n'+c.s+','+c.f,{s:c.s,f:c.f,kind:'nk nk-'+c.st,label:c.st==='new'?'':NAMES[pcOf(c.s,c.f)]}); });
  var n=nkCount(),rd=nkReady(),due=rd.n+rd.t,fresh=n['new']>0;
  $('#nkKnown').textContent=n.known; $('#nkOf').textContent=' of '+n.all+' places known';
  $('#nkLead').textContent=n['new']===n.all?'Start with a short review. Every note you answer lights up here, and comes back just before you would forget it.':
    (due?nkReadyText(rd)+' A few minutes now saves relearning later.':(nkNextText()+(fresh?' You can learn a few new notes now.':'')));
  var a=$('#nkActs'); a.innerHTML='';
  if(due||fresh) mkBtn(a,due?'Review now':(n['new']===n.all?'Start':'Learn new notes'),'primary',function(){ location.hash='neckreview'; });
  if(!due&&n.learn+n.known) mkBtn(a,'Practise anyway','',function(){ location.hash='neckextra'; });
  ['known','learn','due','new'].forEach(function(k){ $('#nkKey .nk-'+k+' b').textContent=n[k]; });
  $('#nkSay').textContent='Click any place on the neck to hear it and see how well you know it.';
}
function nkTell(s,f){
  var e=nkGet(s,f),st=nkState(s,f),where=f?'fret '+f+' on the '+SNAME[s]+' string':'the open '+SNAME[s]+' string',p=$('#nkSay');
  if(!e){ p.textContent='You have not been asked about '+where+' yet.'; return; }
  p.textContent=NAMES[pcOf(s,f)]+', '+where+': '+NK_WORD[st]+'. '+(e.a-e.m)+' right of '+e.a+(st==='due'?'.':', back '+nkWhen(e.d)+'.');
}
/* ---------- the card above the drills on the map ---------- */
function nkMapDraw(){
  var h=$('#nkCard'); if(!h) return; var n=nkCount(),seen=n.all-n['new'],rd=nkReady(),due=rd.n+rd.t; h.innerHTML=''; h.hidden=!(seen||save.passed.length); if(h.hidden) return;
  var t=document.createElement('div'),b=document.createElement('strong'),p=document.createElement('p'); b.textContent='Your neck'; p.textContent=(seen?n.known+' of '+n.all+' places known. ':'See which notes you know by heart. ')+(due?nkReadyText(rd):(seen?nkNextText():'Each one comes back just before you would forget it.')); t.appendChild(b); t.appendChild(p); h.appendChild(t);
  var r=document.createElement('div'); r.className='row'; h.appendChild(r); if(due) mkBtn(r,'Review','primary',function(){ location.hash='neckreview'; }); mkBtn(r,'See your neck','',function(){ location.hash='neck'; });
}
/* ---------- one line for the coach ---------- */
function nkCoachText(){
  var n=nkCount(); if(n['new']===n.all) return ''; var by=[0,1,2,3,4,5].map(function(s){ var a=0,m=0; for(var f=0;f<=FRETS;f++){ var e=nkGet(s,f); if(e){ a+=+e.a||0; m+=+e.m||0; } } return {s:s,a:a,r:a?m/a:0}; }).filter(function(x){ return x.a>=4&&x.r>=.25; }).sort(function(x,y){ return y.r-x.r; }).slice(0,2);
  return 'Neck memory (notes known by string and fret, reviewed on a schedule at [[open:neck|Your neck]]): '+n.known+' of '+n.all+' places known, '+n.learn+' learning, '+n.due+' due for review'+(by.length?'; most misses on the '+by.map(function(x){ return SNAME[x.s]+' string ('+Math.round(x.r*100)+'% missed)'; }).join(' and '):'')+'.';
}
