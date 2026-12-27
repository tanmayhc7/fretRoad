/* Riff helper panel (inside the recording card) and the "AI settings" form. */
var RF={t0:0,t1:0,last:null,busy:false};
function riffBuild(card){
  var d=document.createElement('details'); d.className='riffbox'; d.id='jRiff';
  d.innerHTML='<summary>Riff helper: work out a single-note riff from the recording</summary>'+
   '<p class="jsub">Pick a short bit (a few seconds, one note at a time works best, not chords) and I will list its notes and suggest where to play them. Optional: ask your own AI model to explain how to play it.</p>'+
   '<div class="recrow"><button class="btn" id="rfStart">Start here</button><b id="rfS">0:00</b><button class="btn" id="rfEnd">End here</button><b id="rfE">0:00</b><button class="btn" id="rfHear">Hear this bit</button><button class="btn primary" id="rfRead">Read the notes</button></div>'+
   '<p class="jsub" id="rfMsg"></p><pre class="rftab" id="rfTab" hidden></pre>'+
   '<div class="recrow"><button class="btn" id="rfAsk" hidden>Ask my AI model</button><button class="btn quiet" id="rfSet">AI settings</button></div>'+
   '<div class="rfai" id="rfAI" hidden></div><div class="rfset" id="rfSettings" hidden></div>';
  card.appendChild(d);
  $('#rfStart').addEventListener('click',function(){ RF.t0=REC.audio?REC.audio.currentTime:0; $('#rfS').textContent=recFmt(RF.t0); });
  $('#rfEnd').addEventListener('click',function(){ RF.t1=REC.audio?REC.audio.currentTime:0; $('#rfE').textContent=recFmt(RF.t1); });
  $('#rfHear').addEventListener('click',function(){ if(!REC.audio||RF.t1<=RF.t0) return; REC.audio.currentTime=RF.t0; recPlay(); var ms=(RF.t1-RF.t0)/REC.audio.playbackRate*1000; setTimeout(function(){ recPause(); },ms); });
  $('#rfRead').addEventListener('click',riffRead);
  $('#rfAsk').addEventListener('click',riffAsk); $('#rfSet').addEventListener('click',function(){ aiOpenDialog(); });
  riffRefreshAsk();
}
/* another song was opened: its riff starts from nothing */
function riffReset(){
  RF.t0=RF.t1=0; RF.last=null; if(!$('#jRiff')) return;
  $('#rfS').textContent=$('#rfE').textContent='0:00'; $('#rfMsg').textContent=''; $('#rfTab').hidden=true; $('#rfAI').hidden=true; riffRefreshAsk();
}
function riffRefreshAsk(){ var b=$('#rfAsk'); if(b) b.hidden=!(aiConfigured()&&RF.last); }
function riffRead(){
  var msg=$('#rfMsg'); if(RF.busy) return; if(!REC.audio){ msg.textContent='Add the recording first.'; return; }
  if(RF.t1-RF.t0<.4){ msg.textContent='Play the song, press "Start here" at the start of the riff and "End here" at the end (a few seconds).'; return; }
  if(RF.t1-RF.t0>20){ msg.textContent='That is a long bit. Pick 20 seconds or less.'; return; }
  RF.busy=true; msg.textContent='Listening...'; var tok=REC.tok;
  recGet(REC.songId).then(function(b){ if(!b) throw new Error('no file'); return recDecode(b); }).then(function(x){
    if(tok!==REC.tok) return;   /* another song or file by now */
    var notes=riffNotes(x,AN.sr,RF.t0,RF.t1,J.bpm), pos=riffPositions(notes,J.capo), tab=riffTabText(notes,pos);
    if(!notes.length){ msg.textContent='I could not hear clear single notes there. Try a bare, solo bit of the riff, or a slower speed in your own copy.'; RF.last=null; $('#rfTab').hidden=true; return; }
    var chord=''; if(REC.marks.length){ var i=recIndexAt(REC.marks,RF.t0); if(i>=0) chord=J.snd[i]||''; }
    RF.last={notes:notes,pos:pos,tab:tab,capo:J.capo,bpm:J.bpm,chord:chord};
    msg.textContent='Heard '+notes.length+' notes: '+notes.map(function(n){return n.name}).join(' ')+'. Check them against the recording: this is a first guess.';
    var pre=$('#rfTab'); pre.textContent=tab; pre.hidden=false;
  }).catch(function(e){ if(tok===REC.tok) msg.textContent='I could not read that bit ('+((e&&e.message)||'error')+').'; })
  .then(function(){ RF.busy=false; riffRefreshAsk(); });
}
function riffAsk(){
  var out=$('#rfAI'); if(!RF.last) return; if(!aiConfigured()){ riffSettings(true); return; }
  var last=RF.last,req=riffPrompt(last); out.hidden=false; out.textContent='Asking your model...'; $('#rfAsk').disabled=true;
  aiAsk(req).then(function(t){ if(RF.last===last) out.textContent=t; }).catch(function(e){ if(RF.last===last) out.textContent='Your model did not answer: '+((e&&e.message)||'error'); }).then(function(){ $('#rfAsk').disabled=false; });
}
/* the settings form lives in the AI dialog (header button) and is also reachable from the riff helper */
function riffSettings(show){ if(show) aiOpenDialog(); else $('#aiOverlay').hidden=true; }
function aiOpenDialog(){ $('#aiOverlay').hidden=false; aiSettingsInto($('#aiSettingsHost')); }
function aiSettingsInto(box){
  box.innerHTML='';
  var main=aiIsMain(); if(!main) aiShareInto(box);
  var cfg=aiOwnCfg(), cur=AI.providers[cfg.provider]?cfg.provider:AI.order[0];
  var p1=document.createElement('p'); p1.className='jsub'; p1.textContent='Requests go straight from this browser to the address you give. Only text is sent: your chat with the coach, the coach\'s notes about you (kept on this device), take reports (timing numbers), and riff notes. Never audio. Your key is stored only in this browser.';
  var host=box; if(!main){ box=document.createElement('details'); box.className='ai-own'; box.id='aiOwn'; box.open=aiStatus(aiMeId())!=='shared'; box.innerHTML='<summary>Connect my own model</summary>'; host.appendChild(box); }
  box.appendChild(p1);
  var lab=document.createElement('label'); lab.className='fld'; lab.textContent='Provider '; var sel=document.createElement('select'); sel.id='aiProv'; AI.order.forEach(function(id){ var o=document.createElement('option'); o.value=id; o.textContent=AI.providers[id].name; if(id===cur) o.selected=true; sel.appendChild(o); }); lab.appendChild(sel); box.appendChild(lab);
  var fields=document.createElement('div'); fields.id='aiFields'; box.appendChild(fields);
  function draw(){ fields.innerHTML=''; var id=sel.value,v=aiValues(id,aiOwnCfg()); AI.providers[id].fields.forEach(function(f){ var l=document.createElement('label'); l.className='fld'; l.textContent=f.label+' '; var i=document.createElement('input'); i.type=f.secret?'password':'text'; i.value=v[f.key]||''; i.dataset.k=f.key; i.autocomplete='off'; i.spellcheck=false; l.appendChild(i); fields.appendChild(l); }); }
  sel.addEventListener('change',draw); draw();
  var row=document.createElement('div'); row.className='row'; box.appendChild(row);
  function collect(){ var c=aiOwnCfg(); delete c.needKey; c.provider=sel.value; c.vals=c.vals||{}; var o={}; fields.querySelectorAll('input').forEach(function(i){ o[i.dataset.k]=i.value.trim(); }); c.vals[sel.value]=o; return c; }
  var note=document.createElement('p'); note.className='jsub'; note.id='aiNote'; note.textContent=aiCfgDone(cfg)?(main?'A model is set up on this device.':'Your own model is set up.'):'No model set up yet.';
  /* another player's own model takes over from the main player's, but only once it is filled in, and with Test once it has answered */
  function keep(c){ if(!main&&!aiCfgDone(c)){ note.textContent='Something is missing: fill in the fields above first.'; return false; } if(!aiSaveCfg(c)){ note.textContent='This browser could not save it. Free up some storage, or leave private browsing, and try again.'; return false; } if(!main){ aiSharePut(aiMeId(),{use:'own'}); redrawShare(); } return true; }
  function redrawShare(){ if(main) return; var old=$('#aiShare',host),t=document.createElement('div'); aiShareInto(t); if(old) old.replaceWith(t.firstChild); }
  mkBtn(row,'Save','primary',function(){ if(!keep(collect())) return; note.textContent='Saved on this device.'; riffRefreshAsk(); if(typeof coachRefreshAI==='function') coachRefreshAI(); aiDailyRefresh(); });
  mkBtn(row,'Test','',function(){ var c=collect(); var was=JSON.stringify(c); if(main){ if(!keep(c)) return; } else if(!aiCfgDone(c)){ keep(c); return; } note.textContent='Asking...'; aiAsk({task:'test',system:'Reply with the single word: ready',user:'Are you there?'},main?null:c).then(function(t){
    /* forgotten, saved differently or edited while it was asking: an answer to the old setup must not bring that one back */
    if(!main){ if(!note.isConnected) return; if(JSON.stringify(collect())!==was){ note.textContent='It answered, but the settings changed meanwhile. Test again to use the new ones.'; return; } if(!keep(c)) return; aiAnswered(); if(typeof coachRefreshAI==='function') coachRefreshAI(); } note.textContent='It answered: '+t.slice(0,80); riffRefreshAsk(); aiDailyRefresh(); }).catch(function(e){ note.textContent=(e&&e.message)||'Failed'; }); });
  mkBtn(row,'Forget my settings','quiet',function(){ iosAiForget(); try{ localStorage.removeItem(aiKeyOf(aiMeId())); }catch(e){} aiSettingsInto(host); riffRefreshAsk(); if(typeof coachRefreshAI==='function') coachRefreshAI(); aiDailyRefresh(); });
  box.appendChild(note);
  aiCostInto(box); if(main) aiShareListInto(host);
}
/* Daily belongs to the coach once a model is connected (js/warmup.js), so it redraws when that changes while it is open */
function aiDailyRefresh(){ var v=$('#v-warm'); if(v&&!v.hidden&&typeof showWarm==='function') showWarm(); }
/* What the coach costs on your own key, worked out from the real size of what it sends (instructions and screen about 4,100 tokens,
   recent chat about 1,500, a take report about 400) with prompt caching on, and replies of about 800 tokens (1,200 for a take
   review) including the model's thinking. Update the numbers here when prices change. */
