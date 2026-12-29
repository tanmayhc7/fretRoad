/* Deep Cuts (#deepcuts): seven open questions, 25 seconds each, any right answer counts and rarer ones score more. There are no other
   players to compare with, so rarity comes from rules: how unusual the chord, scale or place on the neck is, one level more for a root
   with a sharp or flat, one less when the note asked for is simply the root, and one less for each wrong try or for a kind already
   used today. */
var DC={L:null,i:0,left:0,t:0,last:0,on:false,wrong:0,shown:0},DC_SECS=25;
var DC_LV=[{n:'Radio hit',p:10,e:'📻'},{n:'Album track',p:25,e:'💿'},{n:'B-side',p:50,e:'📼'},{n:'Deep cut',p:100,e:'💎'}];
var DC_CQ={'':0,'m':0,'5':1,'7':1,'m7':1,'sus2':1,'sus4':1,'dim':1,'maj7':2,'6':2,'m6':2,'add9':2,'9':2,'aug':2,'m9':3,'dim7':3,'m7b5':3,'7sus4':3,'maj9':3,'11':3,'13':3,'m11':3,'mmaj7':3,'69':3,'7#9':3,'7b9':3};
var DC_QALIAS={'ma7':'maj7','ma9':'maj9','M9':'maj9','△':'maj7','△7':'maj7','mi':'m','mi7':'m7','mM7':'mmaj7','m/maj7':'mmaj7','-maj7':'mmaj7','6/9':'69','6add9':'69','7+9':'7#9','7-9':'7b9'};
var DC_SQ={'major':0,'natural minor':0,'major pentatonic':1,'minor pentatonic':1,'blues':1,'dorian':2,'mixolydian':2,'harmonic minor':2,'major blues':2};
function dcSharp(pc){ return NAMES[pc].length>1?1:0; }
function dcLv(n){ return Math.max(0,Math.min(3,n)); }
function dcScore(t){ return t.reduce(function(a,x){ return a+(x<0?0:DC_LV[x].p); },0); }
function dcCell(s,f){ return dcLv((f<5||f===12?0:(f<8?1:2))+(s>0&&s<4?1:0)); }
function dcHas(iv,root,pcs){ return pcs.every(function(p){ return iv.some(function(i){ return (root+i)%12===p; }); }); }

/* ---------- the day's seven ---------- */
/* each kind of question runs through its whole list before it starts again, so no question comes up two days in a row */
var DC_POOL=null;
function dcFair(p){ var l=dcAll(p).map(function(x){ return x.lv; }); return l.indexOf(0)>-1&&l.indexOf(3)>-1; }   /* it has both an easy answer and a deep cut */
function dcPools(){
  if(DC_POOL) return DC_POOL; var P={neck:[],chord:[],chord2:[],scale:[],key:[],keym:[]},a,d;
  function two(kind,word,b){ return {kind:kind,pcs:[a,b],text:'Name a '+word+' with both '+dgNote(a)+' and '+dgNote(b)+' in it.'}; }
  function key(k,m){ return {kind:'key',key:k,minor:m,pcs:[],text:'Name a chord that fits the key of '+dgSpell(k,DG_Q[m?'m':''])[0]+(m?' minor':' major')+'.'}; }
  for(a=0;a<12;a++){ P.neck.push({kind:'neck',pcs:[a],text:'Tap '+(/^[AEF]/.test(NAMES[a])?'an ':'a ')+dgNote(a)+' on the neck.'}); P.chord.push({kind:'chord',pcs:[a],text:'Name a chord with '+dgNote(a)+' in it.'});
    for(d=3;d<6;d++){ P.scale.push(two('scale','scale',(a+d)%12)); P.chord2.push(two('chord','chord',(a+d)%12)); } }
  [0,7,2,9,4,5,10,3].forEach(function(k){ P.key.push(key(k,false)); }); [9,4,11,2,7,6,0].forEach(function(k){ P.keym.push(key(k,true)); });
  Object.keys(P).forEach(function(k){ P[k]=P[k].filter(dcFair); }); DC_POOL=P; return P;
}
function dcSet(n){ var P=dcPools(); return [dgTurn(P.neck,2*n,11,3),dgTurn(P.chord,n,23,1),dgTurn(P.key,n,37,1),dgTurn(P.neck,2*n+1,11,3),dgTurn(P.scale,n,41,1),dgTurn(P.chord2,n,53,1),dgTurn(P.keym,n,67,1)]; }

