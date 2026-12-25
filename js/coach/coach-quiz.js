/* Coach, part 7: quizzes written by the coach. Needs coach-extras.js first, and the quiz screen (quiz-ui.js) at run time.
   The coach picks eight questions aimed at its notes on the player (what they struggle with, recent misses). Fretboard questions
   come back as specs (a string and fret, a note to find, a chord tone, an interval, a note in a scale) and the app works out the
   right answer itself, so the model can never mark a wrong answer as right. At most two free questions are the coach's own words,
   for theory the specs cannot ask. The quiz runs on the normal quiz screen at #coachquiz; the last one is kept in save.coach.quiz,
   and missed questions are kept (save.coach.quizMiss) so the next quiz can aim at them. */
var CQ={busy:false};
var CQ_IVS=['a unison','a minor second','a major second','a minor third','a major third','a perfect fourth','a tritone','a perfect fifth','a minor sixth','a major sixth','a minor seventh','a major seventh'];
var CQ_TONES={root:0,third:1,fifth:2,seventh:3};
var CX_QUIZ='Write a quiz of 8 questions for this player, aimed at what your notes and their recent misses say they find hard (and a little of what they are learning now). Reply with one short sentence on what the quiz focuses on, then one block fenced with ```quiz and ``` holding JSON like this:\n'+
'{"title": "B string notes and triads", "focus": "notes on the B string, thirds of minor chords", "questions": [\n'+
' {"type": "note", "string": "B", "fret": 6},\n'+
' {"type": "find", "string": "G", "note": "C#"},\n'+
' {"type": "chordtone", "chord": "Am", "tone": "third"},\n'+
' {"type": "interval", "from": "C", "to": "E"},\n'+
' {"type": "scale", "key": "A", "scale": "Minor pentatonic", "note": "F"},\n'+
' {"type": "mc", "prompt": "Which chord is the V in G major?", "choices": ["D", "C", "Em", "A"], "answer": "D", "why": "D is five notes up from G."}\n]}\n'+
'- "note": which note is at that fret (0 to 12) of that string. "find": click that note on that string. "chordtone": root, third, fifth or seventh of a chord. "interval": the interval going up from one note to the other. "scale": is that note in the scale (yes or no); scales: '+Object.keys(SCALES).join(', ')+'.\n'+
'- Strings are "low E", "A", "D", "G", "B" or "high E". Notes use sharps or flats (C#, Bb).\n'+
'- Use the checked types for at least 6 questions: the app works out their answers. Use "mc" (your own question, 3 or 4 choices, "answer" exactly one of them) at most twice, for theory the other types cannot ask, and only when you are sure of the answer.\n'+
'- You may add "why" to any question: one short sentence the player sees after answering.\n'+
'- No audio questions. No answer buttons, no notes block.';

