/* Coach, part 6: the coach outside its own screen. Needs coach-extras.js first.
   Ask the coach anywhere: a small "Ask the coach" box on the Sandbox, Songs, a song's play-along and Daily. It sends a plain-text
     description of what is on screen with the question, shows the answer in place, and can carry the question and answer into
     the coach chat without asking the model again.
   Sandbox prompts: "show me the Am pentatonic box 2" sets the Sandbox up. Common requests are read on this device, with no model
     and no tokens; anything else goes to the model, which answers with a small ```sandbox setup block.
   As everywhere in the coach, only text goes to the model. */
var CH={tok:{},carry:null,spTok:0};
var CH_HERE='Answer the player\'s question about what they are looking at in fretRoad right now (described under "On screen"). Plain words, two to five short sentences or a short list, as you would to a student sitting next to you. Be concrete about strings, frets and notes, and give one thing to try. You may add one [[open:...]] link. No answer buttons, no notes block.';
var CH_SAND='Set up fretRoad\'s Sandbox for the player\'s request. Reply with one short sentence on what you set up (and one tip for using it), then one block fenced with ```sandbox and ``` holding JSON with only these keys: {"mode": "scale" | "chord" | "keys" | "find", "key": "A", "scale": one of '+JSON.stringify(Object.keys(SCALES))+', "position": 0 for the whole neck or 1 to 7 for a box or position, "chord": "Am7" (chord mode only), "labels": "notes" | "intervals"}. Keys mode shows the chords in a key (use "Major" or "Natural minor" for the scale). If the request is not something the Sandbox can show, say so in one sentence and send no block.';