/* ---------- reading what was typed ---------- */
function dcRoot(t){
  var m=/^([a-g])(?:\s*(#|♯|♭)|(b)|[\s-]*(sharp|flat))?\s*(.*)$/i.exec(t.replace(/[\s.,!?]+$/,'').trim()); if(!m) return null;
  var a=m[2]||m[3]||m[4]||'',d=!a?0:(/^(#|♯|sharp)$/i.test(a)?1:-1); return {r:(NOTE_PC[m[1].toUpperCase()]+d+12)%12,rest:m[5]};
}
function dcChord(t){
  var R=dcRoot(t); if(!R) return null; var q=R.rest.replace(/^-(?=\d|$)/,'m').replace(/♭/g,'b').replace(/♯/g,'#').replace(/\s*chord\s*$/i,'').replace(/seventh|seven/ig,'7').replace(/flat\s*(five|5)/i,'b5')
    .replace(/half[\s-]*dim(inished)?\s*7?/i,'m7b5').replace(/dim(inished)?/i,'dim').replace(/aug(mented)?/i,'aug').replace(/maj(or)?/i,'maj').replace(/^min(or)?/i,'m').replace(/[()]/g,'').replace(/^dom(inant)?\s*7?/i,'7').replace(/^power/i,'5').replace(/^sus(pended)?/i,'sus').replace(/^add/i,'add').replace(/[\s-]+/g,'');
  if(Object.prototype.hasOwnProperty.call(DC_QALIAS,q)) q=DC_QALIAS[q]; else if(!Object.prototype.hasOwnProperty.call(DC_CQ,q)) q=normQuality(q); return q===null||!Object.prototype.hasOwnProperty.call(DC_CQ,q)?null:{r:R.r,q:q};
}
var DC_SALIAS={'':'major','m':'natural minor','minor':'natural minor','aeolian':'natural minor','ionian':'major','pentatonic':'major pentatonic','pentatonic major':'major pentatonic','pentatonic minor':'minor pentatonic','minor blues':'blues','blues minor':'blues','blues major':'major blues','m pentatonic':'minor pentatonic','m blues':'blues','m harmonic':'harmonic minor','m melodic':'melodic minor','diminished':'diminished (whole-half)','whole half diminished':'diminished (whole-half)','half whole diminished':'diminished (half-whole)','wholetone':'whole tone','maj':'major','min':'natural minor'};
function dcScale(t){
  var R=dcRoot(t); if(!R) return null; var n=R.rest.toLowerCase().replace(/\s*(scale|mode|key)\s*$/,'').replace(/[-()]/g,' ').replace(/\bpent\b/,'pentatonic').replace(/\bmin\b/,'minor').replace(/\bmaj\b/,'major').replace(/\s+/g,' ').trim();
  if(Object.prototype.hasOwnProperty.call(DC_SALIAS,n)) n=DC_SALIAS[n]; else if(n==='diminished whole half') n='diminished (whole-half)'; else if(n==='diminished half whole') n='diminished (half-whole)';
  return Object.prototype.hasOwnProperty.call(SCL,n)?{r:R.r,k:n}:null;
}

/* ---------- judging ---------- */
/* used = answers already given today, as saved; -> null (not understood) or {ok, lv, name, why, id} */
function dcJudge(p,x,used,wrong){
  var lv,name,why='',id,again=false,U=used||[];
  if(p.kind==='neck'){
    name=dgNote(pcOf(x.s,x.f))+', '+(x.f?'fret '+x.f+' on the '+SNAME[x.s]+' string':'the open '+SNAME[x.s]+' string'); id='@'+x.s+','+x.f;
    if(pcOf(x.s,x.f)!==p.pcs[0]) return {ok:false,name:name,why:'That is '+dgNote(pcOf(x.s,x.f))+'.'};
    lv=dcCell(x.s,x.f); again=U.some(function(u){ return u.indexOf('@'+x.s+',')===0; }); if(again) why='You used the '+SNAME[x.s]+' string before, so it counts one level lower.';
  } else if(p.kind==='scale'){
    var sc=dcScale(x); if(!sc) return null; var sp=SCL[sc.k].iv; name=dgChord(sc.r,dcMinor(sc.k)?'m':'').replace(/m$/,'')+' '+sc.k; id='~'+sc.r+' '+sc.k;
    if(!dcHas(sp,sc.r,p.pcs)) return {ok:false,name:name,why:dcMiss(name,sp,sc.r,p.pcs)};
    lv=(Object.prototype.hasOwnProperty.call(DC_SQ,sc.k)?DC_SQ[sc.k]:3)+dcSharp(sc.r);
  } else {
    var c=dcChord(x); if(!c) return null; var iv=DG_Q[c.q]; name=dgChord(c.r,c.q); id='#'+c.r+' '+c.q;
    if(p.kind==='key'){ var K=SCL[p.minor?'natural minor':'major'].iv.map(function(i){ return (p.key+i)%12; }),out=iv.map(function(i){ return (c.r+i)%12; }).filter(function(n){ return K.indexOf(n)<0; });
      if(out.length) return {ok:false,name:name,why:name+' has '+dgAnd(out.map(dgNote))+', outside the key.'};
      lv=DC_CQ[c.q]+([0,5,7].indexOf((c.r-p.key+12)%12)>-1?0:1); }
    else { if(!dcHas(iv,c.r,p.pcs)) return {ok:false,name:name,why:dcMiss(name,iv,c.r,p.pcs)};
      lv=DC_CQ[c.q]+dcSharp(c.r)-(p.pcs.length===1&&p.pcs[0]===c.r?1:0); }
    again=U.some(function(u){ return u.charAt(0)==='#'&&u.split(' ')[1]===c.q; }); if(again&&dcLv(lv)>0) why='You already used '+({'':'a major chord','m':'a minor chord','5':'a power chord'}[c.q]||(/^(11|m(?!aj))/.test(c.q)?'an ':'a ')+dgQ(c.q)+' chord')+' today, so it counts one level lower.';
  }
  lv=dcLv(dcLv(lv)-(again?1:0)-(wrong||0)); return {ok:true,lv:lv,name:name,why:why,id:id};
}
function dcMinor(k){ return SCL[k].iv.indexOf(3)>-1&&SCL[k].iv.indexOf(4)<0; }
function dcMiss(name,iv,root,pcs){ var no=pcs.filter(function(p){ return !dcHas(iv,root,[p]); }); return name+' has no '+no.map(dgNote).join(' or ')+' in it.'; }
/* every right answer with its level, for "you could have said" and for the tests */
function dcAll(p){
  var out=[],r,k; function add(x,j){ if(j&&j.ok) out.push({x:x,lv:j.lv,name:j.name}); }
  if(p.kind==='neck'){ for(var s=0;s<6;s++) for(var f=0;f<=FRETS;f++) add({s:s,f:f},dcJudge(p,{s:s,f:f})); return out; }
  for(r=0;r<12;r++) for(k in (p.kind==='scale'?SCL:DC_CQ)){ var t=NAMES[r]+(p.kind==='scale'?' '+k:k); add(t,dcJudge(p,t)); }
  return out;
}

/* ---------- playing ---------- */
function dcShow(){ dcStop(); DC.L=dcSet(DG.n); var r=dgGet(DG.day,'c'); if(dgOver(DG.day,'c')||(r&&r.t.length>=7)) return dcEnd(); dcIntro(r); }
function dcIntro(r){
  dgBoard(false); var top=$('#dgTop'),n=r?r.t.length:0; top.innerHTML=''; $('#dgBot').innerHTML='';
  $('#dgLead').textContent='Seven questions with many right answers. An obvious answer scores a little, an unusual one scores a lot.';
  var ul=dgEl('ul','dg-levels'); DC_LV.forEach(function(l){ var li=dgEl('li'); li.appendChild(dgEl('span','',l.e+' '+l.n)); li.appendChild(dgEl('b','',String(l.p))); ul.appendChild(li); }); top.appendChild(ul);
  top.appendChild(dgEl('p','jsub','Type chords the way you would write them: Am, F#m7, Bb, Dsus4. A wrong answer drops you one level, and so does a chord type you already used today.'));
  var l=dgEl('label','dg-calm'),c=dgEl('input'); c.type='checkbox'; c.checked=!!(r&&r.calm); c.disabled=n>0; l.appendChild(c); l.appendChild(document.createTextNode(' Play without the '+DC_SECS+' second timer')); top.appendChild(l);
  var a=dgEl('div','acts'); top.appendChild(a); mkBtn(a,n?'Carry on from question '+(n+1):'Start','primary',function(){ var rec=dgRec(DG.day,'c'); if(c.checked) rec.calm=1; else delete rec.calm; dcAsk(); });
}
function dcAsk(){
  var rec=dgRec(DG.day,'c'); DC.i=rec.t.length; if(DC.i>=7||dgOver(DG.day,'c')) return dcDone(); var p=DC.L[DC.i],top=$('#dgTop'),bot=$('#dgBot'),B=dgBoard(p.kind==='neck'); top.innerHTML=''; bot.innerHTML=''; $('#dgLead').textContent='';
  $('#v-daily').classList.add('dg-ask');   /* on a phone the title steps aside, so the answer row stays above the keyboard */
  var m=dgEl('div','lesson-meta'); m.appendChild(dgEl('span','','Question '+(DC.i+1)+' of 7')); m.appendChild(dgEl('span','','Score '+dcScore(rec.t))); top.appendChild(m);
  if(!rec.calm){ var t=dgEl('div','dg-time'); t.appendChild(dgEl('i')); t.appendChild(dgEl('b','',String(DC_SECS))); t.setAttribute('aria-hidden','true'); top.appendChild(t); }
  var h=dgEl('h2','ltitle',p.text); h.tabIndex=-1; top.appendChild(h); var fb=dgEl('p','dg-say'); fb.setAttribute('role','status'); top.appendChild(fb);   /* above the answer box: a phone's keyboard covers what is below it */
  if(B) $('#boardG').scrollLeft=0;   /* from the nut, wherever the last neck was left (left-handed too) */
  if(p.kind!=='neck'){
    var f=dgEl('form','dg-form'),i=dgEl('input'); i.type='text'; i.id='dcIn'; i.autocomplete='off'; i.setAttribute('autocapitalize','off'); i.setAttribute('autocorrect','off'); i.spellcheck=false; i.maxLength=40; i.placeholder=p.kind==='scale'?'A minor pentatonic':'Am7'; i.setAttribute('aria-label',p.text); f.appendChild(i);
    [['♯','sharp'],['♭','flat']].forEach(function(x){ var b=mkBtn(f,x[0],'dg-sign',function(){ var s=i.selectionStart===null?i.value.length:i.selectionStart; i.value=i.value.slice(0,s)+x[0]+i.value.slice(i.selectionEnd===null?s:i.selectionEnd); i.focus(); i.setSelectionRange(s+1,s+1); }); b.type='button'; b.setAttribute('aria-label','Add a '+x[1]+' sign'); });
    /* beside Answer and not below it, where a phone's keyboard would cover it */
    var sk=mkBtn(f,'Skip','quiet dg-skip',function(){ dcSettle(null); }); sk.type='button'; sk.setAttribute('aria-label','Skip this one');
    var go=dgEl('button','btn primary','Answer'); go.type='submit'; f.appendChild(go); f.addEventListener('submit',function(e){ e.preventDefault(); if(i.value.trim()) dcTry(i.value); }); top.appendChild(f);
  }
  var a=dgEl('div','acts'); top.appendChild(a); if(p.kind==='neck') mkBtn(a,'Skip this one','quiet',function(){ dcSettle(null); });
  DC.wrong=0; DC.left=DC_SECS*1000; DC.last=DC.shown=Date.now(); DC.on=true; if(!rec.calm) DC.t=setInterval(dcTick,100);
  if(p.kind==='neck') h.focus({preventScroll:true}); else $('#dcIn').focus({preventScroll:true});
}
/* the clock waits while the page is in the background or Settings, the story picker or the feedback form lies over it */
function dcCovered(){ return ['#prefOverlay','#storyOverlay','#fbOverlay'].some(function(x){ var o=$(x); return !!o&&!o.hidden; }); }
function dcTick(){
  var now=Date.now(),d=Math.max(0,Math.min(1000,now-DC.last)); DC.last=now; if(document.hidden||!DC.on||dcCovered()) return; DC.left-=d; var b=$('#dgTop .dg-time'); if(!b) return;
  b.firstChild.style.width=Math.max(0,DC.left/DC_SECS/10)+'%'; b.lastChild.textContent=Math.max(0,Math.ceil(DC.left/1000)); b.classList.toggle('low',DC.left<6000); if(DC.left<=0) dcSettle(null,true);
}
function dcStop(){ clearInterval(DC.t); DC.t=0; DC.on=false; }
function dcTry(x){
  if(!DC.on) return; var p=DC.L[DC.i],j=dcJudge(p,x,dgRec(DG.day,'c').a,DC.wrong),fb=$('#dgTop .dg-say');
  if(!j){ fb.className='dg-say'; fb.textContent=p.kind==='scale'?'I do not know that scale. Write a note and a name, such as D dorian.':(/\//.test(x)?'Leave out the slash and the bass note.':'I do not know that chord. Write it like Am7, Bb or F#dim.'); return; }
  if(!j.ok){ DC.wrong++; fb.className='dg-say bad'; fb.textContent=j.why+' Try another.'; if($('#dcIn')) $('#dcIn').select(); return; }
  dcSettle(j,false,x);
}
function dcTap(s,f){
  pluck(OPEN[s]+f); boardG.vib(s); if(!DC.on) return; var p=DC.L[DC.i],ok=pcOf(s,f)===p.pcs[0];
  if(ok){ nkNote(s,f,true,Date.now()-DC.shown>12000); boardG.orb('a',{s:s,f:f,kind:'found',label:NAMES[p.pcs[0]]}); boardG.burst(s,f); } else boardG.flash(s,f,NAMES[pcOf(s,f)]);
  dcTry({s:s,f:f});
}
function dcSettle(j,late,x){
  if(!DC.on) return; dcStop(); var p=DC.L[DC.i],rec=dgRec(DG.day,'c'),top=$('#dgTop'); if(rec.t.length!==DC.i) return dcAsk();   /* answered in another tab */ rec.t.push(j?j.lv:-1); rec.a[rec.t.length-1]=j?j.id:''; persist();
  var fm=$('#dgTop .dg-form'); if(fm) fm.remove(); var tm=$('#dgTop .dg-time'); if(tm) tm.remove(); var fb=$('#dgTop .dg-say'),a=$('#dgTop .acts'); a.innerHTML='';
  fb.className='dg-say '+(j?'good':'bad'); fb.textContent=j?DC_LV[j.lv].e+' '+DC_LV[j.lv].n+', '+DC_LV[j.lv].p+' points. '+j.name+'.'+(j.why?' '+j.why:''):(late?'Time is up.':'Skipped.');
  if(j&&p.kind!=='neck'){ var c=p.kind==='scale'?null:dcChord(x); if(c) dgPlay(c.r,c.q); else { var s=dcScale(x); SCL[s.k].iv.concat(12).forEach(function(i,n){ pluck(48+s.r+i,n*.16,.6); }); } }
  /* something to take home: a rarer answer, or for a blank an easy one as well */
  var all=dcAll(p),r=srand(DG.n*31+DC.i*977+5); r(); r(); function ex(lv){ var l=all.filter(function(o){ return o.lv===lv; }); return l.length?l[Math.floor(r()*l.length)]:null; }
  var hi=ex(3),lo=ex(0),say=[]; if(!j&&lo) say.push('An easy one: '+dcTell(p,lo)+'.'); if(hi&&(!j||j.lv<3)) say.push('A deep cut: '+dcTell(p,hi)+'.'); if(say.length) top.insertBefore(dgEl('p','dg-tip',say.join(' ')),a);
  if(p.kind==='neck'&&boardG) all.forEach(function(o){ if(j&&j.id==='@'+o.x.s+','+o.x.f) return; boardG.orb('x'+o.x.s+','+o.x.f,{s:o.x.s,f:o.x.f,kind:'ghost',label:NAMES[p.pcs[0]]}); });
  var n=mkBtn(a,DC.i<6?'Next question':'See your score','primary',dcAsk); n.addEventListener('keydown',function(e){ if(e.repeat) e.preventDefault(); }); n.focus({preventScroll:true});   /* an Enter key still held from the answer must not skip the explanation */
}
function dcTell(p,o){
  if(p.kind==='neck') return o.name.replace(/^[^,]*, /,''); if(p.kind==='scale') return o.name; var c=dcChord(o.x); return o.name+' ('+dgSpell(c.r,DG_Q[c.q]).join(' ')+')';
}
function dcDone(){ if(!dgOver(DG.day,'c')) dgFinish('c',1); dcEnd(); }
function dcEnd(){
  $('#v-daily').classList.remove('dg-ask');
  dgBoard(false); var rec=dgRec(DG.day,'c'),top=$('#dgTop'),s=dcScore(rec.t),n=rec.t.filter(function(x){ return x===3; }).length; top.innerHTML=''; $('#dgBot').innerHTML=''; $('#dgLead').textContent=''; if(!dgOver(DG.day,'c')) dgFinish('c',1);
  var box=dgEl('div','reveal'); $('#dgBot').appendChild(box); box.appendChild(dgEl('h3','',s+' of 700'));
  box.appendChild(dgEl('p','',n?n+(n===1?' deep cut':' deep cuts')+' today.':(s?'No deep cuts today. Look for sevenths, ninths and roots with a sharp or flat.':'A blank sheet today. Tomorrow has seven new ones.')));
  var ol=dgEl('ol','dg-res'); DC.L.forEach(function(p,i){ var t=rec.t[i],li=dgEl('li'); li.appendChild(dgEl('span','q',p.text)); li.appendChild(dgEl('span','a',t>=0?dcAnswer(rec.a[i])+' '+DC_LV[t].e+' '+DC_LV[t].p:'No answer, 0')); ol.appendChild(li); }); box.appendChild(ol);
  dgAfter(box,dcShareText(rec));
}
function dcAnswer(id){
  var m=/^@([0-5]),(\d+)$/.exec(id||''); if(m) return +m[2]?'Fret '+m[2]+', '+SNAME[+m[1]]+' string':'Open '+SNAME[+m[1]]+' string';
  m=/^#(\d+) (.*)$/.exec(id||''); if(m&&+m[1]<12&&Object.prototype.hasOwnProperty.call(DC_CQ,m[2])) return dgChord(+m[1],m[2]);
  m=/^~(\d+) (.*)$/.exec(id||''); if(m&&+m[1]<12&&Object.prototype.hasOwnProperty.call(SCL,m[2])) return dgChord(+m[1],dcMinor(m[2])?'m':'').replace(/m$/,'')+' '+m[2]; return '';
}
function dcShareText(rec){ return 'fretRoad Deep Cuts, '+dgDate(DG.day)+': '+dcScore(rec.t)+' of 700'+(rec.calm?' (no timer)':'')+'\n'+rec.t.map(function(x){ return x<0?'✖️':DC_LV[x].e; }).join('')+'\n'+DG_URL+'#deepcuts'; }
