/* The two daily puzzles, Chord Fusion (fusion.js) and Deep Cuts (deep-cuts.js): what they share. Everyone gets the same puzzle on the
   same date, worked out from the date itself, so there is no server. One go a day each. They have a streak of their own and never
   count as Daily practice, which needs a guitar in the hands.
   save.daily = {d: {'2026-12-28': {f: {g: [guesses], w: 1 won / 0 lost}, c: {t: [levels], a: [answers], w: 1, calm: 1}}}} */
var DG={day:'',n:0,game:''},boardG=null,DG_URL='https://tanmayhc7.github.io/fretRoad/',DG_KEEP=30;
var DG_GAMES={fusion:{k:'f',name:'Chord Fusion',line:'Two chords, mixed on one neck. Name them both.'},deepcuts:{k:'c',name:'Deep Cuts',line:'Seven quick questions. The rarer your answer, the more it scores.'}};
function dgObj(x){ return !!x&&typeof x==='object'&&!Array.isArray(x); }
function dgDays(){ var D=save.daily; if(!dgObj(D)) D=save.daily={}; if(!dgObj(D.d)) D.d={}; return D.d; }
/* one game's record for one date; an imported or damaged save can hold anything */
function dgGet(day,k){
  var d=dgDays()[day],r=Object.prototype.hasOwnProperty.call(dgDays(),day)&&dgObj(d)&&dgObj(d[k])?d[k]:null; if(!r) return null;
  if(k==='f'){ r.g=(Array.isArray(r.g)?r.g:[]).filter(function(x){ return typeof x==='string'&&/^(\d|1[01])m?$/.test(x); }); }
  else { r.t=(Array.isArray(r.t)?r.t:[]).filter(function(x){ return [-1,0,1,2,3].indexOf(x)>-1; }).slice(0,7); r.a=Array.isArray(r.a)?r.a.map(function(x){ return typeof x==='string'?x.slice(0,40):''; }):[]; }
  return r;
}
function dgRec(day,k){ var r=dgGet(day,k); if(r) return r; var D=dgDays(); if(!Object.prototype.hasOwnProperty.call(D,day)||!dgObj(D[day])) D[day]={}; D[day][k]=k==='f'?{g:[]}:{t:[],a:[]}; return D[day][k]; }
function dgOver(day,k){ var r=dgGet(day,k); return !!r&&(r.w===0||r.w===1); }
function dgPlayed(day){ return dgOver(day,'f')||dgOver(day,'c'); }
/* days in a row with at least one puzzle finished; today still open does not break it */
function dgStreak(){ var d=new Date(),n=0; d.setHours(12,0,0,0); if(!dgPlayed(ymd(d))) d.setDate(d.getDate()-1); while(dgPlayed(ymd(d))){ n++; d.setDate(d.getDate()-1); } return n; }
function dgDaysText(n){ return n+(n===1?' day':' days'); }
/* old days keep only their result, so the save stays small */
function dgTrim(){ var D=dgDays(),o=new Date(); o.setDate(o.getDate()-DG_KEEP); var cut=ymd(o); Object.keys(D).forEach(function(k){ if(k>=cut) return; if(!dgPlayed(k)){ delete D[k]; return; }
  if(dgObj(D[k].f)) delete D[k].f.g; if(dgObj(D[k].c)) delete D[k].c.a; }); }
function dgFinish(k,w){ dgRec(DG.day,k).w=w; dgTrim(); persist(); }

/* the k-th of an endless run through a list: a new shuffle every round, and the last `gap` of one round never open the next */
function dgTurn(L,k,salt,gap){
  var n=L.length,c=Math.floor(k/n),order=function(j){ return sshuffle(L.map(function(_,i){ return i; }),srand(j*2654435761+salt)); },o=order(c),tail=order(c-1).slice(-gap);
  for(var h=0;h<gap;h++) if(tail.indexOf(o[h])>-1) for(var m=gap;m<n-gap;m++) if(tail.indexOf(o[m])<0){ var t=o[h]; o[h]=o[m]; o[m]=t; break; }
  return L[o[((k%n)+n)%n]];
}

