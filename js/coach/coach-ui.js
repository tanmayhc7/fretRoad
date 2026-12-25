/* Coach, part 3: the AI coach screen (#coach). A session holds a chat with the person's own model, a practice setup (song, meter,
   chords, tempo ladder) and recorded takes. "New session" (and starting one from Songs or a song) wipes all three. The timing
   report is worked out on this device; the model only ever sees text.
   What the coach learns about the player (its notes, and a log of takes) is kept in the player's saved progress on this device and
   survives new sessions; so do the current chat and setup, until "New session". */
var CO={built:false,plan:null,msgs:[],takes:[],busy:false,rec:null,cal:false,starting:false,raf:0,live:null,lastWav:null,sid:0,loaded:false,prevSeen:0,saveRef:null,other:null};
var CO_START=[
  ['Make me a practice plan','I want a practice plan. Ask me what you need to know first.'],
  ['I have never played','I have never held a guitar before. Where do I start?'],
  ['I want to start soloing','I want to start soloing. Give me a plan.'],
  ['Set up a song for me','I want to practise a song with you. Ask me which one, then set it up.'],
  ['Help my timing','My timing is not steady. How do we fix it?']
];
function coachDefaultPlan(){ return ctPlan({title:'',chords:'G C D G',timeSig:'4/4',beatsPerChord:4,bpm:90,guide:'click',takeSeconds:60}); }
function coachNew(seed){
  if(CO.rec) coachStopTake(true); if(typeof cxHush==='function') cxHush(); CO.sid++; CO.other=null; CO.msgs=[]; CO.takes=[]; CO.shown=null; CO.busy=false; CO.lastWav&&URL.revokeObjectURL(CO.lastWav); CO.lastWav=null;
  CO.plan=seed?ctPlan(seed,coachDefaultPlan()):coachDefaultPlan(); coachSaveSession();
  if(CO.built){ $('#coMsgs').innerHTML=''; $('#coRes').hidden=true; $('#coTakes').innerHTML=''; coachFormFromPlan(); coachWelcome(); }
}
/* start a fresh session from one of the person's songs or a jam track (id as in #jam-...) */
function coachSeedFromSong(id){
  var m=/^j:([a-z0-9-]+):(\d+)$/.exec(id||'');
  if(m&&typeof JAMS!=='undefined'){ var j=JAMS.filter(function(x){return x.id===m[1]})[0]; if(j){ var key=+m[2]; return {title:j.name+' in '+KEYN(key),chords:jamSeq(j,key),beatsPerChord:j.bpc,bpm:j.bpm}; } }
  if(typeof songsList!=='function') return null;
  var s=songsList().filter(function(x){return x.id===id})[0]; if(!s) return null; var ch=parseChart(s.text,s.title),an=s.an||{};
  /* a chart the coach drafted knows its own time and strum (6/8 counts two beats a bar) */
  var sig=CT_METERS[s.timeSig]&&(!an.bpb||an.bpb===CT_METERS[s.timeSig].bpb)?s.timeSig:(an.bpb===3?'3/4':'4/4'),bpb=CT_METERS[sig].bpb; return {title:s.title,strum:typeof s.strum==='string'?s.strum:'',chords:ch.seq,beatsPerChord:an.bpc||bpb,timeSig:sig,capo:an.capo!==undefined?an.capo:(ch.capo||0),bpm:an.bpm||90};
}
function coachLeave(){ if(typeof cxHush==='function') cxHush(); if(typeof vcStop==='function') vcStop(); if(CO.rec) coachStopTake(true); else if((CR.on&&!CR.ending)||CO.starting) crAbort(); }
/* another song replaces the whole setup; only how takes are recorded (guide, length) carries over */
function coachFreshPlan(seed){ var b=coachDefaultPlan(); if(CO.plan){ b.guide=CO.plan.guide; b.secs=CO.plan.secs; } return ctPlan(seed,b); }
function showCoach(seedId){
  var swapped=CO.loaded&&CO.saveRef!==save; if(!CO.loaded||swapped) coachLoadSession();
  showView('coach'); coachBuild();
  if(swapped&&CO.built){ $('#coMsgs').innerHTML=''; $('#coRes').hidden=true; $('#coTakes').innerHTML=''; if(CO.plan) coachFormFromPlan(); coachReplay(); coachWelcome(); coachMemDraw(); }
  if(seedId!==undefined){ coachNew(coachSeedFromSong(seedId)); if(history.replaceState) history.replaceState(null,'','#coach'); }
  else if(!CO.plan) coachNew();
  coachSongList(); coachRefreshAI(); if(typeof cxCardDraw==='function') cxCardDraw(); if(typeof tcDraw==='function') tcDraw(); if(typeof vcAttach==='function') vcAttach();
}
function coachBuild(){
  if(CO.built) return; CO.built=true; if(!CO.plan) CO.plan=coachDefaultPlan();
  $('#coachRoot').innerHTML=
  '<div class="lv-head"><button class="btn" id="coBack">Back</button></div>'+
  '<div class="jam-head co-head"><div><h1>AI coach <span class="beta">beta</span></h1><p class="jsub">Talk to your coach about anything guitar, from your very first chord to soloing. Record a take and it tells you, beat by beat, where you are off the click, even by a few milliseconds.</p></div>'+
   '<div class="row"><button class="btn" id="coNew">New session</button><button class="btn quiet" id="cxSpeak" aria-pressed="false" hidden>Read replies aloud</button><button class="btn quiet" id="coSet">AI settings</button></div></div>'+
  '<div class="co-grid">'+
   '<div class="gcard co-chat"><span class="lab">Coach</span><div class="co-msgs" id="coMsgs" aria-live="polite"></div><div class="chips co-starts" id="coStarts"></div>'+
    '<p class="jsub" id="coNoAI" hidden><span id="coNoAIText">To chat, plug in your own model under</span> <button class="btn quiet" id="coSet2">AI settings</button>. The timing report on the right works without one.</p>'+
    '<div class="co-in"><textarea id="coIn" rows="2" placeholder="Ask your coach anything about guitar..." aria-label="Message to the coach"></textarea><button class="btn primary" id="coSend">Send</button></div>'+
    '<details class="co-mem" id="coMem"><summary id="coMemSum">What your coach remembers</summary><p class="jsub">Kept on this device for this player, and sent to your model with each message so it does not ask the same things again. New session keeps these notes.</p><ul id="coMemList"></ul><div class="row" id="coMemRow"><button class="btn quiet" id="coMemClear">Forget everything</button></div><p class="jsub">Download progress saves these notes, your chat and your plans with the rest of your progress, so another device can pick up where you left off.</p></details></div>'+
   '<div class="co-side">'+
    '<div class="gcard"><span class="lab">Practice setup</span>'+
     '<div class="co-form">'+
      '<div class="fld co-wide cx-draft"><label for="cxSongIn">Draft a song chart with the coach</label><div class="row"><input type="text" id="cxSongIn" placeholder="Song name and artist" maxlength="120"><button class="btn" id="cxDraft">Draft the chart</button></div></div>'+
      '<label class="fld co-wide">Song <select id="coSong"></select></label>'+
      '<label class="fld co-wide">Title <input type="text" id="coTitle" placeholder="What you are practising"></label>'+
      '<label class="fld co-wide">Chords <input type="text" id="coChords" spellcheck="false" placeholder="G D Em C  (G:8 = eight beats)"></label>'+
      '<label class="fld co-wide">Strum <input type="text" id="coStrum" spellcheck="false" maxlength="24" placeholder="D-DU-UDU  (optional; - is a silent count)"></label>'+
      '<label class="fld">Time <select id="coSig"><option>4/4</option><option>3/4</option><option>2/4</option><option>6/8</option><option>12/8</option></select></label>'+
      '<label class="fld">Beats per chord <input type="number" id="coBpc" min="1" max="32"></label>'+
      '<label class="fld">Capo <input type="number" id="coCapo" min="0" max="11"></label>'+
      '<label class="fld">Song tempo <input type="number" id="coTarget" min="30" max="260"></label>'+
      '<label class="fld">Ladder starts at <input type="number" id="coStart" min="30" max="260"></label>'+
      '<label class="fld">Step <input type="number" id="coStep" min="1" max="30"></label>'+
      '<label class="fld">Take length <select id="coSecs"><option value="30">30 s</option><option value="60">1 min</option><option value="90">1.5 min</option><option value="120">2 min</option></select></label>'+
      '<label class="fld">Guide <select id="coGuide"><option value="click">Click all the way</option><option value="countin">Count-in only</option><option value="free">No click</option></select></label>'+
      '<label class="fld">Click volume <input type="range" id="coVol" min="0" max="1" step=".05" value=".7"></label>'+
     '</div>'+
     '<div class="co-ladder"><span class="lab">Tempo ladder</span><div class="co-rungs" id="coRungs"></div>'+
      '<div class="row co-tempo"><button class="btn" id="coSlower" aria-label="Slower">&minus;</button><b id="coBpm"></b><button class="btn" id="coFaster" aria-label="Faster">+</button><span class="jsub" id="coLadMsg"></span></div></div>'+
     '<div class="row"><button class="btn primary big" id="coRec">Record a take</button><button class="btn" id="coCal">Calibrate</button></div>'+
     '<p class="jsub" id="coCalMsg"></p>'+
     '<div class="co-live" id="coLive" hidden><div class="co-livehead"><b id="coCount"></b><span id="coLeft"></span></div><div class="co-now"><div class="bigname" id="coNow"></div><div class="co-next">next <b id="coNext"></b></div></div><div class="beats" id="coBeats" aria-hidden="true"></div><div class="co-prog"><i id="coProg"></i></div><div class="cl-live" id="clLive" aria-live="off"></div></div>'+
    '</div>'+
    '<div class="gcard co-res" id="coRes" hidden><span class="lab" id="coResLab">Take</span><div class="co-tiles" id="coTiles"></div><canvas id="coTl" height="180" aria-label="Timing of each strum against the beat"></canvas><p class="jsub co-key">Each dot is a strum: above the line is late, below is early. Green is within 15 ms, yellow within 30 ms, pink further off. Grey crosses landed between the counts; red ticks along the bottom are beats with no strum.</p><ul class="co-find" id="coFind"></ul><p class="co-lad" id="coLadNext"></p><div class="row"><audio id="coAudio" controls hidden></audio><button class="btn" id="coAsk" hidden>Ask the coach about this take</button></div></div>'+
    '<div class="co-takes" id="coTakes"></div>'+
    '<div class="gcard cx-card" id="cxCard"><span class="lab">This week</span><div id="cxWeek"></div><details class="cx-recap" id="cxRecap"><summary>Weekly recap</summary><div id="cxRecapBody"></div></details><div class="cq-row" id="cqRow"><span class="lab">Quiz from your coach</span></div><label class="cx-tipopt"><input type="checkbox" id="cxTipOn"> Daily tip on the map</label></div>'+
   '</div>'+
  '</div>';
  $('#coBack').addEventListener('click',function(){ if(history.length>1) history.back(); else location.hash='songs'; });
  $('#coNew').addEventListener('click',function(){ coachNew(); coachRefreshAI(); });
  $('#coSet').addEventListener('click',function(){ aiOpenDialog(); }); $('#coSet2').addEventListener('click',function(){ aiOpenDialog(); });
  $('#coSend').addEventListener('click',function(){ coachSend(); });
  $('#coIn').addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); coachSend(); } });
  $('#coIn').addEventListener('input',function(){ if(CO.other&&CO.other.refresh) CO.other.refresh(); });
  CO_START.forEach(function(s){ mkBtn($('#coStarts'),s[0],'',function(){ coachSend(s[1]); }); });
  ['coTitle','coChords','coStrum','coSig','coBpc','coCapo','coTarget','coStart','coStep','coSecs','coGuide'].forEach(function(id){ $('#'+id).addEventListener('change',coachPlanFromForm); });
  $('#coSong').addEventListener('change',function(){ var v=this.value; if(!v) return; var seed=coachSeedFromSong(v); if(seed){ CO.plan=coachFreshPlan(seed); coachFormFromPlan(); } this.value=''; });
  $('#coSlower').addEventListener('click',function(){ coachSetBpm(CO.plan.bpm-CO.plan.step); });
  $('#coFaster').addEventListener('click',function(){ coachSetBpm(CO.plan.bpm+CO.plan.step); });
  $('#coRec').addEventListener('click',function(){ if(CO.rec) coachStopTake(false); else coachRecord(); });
  $('#coCal').addEventListener('click',coachCalibrate);
  $('#coAsk').addEventListener('click',function(){ if(CO.shown) coachSendTake(CO.shown); });
  if(typeof backupInto==='function') backupInto($('#coMemRow'),{exp:'coExp',imp:'coImp',before:$('#coMemClear')});
  $('#coMemClear').addEventListener('click',function(){ var b=this; if(!b.dataset.sure){ b.dataset.sure='1'; b.textContent='Press again to forget everything'; setTimeout(function(){ b.dataset.sure=''; b.textContent='Forget everything'; },3000); return; }
    b.dataset.sure=''; b.textContent='Forget everything'; var M=coachMem(); M.facts=[]; M.log=[]; delete M.week; delete M.tip; delete M.quiz; delete M.quizMiss; delete M.nudge; delete M.tl; persist(); coachMemDraw(); if(typeof tcDraw==='function') tcDraw(); toast('Your coach has forgotten its notes.'); });
  if(typeof cxBuild==='function') cxBuild();
  coachFormFromPlan(); coachReplay(); coachWelcome(); coachCalStatus(); coachMemDraw();
}
function coachWelcome(){ if(CO.msgs.length) return;
  if(coachMem().facts.length) coachBubble('assistant','Welcome back. I still have my notes on you (they are under "What your coach remembers"), so we can pick up where we left off. What shall we do today?\n[[choices: Carry on from last time | Work on a song | Record a take | Just a question]]',true);
  else coachBubble('assistant','Hi, I am your guitar coach. Tell me where you are with the guitar and what you want to play, or pick one of the buttons below. When you want to work on a song, set it up on the right (or ask me to) and record a take: I will go through your timing with you.',true); }
