/* Easier versions of hard chords (barres and wide stretches), for the sandbox's chord shapes.
   Strings run LOW to HIGH here, as in chords.js (E A D G B e); -1 = muted, 0 = open.
   Three kinds of easier version, best first:
   - a capo and an open shape: the same chord, every string rings, the capo does the barre;
   - the top strings of the full shape: the same notes, a thinner sound, no full barre;
   - a hand-picked swap for a few chords (an open Gm, a Bm7 for Bm).
   Each one carries "kept": a rough share of the full chord's sound, so a player knows what they trade. */
var EASY_SWAPS={
  'Gm':[{frets:'xx0333',name:'Open Gm (four strings)',why:'The open D string does the work of the barre.',kept:80}],
  'Bm':[{frets:'x20202',name:'Bm7 (open strings)',why:'Two fingers and two open strings. It adds a soft A on top of Bm.',kept:70}],
  'F#m':[{frets:'xx4220',name:'F#m7 (open high E)',why:'Three fingers, no barre. The open high E adds a gentle seventh.',kept:70}],
  'B':[{frets:'x2444x',name:'B, three-finger version',why:'Ring finger flat across three strings, index on the A string. No full barre.',kept:80}]
};
var EASY_STR=['low E','A','D','G','B','high E'];
function easyParse(s){ return s.split('').map(function(ch){return ch==='x'?-1:+ch}); }
/* What makes a shape hard: a barre (one finger flat across three or more strings with nothing open beneath it),
   a stretch (the fingers cover more than four frets), or more than four fingers. */
function easyHardness(frets){
  var fr=[]; frets.forEach(function(f,i){ if(f>0) fr.push({i:i,f:f}); });
  if(!fr.length) return {barre:false,barreLen:0,stretch:false,span:0,fingers:0,hard:false};
  var lo=Math.min.apply(null,fr.map(function(x){return x.f})), hi=Math.max.apply(null,fr.map(function(x){return x.f}));
  var atLo=fr.filter(function(x){return x.f===lo}), a=atLo[0].i, z=atLo[atLo.length-1].i, barreLen=0;
  var openInside=false; for(var i=a;i<=z;i++) if(frets[i]===0) openInside=true;
  if(atLo.length>=2&&!openInside) barreLen=z-a+1;
  if(barreLen>=3&&fr.length<=4&&frets.indexOf(0)>-1) barreLen=0;   /* D, A, Dmaj7: open strings ring and there is a finger for every note */
  /* one finger can lie flat over lo from string a to z */
  var fingers=barreLen?fr.length-atLo.length+1:fr.length;
  var span=hi-lo, barre=barreLen>=3, stretch=span>=4;
  return {barre:barre,barreLen:barreLen,stretch:stretch,span:span,fingers:fingers,hard:barre||stretch||fingers>4};
}
function easyPcs(frets){ var out=[]; frets.forEach(function(f,i){ if(f>=0) out.push((LOW_OPEN[i]+f)%12); }); return out; }
function easyBassPc(frets){ for(var i=0;i<6;i++) if(frets[i]>=0) return (LOW_OPEN[i]+frets[i])%12; return null; }
function easyStrings(frets){ return frets.filter(function(f){return f>=0}).length; }
/* does a voicing still say the chord? root and third (or the sus note) must ring, and every colour note (7th, 6th, 9th) too; only the fifth may go */
function easyHasChord(frets,c){
  var pcs=easyPcs(frets), ivs=CHORD_Q[c.q], fifth=(c.root+7)%12;
  return ivs.every(function(iv){ var pc=(c.root+iv)%12; return pcs.indexOf(pc)>-1||(pc===fifth&&ivs.length>2); });
}
function easyKept(frets,c,full){
  var k=100-10*Math.max(0,easyStrings(full)-easyStrings(frets));
  if(easyBassPc(frets)!==c.root) k-=10;
  if(easyPcs(frets).indexOf((c.root+7)%12)<0) k-=8;
  return Math.max(60,Math.min(95,Math.round(k/5)*5));
}
function easyWhy(frets){
  var h=easyHardness(frets), parts=[];
  if(h.barreLen===2) parts.push('the index finger holds just two strings'); else if(h.barreLen>=3) parts.push('a small barre over '+h.barreLen+' thin strings');
  else parts.push('no barre');
  parts.push((['','one finger','two fingers','three fingers','four fingers'][h.fingers])||h.fingers+' fingers');
  if(h.span<=2) parts.push('no stretch');
  var s=parts.join(', '); return s.charAt(0).toUpperCase()+s.slice(1)+'.';
}
/* easyVersions('F', [1,3,3,2,1,1]) -> [{name,frets,capo,kept,why,sound}] ; empty when the shape is already easy */
function easyVersions(sym,full){
  var c=typeof sym==='string'?parseChord(sym):sym; if(!c||!full) return [];
  if(typeof tuningId==='function'&&tuningId()!=='std') return [];
  if(!easyHardness(full).hard) return [];
  var out=[], key=SHARP_NAMES[c.root]+c.q;
  function add(v){ if(out.some(function(o){return o.frets.join()===v.frets.join()&&o.capo===v.capo})) return; out.push(v); }
  /* 1. capo + an open shape that is itself easy */
  for(var cp=1;cp<=7&&out.length<1;cp++){
    var r=(c.root-cp+12)%12, s=OPEN_SHAPES[SHARP_NAMES[r]+c.q]||OPEN_SHAPES[FLAT_NAMES[r]+c.q];
    if(!s) continue; var base=easyParse(s); if(easyHardness(base).hard||base.indexOf(0)<0) continue;
    var shapeName=(OPEN_SHAPES[SHARP_NAMES[r]+c.q]?SHARP_NAMES[r]:FLAT_NAMES[r])+c.q;
    add({name:'Capo '+cp+' + open '+shapeName+' shape',frets:base.map(function(f){return f<0?-1:f+cp}),capo:cp,kept:95,
      why:'Clamp a capo across fret '+cp+' and finger a plain open '+shapeName+'. The capo does the barre for you.',
      sound:'The same chord on every string, just voiced a little higher.'});
  }
  /* 2. the top four, then the top three strings of the full shape */
  [2,3].forEach(function(from){
    var f=full.map(function(x,i){return i<from?-1:x}); if(easyStrings(f)<3||!easyHasChord(f,c)) return;
    var h=easyHardness(f); if(h.stretch||h.fingers>4||h.barreLen>3) return;   /* a small barre over the three thin strings is fine */
    var n=6-from; add({name:(n===4?'Top four strings':'Top three strings'),frets:f,capo:0,kept:easyKept(f,c,full),why:easyWhy(f),
      sound:'The same notes, minus the low '+(from===2?'E and A strings':'E, A and D strings')+', so it sounds lighter.'+(easyBassPc(f)!==c.root?' The lowest note is not the root, which softens it a little more.':'')});
  });
  /* 3. hand-picked swaps */
  (EASY_SWAPS[key]||[]).forEach(function(w){ add({name:w.name,frets:easyParse(w.frets),capo:0,kept:w.kept,why:w.why,sound:'A close cousin of the full chord rather than the same notes.'}); });
  out=out.filter(function(v){return v.kept>=70});   /* keep at least ~70% of the full sound */
  out.sort(function(a,b){return b.kept-a.kept});
  return out;
}

