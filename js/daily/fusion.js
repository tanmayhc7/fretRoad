/* Chord Fusion (#fusion): the notes of two major or minor chords, mixed in one stretch of the neck. Name both chords. Five wrong
   guesses end it, and each of the first four gives a hint. Only pairs whose mix can be made by no other two chords are used, so there
   is always exactly one right answer. */
var FU={P:null,root:-1,q:'',say:'',seen:{}},FU_MAX=5,FU_ALL=null;
function fuPcs(c){ return CHORD_Q[c.q].map(function(i){ return (c.r+i)%12; }); }
function fuCode(c){ return c.r+c.q; }
function fuOf(code){ var m=/^(\d+)(m?)$/.exec(code); return {r:+m[1],q:m[2]}; }
function fuName(c){ return dgSpell(c.r,CHORD_Q[c.q])[0]+(c.q?' minor':' major'); }
function fuKey(l){ return l.filter(function(x,i){ return l.indexOf(x)===i; }).sort(function(a,b){ return a-b; }).join(); }
/* every fair pair: one mix, one answer, and at least one note in common */
function fuPairs(){
  if(FU_ALL) return FU_ALL; var C=[],by={},i,j; for(i=0;i<24;i++) C.push({r:i%12,q:i<12?'':'m'});
  for(i=0;i<24;i++) for(j=i+1;j<24;j++){ var k=fuKey(fuPcs(C[i]).concat(fuPcs(C[j]))); (by[k]=by[k]||[]).push([C[i],C[j]]); }
  FU_ALL=Object.keys(by).sort().filter(function(k){ return by[k].length===1&&k.split(',').length<6; }).map(function(k){ return by[k][0]; }); return FU_ALL;
}
/* n = the day's number: every pair comes up once before any comes back */
function fuPuzzle(n){
  var p=dgTurn(fuPairs(),n,91,1),r=srand(n*2654435761+17); r(); r();
  var a=fuPcs(p[0]),b=fuPcs(p[1]),all=a.concat(b.filter(function(x){ return a.indexOf(x)<0; })),lo=Math.floor(r()*9),cells=[]; if(r()<.5) p=[p[1],p[0]];
  for(var s=0;s<6;s++) for(var f=lo;f<lo+5;f++) if(all.indexOf(pcOf(s,f))>-1) cells.push({s:s,f:f,pc:pcOf(s,f)});
  return {pair:p,all:all,both:a.filter(function(x){ return b.indexOf(x)>-1; }),lo:lo,cells:cells};
}
function fuState(){
  var g=(dgGet(DG.day,'f')||{g:[]}).g,want=FU.P.pair.map(fuCode),hit=want.map(function(w){ return g.indexOf(w)>-1; }),miss=g.filter(function(x){ return want.indexOf(x)<0; });
  return {g:g,hit:hit,miss:miss,won:hit[0]&&hit[1],over:(hit[0]&&hit[1])||miss.length>=FU_MAX};
}
function fuHints(st){
  var P=FU.P,left=P.pair.filter(function(_,i){ return !st.hit[i]; }),n=st.miss.length,H=[]; if(!left.length) return H; var c=left[0];
  if(n>0) H.push('The two chords share '+dgAnd(P.both.map(dgNote))+'.');
  if(n>1) H.push(left.length===1?'The one left is '+(c.q?'minor':'major')+'.':(P.pair[0].q===P.pair[1].q?'Both are '+(c.q?'minor':'major')+'.':'One is major and one is minor.'));
  if(n>2) H.push({hear:c});
  if(n>3) H.push((left.length===1?'Its':'One')+' root is '+dgNote(c.r)+'.');
  return H;
}
function fuWhy(c){
  var no=fuPcs(c).filter(function(x){ return FU.P.all.indexOf(x)<0; }).map(dgNote);
  return fuName(c)+': '+(no.length?'it needs '+dgAnd(no)+', and '+(no.length>1?'they are':'that is')+' not in the mix.':'all its notes are here, but it is not one of today\'s two.');
}
function fuShow(){ FU.P=fuPuzzle(DG.n); FU.root=-1; FU.q=''; FU.say=''; FU.seen={}; fuDraw(); boardG.see(); }
function fuDraw(){
  var st=fuState(),P=FU.P,top=$('#dgTop'),bot=$('#dgBot'),B=dgBoard(true); top.innerHTML=''; bot.innerHTML='';
  $('#dgLead').textContent=st.over?'':'These notes belong to two chords, each major or minor. Tap a note to hear it and see its name, then name both chords.';
  var A=P.pair.map(fuPcs);
  P.cells.forEach(function(c){ var x=[0,1].filter(function(i){ return (st.hit[i]||st.over)&&A[i].indexOf(c.pc)>-1; });
    B.orb('g'+c.s+','+c.f,{s:c.s,f:c.f,kind:x.length>1?'root dg-both':(x.length?(x[0]?'root':'found'):'ghost'),label:x.length||FU.seen[c.s+','+c.f]?NAMES[c.pc]:''}); });
  dgMarks(P.cells); var sl=dgEl('div','dg-slots'); P.pair.forEach(function(c,i){ var on=st.hit[i],b=dgEl('div','dg-slot s'+i+(on?' on':(st.over?' lost':'')),on||st.over?fuName(c):'?'); if(!on&&!st.over) b.setAttribute('aria-label','Chord '+(i+1)+', not found yet'); sl.appendChild(b); }); top.appendChild(sl);
  var m=dgEl('p','dg-left',st.over?'':(FU_MAX-st.miss.length)+(FU_MAX-st.miss.length===1?' wrong guess':' wrong guesses')+' left'); if(!st.over) top.appendChild(m);
  if(st.over) return fuEnd(st);
  var fb=dgEl('p','dg-say',FU.say); fb.setAttribute('role','status'); bot.appendChild(fb);
  var H=fuHints(st); if(H.length){ var u=dgEl('ul','dg-hints'); H.forEach(function(h){ var li=dgEl('li','',typeof h==='string'?h:''); if(h.hear) mkBtn(li,'Hear '+(st.hit[0]||st.hit[1]?'the chord that is left':'one of the chords'),'',function(){ dgPlay(h.hear.r,h.hear.q); }); u.appendChild(li); }); bot.appendChild(u); }
  var ro=dgEl('div','dg-roots'); ro.setAttribute('role','group'); ro.setAttribute('aria-label','Root note');
  NAMES.forEach(function(_,i){ var b=mkBtn(ro,dgNote(i),'',function(){ FU.root=i; fuPick(); }); b.dataset.r=i; }); bot.appendChild(ro);
  var a=dgEl('div','acts dg-go'); ['','m'].forEach(function(q){ var b=mkBtn(a,q?'Minor':'Major','',function(){ FU.q=q; fuPick(); }); b.dataset.q=q; });
  var go=mkBtn(a,'Guess','primary',fuGuess); go.id='fuGo'; mkBtn(a,'Hear the mix','',function(){ var b=48; P.all.slice().sort(function(x,y){ return x-y; }).forEach(function(x,i){ pluck(b+x,i*.09,.55); }); }); bot.appendChild(a);
  if(st.miss.length){ var l=dgEl('p','dg-tried','Tried: '+st.miss.map(function(x){ return fuName(fuOf(x)); }).join(', ')); bot.appendChild(l); }
  fuPick();
}
function fuPick(){
  document.querySelectorAll('#dgBot .dg-roots .btn').forEach(function(b){ b.setAttribute('aria-pressed',+b.dataset.r===FU.root); });
  document.querySelectorAll('#dgBot .dg-go [data-q]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.q===FU.q); });
  var g=$('#fuGo'); g.disabled=FU.root<0; g.textContent=FU.root<0?'Guess':'Guess '+fuName({r:FU.root,q:FU.q});
}
function fuTap(s,f){
  var pc=pcOf(s,f),k='g'+s+','+f,c=FU.P.cells.some(function(x){ return x.s===s&&x.f===f; }); pluck(OPEN[s]+f); boardG.vib(s); if(!c) return; FU.seen[s+','+f]=1;
  if(!$('#dgBot .dg-say')) return; $('#dgBot .dg-say').textContent='That is '+dgNote(pc)+'.'; var hitAll=fuState(),known=[0,1].some(function(i){ return hitAll.hit[i]&&fuPcs(FU.P.pair[i]).indexOf(pc)>-1; }); if(!known) boardG.orb(k,{s:s,f:f,kind:'ghost',label:NAMES[pc]});
}
function fuGuess(){
  var c={r:FU.root,q:FU.q},code=fuCode(c),rec=dgRec(DG.day,'f'),st=fuState(); if(FU.root<0||st.over) return;
  if(st.g.indexOf(code)>-1){ FU.say='You have already tried '+fuName(c)+'.'; $('#dgBot .dg-say').textContent=FU.say; return; }
  rec.g.push(code); st=fuState(); var right=st.miss.indexOf(code)<0; FU.say=right?'Yes, '+fuName(c)+'. Its notes are lit on the neck. One more to find.':fuWhy(c); FU.root=-1;
  if(st.over) dgFinish('f',st.won?1:0); else persist(); if(right) dgPlay(c.r,c.q);
  fuDraw(); var n=$('#dgBot .btn'); if(st.over&&n) n.focus({preventScroll:true}); else { n=$('#dgBot .dg-roots .btn'); if(n) n.focus({preventScroll:true}); }
}
function fuEnd(st){
  var P=FU.P,bot=$('#dgBot'),a=P.pair[0],b=P.pair[1],w=st.miss.length;
  var box=dgEl('div','reveal'); bot.appendChild(box);
  box.appendChild(dgEl('h3','',st.won?(w?'Solved with '+w+(w===1?' miss':' misses'):'Solved without a miss'):'Not this time'));
  box.appendChild(dgEl('p','',P.pair.map(function(c){ return fuName(c)+' is '+dgAnd(dgSpell(c.r,CHORD_Q[c.q])); }).join('. ')+'.'));
  box.appendChild(dgEl('p','','They share '+dgAnd(P.both.map(dgNote))+(P.both.length>1?'. Two notes in common is why these chords flow into each other so easily.':', the note that ties them together when you change from one to the other.')));
  var h=dgEl('div','acts'); box.appendChild(h); mkBtn(h,'Hear '+fuName(a),'',function(){ dgPlay(a.r,a.q); }); mkBtn(h,'Hear '+fuName(b),'',function(){ dgPlay(b.r,b.q); });
  dgAfter(box,fuShareText(st));
}
function fuShareText(st){
  var want=FU.P.pair.map(fuCode); return 'fretRoad Chord Fusion, '+dgDate(DG.day)+'\n'+st.g.map(function(x){ return want.indexOf(x)>-1?'🟩':'🟥'; }).join('')+(st.won?'':' 💥')+'\n'+DG_URL+'#fusion';
}