function coachRefreshAI(){ if(!CO.built) return; var ok=aiConfigured(); $('#coNoAI').hidden=ok; $('#coNoAIText').textContent=aiIsMain()?'To chat, plug in your own model under':aiStatus(aiMeId())==='asked'?'Waiting for '+aiMainName()+' to approve your request to use their model. To connect your own instead, open':aiStatus(aiMeId())==='shared'?aiMainName()+'\'s model is not connected right now. To connect your own, open':'To chat, connect your own model or ask to use '+aiMainName()+'\'s under'; $('#coSend').disabled=CO.busy; }
/* ---------- setup form and tempo ladder ---------- */
function coachSongList(){
  var sel=$('#coSong'); sel.innerHTML='';
  var o0=document.createElement('option'); o0.value=''; o0.textContent='Load one of your songs or a jam track...'; sel.appendChild(o0);
  (typeof songsList==='function'?songsList():[]).forEach(function(s){ var o=document.createElement('option'); o.value=s.id; o.textContent=s.title; sel.appendChild(o); });
  if(typeof JAMS!=='undefined') JAMS.forEach(function(j){ var o=document.createElement('option'); o.value='j:'+j.id+':'+j.key; o.textContent='Jam: '+j.name+' in '+KEYN(j.key); sel.appendChild(o); });
}
function coachFormFromPlan(){
  var p=CO.plan; coachSongList();
  $('#coStrum').value=p.strum||''; $('#coTitle').value=p.title; $('#coChords').value=ctChordsText(p.chords,p.bpc); $('#coSig').value=p.timeSig; $('#coBpc').value=p.bpc; $('#coCapo').value=p.capo;
  $('#coTarget').value=p.target; $('#coStart').value=p.start; $('#coStep').value=p.step; var ss=$('#coSecs'); if(!ss.querySelector('option[value="'+p.secs+'"]')){ var so=document.createElement('option'); so.value=String(p.secs); so.textContent=p.secs+' s'; ss.appendChild(so); } ss.value=String(p.secs); $('#coGuide').value=p.guide;
  coachDrawLadder(); coachSaveSession();
}
function coachPlanFromForm(){
  /* a box left empty keeps the value it had */
  var num=function(id){ var v=$('#'+id).value.trim(); return v===''?undefined:+v; };
  var p=CO.plan,o={title:$('#coTitle').value,chords:$('#coChords').value,strum:$('#coStrum').value.trim(),timeSig:$('#coSig').value,beatsPerChord:num('coBpc'),capo:num('coCapo'),takeSeconds:num('coSecs'),guide:$('#coGuide').value};
  var tg=num('coTarget'),st=num('coStart'),sp=num('coStep');
  if(tg!==undefined&&tg!==p.target) o.target=tg; else { if(st!==undefined&&st!==p.start) o.start=st; if(sp!==undefined&&sp!==p.step) o.step=sp; }
  CO.plan=ctPlan(o,p); coachFormFromPlan();
}
function coachSetBpm(b){ var p=CO.plan; p.bpm=Math.max(30,Math.min(p.target,Math.round(b))); coachDrawLadder(); coachSaveSession(); }
function coachRungs(p){ var r=[],b=p.start; while(b<p.target){ r.push(b); b+=p.step; } r.push(p.target); return r; }
function coachDrawLadder(){
  var p=CO.plan,host=$('#coRungs'); host.innerHTML=''; var best=0,same=function(q){ return q.title===p.title&&ctChordsText(q.chords,0)===ctChordsText(p.chords,0); }; CO.takes.forEach(function(t){ if(t.clean&&same(t.plan)&&t.bpm>best) best=t.bpm; });
  coachRungs(p).forEach(function(b){ var i=document.createElement('button'); i.type='button'; i.className='co-rung'+(b===p.bpm?' cur':'')+(best&&b<=best?' done':''); i.textContent=b; i.title='Practise at '+b+' bpm'; i.addEventListener('click',function(){ coachSetBpm(b); }); host.appendChild(i); });
  $('#coBpm').textContent=p.bpm+' bpm'; $('#coLadMsg').textContent=p.bpm>=p.target?'At the song tempo.':(p.target-p.bpm)+' bpm to go to the song tempo.';
}
/* ---------- chat ---------- */
function coachLinks(){
  var L=[{id:'songs',name:'Songs (import a chart, play along with a backing band)'},{id:'warmup',name:'Daily warm-up'},{id:'sandbox',name:'Chord finder and sandbox'},{id:'map',name:'The road (story lessons)'},{id:'neck',name:'Your neck (which notes you know, and a review of the ones about to fade)'}];
  if(typeof PRACTICE!=='undefined') PRACTICE.forEach(function(m){ if(/^[a-z]+$/.test(m.id)&&(typeof practiceOpen!=='function'||practiceOpen(m))) L.push({id:'practice-'+m.id,name:m.name,tier:m.tier||''}); });
  if(typeof LEVELS!=='undefined'&&typeof isDone==='function') LEVELS.forEach(function(l){ if(isDone(l.id)) L.push({id:'stop-'+l.id,name:'Stop: '+l.title}); });
  if(typeof JAMS!=='undefined') JAMS.forEach(function(j){ L.push({id:'jam-j:'+j.id+':'+j.key,name:'Jam track: '+j.name+' in '+KEYN(j.key)}); });
  if(typeof songsList==='function') songsList().forEach(function(s){ L.push({id:'jam-'+s.id,name:'Your song: '+s.title}); });
  return L;
}
function coachSystem(){ var M=coachMem(); if(+M.seen>0&&cxDay(new Date(+M.seen))!==cxDay()) CO.prevSeen=+M.seen;   /* the page was left open since another day */ return COACH_PROMPT+'\n'+coachContext({plan:CO.plan,takes:CO.takes,calibrated:!!crLat(),links:coachLinks(),facts:M.facts.map(function(f){ return f.t; }),log:M.log.slice(-12),since:CO.prevSeen,week:typeof cxWeekText==='function'?cxWeekText():'',adapt:typeof adCoachText==='function'?adCoachText():''}); }

