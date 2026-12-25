/* Adaptive story: the road bends around the player's weak spots. Everything here runs on this device and spends no tokens.
   - Every first-try answer in a stop quiz, a practice drill or a detour is logged by question topic (its quiz key) in save.adapt.k.
   - A topic is weak when it was missed at least twice and on 40% or more of its recent answers.
   - The map shows a detour sign beside the next stop and a card in the mentor's voice. The detour is a short review drawn from the
     weak topics; 5 of 6 right straightens the road again.
   - Stop quizzes slip in one carry-over question from the weakest earlier topic. It never counts toward passing the stop.
   - Practice drills that train a weak topic are tagged "Suggested for you"; a player acing recent stops is pointed at the next tier.
   save.adapt = {k:{key:{a,m,r:[last 8 results 1/0],lv,t}}, stop:{id:{f,n,t}}, det:{n,last}} */
var AD_DET_N=6, AD_MIN_MISS=2, AD_WEAK=.4;
function adData(){ var A=save.adapt; if(!A||typeof A!=='object') A=save.adapt={};
  if(!A.k||typeof A.k!=='object') A.k={}; if(!A.stop||typeof A.stop!=='object') A.stop={}; if(!A.det||typeof A.det!=='object') A.det={n:0};
  return A; }
function adKnown(key){ return typeof QB!=='undefined'&&typeof QB[key]==='function'; }
/* log one first-try answer; lv is the level (stop) the question was built for */
function adNote(key,lv,ok){
  if(!key||!adKnown(key)) return; var A=adData(),e=A.k[key];
  if(!e||typeof e!=='object'||!Array.isArray(e.r)) e=A.k[key]={a:0,m:0,r:[]};
  e.a++; if(!ok) e.m++; e.r.push(ok?1:0); while(e.r.length>8) e.r.shift(); if(lv) e.lv=adHome(key,lv)||e.lv||lv; e.t=Date.now(); persist();
}
/* the stop a topic belongs to: practice drills build every question for level 1, which must not move a topic off its own stop */
function adHome(key,lv){
  var home=LEVELS.filter(function(l){ return l.quiz.indexOf(key)>=0; }).map(function(l){ return l.id; }); if(!home.length||home.indexOf(lv)>=0) return lv;
  var e=adData().k[key]; if(e&&home.indexOf(e.lv)>=0) return e.lv; return home.filter(function(id){ return isDone(id)||isPassed(id); })[0]||home[0];
}
function adStopScore(id,first,total){ var A=adData(); A.stop[id]={f:first,n:total,t:Date.now()}; persist(); }
/* miss rate over recent answers, newer ones weighted more */
function adRate(e){ var w=0,s=0; e.r.forEach(function(v,i){ var k=1+i/4; w+=k; if(!v) s+=k; }); return w?s/w:0; }
function adWeak(){
  var A=adData(); return Object.keys(A.k).filter(function(key){ var e=A.k[key]; if(!e||!Array.isArray(e.r)||!adKnown(key)) return false;
      var misses=e.r.filter(function(v){ return !v; }).length; return misses>=AD_MIN_MISS&&adRate(e)>=AD_WEAK&&adLvOk(e.lv); })
    .map(function(key){ return {key:key,e:A.k[key],rate:adRate(A.k[key])}; }).sort(function(x,y){ return y.rate-x.rate||y.e.t-x.e.t; });
}
/* a detour or carry-over question is only built for a stop the player has opened, so the builder never asks ahead of the lessons */
function adLvOk(lv){ return typeof lv==='number'&&LEVELS.some(function(l){ return l.id===lv; })&&(isDone(lv)||isPassed(lv)); }
/* plain words for a quiz topic, for the story lines and the coach */
var AD_TOPICS=[[/^rhythmEar$|^timeSig$/,'time signatures'],[/^bEarDir$/,'higher and lower notes'],[/ear|Ear/,'hearing the sound'],[/^melodyNeck$|^transcribe$/,'finding a melody on the neck'],
  [/^bFretPlace$/,'frets and fingers'],[/^bBox(Mark|Dot|Tab)$|^ngTab/,'reading chord boxes and tab'],[/^b(Nat|Open)Click$/,'note names on the neck'],[/^bNoSharp$/,'the musical alphabet'],
  [/^capo$/,'the capo'],[/^keysig$/,'key signatures'],[/^tempoQ$|^polyrhythm$/,'rhythm and note values'],[/^strum$/,'strumming patterns'],[/^caged$/,'the CAGED system'],[/^inversion$|^triadSet$/,'triads and inversions'],
  [/^fam/,'the chords of a key'],[/^(form|name)(Qual|Ext)$/,'chord formulas'],[/^(sc|ex)(Form|Miss)/,'scale formulas'],[/^chordScale$/,'matching scales to chords'],[/^mode/,'the modes'],
  [/^open(Basic|Color)$/,'naming chord shapes'],[/^strings$|^ng(Part|Word|Order)$/,'the strings'],[/^pBlue$/,'the blues scale'],[/^bEmNotes$|^bAmSkip$|^bChangeTip$/,'your first chords'],
  [/fifth/i,'fifths'],[/third/i,'thirds'],[/octave/i,'octaves'],[/semis/i,'counting semitones'],
  [/^barre|bFret|bRootString|bSame/,'barre shapes'],[/bQual|Quality|Minor(Name)?$/,'major or minor'],[/^m(Name|Parent|Diff|Spell|Deg)/,'the modes'],
  [/Spell|spell|Tones/,'spelling chords and scales'],[/Deg|deg|Formula/,'scale degrees'],[/Box|box|Click|click/,'finding notes in the box'],
  [/sharedFret/i,'matching notes across strings'],
  [/shape/i,'naming chord shapes'],[/noteAt|findNote|NoteLow|Nat/,'note names on the neck'],[/Str|Thick/,'the strings'],[/Tune|tune/,'tuning'],
  [/Finger|Fret/,'frets and fingers'],[/Letter|Sharp|Flat|Between/,'the musical alphabet'],[/Rel/,'relative keys']];