/* ---------- names: one letter per chord tone, so E♭ minor reads E♭ G♭ B♭ ---------- */
/* the app's chords, and the bigger ones a player may well name */
var DG_Q=Object.assign({},CHORD_Q,{'maj9':[0,4,7,11,14],'11':[0,4,7,10,14,17],'13':[0,4,7,10,14,21],'m11':[0,3,7,10,14,17],'mmaj7':[0,3,7,11],'69':[0,4,7,9,14],'7#9':[0,4,7,10,15],'7b9':[0,4,7,10,13]});
var DG_DEG={13:1,15:1,17:3,21:5,0:0,2:1,3:2,4:2,5:3,6:4,7:4,8:4,9:5,10:6,11:6,14:1};
function dgAcc(L,pc){ return ((pc-NOTE_PC[L]+18)%12)-6; }
function dgSign(d){ return d===2?'♯♯':d===1?'♯':d===-1?'♭':d===-2?'♭♭':''; }
function dgSpell(root,iv){
  var best=null; 'CDEFGAB'.split('').forEach(function(L,l){
    if(Math.abs(dgAcc(L,root))>1) return; var acc=0,out=iv.map(function(i){ var M='CDEFGAB'[(l+(i===9&&iv.indexOf(6)>-1?6:DG_DEG[i]))%7],d=dgAcc(M,(root+i)%12); acc+=Math.abs(d)>1?10:Math.abs(d); return M+dgSign(d); });
    if(!best||acc<best.acc||(acc===best.acc&&root!==6)) best={acc:acc,out:out}; });   /* a tie goes to the flat name, except for F♯ */
  return best.out;
}
/* a black key has two names and the player may know either */
function dgNote(pc){ var s=NAMES[pc]; return s.length>1?s+'/'+'CDEFGAB'['CDEFGAB'.indexOf(s[0])+1]+'♭':s; }
function dgChord(root,q){ return dgSpell(root,DG_Q[q])[0]+dgQ(q); }
function dgQ(q){ return q==='69'?'6/9':q==='mmaj7'?'m(maj7)':q.replace(/b(\d)/,'♭$1').replace(/#(\d)/,'♯$1'); }
function dgAnd(l){ return l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l[l.length-1]; }
function dgPlay(root,q,at){ var b=48+(root+12)%12; DG_Q[q].forEach(function(i,n){ pluck(b+i,(at||0)+n*.07,.6); }); pluck(b+12,(at||0)+DG_Q[q].length*.07,.5); }

/* ---------- the screen ---------- */
function dgEl(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e; }
function dgBoard(on){ $('#boardG').hidden=!on; if(!on) return null; if(!boardG) boardG=createBoard($('#boardG'),function(s,f){ if(DG.game==='fusion') fuTap(s,f); else dcTap(s,f); }); boardG.clearOrbs(); dgMarks([]); return boardG; }
/* a screen reader hears which places are marked */
function dgMarks(cells){ document.querySelectorAll('#boardG .hit').forEach(function(h){ var t=SNAME[+h.dataset.s]+' string, '+(+h.dataset.f?'fret '+h.dataset.f:'open'); h.setAttribute('aria-label',t+(cells.some(function(c){ return c.s===+h.dataset.s&&c.f===+h.dataset.f; })?', in the mix':'')); }); }
function dgOpen(game){
  showView('daily'); updateStat(); var g=DG_GAMES[game]; DG.game=game; DG.day=dayKey(); DG.n=dayIndex(new Date());
  $('#v-daily').classList.remove('dg-ask'); $('#dgTitle').textContent=g.name; $('#dgWhere').textContent=dgDate(DG.day); $('#dgTop').innerHTML=''; $('#dgBot').innerHTML='';
  if(game==='fusion') fuShow(); else dcShow();
}
function dgLeave(){ if(DG.game==='deepcuts') dcStop(); DG.game=''; }
function dgDate(day){ var p=day.split('-'); return new Date(+p[0],+p[1]-1,+p[2]).toLocaleDateString('en-GB',{day:'numeric',month:'short'}); }
/* what comes after a finished puzzle: share it, and the other one if it is still open */
function dgAfter(host,text){
  var st=dgStreak(),p=dgEl('p','dg-streak',(DG.day===dayKey()?'The next one is here tomorrow. ':'')+(st?'Puzzle streak: '+dgDaysText(st)+'.':'')); host.appendChild(p);
  var a=dgEl('div','acts'); host.appendChild(a); mkBtn(a,'Share result','primary',function(){ dgShare(text); });
  var o=DG.game==='fusion'?'deepcuts':'fusion'; if(!dgOver(dayKey(),DG_GAMES[o].k)) mkBtn(a,'Play '+DG_GAMES[o].name,'',function(){ location.hash=o; });
  mkBtn(a,'Back to the map','',function(){ location.hash='map'; });
}
/* the phone's own share sheet where there is one, else the clipboard, else the text itself to copy by hand */
function dgShare(text){
  var coarse=window.matchMedia&&matchMedia('(pointer: coarse)').matches;
  if(coarse&&navigator.share){ navigator.share({text:text}).catch(function(e){ if(!e||e.name!=='AbortError') dgCopy(text); }); return; }
  dgCopy(text);
}
function dgCopy(text){
  function ok(){ toast('Result copied. Paste it anywhere.'); }
  function hand(){ var b=$('#dgBot .dg-copy')||$('#dgBot').appendChild(dgEl('textarea','dg-copy')); b.value=text; b.readOnly=true; b.rows=text.split('\n').length; b.setAttribute('aria-label','Your result, to copy'); b.focus(); b.select(); var done=false; try{ done=document.execCommand('copy'); }catch(e){} if(done){ b.remove(); ok(); } else toast('Copy the text below to share it.'); }
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok,hand); else hand();
}
/* ---------- the card on the map ---------- */
function dgMapDraw(){
  var h=$('#dgCard'); if(!h) return; var any=Object.keys(dgDays()).length>0; h.innerHTML=''; h.hidden=!(save.passed.length||any); if(h.hidden) return;
  var day=dayKey(),st=dgStreak(),t=dgEl('div','dg-head'); t.appendChild(dgEl('strong','','Today\'s puzzles'));
  t.appendChild(dgEl('p','',dgPlayed(day)?'Puzzle streak: '+dgDaysText(st)+'. New puzzles tomorrow.':(st?'Your puzzle streak is '+dgDaysText(st)+'. Finish one today to keep it.':'A few minutes each, no guitar needed. New ones every day.'))); h.appendChild(t);
  var r=dgEl('div','dg-two'); h.appendChild(r);
  Object.keys(DG_GAMES).forEach(function(id){ var g=DG_GAMES[id],rec=dgGet(day,g.k),over=dgOver(day,g.k),b=dgEl('button','dg-game'+(over?' over':'')); b.type='button';
    b.appendChild(dgEl('strong','',g.name)); b.appendChild(dgEl('span','d',g.line));
    b.appendChild(dgEl('span','tag',over?(id==='fusion'?(rec.w?'Solved today':'Missed today'):dcScore(rec.t)+' of 700 today'):(rec&&(id==='fusion'?rec.g.length:rec.t.length)?'Carry on':'Play today\'s')));
    b.addEventListener('click',function(){ location.hash=id; }); r.appendChild(b); });
}
/* a page left open overnight: the card offers the new day's puzzles */
document.addEventListener('visibilitychange',function(){ if(!document.hidden&&!$('#v-map').hidden) dgMapDraw(); });