/* ---------- what the coach remembers about the player ---------- */
/* save.coach = {facts:[{t,d}], log:[take summaries], chat:[...], plan:{...}, seen:time}. Facts written as "topic: value" replace an
   older fact on the same topic; "forget: topic" removes one. The model writes them in a ```remember block, which is never shown. */
function coachMem(){ var M=save.coach; if(!M||typeof M!=='object') M=save.coach={}; if(!Array.isArray(M.facts)) M.facts=[]; if(!Array.isArray(M.log)) M.log=[];
  /* a hand-edited or older backup may hold notes in another shape: keep only what can be shown */
  if(M.facts.some(function(f){ return !f||typeof f.t!=='string'; })) M.facts=M.facts.map(function(f){ return typeof f==='string'?{t:f,d:0}:f; }).filter(function(f){ return f&&typeof f.t==='string'&&f.t.trim(); });
  if(M.log.some(function(x){ return !x||typeof x!=='object'; })) M.log=M.log.filter(function(x){ return x&&typeof x==='object'; });
  return M; }
function coachFactKey(t){ var m=/^([^:\n]{1,32}):\s*\S/.exec(t); return m?m[1].trim().toLowerCase():null; }
function coachRemember(lines){
  var M=coachMem(),done=[];
  lines.forEach(function(l){ l=String(l).replace(/^\s*(?:[-•*]|\d+[.)])\s*/,'').replace(/\s+/g,' ').trim().slice(0,240); if(!l) return;
    var fm=/^forget:\s*(.+)$/i.exec(l);
    if(fm){ var q=fm[1].trim().toLowerCase(),n=M.facts.length; M.facts=M.facts.filter(function(f){ return coachFactKey(f.t)!==q&&f.t.toLowerCase()!==q; }); if(M.facts.length<n) done.push({forgot:fm[1].trim()}); return; }
    var k=coachFactKey(l),low=l.toLowerCase(); if(M.facts.some(function(f){ return f.t.toLowerCase()===low; })) return;
    M.facts=M.facts.filter(function(f){ return k?coachFactKey(f.t)!==k:true; }); M.facts.push({t:l,d:Date.now()}); done.push({t:l});
  });
  /* past 60 notes, let the oldest one go, but never the core ones (level, guitar, goal...) while others are left */
  var CORE=/^(experience|level|guitar|goals?|practice time|hands?|left-handed)$/;
  while(M.facts.length>60){ var i=0; while(i<M.facts.length-1&&CORE.test(coachFactKey(M.facts[i].t)||'')) i++; M.facts.splice(i,1); }
  if(done.length){ persist(); coachMemDraw(); }
  return done;
}
function coachMemLines(t){ var out=[],re=/```(?:remember|memory)[ \t]*\n?([\s\S]*?)(?:```|$)/gi,m; while((m=re.exec(String(t)))) out=out.concat(m[1].split('\n')); return out; }
function coachStripMem(t){ return String(t).replace(/```(?:remember|memory|week|chart)[ \t]*\n?[\s\S]*?(?:```|$)/gi,'').replace(/\n{3,}/g,'\n\n').trim(); }
function coachMemDraw(){
  if(!CO.built) return; var M=coachMem(),ul=$('#coMemList'); ul.innerHTML='';
  $('#coMemSum').textContent='What your coach remembers ('+M.facts.length+')'; $('#coMemClear').hidden=!M.facts.length&&!M.log.length;
  if(!M.facts.length){ var e=document.createElement('li'); e.className='jsub'; e.textContent='Nothing yet. Your coach notes things like your level, your goals and what you are working on as you talk.'; ul.appendChild(e); }
  M.facts.forEach(function(f){ var li=document.createElement('li'); var sp=document.createElement('span'); sp.textContent=f.t; li.appendChild(sp);
    var x=document.createElement('button'); x.type='button'; x.className='btn quiet co-x'; x.textContent='×'; x.title='Forget this'; x.setAttribute('aria-label','Forget: '+f.t);
    x.addEventListener('click',function(){ M.facts=M.facts.filter(function(g){ return g!==f; }); persist(); coachMemDraw(); }); li.appendChild(x); ul.appendChild(li); });
  if(typeof cxCardDraw==='function') cxCardDraw();
}
/* the current chat and setup survive a reload; "New session" clears them (but not the notes) */
function coachSaveSession(){ if(!CO.plan) return; var M=coachMem(),keep=CO.msgs.slice(-40);
  if(CO.busy&&keep.length&&keep[keep.length-1].role==='user'){ M.draft=keep[keep.length-1].report?'':String(keep.pop().content).slice(0,4000); } else delete M.draft;   /* not answered yet: kept as a draft, so a reload does not leave two questions in a row */
  M.chat=keep.map(function(m){ var o={role:m.role,content:String(m.content).slice(0,40000)}; if(m.report) o.report=m.report; return o; }); M.plan=CO.plan; persist(); }
