/* Tempo progress: after an exercise the player says how the tempo felt, and the app remembers it per exercise. The next time that
   exercise comes up it starts from there, and the coach sees the history ("60 bpm on Monday, 70 on Tuesday, both comfortable").
   save.tempo = {key: {n: name, log: [{d: day, b: bpm, f: 'fast' | 'ok' | 'easy', t: time}]}}, one entry a day, at most 30 days per exercise.
   Keys: 'w:' + the Daily exercise's id, or 's:' + a routine step's words without its tempo, so "Travis picking at 60 bpm" and
   the same step at 64 bpm count as one exercise. */
var TP_FEEL={fast:'too fast',ok:'comfortable',easy:'could go faster'}, TP_MAX=60;
function tpAll(){ return save.tempo&&typeof save.tempo==='object'&&!Array.isArray(save.tempo)?save.tempo:(save.tempo={}); }
function tpGet(key){ var r=Object.prototype.hasOwnProperty.call(tpAll(),key)?tpAll()[key]:null; if(!r||!Array.isArray(r.log)) return null;
  /* an imported file can hold anything: keep only entries that make sense */
  r.log=r.log.filter(function(x){ return x&&typeof x==='object'&&/^\d{4}-\d\d-\d\d$/.test(x.d)&&isFinite(x.b)&&+x.b>0&&TP_FEEL.hasOwnProperty(x.f); }); r.n=String(r.n||''); return r.log.length?r:null; }
function tpClamp(b){ return Math.max(30,Math.min(240,Math.round(b))); }
function tpLog(key,name,bpm,feel){
  var A=tpAll(),r=tpGet(key)||(A[key]={n:'',log:[]}),k=dayKey(); r.n=String(name).slice(0,80);
  r.log=r.log.filter(function(x){ return x&&x.d!==k; }).concat([{d:k,b:tpClamp(bpm),f:feel,t:Date.now()}]).slice(-30);
  var ks=Object.keys(A); if(ks.length>TP_MAX) ks.sort(function(a,b){ return tpLastDay(a)<tpLastDay(b)?-1:1; }).slice(0,ks.length-TP_MAX).forEach(function(x){ delete A[x]; });
  persist();
}
function tpLastDay(key){ var r=tpGet(key); return r?r.log[r.log.length-1].d:''; }
function tpToday(key){ var r=tpGet(key),x=r&&r.log[r.log.length-1]; return x&&x.d===dayKey()?x:null; }
/* the last entry before today */
function tpBefore(key){ var r=tpGet(key),k=dayKey(),a=r?r.log.filter(function(x){ return x.d<k; }):[]; return a[a.length-1]||null; }
/* a coach's plan written after the last entry already takes it into account (the coach sees the history), so its own tempo stands.
   since = when the plan was made */
function tpNewer(x,since){ return !!(x&&since&&since>(+x.t||0)&&(x.t||tpDay(since)>x.d)); }
function tpDay(t){ return ymd(new Date(t)); }
/* where to start today: a little above a comfortable tempo, a little below one that was too fast; def when there is no history */
function tpStart(key,def,since){ var x=tpBefore(key); return x&&def&&!tpNewer(x,since)?tpClamp(x.b+({fast:-6,ok:4,easy:8}[x.f]||0)):def; }
/* "60 bpm", "60-80 bpm", "from 60 up to 80 bpm", "start at 60 and build up to 100 bpm": the first number is where to start */
var TP_BPM=/(\d{2,3})(?:\s*(?:bpm)?,?\s*(?:-|–|(?:(?:and|then)\s+)?(?:(?:build|work|go|move)(?:ing)?\s+)?(?:up\s+)?to)\s*\d{2,3})?\s*bpm/i;
/* a routine step's {key, name, bpm}, or null when it has no tempo; def = the tempo of its demo, for a step that names none */
function tpStep(s,def){
  var t=drPlain(s.text),m=TP_BPM.exec(t); if(!m&&!def) return null;
  var n=t.replace(new RegExp('[\\s,(]*\\b(?:at|from|to|up to|around|about|start(?:ing)? at)?\\s*'+TP_BPM.source+'\\)?','ig'),'').replace(/\s+/g,' ').replace(/[\s,.;:]+$/,'').trim();
  var k=n.toLowerCase().replace(/[^a-z0-9#♯♭ ]+/g,' ').replace(/\s+/g,' ').trim().slice(0,300); return k?{key:'s:'+k,name:n,bpm:m?+m[1]:def}:null;
}
function tpHint(key,since,def){
  var x=tpBefore(key); if(!x) return ''; if(tpNewer(x,since)) return 'Last time '+(x.f==='fast'?x.b+' bpm was too fast':'you were comfortable at '+x.b+' bpm')+'. Your coach set '+def+' for today.'; var s=tpClamp(x.b+({fast:-6,ok:4,easy:8}[x.f]||0));
  return x.f==='fast'?'Last time '+x.b+' bpm was too fast. Try '+s+' today.':'Last time you were comfortable at '+x.b+' bpm. Try '+s+' today.';
}
/* "How did 60 bpm feel?" with a tempo you can correct; done(…) redraws the host after an answer */
function tpAsk(key,name,bpm,done){
  var now=tpToday(key),b=now?now.b:tpClamp(bpm),box=document.createElement('div'); box.className='tp-box';
  var q=document.createElement('span'); q.className='tp-q'; box.appendChild(q);
  function step(d){ b=tpClamp(b+d); draw(); if(tpToday(key)) tpLog(key,name,b,tpToday(key).f); }
  var tempo=document.createElement('span'); tempo.className='tp-t'; box.appendChild(tempo);
  mkBtn(tempo,'−','quiet tp-n',function(){ step(-2); }).setAttribute('aria-label','Slower'); var v=document.createElement('b'); tempo.appendChild(v); mkBtn(tempo,'+','quiet tp-n',function(){ step(2); }).setAttribute('aria-label','Faster');
  var row=document.createElement('span'); row.className='tp-f'; row.setAttribute('role','group'); row.setAttribute('aria-label','How the tempo felt'); box.appendChild(row);
  [['fast','Too fast'],['ok','Comfortable'],['easy','Could go faster']].forEach(function(o){ var on=now&&now.f===o[0]; mkBtn(row,o[1],on?'primary':'',function(){ tpLog(key,name,b,o[0]); done(); }).setAttribute('aria-pressed',on?'true':'false'); });
  function draw(){ v.textContent=b+' bpm'; } draw(); q.textContent=now?'Saved for your coach:':'What tempo did you play, and how did it feel?';
  var p=tpBefore(key); if(now&&p&&p.f!=='fast'&&now.f!=='fast'&&now.b>p.b){ var up=document.createElement('span'); up.className='tp-up'; up.textContent='Up '+(now.b-p.b)+' bpm since last time.'; box.appendChild(up); }
  return box;
}
/* for the coach: the exercises played most recently, with their last few tempos */
function tpText(){
  var ks=Object.keys(tpAll()).filter(tpGet).sort(function(a,b){ return tpLastDay(a)<tpLastDay(b)?1:-1; }).slice(0,12); if(!ks.length) return '';
  return 'Tempo progress the player reported, by exercise, oldest first: '+ks.map(function(k){ var r=tpGet(k); return (k.indexOf('w:')?'':'Daily warm-up ')+'"'+r.n+'": '+r.log.slice(-5).map(function(x){ return x.d+' '+x.b+' bpm '+(TP_FEEL[x.f]||''); }).join(', '); }).join('; ')+'.';
}