function adTopic(key){ for(var i=0;i<AD_TOPICS.length;i++) if(AD_TOPICS[i][0].test(key)) return AD_TOPICS[i][1]; return null; }
function adWhere(w){ var lv=w.e.lv; return lv?placeName(lv):''; }
function adLabel(w){ var t=adTopic(w.key),L=LEVELS.filter(function(l){ return l.id===w.e.lv; })[0]; return t||(L?L.title.toLowerCase():'one kind of question'); }
function adBuild(key,lv){ try{ var q=QB[key](lv); if(!q||!q.prompt) return null; q.key=key; q.lv=lv; return q; }catch(e){ return null; } }

/* ---------- carry-over question in a stop quiz ---------- */
function adCarry(stopId){
  var w=adWeak().filter(function(x){ return x.e.lv!==stopId&&LEVELS.filter(function(l){ return l.id===stopId; })[0].quiz.indexOf(x.key)<0; })[0];
  if(!w) return null; var q=adBuild(w.key,w.e.lv); if(!q) return null; q.carry=true; q.from=adWhere(w); return q;
}

/* ---------- detour quiz (#detour) ---------- */
function adDetourList(weak){
  if(!weak.length) return [];
  var out=[],seen={},i=0,guard=0,add=function(key,lv){ var q=adBuild(key,lv); if(!q) return; var id=JSON.stringify([q.prompt,q.audio,q.board,q.click,q.seq]); if(!seen[id]){ seen[id]=1; out.push(q); } };
  while(out.length<AD_DET_N&&guard++<40){ var w=weak[i++%weak.length]; add(w.key,w.e.lv); }
  /* some topics only have one question to ask: fill up with others from the same stop instead of asking it six times */
  if(out.length<AD_DET_N){ var L=LEVELS.filter(function(l){ return l.id===weak[0].e.lv; })[0],qs=L?shuffle(L.quiz):[]; for(i=0,guard=0;qs.length&&out.length<AD_DET_N&&guard++<40;i++) add(qs[i%qs.length],L.id); }
  return out;
}
function adShowDetour(again){
  /* another pass after a missed one covers the same topics, even when the last answers lifted them just over the line */
  var weak=adWeak(); if(!weak.length&&again) weak=again.map(function(k){ var e=adData().k[k]; return e?{key:k,e:e,rate:adRate(e)}:null; }).filter(Boolean); weak=weak.slice(0,3);
  var list=adDetourList(weak); if(list.length<2){ location.replace('#map'); toast('No detour needed right now. The road is straight.'); return; }
  prepQuizView(); var w=weak[0];
  Q.mode='detour'; Q.level=null; Q.mod=null; Q.lv=w.e.lv; Q.resume=false; Q.active=true; Q.streak=0;
  Q.queue=list; Q.i=0; Q.first=0; Q.total=list.length; Q.marks=[]; Q.adWeak=weak.map(function(x){ return x.key; });
  $('#qWhere').textContent='Detour · back through '+adWhere(w); $('#qTitle').textContent='The side road: '+adLabel(w);
  typeInto($('#qBubble'),adLine('start',w));
  renderQ();
}
function adDetourResult(rv){
  var ok=Q.first>=Math.max(1,Q.total-1),A=adData(); A.det.n=(A.det.n||0)+1; A.det.last=Date.now();
  if(ok){ (Q.adWeak||[]).forEach(function(key){ var e=A.k[key]; if(e&&Array.isArray(e.r)){ e.r=e.r.slice(-3).concat([1,1]); while(e.r.length>2&&adRate(e)>=AD_WEAK) e.r.shift();   /* passed: this topic is no longer weak */ } }); }
  persist();
  rv.innerHTML='<h3></h3><p></p><div class="acts" id="qra"></div>';
  rv.querySelector('h3').textContent=ok?'The road straightens':Q.first+' of '+Q.total+' on the side road';
  rv.querySelector('p').textContent=ok?adLine('clear'):adLine('again');
  var ra=$('#qra'); if(!ok) mkBtn(ra,'Take the side road again','primary',function(){ adShowDetour(Q.adWeak); });
  mkBtn(ra,'Back to the map',ok?'primary':'',function(){ location.hash='map'; });
  if(ok) strum([57,64,69,73],.09);
}
/* the mentor's lines, in the current story's voice (names only; the words are shared by every story) */
function adLine(kind,w){
  var m=mentorName(),obj=w&&typeof w==='object',where=obj?adWhere(w):'',what=obj?adLabel(w):'';
  if(kind==='map') return m+': "Before we push on, we take the side road back through '+where+'. You have slipped on '+what+' a few times, and the road ahead leans on it."';
  if(kind==='start') return 'A few quick ones on '+what+'. Miss no more than one and the road straightens.';
  if(kind==='clear') return m+': "That is the road back under your feet. On we go."';
  if(kind==='again') return m+': "Close. One more pass and it sticks. Or rest and come back; the side road waits."';
  if(kind==='fly') return m+': "You are flying through these stops. Try something harder in Practice: '+w+'."';
  return '';
}