function coachLoadSession(){
  if(CO.rec) coachStopTake(true); CO.loaded=true; CO.saveRef=save; CO.sid++; CO.busy=false; CO.other=null; CO.takes=[]; CO.shown=null; CO.msgs=[]; CO.plan=null; var M=coachMem(); CO.prevSeen=M.seen||0;
  if(Array.isArray(M.chat)) CO.msgs=M.chat.filter(function(m){ return m&&(m.role==='user'||m.role==='assistant')&&typeof m.content==='string'; });
  CO.draft=typeof M.draft==='string'?M.draft:''; delete M.draft;
  while(CO.msgs.length&&CO.msgs[CO.msgs.length-1].role==='user'){ var u=CO.msgs.pop(); if(!CO.draft&&!u.report) CO.draft=u.content; }
  var p=M.plan; if(p&&typeof p==='object'&&Array.isArray(p.chords)&&p.chords.length&&+p.bpm>0&&+p.target>0&&p.chords.every(function(c){ return c&&typeof c==='object'&&typeof c.sym==='string'; })) CO.plan=p; else if(CO.msgs.length) CO.plan=coachDefaultPlan();
}
function coachReplay(){ CO.msgs.forEach(function(m){ coachBubble(m.role,m.content,false,m.report?{report:m.report,replay:true}:{replay:true}); }); coachChoicesOnlyLast(); if(CO.draft){ var i=$('#coIn'); if(i&&!i.value) i.value=CO.draft; CO.draft=''; } }
function coachBubble(role,text,local,extra){
  var d=document.createElement('div'); d.className='co-msg '+(role==='user'?'me':'coach')+(local?' local':'');
  if(extra&&extra.report){ var det=document.createElement('details'); var sm=document.createElement('summary'); sm.textContent=extra.report; det.appendChild(sm); var pre=document.createElement('pre'); pre.textContent=text; det.appendChild(pre); d.appendChild(det); }
  else coachRender(d,role==='assistant'?ctStripPlan(coachStripMem(text)):text,role==='assistant');
  if(role==='assistant'&&!local){ ctPlansFromText(text).slice(0,4).forEach(function(plan){ coachPlanCard(d,plan); }); if(typeof cxBubbleExtras==='function') cxBubbleExtras(d,text);
    if(extra&&extra.noted&&extra.noted.length){ var n=document.createElement('p'); n.className='co-noted'; n.textContent=extra.noted.map(function(x){ return x.forgot?'Forgot: '+x.forgot:'Noted: '+x.t; }).join(' · '); d.appendChild(n); } }
  $('#coMsgs').appendChild(d); $('#coMsgs').scrollTop=$('#coMsgs').scrollHeight; return d;
}
/* plain text only (never HTML from the model); [[open:target|Label]] becomes a button to that part of fretRoad */
/* light markdown, built as DOM nodes (never HTML): **bold**, # headings, - bullets */
function coachInline(p,str){
  str.split(/(\*\*[^*\n]+\*\*)/).forEach(function(seg){
    if(/^\*\*[^*\n]+\*\*$/.test(seg)){ var b=document.createElement('b'); b.textContent=seg.slice(2,-2); p.appendChild(b); }
    else if(seg) p.appendChild(document.createTextNode(seg));
  });
}
function coachRender(host,text,choices){
  var ok=Object.create(null),groups=[]; coachLinks().forEach(function(l){ ok[l.id]=l.name; });
  /* ```fenced``` blocks (tab, chord boxes) keep their spacing in a monospace box; the rest gets the light markdown */
  String(text).replace(/\s*\[\[demo:[^\]]*\]\]/gi,'').split(/```[a-z]*[ \t]*\n?([\s\S]*?)```/i).forEach(function(part,pi){
    if(pi%2){ var pre=document.createElement('pre'); pre.className='co-code'; pre.textContent=part.replace(/\n+$/,''); host.appendChild(pre); return; }
    /* [[choices: A | B | C]] (one answer) and [[choices+: ...]] (several) become buttons, with "Other" to type your own */
    var bits=part.split(/\[\[choices(\+?):([^\]]*)\]\]/i);
    for(var bi=0;bi<bits.length;bi+=3){ if(bi>0){ var opts=bits[bi-1].split('|').map(function(x){ return x.trim(); }).filter(Boolean).slice(0,8); if(opts.length) groups.push(coachChoices(host,bits[bi-2]==='+',opts,choices)); }
    bits[bi].replace(/^\n+|\n+$/g,'').replace(/^#{1,6}\s+(.+)$/gm,function(_,h){ return '**'+h.replace(/\*\*/g,'').trim()+'**'; }).replace(/^(\s*)[-*]\s+/gm,'$1• ').split(/\n{2,}/).forEach(function(par){ if(!par.trim()) return;
    var p=document.createElement('p'),re=/\[\[open:([^\]|]+)(?:\|([^\]]*))?\]\]/g,last=0,m;
    while((m=re.exec(par))){ coachInline(p,par.slice(last,m.index)); var id=m[1].trim(),lab=(m[2]||ok[id]||id).trim();
      if(ok[id]){ var b=document.createElement('button'); b.type='button'; b.className='btn co-link'; b.textContent=lab; b.addEventListener('click',function(h){ return function(){ location.hash=h; }; }(id)); p.appendChild(b); }
      else p.appendChild(document.createTextNode(lab)); last=m.index+m[0].length; }
    coachInline(p,par.slice(last)); host.appendChild(p);
  }); } });
  coachChoicesWire(host,groups);
}
/* one group of tappable answers; the coach's latest message is the only one whose buttons work */
function coachChoices(host,multi,opts){
  var box=document.createElement('div'); box.className='co-choices'+(multi?' multi':''); box.setAttribute('role','group');
  opts.forEach(function(o){ if(/^(other|something else)\s*(?:[.…?!]*|[:(].*)$/i.test(o)) return; var b=document.createElement('button'); b.type='button'; b.className='btn co-choice'; b.textContent=o; b.setAttribute('aria-pressed','false'); box.appendChild(b); });
  var other=document.createElement('button'); other.type='button'; other.className='btn quiet co-choice co-other'; other.textContent='Other...'; box.appendChild(other);
  host.appendChild(box); return box;
}
function coachChoicesWire(host,groups){
  if(!groups.length) return;
  /* a single one-answer question sends on tap; several questions (or pick-several) collect, then send together */
  var instant=groups.length===1&&!groups[0].classList.contains('multi'),send=null;
  function picked(){ return groups.map(function(g){ return [].filter.call(g.querySelectorAll('.co-choice:not(.co-other)'),function(b){ return b.getAttribute('aria-pressed')==='true'; }).map(function(b){ return b.textContent; }).join(', '); }); }
  function refresh(){ if(send) send.disabled=!picked().some(Boolean)&&!(CO.other&&CO.other.host===host&&$('#coIn').value.trim()); }
  groups.forEach(function(g){ var multi=g.classList.contains('multi');
    [].forEach.call(g.querySelectorAll('.co-choice'),function(b){ b.addEventListener('click',function(){ if(host.classList.contains('used')||CO.busy) return;
      if(b.classList.contains('co-other')){ var inp=$('#coIn'); inp.placeholder='Type your own answer...'; inp.focus(); CO.other=instant?null:{host:host,gi:groups.indexOf(g),picked:picked,join:join,refresh:refresh}; refresh(); return; }
      if(instant){ b.setAttribute('aria-pressed','true'); coachSend(b.textContent); return; }
      if(!multi) [].forEach.call(g.querySelectorAll('.co-choice'),function(o){ if(o!==b) o.setAttribute('aria-pressed','false'); });
      b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')==='true'?'false':'true'); refresh(); }); }); });
  function join(a){ return a.length===1?a[0]:a.map(function(x,i){ return (i+1)+') '+(x||'(skipped)'); }).join('\n'); }
  if(!instant){ var row=document.createElement('div'); row.className='row co-chsend'; send=mkBtn(row,'Send','primary',function(){ if(host.classList.contains('used')||CO.busy) return; var a=picked(),o=CO.other,inp=$('#coIn'),typed=inp.value.trim();
    /* an answer typed after "Other..." in this message goes into that question's slot */
    if(o&&o.host===host&&typed){ a[o.gi]=a[o.gi]?a[o.gi]+', '+typed:typed; inp.value=''; }
    coachSend(join(a)); }); send.disabled=true; host.appendChild(row); }
}
function coachChoicesOnlyLast(){ var all=$('#coMsgs').querySelectorAll('.co-msg'); [].forEach.call(all,function(m,i){ var last=i===all.length-1&&m.classList.contains('coach'); m.classList.toggle('used',!last&&!!m.querySelector('.co-choices')); }); }
function coachPlanCard(host,o){
  /* a setup for another song starts clean instead of keeping the old song's capo, strum and place on the ladder */
  function base(){ var P=CO.plan; return P&&o.title&&o.chords!==undefined&&String(o.title).slice(0,80)!==P.title&&(P.title||CO.takes.length)?coachFreshPlan({}):P; }
  var p=ctPlan(o,base()),c=document.createElement('div'); c.className='co-plan';
  var t=document.createElement('p'); t.textContent='Suggested setup: '+[p.title,p.timeSig,ctChordsText(p.chords,p.bpc),p.capo?'capo '+p.capo:'','song tempo '+p.target+' bpm','next take at '+p.bpm+' bpm'].filter(Boolean).join(' · '); c.appendChild(t);
  var b=mkBtn(c,'Use this setup','primary',function(){ CO.plan=ctPlan(o,base()); coachFormFromPlan(); b.textContent='Set up'; b.disabled=true; toast('Practice setup updated.'); });
  host.appendChild(c);
}
/* only the newest plan goes back in full: an older one is several thousand tokens that no longer matter */
function coachHistory(){ var m=CO.msgs.slice(-16),kept=false; while(m.length&&m[0].role!=='user') m.shift();
  for(var i=m.length-1;i>=0;i--) if(m[i].role==='assistant'&&/```week/i.test(m[i].content)){ if(kept) m[i]={role:'assistant',content:m[i].content.replace(/```week[\s\S]*?(?:```|$)/gi,'(an earlier plan, since replaced)')}; kept=true; }
  return m; }
function coachSend(text){
  var inp=$('#coIn'),typed=text===undefined; text=String(typed?inp.value:text).trim(); if(!text||CO.busy) return;
  if(typeof VC!=='undefined'&&VC.on){ VC.mute=true; vcStop(); }   /* a late word must not refill the box */
  var o=CO.other; if(typed&&o&&o.host.isConnected&&!o.host.classList.contains('used')){ var a=o.picked(); a[o.gi]=a[o.gi]?a[o.gi]+', '+text:text; text=o.join(a); }
  if(!aiConfigured()){ coachBubble('user',text,true); coachBubble('assistant','I need a model to talk. Open AI settings and plug in your own (OpenAI-compatible, Anthropic, or a model on your computer). Your takes are still measured without one.',true); aiOpenDialog(); return; }
  inp.value=''; inp.placeholder='Ask your coach anything about guitar...'; CO.other=null;
  CO.msgs.push({role:'user',content:text}); var ub=coachBubble('user',text);
  /* the model never saw it: take the bubble back out and put the text back in the box to try again */
  coachAsk(function(){ ub.remove(); inp.value=inp.value.trim()?text+'\n\n'+inp.value:text; });
}
function coachAsk(onFail){
  var sid=CO.sid; CO.busy=true; coachRefreshAI(); coachSaveSession();   /* the question is kept as a draft from now on */
  var retired=[].filter.call($('#coMsgs').querySelectorAll('.co-msg'),function(m){ return !!m.querySelector('.co-choices')&&!m.classList.contains('used'); }); retired.forEach(function(m){ m.classList.add('used'); });
  var wait=coachBubble('assistant','Thinking...',true); wait.classList.add('wait');
  aiAsk({task:'coach',system:coachSystem(),cacheSystem:COACH_PROMPT.length+1,messages:coachHistory(),data:{plan:CO.plan,takes:CO.takes.length}}).then(function(t){
    if(sid!==CO.sid) return; wait.remove(); CO.msgs.push({role:'assistant',content:t}); var noted=coachRemember(coachMemLines(t)); var rbub=coachBubble('assistant',t,false,{noted:noted}); if(typeof cxAfterReply==='function') cxAfterReply(t,rbub);
    coachMem().seen=Date.now(); coachSaveSession();
  }).catch(function(e){ if(sid!==CO.sid) return; wait.remove(); CO.msgs.pop(); coachSaveSession(); retired.forEach(function(m){ m.classList.remove('used'); [].forEach.call(m.querySelectorAll('.co-choices:not(.multi) .co-choice'),function(b){ if(!m.querySelector('.co-chsend')) b.setAttribute('aria-pressed','false'); }); }); if(onFail) onFail(); coachBubble('assistant','Your model did not answer: '+((e&&e.message)||'error')+'. Try again in a moment.',true); })
  .then(function(){ if(sid===CO.sid){ CO.busy=false; coachRefreshAI(); } });
}
function coachSendTake(t){
  if(!aiConfigured()||CO.busy||t.sent) return; t.sent=true; if(CO.shown===t||!CO.shown) $('#coAsk').hidden=true;
  var label='Take '+t.n+' report sent to the coach ('+t.bpm+' bpm)'; CO.msgs.push({role:'user',content:t.summary,report:label}); var rb=coachBubble('user',t.summary,false,{report:label});
  coachAsk(function(){ t.sent=false; rb.remove(); if(CO.shown===t||!CO.shown) $('#coAsk').hidden=false; });
}
/* ---------- calibration ---------- */
function coachCalStatus(){ var l=crLat(); $('#coCalMsg').textContent=l?'Audio delay on this device: '+Math.round(l.lat*1000)+' ms (calibrated). Headphones give the cleanest takes.':'Not calibrated yet: press Calibrate once with your speakers on and the guitar quiet, so "ahead or behind the click" is exact. Steadiness is exact either way.'; }
function coachCalibrate(){
  if(CO.rec||CO.starting||CO.cal) return; if(MT.on) metroStop(); CO.lost=''; CO.cal=true; var b=$('#coCal'); b.disabled=true; $('#coRec').disabled=true; $('#coCalMsg').textContent='Listening to 8 clicks... keep the guitar quiet.';
  crCalibrate(function(r){ CO.cal=false; b.disabled=false; $('#coRec').disabled=false; if(r.ok){ coachCalStatus(); toast('Calibrated: '+Math.round(r.lat*1000)+' ms.'); } else $('#coCalMsg').textContent=CO.lost||r.msg; });
}
document.addEventListener('miclost',function(){
  if(!CO.rec&&!CO.cal) return; CO.lost='The microphone stopped: it was unplugged or switched off. Connect it and try again.';
  if(CO.rec) coachStopTake(true); else crAbort(); $('#coCalMsg').textContent=CO.lost;
});
/* ---------- recording a take ---------- */
function coachRecord(){
  if(CO.cal||CO.starting) return; if(MT.on) metroStop(); if(typeof cxHush==='function') cxHush(); if(typeof vcStop==='function') vcStop(); coachPlanFromForm(); var p=CO.plan,sid=CO.sid;
  var btn=$('#coRec'); btn.disabled=true; btn.textContent='Starting the mic...'; CO.starting=true; $('#coCal').disabled=true;
  crStart(function(ok,msg){
    CO.starting=false; btn.disabled=false;
    if(!ok){ btn.textContent='Record a take'; $('#coCal').disabled=false; $('#coCalMsg').textContent=msg; return; }
    /* left the screen or started a new session while the mic was starting */
    if(sid!==CO.sid||$('#v-coach').hidden){ crAbort(); btn.textContent='Record a take'; $('#coCal').disabled=false; return; }
    var spb=60/p.bpm,bpb=p.bpb,count=bpb<3?bpb*2:bpb,nBeats=Math.max(bpb*2,Math.ceil(p.secs/spb/bpb)*bpb),t1=ac.currentTime+.35,vol=+$('#coVol').value;
    var beatT0=t1+count*spb,end=beatT0+nBeats*spb,i;
    for(i=0;i<count;i++) crTick(t1+i*spb,i%bpb===0,vol);
    if(p.guide==='click') for(i=0;i<nBeats;i++) crTick(beatT0+i*spb,i%bpb===0,vol);
    CO.rec={plan:JSON.parse(JSON.stringify(p)),spb:spb,count:count,nBeats:nBeats,beatT0:beatT0,end:end,t1:t1,sid:CO.sid};
    /* live beat-by-beat feedback while recording (live.js); the count-in strums are ignored */
    if(typeof lvStart==='function'){ var L0=crLat(); $('#clLive').innerHTML=''; lvStart({beatT0:beatT0,spb:spb,bpb:bpb,nBeats:nBeats,mode:p.guide,lat:L0?L0.lat:crGuessLat(),calibrated:!!L0,t0:CR.t0,strum:p.strum,sub:(CT_METERS[p.timeSig]||{}).sub||0},ac.sampleRate); }
    btn.textContent='Stop'; btn.classList.remove('primary'); $('#coLive').hidden=false; $('#coRes').hidden=true; $('#coCal').disabled=true;
    cancelAnimationFrame(CO.raf); CO.raf=requestAnimationFrame(coachLiveTick); coachEndTimer(CO.rec);
  });
}
/* a hidden tab draws nothing: the take still has to end, and the microphone with it */
function coachEndTimer(R){ setTimeout(function(){ if(CO.rec!==R) return; if(ac.currentTime>=R.end+.6) coachStopTake(false); else coachEndTimer(R); },Math.max(50,(R.end+.65-ac.currentTime)*1000)); }
function coachLiveTick(){
  var R=CO.rec; if(!R) return; var now=ac.currentTime,p=R.plan,bpb=p.bpb,k=Math.floor((now-R.beatT0)/R.spb);
  if(now>=R.end+.6){ coachStopTake(false); return; }
  CO.raf=requestAnimationFrame(coachLiveTick);
  var bd=$('#coBeats'); if(bd.children.length!==bpb){ bd.innerHTML=''; for(var b=0;b<bpb;b++) bd.appendChild(document.createElement('i')); }
  if(now<R.beatT0){ var c=Math.floor((now-R.t1)/R.spb); $('#coCount').textContent=now<R.t1?'Get ready':'Count-in '+(c%bpb+1); $('#coLeft').textContent=''; var c0=ctChordAt(p,0); $('#coNow').textContent=c0?c0.sym:''; $('#coNext').textContent=c0?c0.next:''; coachBeatDots(c%bpb); $('#coProg').style.width='0%'; return; }
  k=Math.min(k,R.nBeats-1); var ch=ctChordAt(p,k); if(typeof lvDraw==='function') lvDraw((now-R.beatT0)/R.spb);
  $('#coCount').textContent='Bar '+(Math.floor(k/bpb)+1)+' of '+Math.ceil(R.nBeats/bpb); $('#coLeft').textContent=Math.max(0,Math.ceil(R.end-now))+' s left';
  $('#coNow').textContent=ch?ch.sym:''; $('#coNext').textContent=ch?ch.next+(ch.left<=bpb?' in '+ch.left:''):''; coachBeatDots(k%bpb); $('#coProg').style.width=Math.min(100,(now-R.beatT0)/(R.end-R.beatT0)*100)+'%';
}
function coachBeatDots(i){ var bd=$('#coBeats'); for(var b=0;b<bd.children.length;b++) bd.children[b].className=b===i?'on cur':(b<i?'on':''); }
function coachStopTake(abort){
  var R=CO.rec; if(!R) return; CO.rec=null; cancelAnimationFrame(CO.raf); crSilence(); if(typeof lvStop==='function') lvStop();
  var btn=$('#coRec'); btn.textContent='Record a take'; btn.classList.add('primary'); $('#coLive').hidden=true; $('#coCal').disabled=false;
  if(abort){ crAbort(); return; }
  var stoppedAt=ac.currentTime; btn.disabled=true; btn.textContent='Measuring...';
  crStop(function(r){
    if(r&&r.t0!==null){ var keep=Math.max(0,Math.round((R.end+.7-r.t0)*r.sr)); if(r.x.length>keep) r.x=r.x.slice(0,keep); }
    var played=Math.floor((Math.min(stoppedAt,R.end)-R.beatT0)/R.spb), nB=Math.min(R.nBeats,Math.floor(played/R.plan.bpb)*R.plan.bpb);
    if(!r||r.t0===null||nB<R.plan.bpb*2){ btn.disabled=false; btn.textContent='Record a take'; toast('That take was too short to measure. Play at least two bars.'); return; }
    var L=crLat(),lat=L?L.lat:crGuessLat();
    ctAnalyze({x:r.x,sr:r.sr},{mode:R.plan.guide,spb:R.spb,beatT0:R.beatT0-r.t0,nBeats:nB,lat:lat,calibrated:!!L,plan:R.plan,setBpm:R.plan.bpm}).then(function(S){
      if(R.sid!==CO.sid) return; coachTakeDone(S,R,r);
    }).catch(function(e){ toast('Could not measure that take ('+((e&&e.message)||'error')+').'); })
    .then(function(){ btn.disabled=false; btn.textContent='Record a take'; });
  });
}
function coachTakeDone(S,R,r){
  var p=R.plan,prev=CO.takes[CO.takes.length-1],next=ctLadderNext(p,S);
  var t={n:CO.takes.length+1,bpm:p.bpm,mode:S.mode,mean:S.mean,sdLocal:S.sdLocal,drift:S.drift,clean:S.clean,n2:S.n,S:S,plan:p,sent:false};
  t.summary=ctSummaryText(S,p,t.n,prev,next); CO.takes.push(t); coachLogTake(t); if(typeof tcKeep==='function') tcKeep(t);
  if(CO.plan.target===p.target) coachSetBpm(next.bpm);
  if(CO.lastWav) URL.revokeObjectURL(CO.lastWav); CO.lastWav=URL.createObjectURL(crWav(r.x,r.sr)); var au=$('#coAudio'); au.src=CO.lastWav; au.hidden=false;
  coachShowResult(t,next); coachTakeRow(t);
  if(aiConfigured()) coachSendTake(t); else $('#coAsk').hidden=true;
}
/* a short line per take, kept between sessions (the last 40), so the coach can see progress over days */
function coachLogTake(t){
  if(t.S&&t.S.n<8) return;   /* next to nothing was heard: there is no timing to remember */
  var M=coachMem(),S=t.S,top=S.findings.filter(function(f){ return f.sev>0; }).sort(function(a,b){ return b.sev-a.sev; })[0];
  M.log.push({d:Date.now(),title:t.plan.title||ctChordsText(t.plan.chords,t.plan.bpc).slice(0,40),bpm:t.bpm,sd:Math.round(S.sdLocal*1000),mean:S.mode==='click'?Math.round(S.mean*1000):null,clean:!!S.clean,issue:top?String(top.text).slice(0,120):'',
    ch:S.change&&S.change.pairs?S.change.pairs.filter(function(c){ return c.n>=2; }).slice(0,6).map(function(c){ return {p:String(c.pair).slice(0,24),m:Math.round(c.mean*1000),n:c.n}; }):[]});
  while(M.log.length>40) M.log.shift(); persist(); if(typeof cxCardDraw==='function') cxCardDraw();
}
function coachTile(host,label,value,cls){ var d=document.createElement('div'); d.className='co-tile'+(cls?' '+cls:''); var b=document.createElement('b'); b.textContent=value; var s=document.createElement('span'); s.textContent=label; d.appendChild(b); d.appendChild(s); host.appendChild(d); }
function coachShowResult(t,next){
  var S=t.S,res=$('#coRes'),heard=S.n>=8,au=$('#coAudio'); res.hidden=false; CO.shown=t;
  /* only the newest recording is kept: an older take has no sound to play */
  au.hidden=t!==CO.takes[CO.takes.length-1]||!CO.lastWav; if(au.hidden&&au.pause) au.pause(); $('#coResLab').textContent='Take '+t.n+' · '+t.bpm+' bpm'+(t.plan.title?' · '+t.plan.title:'');
  var tiles=$('#coTiles'); tiles.innerHTML=''; var sd=Math.round(S.sdLocal*1000);
  if(!heard) coachTile(tiles,'timing','not measured','bad'); else {
  coachTile(tiles,'steadiness','±'+sd+' ms',sd<20?'good':(sd<30?'ok':'bad'));
  if(S.mode==='click'){ var m=Math.round(S.mean*1000); coachTile(tiles,m<0?'ahead of the click':'behind the click',Math.abs(m)+' ms'+(S.calibrated?'':' *'),Math.abs(m)<10?'good':(Math.abs(m)<25?'ok':'bad'));
    var d=Math.round(S.drift*1000); coachTile(tiles,'drift over the take',(d<0?'−':'+')+Math.abs(d)+' ms',Math.abs(d)<15?'good':(Math.abs(d)<40?'ok':'bad')); }
  else coachTile(tiles,'your tempo',Math.round(S.playedBpm)+' bpm',Math.abs(S.playedBpm/S.setBpm-1)<.03?'good':'ok'); }
  coachTile(tiles,'strums measured',String(S.n),S.n>=8?'':'bad');
  if(S.chords) coachTile(tiles,'chords right',Math.round(S.chords.ok*100)+'%',S.chords.ok>=.85?'good':(S.chords.ok>=.6?'ok':'bad'));
  var ul=$('#coFind'); ul.innerHTML=''; S.findings.forEach(function(f){ var li=document.createElement('li'); li.className='sev'+f.sev; var tag=document.createElement('span'); tag.className='co-sev'; tag.textContent=['Going well','Subtle, hard to hear','You can hear it','Fix this first'][f.sev]; li.appendChild(tag); li.appendChild(document.createTextNode(' '+f.text)); ul.appendChild(li); });
  if(heard&&S.mode==='click'&&!S.calibrated){ var li=document.createElement('li'); li.className='sev0'; li.textContent='* Not calibrated: "ahead or behind" includes your device\'s audio delay. Press Calibrate once.'; ul.appendChild(li); }
  $('#coLadNext').textContent=next.msg; $('#coAsk').hidden=!aiConfigured()||t.sent;
  coachTimeline(S,t.plan); res.scrollIntoView({block:'nearest',behavior:'smooth'});
}
/* each strum as a dot: x is time, y is how early or late it was */
function coachTimeline(S,plan){
  var cv=$('#coTl'),w=cv.clientWidth||600,h=180,dpr=window.devicePixelRatio||1; cv.width=w*dpr; cv.height=h*dpr; var g=cv.getContext('2d'); g.scale(dpr,dpr); g.clearRect(0,0,w,h);
  var span=Math.max(.05,Math.min(.15,.3*S.spb/Math.max(1,S.sub))),beats=S.nBeats,padL=34,padT=18,ih=h-padT-14,iw=w-padL-6;
  function X(pos){ return padL+pos/Math.max(1,beats)*iw; } function Y(dev){ return padT+ih/2-Math.max(-1,Math.min(1,dev/span))*ih/2; }
  var css=getComputedStyle(document.body),moon=css.getPropertyValue('--moon')||'#eee',haze=css.getPropertyValue('--haze')||'#aaa';
  g.font='11px sans-serif'; g.fillStyle=haze; g.strokeStyle='rgba(238,234,248,.12)';
  S.badBars.forEach(function(b){ g.fillStyle='rgba(242,112,143,.10)'; g.fillRect(X(b.bar*S.bpb),padT,X((b.bar+1)*S.bpb)-X(b.bar*S.bpb),ih); });
  g.fillStyle=haze;
  for(var bar=0;bar*S.bpb<beats;bar++){ var x=X(bar*S.bpb); g.beginPath(); g.moveTo(x,padT); g.lineTo(x,padT+ih); g.stroke(); var c=plan.chords&&plan.chords.length?ctChordAt(plan,bar*S.bpb):null; if(c&&(c.change||bar===0)&&iw/(beats/S.bpb)>18) g.fillText(c.sym,x+2,12); }
  g.strokeStyle='rgba(238,234,248,.45)'; g.beginPath(); g.moveTo(padL,Y(0)); g.lineTo(padL+iw,Y(0)); g.stroke();
  g.fillStyle=haze; g.fillText('late',2,padT+10); g.fillText('early',2,padT+ih-2); g.fillText('+'+Math.round(span*1000),2,padT+22); g.fillText('−'+Math.round(span*1000),2,padT+ih-14);
  S.list.forEach(function(x){ if(!x.in) return; var px=X(x.pos+(x.stray?x.dev/S.spb:0)),py=Y(x.stray?0:x.dev-(S.mode==='click'?0:0));
    if(x.stray){ g.strokeStyle=haze; g.beginPath(); g.moveTo(px-3,py-3); g.lineTo(px+3,py+3); g.moveTo(px+3,py-3); g.lineTo(px-3,py+3); g.stroke(); return; }
    var a=Math.abs(x.dev)*1000; g.fillStyle=a<15?'#63d8c3':(a<30?'#e6b95f':'#f2708f'); g.globalAlpha=x.rough?.45:1; g.beginPath(); g.arc(px,py,x.pos%1?2.4:3.4,0,7); g.fill(); g.globalAlpha=1; });
  g.fillStyle='#f2708f'; S.missed.forEach(function(k){ g.fillRect(X(k)-1,padT+ih-6,2,6); });
}
function coachTakeRow(t){
  var d=document.createElement('div'); d.className='srow co-take';
  var b=document.createElement('b'); b.textContent='Take '+t.n+' · '+t.bpm+' bpm'; var s=document.createElement('span');
  s.textContent=t.n2<8?'too few strums to measure':'±'+Math.round(t.sdLocal*1000)+' ms'+(t.mode==='click'?', '+(t.mean<0?'':'+')+Math.round(t.mean*1000)+' ms':'')+(t.clean?' · clean':''); d.appendChild(b); d.appendChild(s);
  mkBtn(d,'Show','',function(){ coachShowResult(t,ctLadderNext(t.plan,t.S)); }); $('#coTakes').insertBefore(d,$('#coTakes').firstChild);
}
(function(){
  if(typeof window!=='undefined'&&window.__FRETROAD_TEST) window.__FRETROAD_TEST.CO=CO;
})();
