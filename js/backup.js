/* Download progress to a file and load it back, so it can move between browsers and devices.
   The file holds this player's whole save: chapters and stops, practice and songs, and everything the AI coach has built up
   (its notes about the player, the take log, the current chat and setup, the week plan, the daily tip, and anything later
   kept in save.coach), so a new device does not have to spend tokens teaching a fresh coach again. It also keeps which model
   is set up (provider, address, model name) but never keys or passwords. Recordings of songs stay on the device. */
var BK_DROPPED=false;   /* the last import took a key out because its address changed */
var BK_SECRET=/^(key|auth|token|secret|password)$/i;
/* an address can carry a key too (https://name:key@host, ?code=...): those parts never go into the file */
function bkUrlClean(v){
  if(typeof v!=='string'||!/^\s*https?:\/\//i.test(v)) return v;
  return v.replace(/^(\s*https?:\/\/)[^\/?#@]*@/i,'$1').replace(/#.*$/,'').replace(/\?(.*)$/,function(_,q){ q=q.split('&').filter(function(x){ return x&&!/key|code|token|sig|secret|auth|pass|pwd|credential/i.test(x.split('=')[0]); }).join('&'); return q?'?'+q:''; });
}
function bkSlug(s){ return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,24); }
function bkAiOut(){
  if(typeof aiCfg!=='function') return null; var c=aiOwnCfg(); if(!c||!c.provider) return null;   /* never another player's model */
  var o={provider:c.provider,vals:{}}; Object.keys(c.vals||{}).forEach(function(p){ if(!Object.prototype.hasOwnProperty.call(AI.providers,p)) return;   /* a provider this page does not know: there is no telling which of its fields is the key */
    var v=c.vals[p]||{},w={};
    Object.keys(v).forEach(function(k){ var f=typeof AI!=='undefined'&&AI.providers[p]?AI.providers[p].fields.filter(function(x){return x.key===k})[0]:null;
      if(!BK_SECRET.test(k)&&!(f&&f.secret)) w[k]=bkUrlClean(v[k]); }); o.vals[p]=w; });
  return o;
}
/* add the saved model setup on this device. A key typed in here is kept only while its address stays the same: it must never go to an
   address that came out of a file */
function bkAiIn(o){
  if(!o||typeof o!=='object'||typeof o.provider!=='string'||typeof aiCfg!=='function') return false;
  /* only providers and fields this page knows, so a hand-made file cannot slip in odd keys such as __proto__ */
  var known=typeof AI!=='undefined'?AI.providers:{},has=Object.prototype.hasOwnProperty; if(!has.call(known,o.provider)) return false;
  BK_DROPPED=false; var c=aiOwnCfg(); c.vals=c.vals&&typeof c.vals==='object'?c.vals:{};
  Object.keys(o.vals&&typeof o.vals==='object'?o.vals:{}).forEach(function(p){ var v=o.vals[p]; if(!has.call(known,p)||!v||typeof v!=='object') return;
    var cur=has.call(c.vals,p)&&c.vals[p]&&typeof c.vals[p]==='object'?c.vals[p]:(c.vals[p]={});
    var norm=function(u){ return bkUrlClean(String(u||'').trim()).replace(/\/+$/,''); },moved=false;
    known[p].fields.forEach(function(f){ var k=f.key; if(f.secret||BK_SECRET.test(k)||!has.call(v,k)||typeof v[k]!=='string') return;
      if(/^(base|url)$/i.test(k)||/^\s*https?:/i.test(v[k])){ if(norm(v[k])===norm(cur[k]!==undefined?cur[k]:f.def)) return; moved=true; }
      cur[k]=v[k]; });
    if(moved) known[p].fields.forEach(function(f){ if((f.secret||BK_SECRET.test(f.key))&&cur[f.key]){ delete cur[f.key]; if(p===(c.provider||o.provider)) BK_DROPPED=true; } }); });
  var had=has.call(known,c.provider||'')&&known[c.provider].fields.every(function(f){ return f.optional||!!String(((c.vals[c.provider]||{})[f.key]!==undefined?c.vals[c.provider][f.key]:f.def)||'').trim(); });
  if(!had){ c.provider=o.provider;
    /* an OpenAI-compatible server may work without a key, but hardly one out on the internet: ask for it instead of failing at the first question */
    var v=aiValues(c.provider,c),F=known[c.provider].fields,at=F.filter(function(f){ return /^(base|url)$/i.test(f.key); })[0],sec=F.filter(function(f){ return f.secret; })[0];
    if(at&&sec&&!String(v[sec.key]||'').trim()&&!aiUrlOk(String(v[at.key]||'').trim().replace(/^https/i,'http'))) c.needKey=c.provider; }
  aiSaveCfg(c); return true;
}
function bkCoachCount(c){ c=c&&typeof c==='object'?c:{}; return {facts:Array.isArray(c.facts)?c.facts.length:0,chat:Array.isArray(c.chat)?c.chat.length:0,takes:Array.isArray(c.log)?c.log.length:0,plan:!!c.plan,week:!!c.week}; }
function exportProgress(){
  if(typeof CO!=='undefined'&&CO.loaded&&CO.saveRef===save&&typeof coachSaveSession==='function') coachSaveSession();
  var who=typeof profileActive==='function'&&!TESTER?(profileActive()||{}).name:'', ai=bkAiOut();
  var out={app:'fretroad',version:2,saved:new Date().toISOString(),player:who||'',progress:save};
  if(ai) out.ai=ai;
  var data=JSON.stringify(out,null,2), name='fretroad-progress'+(bkSlug(who)?'-'+bkSlug(who):'')+'-'+ymd(new Date())+'.json';
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href)},2000);
  var n=bkCoachCount(save.coach); toast((IN_APP?'Choose where to save your progress':'Progress downloaded')+(n.facts||n.chat||n.plan?', with your coach\'s notes and plan':'')+'. Keys are not included.');
}
/* put another save (an imported file, or the copy from an account) into the running page; then = more to load before the screens redraw */
function applySave(p,then){
  p.passed=Array.isArray(p.passed)?p.passed:[]; p.best=p.best&&typeof p.best==='object'?p.best:{}; p.chSeen=Array.isArray(p.chSeen)?p.chSeen:[];
  if(p.coach!==undefined&&(!p.coach||typeof p.coach!=='object'||Array.isArray(p.coach))) delete p.coach;
  if(typeof CO!=='undefined'&&CO.rec&&typeof coachStopTake==='function') coachStopTake(true);
  /* a practice timer belongs to the plan being replaced */
  if(typeof drTimerStop==='function') drTimerStop(); if(typeof warmStop==='function') warmStop(); if(typeof drPill==='function') drPill();
  save=saveClean(p); save.intro=true; persist(); viewCh=-1; if(then) then();
  if(typeof applyPrefs==='function'){ applyPrefs(); syncLefty(); }
  if(window.applyStory) applyStory(); drawMap(); redrawOpen();
  /* drop the old coach session now, so a reply still on its way cannot write into the new save; if the coach is open, reopen it */
  if(typeof CO!=='undefined'&&CO.loaded&&typeof coachLoadSession==='function'){ coachLoadSession(); CO.saveRef=null; }
  if(typeof coachRefreshAI==='function'&&typeof CO!=='undefined'&&CO.built) coachRefreshAI();
  if(typeof showCoach==='function'&&$('#v-coach')&&!$('#v-coach').hidden) showCoach();
  if(typeof showWarm==='function'&&$('#v-warm')&&!$('#v-warm').hidden) showWarm();
  if(typeof prefsSync==='function'&&$('#prefOverlay')&&!$('#prefOverlay').hidden) prefsSync();
}
function importProgress(file){
  var r=new FileReader();
  r.onload=function(){
    var o; try{o=JSON.parse(r.result)}catch(e){return toast('That file is not valid JSON.')}
    var p=o&&o.app==='fretroad'?o.progress:null;
    if(!p||typeof p!=='object'||!Array.isArray(p.done)) return toast('That does not look like a fretRoad progress file.');
    var ai=false; applySave(p,function(){ ai=bkAiIn(o.ai); });
    var n=bkCoachCount(save.coach),bits=[save.done.length+' stops cleared'];
    if(n.facts) bits.push(n.facts+' coach note'+(n.facts===1?'':'s'));
    if(n.chat||n.plan) bits.push('your coach chat and plan');
    toast('Progress loaded: '+bits.join(', ')+'.'+(ai&&typeof aiConfigured==='function'&&!aiConfigured()?' Add your model key in AI settings to keep talking to your coach.':(ai&&BK_DROPPED?' The file uses another model address, so your key was not kept with it: check AI settings.':'')));
  };
  r.readAsText(file);
}
/* one hidden file picker shared by every Import button */
function bkPicker(){
  var f=$('#bkFile'); if(f) return f;
  f=document.createElement('input'); f.type='file'; f.accept='.json,application/json'; f.id='bkFile'; f.hidden=true;
  f.addEventListener('change',function(){ if(f.files[0]) importProgress(f.files[0]); f.value=''; }); document.body.appendChild(f); return f;
}
/* Download / Import buttons, for the map footer, Settings and the coach screen */
function backupInto(box,ids){
  ids=ids||{};
  var s=document.createElement('button'); s.type='button'; s.className='btn quiet'; s.textContent='Download progress'; if(ids.exp) s.id=ids.exp;
  s.title='Saves chapters, practice, songs and everything your AI coach knows to a file'; s.addEventListener('click',exportProgress);
  var l=document.createElement('button'); l.type='button'; l.className='btn quiet'; l.textContent='Import progress'; if(ids.imp) l.id=ids.imp;
  l.title='Load a fretRoad progress file into this player'; l.addEventListener('click',function(){ bkPicker().click(); });
  if(ids.before){ box.insertBefore(s,ids.before); box.insertBefore(l,ids.before); } else { box.appendChild(s); box.appendChild(l); }
  return [s,l];
}
(function(){
  bkPicker();
  var foot=document.querySelector('#v-map .foot'); if(!foot) return;
  backupInto(foot,{exp:'expBtn',imp:'impBtn',before:document.getElementById('reset')});
})();