/* ---------- what is on screen, as text, plus three questions worth asking about it ---------- */
function chNote(pc){ return SHARP_NAMES[(pc+120)%12]; }
function chSand(){
  var mode=$('#sMode').value,key=+$('#sKey').value,scale=$('#sScale').value,lab=$('#sShow').value==='ints'?'intervals':'note names',L=[],Qs=[];
  if(mode==='scale'){
    var pos=+($('#sPos').value||0),sc=SCALES[scale]||[],box=pos&&typeof scaleBox==='function'?scaleBox(key,scale,pos):null;
    L.push('The Sandbox shows the '+chNote(key)+' '+scale.toLowerCase()+' scale ('+sc.map(function(i){ return chNote(key+i); }).join(' ')+') '+(box?'as '+scaleBoxName(scale).toLowerCase()+' '+pos+', frets '+box.lo+' to '+box.hi:'across the whole neck')+', labelled with '+lab+'.');
    Qs.push('How do I use '+chNote(key)+' '+scale.toLowerCase()+' in a solo?');
    Qs.push('Which chords sound good under this scale?');
    Qs.push(box?'How does '+scaleBoxName(scale).toLowerCase()+' '+pos+' connect to the next one?':'Which part of the neck should I learn first?');
  } else if(mode==='chord'){
    var sym=typeof sandboxChordSym==='function'?sandboxChordSym():'',sh=typeof currentShape==='function'?currentShape():null,ez=typeof easyCurrent==='function'?easyCurrent():null;
    L.push('The Sandbox shows the '+sym+' chord'+(sh?', shape "'+sh.name+'" (frets low to high: '+sh.frets.map(function(f){ return f<0?'x':f; }).join('')+')':'')+(ez?', as the easier version "'+(ez.name||'easier')+'"':'')+'.');
    Qs.push('How do I play this '+sym+' cleanly, with every string ringing?');
    Qs.push('Which chords usually come before and after '+sym+'?');
    Qs.push(sh&&sh.frets.some(function(f){ return f<0; })?'Why are some strings muted in this shape?':'What songs use this chord?');
  } else if(mode==='keys'&&typeof kcData==='function'){
    var d=kcData(),c=kcCurrent();
    L.push('The Sandbox shows the chords in '+chNote(key)+' '+scale.toLowerCase()+': '+d.chords.map(function(x){ return x.roman+' '+x.name; }).join(', ')+'. The selected chord is '+c.roman+' '+c.name+' ('+c.word+'), shown '+($('#sKView').value==='shape'?'as one chord shape':'across the neck')+'.');
    Qs.push('Why is '+(c.sym||c.name)+' in this key?');
    Qs.push('What is a common chord progression in this key?');
    Qs.push('How do I use the '+c.roman+' chord in a song?');
  } else {
    var out=$('#sFindOut');
    L.push('The Sandbox chord finder: the player picks notes on the neck and it names the chord. It currently says: '+(out?cxPlain(out.innerText||out.textContent).slice(0,300):'nothing yet'));
    Qs.push('What other chord could these notes be?');
    Qs.push('How do I finger this shape comfortably?');
    Qs.push('How does the chord finder name a chord?');
  }
  if($('#sLefty')&&$('#sLefty').checked) L.push('The player uses left-handed diagrams.');
  return {where:'the Sandbox',text:L.join(' '),qs:Qs};
}
function chSongs(){
  var list=typeof songsList==='function'?songsList():[],L=[],Qs=[];
  if(!list.length) L.push('The Songs screen: the player has no songs saved yet. There are jam tracks for common progressions in any key.');
  else L.push('The Songs screen, with the player\'s songs: '+list.slice(0,12).map(function(s){ var ch=parseChart(s.text,s.title),u=uniqueChords(ch.seq); return '"'+s.title+'" ('+(ch.keyGuess?'key of '+ch.keyGuess+', ':'')+'chords '+u.slice(0,8).join(' ')+')'; }).join('; ')+'.');
  if(list.length){ Qs.push('Which of my songs should I learn first?'); Qs.push('How do I practise the chord changes in "'+list[0].title+'"?'); }
  else { Qs.push('What is a good first song for me?'); Qs.push('How do I add a song from a chord chart?'); }
  Qs.push('How do I get the most out of playing along?');
  return {where:'Songs',text:L.join(' '),qs:Qs};
}
function chJam(){
  var u=typeof uniqueChords==='function'?uniqueChords(J.seq||[]):[],L=[],Qs=[];
  L.push('The play-along screen for "'+J.title+'": chords '+u.slice(0,10).join(' ')+(J.capo?', capo '+J.capo:'')+', '+J.bpm+' bpm, '+J.bpc+' beats per chord'+(J.drill?', drilling the change '+J.drill.pair.join(' to '):'')+(J.loop&&!J.drill?', looping '+J.loop.name:'')+'.');
  Qs.push('Which change in this song is the hardest, and how do I practise it?');
  Qs.push('What strumming pattern fits this song?');
  Qs.push(u.length>1?'Is there an easier way to play '+(u.filter(function(c){ return /^(F|B|C#|G#|D#|A#|Bb|Eb|Ab|Db|Gb|F#)/.test(c); })[0]||u[0])+'?':'How do I keep time with the band?');
  return {where:'a song\'s play-along',text:L.join(' '),qs:Qs};
}
function chWarm(){
  var L=[],Qs=[],t=typeof drToday==='function'?drToday():null,ex=typeof W!=='undefined'&&W.ex?W.ex:null;
  if(t) L.push('The Daily screen. Today\'s routine from the coach plan is "'+t.day.focus+'": '+drSteps(t.day).map(function(s){ return (s.mins?s.mins+' min ':'')+drPlain(s.text); }).join('; ')+'.');
  if(ex) L.push('Today\'s warm-up exercise is "'+ex.name+'": '+cxPlain(ex.text).slice(0,300));
  if(!L.length) L.push('The Daily screen.');
  Qs.push(ex?'How do I get the most from "'+ex.name+'"?':'What should I practise today?');
  Qs.push('What if today\'s exercise feels too hard?');
  Qs.push(t?'Why is "'+t.day.focus+'" in my plan today?':'How long should I practise each day?');
  return {where:'Daily practice',text:L.join(' '),qs:Qs};
}
var CH_VIEWS={sand:chSand,songs:chSongs,jam:chJam,warm:chWarm};

/* ---------- the box ---------- */
function chMount(view,host,before){
  if(!host) return null; var old=host.querySelector(':scope > .ch-box'); if(old) return old;
  var box=document.createElement('div'); box.className='ch-box'; box.dataset.view=view;
  var b=document.createElement('button'); b.type='button'; b.className='btn ch-open'; b.setAttribute('aria-expanded','false'); b.textContent='Ask the coach'; box.appendChild(b);
  var panel=document.createElement('div'); panel.className='gcard ch-panel'; panel.hidden=true; box.appendChild(panel);
  b.addEventListener('click',function(){ var open=panel.hidden; panel.hidden=!open; b.setAttribute('aria-expanded',open?'true':'false');
    /* keep a shown answer when nothing on screen changed; otherwise start fresh with new suggestions */
    if(open){ var sig=CH_VIEWS[view]().text+'|'+aiConfigured(); if(panel.dataset.sig!==sig||!panel.querySelector('.ch-ans:not([hidden])')){ panel.dataset.sig=sig; chPanel(view,panel); } } });
  if(before&&before.parentNode===host) host.insertBefore(box,before); else host.appendChild(box);
  return box;
}
function chPanel(view,panel){
  panel.innerHTML=''; var ctx=CH_VIEWS[view]();
  var lab=document.createElement('span'); lab.className='lab'; lab.textContent='Ask your coach about '+ctx.where; panel.appendChild(lab);
  if(!aiConfigured()){ var p=document.createElement('p'); p.className='jsub'; p.textContent='The coach needs your own model. Plug one in under AI settings and ask about anything on this screen.'; panel.appendChild(p);
    var r0=document.createElement('div'); r0.className='row'; panel.appendChild(r0); mkBtn(r0,'AI settings','',function(){ aiOpenDialog(); }); return; }
  var chips=document.createElement('div'); chips.className='chips ch-sugg'; panel.appendChild(chips);
  ctx.qs.forEach(function(q){ mkBtn(chips,q,'quiet',function(){ inp.value=q; chAsk(view,panel,q); }); });
  var row=document.createElement('div'); row.className='co-in ch-in'; panel.appendChild(row);
  var inp=document.createElement('input'); inp.type='text'; inp.maxLength=300; inp.placeholder='Or type your own question...'; inp.setAttribute('aria-label','Question for the coach'); row.appendChild(inp);
  var go=mkBtn(row,'Ask','primary',function(){ var q=inp.value.replace(/\s+/g,' ').trim(); if(q) chAsk(view,panel,q); });
  inp.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); go.click(); } });
  var out=document.createElement('div'); out.className='cx-ans ch-ans'; out.hidden=true; out.setAttribute('aria-live','polite'); panel.appendChild(out);
}
function chAsk(view,panel,q){
  var out=panel.querySelector('.ch-ans'); if(!out||cxNeedAI()) return; var ctx=CH_VIEWS[view](),tok=CH.tok[view]=(CH.tok[view]||0)+1,ref=save;
  var live=function(){ return CH.tok[view]===tok&&panel.isConnected&&!panel.hidden&&ref===save; };
  var user='On screen ('+ctx.where+'): '+ctx.text+'\n\nMy question: '+q,btns=panel.querySelectorAll('.ch-sugg .btn, .ch-in .btn');
  function busy(on){ [].forEach.call(btns,function(b){ b.disabled=on; }); }
  busy(true); out.hidden=false; out.innerHTML=''; var l=document.createElement('span'); l.className='lab'; l.textContent='Your coach'; out.appendChild(l);
  var body=document.createElement('div'); body.className='cx-body jsub'; body.textContent='Your coach is thinking...'; out.appendChild(body);
  return cxAsk('here',user,CH_HERE).then(function(t){
    if(!live()) return; var clean=cxClean(t); body.className='cx-body'; body.innerHTML=''; coachRender(body,clean,false);
    var row=document.createElement('div'); row.className='row'; out.appendChild(row);
    mkBtn(row,'Continue in the coach chat','',function(){ chCarry(q+'\n\n(Asked on '+ctx.where+'. '+ctx.text+')',t); });
  }).catch(function(e){ if(!live()) return; body.textContent='Your model did not answer: '+((e&&e.message)||'error')+'. Try again in a moment.'; })
  .then(function(){ if(CH.tok[view]===tok) busy(false); });
}
/* carry a question and its answer into the coach chat, as if asked there, without asking the model again */
function chCarry(q,a){
  CH.carry={q:q,a:a,ref:save}; location.hash='coach';
  var n=0; (function wait(){ var v=$('#v-coach'); if(CO.built&&v&&!v.hidden&&CO.loaded&&!CO.busy){ chCarryIn(); return; } if(++n<600) setTimeout(wait,50); })();
}
function chCarryIn(){
  var c=CH.carry; CH.carry=null; if(!c||c.ref!==save||CO.busy) return;
  CO.msgs.push({role:'user',content:c.q}); coachBubble('user',c.q);
  CO.msgs.push({role:'assistant',content:c.a}); coachBubble('assistant',c.a,false,{}); coachChoicesOnlyLast(); coachSaveSession();
  var m=$('#coMsgs'); if(m) m.scrollTop=m.scrollHeight; var i=$('#coIn'); if(i) i.focus();
}

/* ---------- Sandbox prompts ---------- */
/* "Am pentatonic box 2" -> {mode,key,scale,position,chord,labels}; null when nothing in it names a sandbox setup */
function spNorm(t){ return ' '+String(t||'').toLowerCase().replace(/♯/g,'#').replace(/♭/g,'b').replace(/['’]/g,'').replace(/\be\.g\./g,' ').replace(/[,.!?;:"]/g,' ').replace(/\b([a-g])\s+sharp\b/g,'$1#').replace(/\b([a-g])\s+flat\b/g,'$1b').replace(/\s+/g,' ')+' '; }
/* chord names spelled out, as the parser and the chord list write them: "c 7" -> c7, "d minor 7 flat 5" -> dm7b5, "g sus" -> gsus4 */
function spJoin(t){
  var num={sixth:6,seventh:7,ninth:9,eleventh:11,thirteenth:13};
  return t.replace(/\s([a-g][#b]?)(m|maj|min)?(?: (major|maj|minor|min|dominant|dom))?(?: (major|maj))? ?(sus ?[24]?|add ?9|add ?11|(?:6|7|9|11|13)(?:th)?|sixth|seventh|ninth|eleventh|thirteenth)( sus ?4?| flat 5| b5)?(?= (?!box|position|pattern|fret|string|time|note|beat|bar|day|minute|chords)|\s$)/g,function(all,r,q0,q1,maj2,ext,tail){
    var minor=/^mi?n?$/.test(q0||'')||/^min/.test(q1||''),major=/^maj/.test(q0||'')||/^maj/.test(q1||''); ext=ext.replace(/ |th$/g,''); ext=num[ext]||num[ext+'th']||ext; if(ext==='sus') ext='sus4'; tail=(tail||'').replace(/ /g,'').replace('flat','b').replace(/^sus$/,'sus4');
    return ' '+r+(minor?'m':'')+((major||maj2)&&/^(7|9|11|13)$/.test(ext)?'maj':'')+ext+tail;
  });
}
var SP_WORDNUM={first:1,second:2,third:3,fourth:4,fifth:5,sixth:6,seventh:7,one:1,two:2,three:3,four:4,five:5,six:6,seven:7};
function spParse(text){
  var t=spJoin(spNorm(text)),o={},m;
  /* a note name: "a", "c#", "bb", "f#m", "am7" (a lone "a" only when it reads like a key: next to a scale or chord word) */
  var tok=/\s([a-g])(#|b)?(maj7|maj9|m7b5|m7|m9|m6|maj|min|m|dim7|dim|aug|sus2|sus4|add9|7sus4|13|11|9|7|6|5)?(?=\s)/g,cands=[];
  while((m=tok.exec(t))){ cands.push({i:m.index,root:m[1],acc:m[2]||'',q:m[3]||''}); }
  cands=cands.filter(function(c){ if(c.root!=='a'||c.acc||(c.q&&(c.q!=='m'||!(/\bi$/.test(t.slice(0,c.i))||/^i\b/.test(t.slice(c.i+4)))))) return true;   /* "I am" is not A minor */ var after=t.slice(c.i+3+c.q.length,c.i+40); var named=/^(minor|major|min|maj|natural|dorian|mixo|aeolian|ionian)/.test(after),other=!c.q&&cands.some(function(x){ return x!==c&&(x.root!=='a'||x.acc||x.q); });
    /* "A pentatonic box 2 over a D chord", "the key of A with E and D": at the start or after in/of it is the key, not the article */
    if(!c.q&&/^(pent|blues|scale|power|sus|add|dim|aug|seventh)/.test(after)&&/^\s*$|\b(in|of|over|key)$/.test(t.slice(0,c.i))) named=true;
    if(!c.q&&/\bkey of$/.test(t.slice(0,c.i))) named=true;
    if(!c.q&&/\bchords (in|of)$/.test(t.slice(0,c.i))&&!/^[b-g](#|b)?(m|\s)/.test(after)) named=true;
    if(other&&!named) return false;   /* "show me a G chord": that a is the article */
    return /^(minor|major|min|maj|pent|blues|dorian|mixo|natural|aeolian|ionian|scale|chord|shape|power|seventh|sus|add|dim|aug|key|box|pos)/.test(after)||/(in|of|on|key|play|show|me)\s$/.test(t.slice(0,c.i+1)); });
  /* the whole request is one chord: "Am", "E minor", "Bb major" */
  var solo=/^\s([a-g])(#|b)?(maj7|maj9|m7b5|m7|m9|m6|maj|min|m|dim7|dim|aug|sus2|sus4|add9|7sus4|13|11|9|7|6|5)?( (minor|major))?\s$/.exec(t);
  if(solo&&!cands.length) cands=[{i:0,root:solo[1],acc:solo[2]||'',q:solo[3]||(solo[5]==='minor'?'m':'')}];
  /* these are not on the Sandbox: better to say so than to show the plain major or minor instead */
  if(/harmonic|melodic|phrygian|lydian(?!\w)|locrian|whole ?tone|chromatic|diminished scale|bebop/.test(t.replace(/mixolydian/g,'mixo'))) return null;
  var k=cands[0];
  /* "major scale in G", "minor pentatonic in E": the key is the note after "in", not the article in front */
  if(k&&cands.length>1&&(/scale|pent|blues|dorian|mixo|chords /.test(t)||(k.root==='a'&&!k.acc&&!k.q))) cands.some(function(c){ if(/\s(in|of)$/.test(t.slice(0,c.i))&&!/^\s*(shape|form|string)/.test(t.slice(c.i+2+c.acc.length+c.q.length))){ k=c; return true; } return false; });
  if(k){ var pc=pcFromName(k.root.toUpperCase()+k.acc); if(pc!==null) o.key=pc; }
  var minorTok=k&&/^(m|min|m7|m7b5)$/.test(k.q),minorWord=/\bminor\b|\bmin\b/.test(t),majorWord=/\bmajor\b|\bmaj\b/.test(t);
  /* scale */
  if(/pent/.test(t)) o.scale=(/\bmajor pent|\bpent\w* major/.test(t)||(!minorTok&&!minorWord&&majorWord))?'Major pentatonic':((minorTok||minorWord)?'Minor pentatonic':(majorWord?'Major pentatonic':'Minor pentatonic'));
  else if(/blues/.test(t)) o.scale='Blues';
  else if(/dorian/.test(t)) o.scale='Dorian';
  else if(/mixolydian|mixo\b/.test(t)) o.scale='Mixolydian';
  else if(/aeolian|natural minor|minor scale/.test(t)||(/scale/.test(t)&&(minorTok||minorWord))) o.scale='Natural minor';
  else if(/ionian|major scale/.test(t)||(/scale/.test(t)&&majorWord)) o.scale='Major';
  /* position */
  if((m=/\b(?:box|position|pos|pattern)\s*#?\s*(\d)\b/.exec(t))||(m=/\b(first|second|third|fourth|fifth|sixth|seventh)\s+(?:box|position|pattern)\b/.exec(t))||(m=/\b([1-7])(?:st|nd|rd|th)\s+(?:box|pattern)\b/.exec(t))||(m=/\b(?:box|position|pattern)\s+(one|two|three|four|five|six|seven)\b/.exec(t))) o.position=SP_WORDNUM[m[1]]||+m[1];
  else if(/whole neck|entire neck|all over|everywhere|full neck/.test(t)) o.position=0;
  /* labels */
  if(/interval|degree/.test(t)) o.labels='intervals'; else if(/note name|names of the notes/.test(t)) o.labels='notes';
  /* mode */
  if(/chord finder|find (a|the|my)? ?chord|name (a|the|my|this)? ?chord|what chord/.test(t)) o.mode='find';
  else if(/chords (in|of|for) |diatonic|key chords|chords that (fit|belong)|chords in the key/.test(t)||/\bkey of\b.*\bchords\b/.test(t)) o.mode='keys';
  else if(o.scale||o.position!==undefined) o.mode='scale';
  else if(k&&(/chord|shape|grip|voicing|how (do i|to) play|\bplay\b/.test(t)||k.q||solo)) o.mode='chord';
  if(!o.mode) return null;
  if(o.mode==='keys'){ if(!o.scale||!/^(Major|Natural minor)$/.test(o.scale)) o.scale=(minorTok||minorWord)?'Natural minor':'Major'; delete o.position; }
  if(o.mode==='chord'){
    if(o.key===undefined) return null; var q=k.q;
    if(!q){ if(/half[ -]?dim/.test(t)) q='m7b5'; else if(/dim/.test(t)) q=/7|seventh/.test(t)?'dim7':'dim'; else if(/\baug/.test(t)) q='aug'; else if(/\bminor seventh|\bm7\b|minor 7/.test(t)) q='m7'; else if(/\bmajor seventh|maj7|major 7/.test(t)) q='maj7'; else if(/seventh|\b7th\b|dominant/.test(t)) q='7'; else if(/sus ?4/.test(t)) q='sus4'; else if(/sus ?2/.test(t)) q='sus2'; else if(/add ?9/.test(t)) q='add9'; else if(/power/.test(t)) q='5'; else if(minorWord) q='m'; }
    if(q==='min') q='m'; else if(q==='maj') q='';
    o.chord=SHARP_NAMES[o.key]+q;
  }
  if(o.mode==='scale'&&!o.scale) o.scale=$('#sScale').value;
  return o;
}
/* apply a setup (from spParse or the model's ```sandbox block); returns a short line saying what is showing, or '' if nothing applied */
function spApply(o){
  if(!o||typeof o!=='object') return ''; var modes={scale:1,chord:1,keys:1,find:1},mode=modes[o.mode]?o.mode:null; if(!mode) return '';
  var key=typeof o.key==='number'?o.key:(typeof o.key==='string'?pcFromName(o.key.replace(/♯/g,'#').replace(/♭/g,'b').trim().replace(/^([a-g])/,function(x){ return x.toUpperCase(); })):null);
  if(mode==='chord'){ var c=typeof o.chord==='string'?parseChord(o.chord.replace(/♯/g,'#').replace(/♭/g,'b')):null; if(!c||!c.exact||!$('#sChordQ').querySelector('option[value="'+c.q+'"]')) return ''; key=c.root; o.q=c.q; }
  if(key!==null&&key!==undefined&&key>=0&&key<12) $('#sKey').value=String(key);
  $('#sMode').value=mode;
  if(o.scale&&SCALES[o.scale]) $('#sScale').value=o.scale;
  if(mode==='chord'){ var qs=$('#sChordQ'),q=o.q!==undefined?o.q:''; if(!qs.querySelector('option[value="'+q+'"]')) return ''; qs.value=q; }
  if(o.labels==='intervals'||o.labels==='notes') $('#sShow').value=o.labels==='intervals'?'ints':'notes';
  fillPositions(); var sp=$('#sPos'); if(mode==='scale') sp.value=String(o.position>0&&sp.querySelector('option[value="'+o.position+'"]')?o.position:(o.position===0?0:+sp.value||0));
  if(mode==='keys'&&typeof kcIndex!=='undefined') kcIndex=0;
  if($('#sShape')) $('#sShape').value='0'; if($('#sEasy')) $('#sEasy').value='';
  fillShapes(); easyFill(); drawScale();
  var key2=SHARP_NAMES[+$('#sKey').value];
  if(mode==='scale'){ var pos=+sp.value; return 'Showing '+key2+' '+$('#sScale').value.toLowerCase()+(pos?', '+scaleBoxName($('#sScale').value).toLowerCase()+' '+pos:', whole neck')+($('#sShow').value==='ints'?', with intervals':'')+'.'; }
  if(mode==='chord') return 'Showing the '+sandboxChordSym()+' chord. Pick another shape or an easier version above.';
  if(mode==='keys') return 'Showing the chords in '+key2+' '+$('#sScale').value.toLowerCase()+'.';
  return 'Chord finder is on: tap notes on the neck and it names the chord.';
}
function spParseBlock(t){ var o=cxBlock(t,'sandbox'); return o&&typeof o==='object'?o:null; }
function spSay(msg,bad){ var out=$('#spOut'); if(!out) return; out.hidden=!msg; out.className='sp-out'+(bad?' bad':''); out.innerHTML=''; if(msg) coachRender(out,msg,false); }
function spGo(){
  var inp=$('#spIn'),text=inp.value.replace(/\s+/g,' ').trim(); if(!text) return; var tok=++CH.spTok;
  $('#spGo').disabled=false;   /* an older request still being read no longer holds the button */
  var o=spParse(text),said=o?spApply(o):'';
  if(said){ spSay(said); return; }
  if(!aiConfigured()){ spSay('I could not read that one on this device. Try "A minor pentatonic box 2", "G major chord", "chords in D" or "E blues with intervals". With your own model plugged in under AI settings, the coach can read anything.',true); return; }
  var b=$('#spGo'); b.disabled=true; spSay('Your coach is setting it up...');
  cxAsk('sandbox','Current Sandbox: '+chSand().text+'\n\nSet the Sandbox up for: '+text,CH_SAND).then(function(t){
    if(tok!==CH.spTok) return; var blk=spParseBlock(t),done=blk?spApply(blk):'',line=cxClean(String(t).replace(/```sandbox[\s\S]*?(?:```|$)/gi,''));
    spSay(done?(line||done):(line||'Your coach could not set that up. Try naming a key and a scale or chord.'),!done);
  }).catch(function(e){ if(tok===CH.spTok) spSay('Your model did not answer: '+((e&&e.message)||'error')+'. Try again in a moment.',true); })
  .then(function(){ if(tok===CH.spTok) b.disabled=false; });
}

/* ---------- mounting ---------- */
(function(){
  var sand=$('#v-sand'),ctl=sand&&sand.querySelector('.ctl');
  if(sand&&ctl){
    var row=document.createElement('div'); row.className='sp-row';
    row.innerHTML='<label class="sp-lab" for="spIn">Tell the sandbox what to show</label><div class="co-in sp-in"><input type="text" id="spIn" maxlength="160" placeholder="For example: Am pentatonic box 2, a G7 chord, chords in D" spellcheck="false"><button class="btn primary" id="spGo" type="button">Show me</button></div><div class="sp-out" id="spOut" hidden aria-live="polite"></div>';
    sand.insertBefore(row,ctl); $('#spGo').addEventListener('click',spGo); $('#spIn').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); spGo(); } });
    chMount('sand',row.parentNode,ctl);
  }
  var songs=$('#v-songs'),list=songs&&$('#songList'); if(songs&&list) chMount('songs',songs,list);
})();
/* the play-along and Daily screens draw themselves, so they mount the box when they render (jam-ui.js, warmup.js) */
function chMountJam(){ var r=$('#jamRoot'),h=r&&r.querySelector('.jam-head'); if(h) chMount('jam',r,h.nextSibling); }
