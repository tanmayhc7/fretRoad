/* Bring your own model. FretRoad ships with no AI model and no AI account: this is only a plug. You choose a provider, give it
   your own endpoint and key, and requests go straight from your browser to it. Nothing passes through FretRoad.
   Add your own provider with FretRoadAI.register({id,name,fields:[{key,label,def,secret}],ask:function(req,cfg){return Promise<string>}}).
   req = {task, system, user, messages, data}: messages is the conversation so far ([{role:'user'|'assistant',content}], ending with
   the user's turn), user is that last user text. See docs/BRING_YOUR_OWN_MODEL.md. */
var AI={providers:{},order:[],cfgKey:(typeof TESTER!=='undefined'&&TESTER)?'fretroad-tester-ai':'fretroad-ai',timeout:90000};
function aiRegister(p){
  if(!p||typeof p.id!=='string'||!/^[a-z0-9-]{1,30}$/.test(p.id)||typeof p.name!=='string'||typeof p.ask!=='function') throw new Error('A provider needs an id (a-z, 0-9, -), a name and an ask() function.');
  p.fields=Array.isArray(p.fields)?p.fields:[]; if(!AI.providers[p.id]) AI.order.push(p.id); AI.providers[p.id]=p; return p.id;
}
window.FretRoadAI={register:aiRegister,ask:function(r){return aiAsk(r)},providers:AI.providers};
function aiCfgAt(key){ try{ var o=JSON.parse(localStorage.getItem(key)||'{}'); return o&&typeof o==='object'?o:{}; }catch(e){ return {}; } }
/* aiCfg is the model in use, which can be the main player's (js/ai/ai-share.js). Settings and backups only touch the player's own */
function aiCfg(){ return aiCfgAt(aiUseKey()); }
function aiOwnCfg(){ return aiCfgAt(aiKeyOf(aiMeId())); }
function aiSaveCfg(c){ try{ localStorage.setItem(aiKeyOf(aiMeId()),JSON.stringify(c)); return true; }catch(e){ storeWarn(); return false; } }
function aiValues(id,cfg){ var c=cfg||aiCfg(),p=AI.providers[id]; if(!p) return {}; var v=(c.vals&&c.vals[id])||{},o={}; p.fields.forEach(function(f){ o[f.key]=v[f.key]!==undefined?v[f.key]:(f.def||''); }); return o; }
function aiConfigured(){ return aiCfgDone(aiCfg()); }
/* needKey: the setup came out of a progress file, which never holds the key, and its server needs one (js/backup.js) */
function aiCfgDone(c){ var p=AI.providers[c.provider]; if(!p||(c.needKey&&c.needKey===c.provider)) return false; var v=aiValues(c.provider,c); return p.fields.every(function(f){ return f.optional||!!String(v[f.key]||'').trim(); }); }
/* has the model that is set up now ever answered? Saved settings alone do not say so: the address may be wrong. Never holds a key */
function aiSig(){ var c=aiCfg(),p=AI.providers[c.provider]; if(!p) return ''; var v=aiValues(c.provider); return JSON.stringify([c.provider].concat(p.fields.filter(function(f){ return !f.secret; }).map(function(f){ return String(v[f.key]).trim(); }))); }
function aiAnswered(sig,key){ try{ localStorage.setItem((key||aiUseKey())+'-ok',sig||aiSig()); }catch(e){} }
function aiConnected(){ if(!aiConfigured()) return false; try{ return localStorage.getItem(aiUseKey()+'-ok')===aiSig(); }catch(e){ return false; } }
/* plain http is only for a model on your own machine or network, so a key is never sent in the clear across the internet */
function aiUrlOk(u){
  var m=/^(https?):\/\/([^\/:?#@]+|\[[^\]]+\])(?::\d+)?(?:[\/?#]|$)/i.exec(String(u||'').trim()); if(!m) return false;
  if(m[1].toLowerCase()==='https') return true; var h=m[2].toLowerCase();
  var ip=/^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;
  return h==='localhost'||h==='[::1]'||ip.test(h)||/^[a-z0-9-]+\.local$/.test(h);
}
/* a week of practice with every step written out is a long answer, and a model on your own computer writes slowly */
function aiTimeout(r){ return r&&r.task==='coach'?300000:AI.timeout; }
function aiFetch(url,opts,ms){
  if(!aiUrlOk(url)) return Promise.reject(new Error('Use an https address (http is only allowed for a model on this computer or your own network).'));
  var ctl=typeof AbortController!=='undefined'?new AbortController():null, to=ctl&&setTimeout(function(){ctl.abort()},ms||AI.timeout); if(ctl) opts.signal=ctl.signal;
  return fetch(url,opts).then(function(r){ return r.text().then(function(t){ if(to) clearTimeout(to);   /* the clock runs until the whole answer is in, not just its first bytes */
      if(r.status===404&&/model/i.test(t)) throw new Error('That model name was not found (404). Check the spelling, for example claude-opus-5-5 or gpt-5. The server said: '+t.slice(0,160));
      if(!r.ok) throw new Error('The model answered with an error ('+r.status+'): '+t.slice(0,200));
      try{ return JSON.parse(t); }catch(e){ throw new Error('The model did not answer with JSON.'); } }); })
    .catch(function(e){ if(to) clearTimeout(to); if(e&&e.name==='AbortError') throw new Error('The model took too long to answer.');
      if(e instanceof TypeError) throw new Error('Could not reach it. Check the address. A model on your computer must allow this page in its CORS settings (see docs/BRING_YOUR_OWN_MODEL.md).'); throw e; });
}
/* cfg: try this setup instead of the one in use (the Test button), without remembering that it answered */
function aiAsk(req,cfg){
  var c=cfg||aiCfg(),p=AI.providers[c.provider]; if(!p) return Promise.reject(new Error('No AI model is set up yet. Open "AI settings" and plug in your own.'));
  var v=aiValues(c.provider,c),sig=aiSig(),key=aiUseKey(); req=req||{};
  /* a conversation (the coach) comes as messages; one-off questions (the riff helper) as a single user text */
  var msgs=Array.isArray(req.messages)?req.messages.filter(function(m){ return m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string'&&m.content.trim(); }).map(function(m){ return {role:m.role,content:m.content.slice(0,30000)}; }):null;
  if(msgs&&!msgs.length) msgs=null; var user=String(req.user||(msgs?msgs[msgs.length-1].content:''));
  if(!msgs) msgs=[{role:'user',content:user}];
  if(!iosAiAllowed(p,v)) return Promise.reject(new Error('Nothing was sent, because you did not allow it. Ask again to choose.'));
  /* cacheSystem: how many leading characters of the system prompt stay the same from one message to the next (the coach's standing
     instructions), so a provider that caches prompts can reuse them */
  var sys=String(req.system||''),cacheAt=Math.max(0,Math.min(sys.length,+req.cacheSystem||0));
  return Promise.resolve().then(function(){ return p.ask({task:req.task||'',system:sys,cacheAt:cacheAt,user:user,messages:msgs,data:req.data||null},v); })
    .then(function(t){ if(t&&typeof t==='object'&&typeof t.text==='string') t=t.text; if(typeof t!=='string'||!t.trim()) throw new Error('The model sent back no text.'); if(!cfg) aiAnswered(sig,key); return t.slice(0,40000); });
}
/* no model name typed for an OpenAI-compatible server: use the first one its /models list offers (Ollama, LM Studio, OpenAI and
   OpenRouter all answer it). Remembered for this page visit. */
var AI_MODELS={};
function aiOpenAIModel(base,model,h){
  model=String(model||'').trim(); if(model) return Promise.resolve(model); if(AI_MODELS[base]) return Promise.resolve(AI_MODELS[base]);
  return aiFetch(base+'/models',{method:'GET',headers:h}).then(function(j){ var d=j&&(j.data||j.models)||[],id=d[0]&&(d[0].id||d[0].name);
    if(!id) throw new Error('No model name given, and the server did not list any models. Type a model name in AI settings.'); return AI_MODELS[base]=id; });
}
/* a low temperature keeps the coach's setup blocks tidy, but OpenAI's reasoning models only accept their default: leave it out for
   those, and for any other model that turns out to refuse it */
var AI_NOTEMP={};
function aiTempOk(model){ return !AI_NOTEMP[model]&&!/^(?:.*\/)?(?:gpt-(?:[5-9]|\d\d)|o\d)/i.test(model); }
function aiOpenAIChat(base,h,model,msgs,ms){
  var b={model:model,messages:msgs},temp=aiTempOk(model); if(temp) b.temperature=.2;
  return aiFetch(base+'/chat/completions',{method:'POST',headers:h,body:JSON.stringify(b)},ms).catch(function(e){ if(!temp||!/\(400\)[\s\S]*temperature/i.test((e&&e.message)||'')) throw e; AI_NOTEMP[model]=1; return aiOpenAIChat(base,h,model,msgs,ms); });
}
aiRegister({id:'openai',name:'OpenAI-compatible (OpenAI, Ollama, LM Studio, OpenRouter...)',fields:[
  {key:'base',label:'Address',def:'http://localhost:11434/v1'},{key:'model',label:'Model name (empty: the first model the server lists)',def:'',optional:true},{key:'key',label:'Key (leave empty for a local model)',secret:true,optional:true}],
  ask:function(r,v){ var h={'Content-Type':'application/json'},base=String(v.base).replace(/\/+$/,''); if(v.key) h.Authorization='Bearer '+v.key;
    return aiOpenAIModel(base,v.model,h).then(function(model){ return aiOpenAIChat(base,h,model,[{role:'system',content:r.system}].concat(r.messages||[{role:'user',content:r.user}]),aiTimeout(r)); })
      .then(function(j){ var m=j&&j.choices&&j.choices[0]&&j.choices[0].message; return m&&m.content; }); }});
/* people type "Opus 5.5", "opus", "Claude Sonnet" or "claude-opus-5-5": turn the friendly forms into the API's model id.
   A family with no version gets the newest one known here; anything already in id form, or unknown, passes through unchanged. */
var AI_CLAUDE_LATEST={opus:'5-5',sonnet:'5-5',haiku:'5-5',fable:'5-2',mythos:'5-2'};
function aiClaudeModel(name){
  var raw=String(name||'').trim(); if(!raw) return 'claude-sonnet-'+AI_CLAUDE_LATEST.sonnet;  /* no model given: Sonnet */
  var t=raw.toLowerCase().replace(/[._\s]+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'');
  var m=/^(?:anthropic-)?(?:claude-)?(opus|sonnet|haiku|fable|mythos)(?:-(\d+)(?:-(\d+))?)?(?:-(?:latest|new|newest))?$/.exec(t);
  /* Claude 3.x ids put the version first (claude-3-5-sonnet-latest); 4 and later put the family first (claude-opus-4-1) */
  function id(fam,maj,min){ var v=maj+(min&&min!=='0'?'-'+min:''); return +maj<=3?'claude-'+v+'-'+fam+'-latest':'claude-'+fam+'-'+v; }
  if(m) return m[2]?id(m[1],m[2],m[3]):'claude-'+m[1]+'-'+AI_CLAUDE_LATEST[m[1]];
  var o=/^(?:claude-)?(\d+)(?:-(\d+))?-(opus|sonnet|haiku)(?:-latest)?$/.exec(t); if(o) return id(o[3],o[1],o[2]);
  return raw;
}
/* Prompt caching: the standing instructions, and the conversation up to the newest message, are marked so that the next message
   within a few minutes reads them back from the cache at a tenth of the input price instead of paying for them again. */
function aiClaudeBody(r,v){
  var E={type:'ephemeral'},sys=r.system,msgs=(r.messages||[{role:'user',content:r.user}]).map(function(m){ return {role:m.role,content:m.content}; });
  if(r.cacheAt>0&&r.cacheAt<sys.length) sys=[{type:'text',text:sys.slice(0,r.cacheAt),cache_control:E},{type:'text',text:sys.slice(r.cacheAt)}];
  else if(r.cacheAt>0) sys=[{type:'text',text:sys,cache_control:E}];
  if(r.cacheAt>0&&msgs.length){ var L=msgs[msgs.length-1]; L.content=[{type:'text',text:L.content,cache_control:E}]; }
  return {model:aiClaudeModel(v.model),max_tokens:16000,system:sys,messages:msgs};
}
aiRegister({id:'anthropic',name:'Anthropic Messages API',fields:[
  {key:'base',label:'Address',def:'https://api.anthropic.com'},{key:'model',label:'Model (for example claude-sonnet-5-5; "Opus 5.5" or just "Sonnet" works too; empty means the newest Sonnet)',def:'',optional:true},{key:'key',label:'API key',secret:true}],
  ask:function(r,v){ return aiFetch(String(v.base).replace(/\/+$/,'')+'/v1/messages',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':v.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
      body:JSON.stringify(aiClaudeBody(r,v))},aiTimeout(r))
      .then(function(j){
        /* newer models can answer with several blocks (for example thinking first, then text): keep every text block */
        var t=j&&Array.isArray(j.content)?j.content.filter(function(b){ return b&&b.type==='text'&&typeof b.text==='string'; }).map(function(b){ return b.text; }).join('\n\n').trim():'';
        if(!t&&j&&j.stop_reason) throw new Error(j.stop_reason==='refusal'?'The model declined to answer that one.':'The model stopped without text (stop reason: '+j.stop_reason+').');
        return t; }); }});
aiRegister({id:'json',name:'My own server (simple JSON)',fields:[
  {key:'url',label:'Address that receives the request',def:''},{key:'auth',label:'Authorization header value (optional)',secret:true,optional:true}],
  ask:function(r,v){ var h={'Content-Type':'application/json'}; if(v.auth) h.Authorization=v.auth;
    return aiFetch(v.url,{method:'POST',headers:h,body:JSON.stringify({task:r.task,system:r.system,user:r.user,messages:r.messages,data:r.data})},aiTimeout(r)).then(function(j){ return typeof j==='string'?j:(j&&j.text); }); }});