var AI_COST={asOf:'December 2026',session:'about 15 cents',rows:[
  ['Sonnet 5.5 (the default)','$2 / $10','about 400','about 300'],
  ['Opus 5.5','$4 / $20','about 200','about 150'],
  ['Haiku 5.5','$0.10 / $0.50','several thousand','several thousand']]};
function aiCostInto(box){
  var d=document.createElement('details'); d.className='ai-cost'; d.id='aiCost'; var sm=document.createElement('summary'); sm.textContent='What it costs'; d.appendChild(sm);
  function para(t){ var p=document.createElement('p'); p.className='jsub'; p.textContent=t; d.appendChild(p); }
  para('fretRoad is free; the model is paid to your provider, by the token. With an Anthropic key, roughly what $5 buys:');
  var tb=document.createElement('table'); tb.className='ai-costtab'; var hr=document.createElement('tr'); ['Model','Price per million tokens (in / out)','Coach messages','Take reviews'].forEach(function(h){ var th=document.createElement('th'); th.textContent=h; hr.appendChild(th); }); tb.appendChild(hr);
  AI_COST.rows.forEach(function(r){ var tr=document.createElement('tr'); r.forEach(function(c){ var td=document.createElement('td'); td.textContent=c; tr.appendChild(td); }); tb.appendChild(tr); }); d.appendChild(tb);
  para('A 20-minute practice session (about 10 messages and 3 recorded takes) is '+AI_COST.session+' with Sonnet, so $5 is about a month of daily practice. The first message of a session costs a little more; after that the coach\'s instructions are read back from the provider\'s cache at a tenth of the price. Replies that think longer cost more.');
  para('OpenAI-compatible services charge their own rates for similar amounts of text. A model running on your own computer costs nothing. Prices as of '+AI_COST.asOf+'; your provider\'s usage page shows the real numbers.');
  box.appendChild(d);
}
(function(){
  function close(){ $('#aiOverlay').hidden=true; riffRefreshAsk(); if(typeof coachRefreshAI==='function') coachRefreshAI(); }
  $('#aiBtn').addEventListener('click',function(){ location.hash='coach'; }); $('#aiClose').addEventListener('click',close);
  $('#aiOverlay').addEventListener('click',function(e){ if(e.target===$('#aiOverlay')) close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!$('#aiOverlay').hidden) close(); });
})();