function cqStr(v){
  if(typeof v==='number'&&v>=1&&v<=6) return v-1;  /* string 1 is the high E */
  var t=String(v||'').toLowerCase().replace(/string/g,'').replace(/\s+/g,' ').trim();
  var m={'high e':0,'e1':0,'high':0,'b':1,'g':2,'d':3,'a':4,'low e':5,'e':5,'e6':5,'low':5}; return m.hasOwnProperty(t)?m[t]:(/^[1-6]$/.test(t)?+t-1:null);
}
function cqPc(v){ var t=String(v||'').replace(/♯/g,'#').replace(/♭/g,'b').trim(); t=t.charAt(0).toUpperCase()+t.slice(1); return /^[A-G][#b]?$/.test(t)?pcFromName(t):null; }
function cqWhy(o){ var w=String(o&&o.why||'').replace(/\s+/g,' ').trim().slice(0,240); return w?' Your coach: '+w:''; }
/* the chord's root, third, fifth or seventh found by its interval, so a sus, 6 or add9 chord never answers with the wrong note;
   null when the chord has no such tone (no third in Csus4 or C5, no seventh in C6) */
function cqTone(c,ti){
  var iv=c.tones.map(function(x){ return (x-c.root+12)%12; }),want=[[0],[3,4],[7,6,8],/dim7/.test(c.q)?[9]:[10,11]][ti];
  for(var i=0;i<want.length;i++){ var k=iv.indexOf(want[i]); if(k>-1) return c.tones[k]; } return null;
}
/* one spec -> a quiz question the quiz screen can run, or null when the spec does not make sense */
function cqBuild(o){
  if(!o||typeof o!=='object') return null; var type=String(o.type||'').toLowerCase(),q=null,s,p,f;
  if(type==='note'){ s=cqStr(o.string); f=Math.round(+o.fret); if(s===null||!(f>=0&&f<=FRETS)) return null; p=pcOf(s,f);
    q={prompt:'Which note is '+(f?'on fret '+f:'the open string')+' of the '+SNAME[s]+' string?',board:[{s:s,f:f,kind:'ghost',label:'?',reveal:{kind:'found',label:NAMES[p]}}],choices:noteChoices(p),
      explain:(f?'Fret '+f+' is '+f+' semitones above the open '+NAMES[pcOf(s,0)]+', which makes it '+NAMES[p]+'.':'The open '+SNAME[s]+' string is '+NAMES[p]+'.')}; }
  else if(type==='find'){ s=cqStr(o.string); p=cqPc(o.note); if(s===null||p===null) return null; var fr=[]; for(f=0;f<=FRETS;f++) if(pcOf(s,f)===p) fr.push(f);
    q={kind:'click',prompt:'Click a '+NAMES[p]+' on the '+SNAME[s]+' string.',click:{s:s,pc:p},after:fr.map(function(x){ return {s:s,f:x,kind:'found',label:NAMES[p]}; }),explain:NAMES[p]+' is at '+fretWords(fr)+' on the '+SNAME[s]+' string.'}; }
  else if(type==='chordtone'){ var c=typeof o.chord==='string'?parseChord(o.chord.replace(/♯/g,'#').replace(/♭/g,'b').replace(/\s*\bminor\b\s*/i,'m').replace(/\s*\bmajor\b\s*(?=\d)/i,'maj').replace(/\s*\bmajor\b\s*/i,'')):null,ti=CQ_TONES[String(o.tone||'').toLowerCase()]; if(!c||!c.exact||ti===undefined) return null;   /* a chord fretRoad only half knows could mark a wrong answer right */
    p=cqTone(c,ti); if(p===null) return null; q={prompt:'What is the '+String(o.tone).toLowerCase()+' of '+c.sym+'?',choices:noteChoices(p),explain:c.sym+' is spelled '+c.tones.map(function(x){ return NAMES[x]; }).join(' ')+', so its '+String(o.tone).toLowerCase()+' is '+NAMES[p]+'.'}; }
  else if(type==='interval'){ var a=cqPc(o.from),b=cqPc(o.to); if(a===null||b===null||a===b) return null; var n=(b-a+12)%12,set=[n];
    shuffle([1,2,3,4,5,6,7,8,9,10,11].filter(function(x){ return x!==n&&Math.abs(x-n)<=3; })).slice(0,3).forEach(function(x){ set.push(x); });
    q={prompt:'Going up from '+NAMES[a]+' to '+NAMES[b]+', what interval is that?',choices:shuffle(set).map(function(x){ return {label:CQ_IVS[x].replace(/^a /,'').replace(/^./,function(ch){ return ch.toUpperCase(); }),ok:x===n}; }),
      explain:NAMES[a]+' up to '+NAMES[b]+' is '+n+' semitone'+(n>1?'s':'')+' ('+n+' frets on one string): '+CQ_IVS[n]+'.'}; }
  else if(type==='scale'){ var k=cqPc(o.key),nm=Object.keys(SCALES).filter(function(x){ return x.toLowerCase()===String(o.scale||'').toLowerCase(); })[0]; p=cqPc(o.note); if(k===null||!nm||p===null) return null;
    var inside=SCALES[nm].indexOf((p-k+12)%12)>-1,notes=SCALES[nm].map(function(x){ return NAMES[(k+x)%12]; }).join(' ');
    q={prompt:'Is '+NAMES[p]+' in '+NAMES[k]+' '+nm.toLowerCase()+'?',choices:[{label:'Yes',ok:inside},{label:'No',ok:!inside}],explain:NAMES[k]+' '+nm.toLowerCase()+' is '+notes+', so '+NAMES[p]+(inside?' is':' is not')+' in it.'}; }
  else if(type==='mc'){ var pr=String(o.prompt||'').replace(/\s+/g,' ').trim().slice(0,200),ch=Array.isArray(o.choices)?o.choices.map(function(x){ return String(x).replace(/\s+/g,' ').trim().slice(0,60); }).filter(Boolean).slice(0,4):[],ans=String(o.answer||'').trim();
    var hits=ch.filter(function(x){ return x===ans; }).length; if(!pr||ch.length<2||hits!==1||ch.filter(function(x,i){ return ch.indexOf(x)!==i; }).length) return null;
    q={prompt:pr+' (your coach\'s own question)',choices:shuffle(ch.map(function(x){ return {label:x,ok:x===ans}; })),explain:'The answer is '+ans+'.',coachOwn:true}; }
  if(!q) return null; q.explain+=cqWhy(o); q.spec=o; q.key='coach'; return q;
}
function cqParse(t){
  var o=cxBlock(t,'quiz');
  var qs=o&&Array.isArray(o.questions)?o.questions:(Array.isArray(o)?o:null); if(!qs) return null; var own=0,specs=[];
  qs.slice(0,12).forEach(function(x){ var q=cqBuild(x); if(!q) return; if(q.coachOwn){ if(own>=2) return; own++; } specs.push(x); });
  if(specs.length<4) return null;
  var txt=function(v,n){ return String(v||'').replace(/\s+/g,' ').trim().slice(0,n); };
  return {title:txt(o.title,60)||'A quiz from your coach',focus:txt(o.focus,160),specs:specs.slice(0,10),made:Date.now()};
}
function cqMiss(){ var M=coachMem(); return Array.isArray(M.quizMiss)?M.quizMiss.filter(function(x){ return typeof x==='string'; }):[]; }
/* ask the coach for a quiz; btn (optional) shows that it is working */
function cqMake(btn){
  if(CQ.busy) return; if(cxNeedAI()) return; CQ.busy=true; var ref=save,here=location.hash,q0=Q.queue,old=btn&&btn.textContent;
  if(btn){ btn.disabled=true; btn.textContent='Your coach is writing your quiz...'; }
  var miss=cqMiss().slice(-12),best=save.best||{},tried=Object.keys(best).filter(function(k){ return typeof PRACTICE!=='undefined'&&PRACTICE.some(function(m){ return m.id===k; }); }).map(function(k){ var m=PRACTICE.filter(function(x){ return x.id===k; })[0]; return m.name+' '+best[k]+' of '+m.rounds; });
  var u='Make me a quiz.'+(miss.length?'\nQuestions I missed lately: '+miss.join(' | '):'')+(tried.length?'\nMy best scores on fretRoad\'s drills: '+tried.slice(0,12).join('; ')+'.':'');
  cxAsk('quiz',u,CX_QUIZ).then(function(t){
    if(ref!==save) return; var z=cqParse(t); if(!z) throw new Error('The quiz came back in a shape fretRoad could not read. Try again.');
    z.intro=cxClean(String(t).replace(/```quiz[\s\S]*?(?:```|$)/gi,'')).replace(/\s+/g,' ').slice(0,240); coachMem().quiz=z; persist();
    if(location.hash!==here||(Q.active&&Q.queue!==q0&&!$('#v-quiz').hidden)){ toast('Your coach\'s quiz is ready. Open it from the This week card on the coach screen.'); return; }   /* do not pull the player out of what they went on to do */
    if(here==='#coachquiz') cqShow(); else location.hash='coachquiz';
  }).catch(function(e){ toast((e&&e.message&&/shape/.test(e.message))?e.message:'Your model did not answer: '+((e&&e.message)||'error')+'.'); })
  .then(function(){ CQ.busy=false; if(btn&&btn.isConnected){ btn.disabled=false; btn.textContent=old; } if(CO.built&&!$('#v-coach').hidden) cqDraw(); });
}
function cqQuiz(){ var z=coachMem().quiz; return z&&typeof z==='object'&&Array.isArray(z.specs)&&z.specs.length?z:null; }
/* run the saved quiz on the quiz screen */
function cqShow(){
  var z=cqQuiz(); if(!z){ location.hash='coach'; return; } var list=z.specs.map(cqBuild).filter(Boolean); if(!list.length){ location.hash='coach'; return; }
  prepQuizView(); $('#qWhere').textContent='Practice · from your coach'; $('#qTitle').textContent=z.title;
  Q.mode='practice'; Q.mod={id:'coachquiz',name:z.title,coach:true,rounds:list.length,pool:[]}; Q.level=null; Q.lv=1; Q.resume=false; Q.active=true; Q.streak=0;
  Q.queue=shuffle(list); Q.i=0; Q.first=0; Q.total=Q.queue.length; Q.marks=[]; Q.t0=Date.now();
  typeInto($('#qBubble'),z.intro||('Your coach wrote these for you'+(z.focus?': '+z.focus:'')+'.'));
  renderQ();
}
/* the result of a coach quiz: keep what was missed for the next one, and offer another */
function cqResult(rv){
  var M=coachMem(),miss=Q.queue.filter(function(q){ return q.missed&&!q.retry; }).map(function(q){ return q.prompt.replace(/ \(your coach's own question\)$/,''); });
  M.quizMiss=cqMiss().concat(miss).slice(-24); var z=cqQuiz(); if(z){ z.last={d:Date.now(),score:Q.first,of:Q.total}; } persist();
  rv.innerHTML='<h3></h3><p></p><div class="acts" id="qra"></div>'; rv.querySelector('h3').textContent=Q.first+' of '+Q.total;
  rv.querySelector('p').textContent=(Q.first===Q.total?'All right on the first try. Your coach can make the next one harder.':(miss.length?'Your coach will aim the next quiz at the '+(miss.length===1?'one':miss.length)+' you missed.':''));
  var ra=$('#qra');
  var mk=mkBtn(ra,'Make another quiz','primary',function(){ cqMake(mk); });
  mkBtn(ra,'Take this one again','',function(){ cqShow(); });
  mkBtn(ra,'Open the coach','',function(){ location.hash='coach'; });
}
/* the coach screen's quiz row (in the "This week" card) */
function cqDraw(){
  var host=$('#cqRow'); if(!host) return; host.innerHTML='<span class="lab">Quiz from your coach</span>'; var z=cqQuiz();
  var p=document.createElement('p'); p.className='jsub'; p.textContent=z?'Last quiz: '+z.title+(z.last?' ('+z.last.score+' of '+z.last.of+')':'')+'.':'Fresh fretboard questions, aimed at what your coach knows you find hard.'; host.appendChild(p);
  var r=document.createElement('div'); r.className='row'; host.appendChild(r);
  var mk=mkBtn(r,'Make me a quiz',z?'':'primary',function(){ cqMake(mk); }); if(CQ.busy){ mk.disabled=true; mk.textContent='Your coach is writing your quiz...'; }
  if(z) mkBtn(r,'Take my last quiz again','quiet',function(){ location.hash='coachquiz'; });
}
