/* Who uses which AI model on a shared device. The first player is always the main player and owns the model kept under AI.cfgKey.
   Every other player has a model of their own (AI.cfgKey-<player id>), or asks to use the main player's; that only starts once the
   main player, while playing, approves it. 'fretroad-ai-share' holds one entry per other player, never a key:
   {state:''|'asked'|'ok'|'no'|'off', use:'main'|'own', told:1 once the player has seen the answer}. There are no accounts here, so this
   decides whose model the game uses. It is not a lock against someone who opens the browser's storage. */
var AI_SHARE='fretroad-ai-share';
function aiMainId(){ return PROFILES.list[0].id; }
function aiMainName(){ return PROFILES.list[0].name; }
function aiMeId(){ return TESTER?aiMainId():PROFILES.active; }   /* the tester build has one save and one model */
function aiIsMain(){ return aiMeId()===aiMainId(); }
function aiKeyOf(id){ return id===aiMainId()?AI.cfgKey:AI.cfgKey+'-'+id; }
function aiShareAll(){ try{ var o=JSON.parse(localStorage.getItem(AI_SHARE)); return o&&typeof o==='object'&&!Array.isArray(o)?o:{}; }catch(e){ return {}; } }
function aiShareRec(id){ var a=aiShareAll(),r=Object.prototype.hasOwnProperty.call(a,id)?a[id]:null; return r&&typeof r==='object'?r:null; }
function aiSharePut(id,ch){
  var a=aiShareAll(),r=aiShareRec(id)||{state:''}; if(ch===null) delete a[id]; else { Object.keys(ch).forEach(function(k){ r[k]=ch[k]; }); a[id]=r; }
  try{ localStorage.setItem(AI_SHARE,JSON.stringify(a)); return true; }catch(e){ return false; }
}
/* 'main' | 'shared' (uses the main player's) | 'own' | 'asked' | 'no' | 'off' (sharing was stopped) | 'none' */
function aiStatus(id){
  if(id===aiMainId()) return 'main'; var r=aiShareRec(id)||{};
  if(r.state==='ok'&&r.use==='main') return 'shared'; if(aiCfgDone(aiCfgAt(aiKeyOf(id)))) return 'own';
  return r.state==='asked'||r.state==='no'||r.state==='off'?r.state:'none';
}
/* where the model the current player uses is kept */
function aiUseKey(){ var me=aiMeId(); return aiKeyOf(aiStatus(me)==='shared'?aiMainId():me); }
function aiMainReady(){ return aiCfgDone(aiCfgAt(AI.cfgKey)); }
function aiShareAsk(){ if(aiIsMain()||!aiMainReady()) return false; return aiSharePut(aiMeId(),{state:'asked',told:0}); }
/* only the main player decides. A player who has a model of their own by then stays on it until they choose the shared one */
function aiShareDecide(id,state){
  profilesFresh(); if(!aiIsMain()||id===aiMainId()||!profileById(id)) return false; var r=aiShareRec(id); if(!r||!r.state) return false;
  return aiSharePut(id,state==='ok'?{state:'ok',use:aiCfgDone(aiCfgAt(aiKeyOf(id)))?'own':'main',told:0}:{state:state,use:'own',told:0});
}
function aiShareForget(id){ if(id===aiMainId()) return; aiSharePut(id,null); ['fretroad-ai-'+id,aiKeyOf(id)].forEach(function(k){ try{ localStorage.removeItem(k); localStorage.removeItem(k+'-ok'); }catch(e){} }); }   /* the tester build removes real players too */
function aiSharePending(){ profilesFresh(); return PROFILES.list.slice(1).filter(function(p){ return (aiShareRec(p.id)||{}).state==='asked'; }); }
function aiStatusText(id){
  var n=aiMainName(),s=aiStatus(id),asked=(aiShareRec(id)||{}).state==='asked';
  return s==='main'?(aiMainReady()?'Own AI model':'No AI model yet'):s==='shared'?'Uses '+n+'\'s AI model':s==='own'?'Own AI model'+(asked?', asks to use '+n+'\'s':''):s==='asked'?'Asks to use '+n+'\'s AI model':s==='no'?'Request declined':s==='off'?'Sharing stopped':'No AI model yet';
}
/* everything on the page that depends on which model is in use */
var AI_WAS=null;
function aiUseSig(){ return aiUseKey()+'|'+aiConfigured()+'|'+aiSig(); }
function aiChanged(keepForm){
  riffRefreshAsk(); if(typeof coachRefreshAI==='function') coachRefreshAI();
  /* redrawing Daily stops its timer, so only when this player's model is another one now */
  var now=aiUseSig(); if(now!==AI_WAS) aiDailyRefresh(); AI_WAS=now;
  if(!keepForm&&!$('#aiOverlay').hidden) aiSettingsInto($('#aiSettingsHost'));
  if($('#prefOverlay')&&!$('#prefOverlay').hidden) profilesRender();
}
/* the top of AI settings for everyone but the main player: what they use now, and asking for the main player's */
function aiShareInto(box){
  var me=aiMeId(),n=aiMainName(),s=aiStatus(me),r=aiShareRec(me)||{},d=document.createElement('div'); d.className='ai-share'; d.id='aiShare';
  function p(t,b){ var e=document.createElement(b?'b':'p'); if(!b) e.className='jsub'; e.textContent=t; d.appendChild(e); }
  function act(ch){ return function(){ aiSharePut(me,ch); aiChanged(); }; }
  var row=document.createElement('div'); row.className='row';
  if(s==='shared'){
    p('Your coach uses '+n+'\'s AI model',1); p((aiMainReady()?'':n+' has no model connected right now, so the coach cannot answer. ')+'What you ask goes to '+n+'\'s AI provider and is paid from their account. Your chat, notes and plans stay separate.');
    if(aiCfgDone(aiCfgAt(aiKeyOf(me)))) mkBtn(row,'Use my own model','',act({use:'own'}));
  }else{
    p(s==='own'?'Your coach uses your own AI model':'Your coach needs an AI model',1);
    if(r.state==='asked'){ p('You asked to use '+n+'\'s. It starts once '+n+' switches to their player and approves.'); mkBtn(row,'Cancel request','quiet',act({state:''})); }
    else if(r.state==='ok'){ p(n+' said yes to sharing their model with you.'); mkBtn(row,'Use '+n+'\'s model','',act({use:'main'})); }
    else if(!aiMainReady()) p('Connect your own below. '+n+' has not connected a model yet, so there is none to ask for.');
    else { p((r.state==='no'?n+' said no to your last request. ':r.state==='off'?n+' stopped sharing their model. ':'')+'Connect your own below, or ask to use '+n+'\'s. '+n+' has to approve first. Your questions would then go to their AI provider, paid from their account.');
      mkBtn(row,r.state==='no'||r.state==='off'?'Ask again':'Ask '+n,s==='own'?'':'primary',function(){ if(aiShareAsk()) toast('Request saved. '+n+' sees it when they switch to their player.'); aiChanged(); }); }
  }
  if(row.firstChild) d.appendChild(row); box.appendChild(d);
}
/* the main player's list of who may use their model */
function aiShareListInto(box){
  profilesFresh(); if(TESTER||PROFILES.list.length<2) return;
  var d=document.createElement('div'); d.className='ai-share'; d.id='aiShareList'; d.innerHTML='<b>Other players</b><p class="jsub">They connect their own model or ask to use yours. If you approve, what they ask is paid from your account.</p>';
  PROFILES.list.slice(1).forEach(function(p){
    var row=document.createElement('div'),nm=document.createElement('span'),st=(aiShareRec(p.id)||{}).state; row.className='plrow'; nm.className='plname'; nm.innerHTML='<b></b><small></small>';
    nm.firstChild.textContent=p.name; nm.lastChild.textContent=aiStatusText(p.id); row.appendChild(nm);
    function b(t,c,s){ mkBtn(row,t,c,function(){ aiShareDecide(p.id,s); aiChanged(); }); }
    if(st==='asked'){ b('Approve','primary','ok'); b('Decline','quiet','no'); } else if(st==='ok') b('Stop sharing','quiet','off'); else if(st==='no'||st==='off') b('Share my model','','ok');
    d.appendChild(row);
  });
  box.appendChild(d);
}
/* one small dialog, used for a new player's first choice and for the main player's waiting requests */
function aiShareDialog(title,text,buttons){
  var o=$('#aiAskOverlay'); if(!o){ o=document.createElement('div'); o.className='overlay'; o.id='aiAskOverlay'; o.setAttribute('role','dialog'); o.setAttribute('aria-modal','true'); o.setAttribute('aria-labelledby','aiAskTitle'); document.body.appendChild(o);
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!o.hidden) o.querySelector('.row').lastChild.click(); }); }   /* the last button is always the one that changes nothing */
  o.innerHTML='<div class="storybox fbbox"><h2 id="aiAskTitle"></h2><p class="sub"></p><div class="row"></div></div>'; o.querySelector('h2').textContent=title; o.querySelector('.sub').textContent=text;
  buttons.forEach(function(x){ mkBtn(o.querySelector('.row'),x[0],x[1],function(){ o.hidden=true; x[2](); }); }); o.hidden=false; o.querySelector('.btn').focus();
}
function aiJoinOffer(){
  var me=aiMeId(),n=aiMainName(),ready=aiMainReady(); if(aiIsMain()||aiShareRec(me)||aiStatus(me)==='own') return;
  function seen(){ if(!aiShareRec(me)) aiSharePut(me,{state:''}); }
  var bs=[['Connect my own','primary',function(){ seen(); aiOpenDialog(); }]];
  if(ready) bs.push(['Ask to use '+n+'\'s','',function(){ seen(); if(aiShareAsk()) toast('Request saved. '+n+' sees it when they switch to their player.'); aiChanged(); }]);
  bs.push(['Not now','quiet',seen]);
  aiShareDialog('Hi '+(profileActive()||{}).name+', how should your AI coach work?','The coach needs an AI model. You can connect your own'+(ready?', or ask to use '+n+'\'s. '+n+' has to approve that first, because what you ask is paid from their account.':'. '+n+' has not connected one yet, so there is none to share.')+' You can change this later under AI settings, and everything else in fretRoad works without it.',bs);
}
function aiReviewRequests(skip){
  if(!aiIsMain()) return; skip=skip||[]; var p=aiSharePending().filter(function(x){ return skip.indexOf(x.id)<0; })[0]; if(!p) return;
  function next(){ aiReviewRequests(skip.concat(p.id)); }
  function say(s){ return function(){ aiShareDecide(p.id,s); aiChanged(); next(); }; }
  aiShareDialog(p.name+' asks to use your AI model','If you approve, '+p.name+'\'s coach uses your model and what they ask is paid from your account. They do not see your key in the game. You can stop sharing at any time under AI settings.',
    [['Approve','primary',say('ok')],['Decline','',say('no')],['Decide later','quiet',next]]);
}
/* the answer, shown to the player who asked the next time they play */
function aiShareTell(){
  var me=aiMeId(),r=aiIsMain()?null:aiShareRec(me); if(!r||r.told||!/^(ok|no|off)$/.test(r.state)) return; aiSharePut(me,{told:1});
  toast(r.state==='ok'?aiMainName()+(r.use==='main'?' approved: your coach now uses their AI model.':' approved: you can switch to their AI model under AI settings.'):r.state==='no'?aiMainName()+' declined your request to use their AI model.':aiMainName()+' stopped sharing their AI model.');
}
function aiShareStart(){
  AI_WAS=aiUseSig(); if(TESTER) return; aiJoinOffer(); aiShareNews();
}
/* requests for the main player, an answer for the player who asked. Waits for a story, tour, other dialog, or a take or practice timer to end */
var AI_NEWS=0;
function aiShareNews(){
  if(TESTER||AI_NEWS||(aiIsMain()?!aiSharePending().length:!(aiShareRec(aiMeId())||{}).state)) return;
  AI_NEWS=setInterval(function(){ if(document.querySelector('.overlay:not([hidden])')||(typeof TR!=='undefined'&&TR.on)||(typeof CO!=='undefined'&&(CO.rec||CO.starting))||(typeof W!=='undefined'&&W.timer)||(typeof DR!=='undefined'&&DR.timer)) return;
    clearInterval(AI_NEWS); AI_NEWS=0; aiShareTell(); aiReviewRequests(); },400);
}
/* another tab changed a request or a model */
addEventListener('storage',function(e){ if(e.key!==AI_SHARE&&(String(e.key).indexOf(AI.cfgKey)!==0||/-ok$/.test(e.key))) return; var f=document.activeElement; aiChanged(!!(f&&$('#aiSettingsHost').contains(f))); aiShareNews(); });
