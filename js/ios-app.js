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