/* ---- sandbox wiring: an "Easier version" picker under Chord type and Shape ---- */
function easyList(){ var sh=typeof currentShape==='function'?currentShape():null; return sh?easyVersions(sandboxChordSym(),sh.frets):[]; }
function easyFill(){
  var sel=$('#sEasy'); if(!sel) return; var prevName=sel.value===''?'':((sel.options[sel.selectedIndex]||{}).dataset||{}).name||'', list=easyList(), sh=currentShape(); sel.innerHTML='';
  function opt(v,t){ var e=document.createElement('option'); e.value=v; e.textContent=t; sel.appendChild(e); }
  if(!list.length){ opt('',typeof tuningId==='function'&&tuningId()!=='std'?'Only in standard tuning':(sh&&easyHardness(sh.frets).hard?'None on file for this one':'Not needed: no barre or stretch')); sel.disabled=true; return; }
  sel.disabled=false; opt('','Off: the full chord');
  list.forEach(function(v,i){ opt(String(i),v.name+' · '+v.kept+'%'); sel.lastChild.dataset.name=v.name; });
  if(prevName) list.forEach(function(v,i){ if(v.name===prevName) sel.value=String(i); });   /* keep the same kind of version, else Off */
}
function easyCurrent(){ var sel=$('#sEasy'); if(!sel||sel.disabled||sel.value==='') return null; return easyList()[+sel.value]||null; }
function easyNote(v,full){
  var n=$('#sEasyNote'); if(!n) return; n.innerHTML='';
  if(!v){ if(full&&easyList().length){ var h=easyHardness(full); n.textContent=(h.barre?'This shape needs a barre':'This shape needs a wide stretch')+'. Pick an easier version above to see a beginner-friendly way to play it.'; } return; }
  var t=document.createElement('strong'); t.textContent=v.name; n.appendChild(t);
  var m=document.createElement('span'); m.className='easy-meter'; m.setAttribute('aria-label','Keeps about '+v.kept+'% of the full sound');
  var bar=document.createElement('i'); bar.style.width=v.kept+'%'; m.appendChild(bar); n.appendChild(m);
  var k=document.createElement('span'); k.className='easy-kept'; k.textContent='Keeps about '+v.kept+'% of the sound'; n.appendChild(k);
  [v.why,v.sound].forEach(function(s){ var p=document.createElement('p'); p.textContent=s; n.appendChild(p); });
}
/* draw an easy version: fretted notes as usual, the capo as a bar across the neck */
function easyDraw(board,v,c,label){
  board.clearOrbs(); board.clearLinks();
  if(v.capo){ board.link([0,v.capo],[5,v.capo],'',true); var bar=document.querySelector('#boardS .links .link:last-child'); if(bar) bar.classList.add('capo'); }
  v.frets.forEach(function(f,i){ var s=5-i; if(f<0){ board.mute(s); return; } var pc=pcOf(s,f);
    board.orb('s'+s+','+f,{s:s,f:f,label:label?label(pc):NAMES[pc],kind:pc===c.root?'root':'tone'}); });
}
