/* Shared constants, helpers, saved progress */
/* Shown in Settings. Change it with: python3 tools/version.py bump */
/* inside the iPhone app ('ios') or the Android app ('android'); '' on the web */
var IN_APP=location.protocol==='fretroad:'?'ios':(window.FretRoadAndroid?'android':'');
var APP_VERSION='1.0.0', APP_BUILD=19;
var $=function(s,r){return (r||document).querySelector(s)};
var RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
function aNote(p){ return (/^[AEF]/.test(NAMES[p])?'an ':'a ')+NAMES[p]; }
var INTS=['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7'];
var OPEN=[64,59,55,50,45,40];          // rows top to bottom: high E, B, G, D, A, low E
var SNAME=['high E','B','G','D','A','low E'];
var FRETS=12, X0=90, SC=2080;
var posX=function(n){return X0+SC*(1-Math.pow(2,-n/12))};
var cellX=function(f){return f===0?50:(posX(f-1)+posX(f))/2};
var rowY=function(s){return 52+s*40};
var pcOf=function(s,f){return (OPEN[s]+f)%12};

/* ---------- saved progress (per viewer, optional) ---------- */
/* Tester build (?tester=1 or dist/fretroad-tester.html): everything unlocked, saved apart from real progress */
var TESTER=!!window.__FRETROAD_TESTER||/[?&]tester(=|&|$)/.test(location.search);
/* Players: each profile has its own saved progress. The first profile keeps the original key, so existing progress is untouched. */
var PROFILES=(function(){ var d={active:'p1',list:[{id:'p1',name:'Player 1',color:0}]};
  try{ var r=JSON.parse(localStorage.getItem('fretroad-profiles')); if(r&&Array.isArray(r.list)&&r.list.length&&r.list.some(function(p){return p.id===r.active})) return r; }catch(e){} return d; })();