/* ---------- map: detour sign and story card ---------- */
function adRecent(){ var A=adData(); return Object.keys(A.stop).map(function(id){ var s=A.stop[id]; return s&&s.n?{id:+id,r:s.f/s.n,t:s.t||0}:null; }).filter(Boolean).sort(function(a,b){ return b.t-a.t; }).slice(0,3); }
function adFlying(){ var r=adRecent(); return r.length>=2&&r.every(function(x){ return x.r>=.9; })&&!adWeak().length; }
function adNextTier(){
  if(typeof PRACTICE==='undefined') return null; var order=['Beginner','Intermediate','Advanced'],best=save.best||{};
  for(var t=1;t<order.length;t++){ var m=PRACTICE.filter(function(M){ return M.tier===order[t]&&practiceOpen(M)&&best[M.id]===undefined&&M.rounds; })[0]; if(m) return m; }
  return null;
}
function adMapDraw(){
  var host=$('#adCard'); if(!host) return; host.innerHTML=''; host.hidden=true;
  var old=document.getElementById('adSign'); if(old) old.remove();
  var weak=adWeak(),w=weak[0];
  if(w&&coreOrBasicsStarted()){
    host.hidden=false; host.className='ad-card';
    var p=document.createElement('p'); p.textContent=adLine('map',w); host.appendChild(p);
    var r=document.createElement('div'); r.className='row'; host.appendChild(r);
    mkBtn(r,'Take the side road ('+AD_DET_N+' questions)','primary',function(){ location.hash='detour'; });
    var more=weak.slice(1,3).map(adLabel).filter(function(x,i,a){ return x!==adLabel(w)&&a.indexOf(x)===i; });
    if(more.length){ var s=document.createElement('span'); s.className='jsub'; s.textContent='Also worth a look: '+more.join(', ')+'.'; r.appendChild(s); }
    adSign();
    return;
  }
  if(adFlying()){ var M=adNextTier(); if(M){ host.hidden=false; host.className='ad-card fly'; var q=document.createElement('p'); q.textContent=adLine('fly',M.name); host.appendChild(q);
    var r2=document.createElement('div'); r2.className='row'; host.appendChild(r2); mkBtn(r2,'Try '+M.name,'',function(){ location.hash='practice-'+M.id; }); } }
}
function coreOrBasicsStarted(){ return save.passed.length>0||save.done.length>0; }
/* a small signpost on the road beside the open stop: the side road */
function adSign(){
  var open=document.querySelector('#stops .node.open'); if(!open||typeof mk!=='function') return;
  var tr=/translate\(([-\d.]+),([-\d.]+)\)/.exec(open.getAttribute('transform')||''); if(!tr) return;
  var x=+tr[1]-48,y=+tr[2]+6,g=mk('g',{id:'adSign',class:'ad-sign',transform:'translate('+x+','+y+')',role:'button',tabindex:0,'aria-label':'Detour: review your weak spots'},$('#stops'));
  mk('line',{x1:0,y1:0,x2:0,y2:-30,class:'ad-pole'},g);
  mk('path',{d:'M-20,-44 h30 l8,7 l-8,7 h-30 z',class:'ad-board'},g);
  var t=mk('text',{x:-5,y:-33,'text-anchor':'middle',class:'ad-txt'},g); t.textContent='detour';
  var go=function(){ location.hash='detour'; };
  g.addEventListener('click',go); g.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } });
}

/* ---------- drills that train a weak topic ---------- */
function adSuggestDrill(M){ if(!M.pool||!M.pool.length) return false; var weak=adWeak().map(function(w){ return w.key; }); return M.pool.some(function(k){ return weak.indexOf(k)>-1; }); }

/* ---------- one line for the coach ---------- */
function adCoachText(){
  var weak=adWeak().slice(0,4); if(!weak.length) return '';
  return 'Quiz topics this player keeps missing (fretRoad tracks first tries; the map offers a detour to review them): '+weak.map(function(w){ return adLabel(w)+' ('+Math.round(w.rate*100)+'% missed, from '+adWhere(w)+')'; }).join('; ')+'.';
}
