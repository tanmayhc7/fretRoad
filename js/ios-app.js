/* What Apple's review rules ask of the iPhone app and the website does not need. Everything here does nothing outside that app.
   - The guides have their own names: film characters need permission there (guideline 5.2.1).
   - Before anything goes to an AI model, the player says yes to that address once (guideline 5.1.2).
   - No "beta" labels, which belong in TestFlight (guideline 2.2). */
var IOS_GUIDES={Jordan:'Dev',Heer:'Noor'};
function iosNames(t){ return IN_APP==='ios'?String(t).replace(/\b(Jordan|Heer)\b/g,function(n){ return IOS_GUIDES[n]; }):t; }
/* a story is plain data, so its names can be swapped in one go */
function iosStory(s){ return IN_APP==='ios'?JSON.parse(iosNames(JSON.stringify(s))):s; }
function iosText(){
  if(IN_APP!=='ios') return;
  var c=document.createElement('style'); c.textContent='.beta{display:none}'; document.head.appendChild(c);   /* some labels are drawn later */
  var o=document.getElementById('aiOverlay'); if(o) o.setAttribute('aria-label','AI helper');
  var f=document.getElementById('faqStories'); if(f) f.textContent='Dev, a restless guitarist walking you from a college canteen to a big stage, and Noor, a bold guide taking you around a valley lake as the sun comes up. The fretboard lessons are the same in each.';
}
iosText();
var IOS_AI_KEY='fretroad-ai-allowed';
/* where a set-up model lives: the host of its address, or its name when it has none */
function iosAiHost(p,v){ var u=v.base||v.url||''; try{ return new URL(u).host||p.name; }catch(e){ return p.name; } }
/* true when this player's text may go there. Asks the first time for each address and remembers a yes, per player */
function iosAiAllowed(p,v){
  if(IN_APP!=='ios') return true; var host=iosAiHost(p,v),id=PROFILES.active+'|'+host,l=[];
  try{ l=JSON.parse(localStorage.getItem(IOS_AI_KEY)||'[]'); }catch(e){} if(!Array.isArray(l)) l=[];
  if(l.indexOf(id)>=0) return true;
  if(!window.confirm('Share with '+(host==='api.anthropic.com'?'Anthropic':host==='api.openai.com'?'OpenAI':'your AI model')+'?\n\nYour messages to the coach, its notes about you, your practice progress, timing results of your takes and riff notes will be sent to '+host+' so its AI can answer. Audio is never sent. You can stop at any time with "Forget my settings" in AI settings.')) return false;
  l.push(id); try{ localStorage.setItem(IOS_AI_KEY,JSON.stringify(l)); }catch(e){} return true;
}
function iosAiForget(){ if(IN_APP!=='ios') return; try{ var l=JSON.parse(localStorage.getItem(IOS_AI_KEY)||'[]'); localStorage.setItem(IOS_AI_KEY,JSON.stringify((Array.isArray(l)?l:[]).filter(function(x){ return x.indexOf(PROFILES.active+'|')!==0; }))); }catch(e){} }
/* ---------- the daily reminder ---------- */
/* In the iPhone app iOS shows it, also while the app is closed (ios/FretRoad/Reminder.swift). It belongs to this device, so it is kept
   beside the save and not in it: an account would otherwise switch it on or off on other devices.
   on = what the player wants. IR.may = what iOS allows: 'allowed', 'denied', 'unasked', or '' before it has answered.
   by = the player who set it, whose practice today makes that day's reminder unneeded */
var IOS_REMIND_KEY='fretroad-ios-reminder', IR={may:'',sent:'',n:0};
function iosBridge(){ var w=window.webkit; return w&&w.messageHandlers&&w.messageHandlers.reminder; }
function iosRemindOn(){ return IN_APP==='ios'&&!!iosBridge(); }
function iosRemind(){
  var r; try{ r=JSON.parse(localStorage.getItem(IOS_REMIND_KEY)); }catch(e){} if(!r||typeof r!=='object') r={};
  return {on:r.on===true,time:/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)?r.time:'18:00',by:typeof r.by==='string'?r.by:PROFILES.active};
}
function iosRemindDone(by){
  var s=save; if(by!==PROFILES.active) try{ s=JSON.parse(localStorage.getItem(profileKey(by))); }catch(e){ s=null; }
  return !!(s&&s.warm&&s.warm.days&&s.warm.days.hasOwnProperty(ymd(new Date())));
}
function iosRemindSet(x,ask){
  var r=iosRemind(); if(x.on!==undefined) r.on=x.on; if(x.time) r.time=x.time; r.by=PROFILES.active;
  try{ localStorage.setItem(IOS_REMIND_KEY,JSON.stringify(r)); }catch(e){}
  return iosRemindSync(true,ask).then(function(){ if(ask&&r.on&&IR.may==='allowed') toast('Reminder on, every day at '+iosClock(r.time)+'.'); });
}
/* tells iOS what to show from today on. Runs often (remindDue), so it only speaks up when something changed, or when all is true */
function iosRemindSync(all,ask){
  var r=iosRemind(),m={on:r.on,time:r.time,done:iosRemindDone(r.by),ask:!!ask},k=[r.on,r.time,m.done,ymd(new Date())].join('|');
  if(!all&&k===IR.sent) return Promise.resolve(); IR.sent=k; var n=++IR.n;
  return iosBridge().postMessage(m).then(function(may){ if(n===IR.n){ IR.may=may; iosRemindDraw(); } },function(){ if(n===IR.n){ IR.sent=''; IR.may=''; iosRemindDraw(true); } });
}
function iosClock(t){ var d=new Date(2026,0,1,+t.slice(0,2),+t.slice(3)); try{ return d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}); }catch(e){ return t; } }
function iosRemindDraw(failed){
  var n=$('#remNote'); if(!n) return; var r=iosRemind(),off=r.on&&IR.may==='denied',on=r.on&&(IR.may==='allowed'||IR.may===''&&!failed);
  $('#remOn').checked=on; $('#remTime').value=r.time; $('#remOpen').hidden=!off;
  var t=failed?'The reminder could not be set. Please try again, or use the calendar event.':
    off?'Notifications are off for fretRoad. In iPhone settings, open Notifications, then fretRoad, and turn on Allow Notifications.':
    on?'Your iPhone reminds you every day at '+iosClock(r.time)+', also when fretRoad is closed. It skips days you have already practised.':
    'Your iPhone can remind you every day, also when fretRoad is closed.';
  if(n.textContent!==t) n.textContent=t;
}
function iosRemindOpen(){ iosBridge().postMessage({settings:true}).catch(function(){}); }
/* the player tapped the reminder. Settings is where it was set, so it may still be open and would cover the practice */
function iosRemindTapped(){
  var o=$('#prefOverlay'); if(o) o.hidden=true;
  if(location.hash!=='#warmup') location.hash='warmup';
  else if(W.day&&W.day!==dayKey()&&!W.timer) route(); else window.scrollTo({top:0,behavior:'instant'});   /* already there: only a new day starts afresh, so a practice under way goes on */
}
/* leaving: a practice just finished cancels today's reminder. Coming back: notifications may have been allowed or turned off meanwhile */
document.addEventListener('visibilitychange',function(){ if(iosRemindOn()) iosRemindSync(!document.hidden); });