/* a damaged or hand-made save (storage, or an imported file) must not stop the page, and its scores go on the page as numbers only */
function saveClean(o){
  ['done','passed','chSeen'].forEach(function(k){ if(o[k]!==undefined) o[k]=Array.isArray(o[k])?o[k].filter(function(x){ return typeof x==='number'&&isFinite(x); }):[]; });
  ['best','bestTime','pathRuns'].forEach(function(k){ var v=o[k]; if(v===undefined) return; if(!v||typeof v!=='object'||Array.isArray(v)){ o[k]={}; return; } Object.keys(v).forEach(function(i){ if(typeof v[i]!=='number'||!isFinite(v[i])) delete v[i]; }); });
  if(o.evenBest!==undefined&&(typeof o.evenBest!=='number'||!isFinite(o.evenBest))) delete o.evenBest;
  var obj=function(x){ return !!x&&typeof x==='object'&&!Array.isArray(x); };
  if(o.warm&&!obj(o.warm)) delete o.warm; if(o.warm&&o.warm.days&&!obj(o.warm.days)) delete o.warm.days;
  if(o.neck!==undefined&&!obj(o.neck)) delete o.neck; if(o.daily!==undefined&&!obj(o.daily)) delete o.daily;
  if(o.songs!==undefined) o.songs=Array.isArray(o.songs)?o.songs.filter(obj):[];
  var w=obj(o.coach)&&o.coach.week; if(w&&Array.isArray(w.days)){ w.days=w.days.map(function(d){ d=obj(d)?d:{focus:'Practice'}; if(d.focus!==undefined&&typeof d.focus!=='string') d.focus='Practice';
    var st=Array.isArray(d.steps)?d.steps:(typeof d.steps==='string'?[d.steps]:[]); if(!Array.isArray(d.steps)||st.some(function(s){ return typeof s!=='string'; })){ d.steps=st.filter(function(s){ return typeof s==='string'; }); delete d.demos; } return d; }); }
  return o;
}
function profileKey(id){ return id==='p1'?'fretroad-v1':'fretroad-v1-'+id; }
var KEY=TESTER?'fretroad-tester':profileKey(PROFILES.active), save={done:[],intro:false};
try{var raw=localStorage.getItem(KEY); if(raw){var o=JSON.parse(raw); if(o&&typeof o==='object'&&!Array.isArray(o)&&o.done) save=saveClean(o);}}catch(e){}
if(TESTER&&!save.done.length){ var allIds=[]; for(var ti=1;ti<=19;ti++) allIds.push(ti); for(var tj=20;tj<=25;tj++) allIds.push(tj); save={done:allIds.slice(),passed:allIds.slice(),best:{},intro:true,story:'road',chSeen:[1,2,3,4],tour:1,warm:null}; }
if(!save.passed) save.passed=[];
if(!save.best) save.best={};
var SAVE_RAW=null; try{ SAVE_RAW=localStorage.getItem(KEY); }catch(e){}   /* what this page last read or wrote */
function persist(){ if(typeof cloudTouched==='function') cloudTouched(); try{var s=JSON.stringify(save); localStorage.setItem(KEY,s); SAVE_RAW=s; return true;}catch(e){ storeWarn(); return false; }}
/* the same player open in another tab saved something: take it over, or the next save here would undo it */
function saveAdopt(){
  var raw,o; try{ raw=localStorage.getItem(KEY); if(!raw||raw===SAVE_RAW) return false; o=JSON.parse(raw); }catch(e){ return false; }
  if(!o||typeof o!=='object'||Array.isArray(o)||!o.done) return false;
  if(typeof cloudAdopted==='function') cloudAdopted();
  var was=save; SAVE_RAW=raw; save=saveClean(o); if(!save.passed) save.passed=[]; if(!save.best) save.best={};
  if(typeof CO!=='undefined'&&CO.saveRef===was) CO.saveRef=CO.busy||CO.rec||!$('#v-coach').hidden?save:null;   /* a coach session in use here goes on; one that is not is read again */
  if(typeof applyPrefs==='function'){ applyPrefs(); syncLefty(); } redrawOpen(); return true;
}
addEventListener('storage',function(e){ if(e.key===KEY) saveAdopt(); });
document.addEventListener('visibilitychange',function(){ if(!document.hidden) saveAdopt(); });   /* a sleeping tab may have missed the news */
/* the screens that only list what is saved, drawn again after the save was replaced */
function redrawOpen(){
  if(typeof views==='undefined') return; var v=function(k){ var e=$('#v-'+k); return !!e&&!e.hidden; };
  if(v('map')) drawMap(); if(v('neck')) nkShow(); if(v('songs')) showSongs(); updateStat();
}
/* storage is full or switched off: say so, once a visit, instead of losing the progress without a word */
var STORE_WARNED=false;
function storeWarn(){ if(STORE_WARNED) return; STORE_WARNED=true; setTimeout(function(){ toast('Your progress could not be saved: this device\'s storage is full or switched off. Use Download progress in Settings to keep a copy.',9000); },600); }
if(TESTER) persist();

function rnd(n){return Math.floor(Math.random()*n)}
function pick(a){return a[rnd(a.length)]}
function shuffle(a){a=a.slice(); for(var i=a.length-1;i>0;i--){var j=rnd(i+1),t=a[i];a[i]=a[j];a[j]=t;} return a}
/* ---------- toast ---------- */
var toastT=null;
function toast(msg,ms){
  var host=$('#toastHost'); host.innerHTML=''; var d=document.createElement('div'); d.className='toast'; d.textContent=msg; host.appendChild(d);
  clearTimeout(toastT); toastT=setTimeout(function(){host.innerHTML=''},ms||2400);
}

/* ---------- typewriter ---------- */
function typeInto(el,text,cls){
  if(el._t) clearInterval(el._t);
  el.className=cls||''; el._full=text;
  if(RM){el.textContent=text; return;}
  var i=0; el.textContent='';
  el._t=setInterval(function(){i+=2; el.textContent=text.slice(0,i); if(i>=text.length){clearInterval(el._t); el._t=null;}},18);
}
function finishType(el){if(el._t){clearInterval(el._t); el._t=null; el.textContent=el._full; return true;} return false;}

