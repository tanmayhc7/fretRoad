/* Chord symbols: parsing, notes, guitar shapes and change difficulty. Strings are listed LOW to HIGH (E A D G B e). */
var NOTE_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
var SHARP_NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FLAT_NAMES=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
var LOW_OPEN=[40,45,50,55,59,64];
var CHORD_Q={ '':[0,4,7], 'm':[0,3,7], '7':[0,4,7,10], 'm7':[0,3,7,10], 'maj7':[0,4,7,11], 'sus2':[0,2,7], 'sus4':[0,5,7], '5':[0,7], 'dim':[0,3,6], 'aug':[0,4,8],
  '6':[0,4,7,9], 'm6':[0,3,7,9], 'add9':[0,4,7,14], '9':[0,4,7,10,14], 'm9':[0,3,7,10,14], 'dim7':[0,3,6,9], 'm7b5':[0,3,6,10], '7sus4':[0,5,7,10] };
function pcFromName(s){
  var m=/^([A-Ga-g])([#b♯♭]?)$/.exec(s); if(!m) return null;
  var pc=NOTE_PC[m[1].toUpperCase()]; if(m[2]==='#'||m[2]==='♯') pc++; else if(m[2]) pc--; return (pc+12)%12;
}
function normQuality(q){
  q=q.replace(/[()]/g,'').replace(/^maj$/i,'').replace(/^M$/,'').replace(/^min$|^-$/,'m').replace(/^M7$|^Maj7$|^maj7$|^Δ7?$/,'maj7').replace(/^min7$|^-7$/,'m7').replace(/^dom7$/,'7')
    .replace(/^sus$/,'sus4').replace(/^\+$/,'aug').replace(/^°$/,'dim').replace(/^ø$/,'m7b5').replace(/^2$/,'sus2').replace(/^4$/,'sus4').replace(/^7sus$/,'7sus4').replace(/^add2$/,'add9').replace(/^min(6|9)$/,'m$1').replace(/^°7$/,'dim7').replace(/^ø7$/,'m7b5');
  if(CHORD_Q.hasOwnProperty(q)) return q;
  return null;
}
/* a chord we have no shape for is shown as the nearest one inside it: E7#9 as E7, Cmaj9 as Cmaj7, C6/9 as C6 */
function nearQuality(q){
  q=q.replace(/[()]/g,'').replace(/^min/,'m').replace(/^-/,'m');
  if(/^m6/.test(q)) return 'm6'; if(/^m(7|9|11|13)/.test(q)) return 'm7'; if(/^m(?!aj)/.test(q)) return 'm';
  if(/^(maj|M)(7|9|11|13)/.test(q)) return 'maj7'; if(/^(maj6|6)/.test(q)) return '6';
  if(/^(7|9|11|13)sus/.test(q)) return '7sus4'; if(/^(7|9|13)(\+|#5)|^aug|^\+/.test(q)) return 'aug'; if(/^(7|9|11|13)/.test(q)) return '7';
  if(/^dim/.test(q)) return 'dim'; if(/^sus2/.test(q)) return 'sus2'; if(/^sus/.test(q)) return 'sus4'; return '';
}
/* parseChord('F#m7/C#') -> {sym,root,q,bass,tones} or null. */
function parseChord(sym){
  var m=/^([A-G][#b♯♭]?)([^\/]*)(?:\/([A-G][#b♯♭]?))?$/.exec(sym.trim().replace('6/9','69')); if(!m) return null;
  var root=pcFromName(m[1]); if(root===null) return null;
  var q=normQuality(m[2]); if(q===null) q=nearQuality(m[2]);
  var bass=m[3]?pcFromName(m[3]):null;
  return {sym:sym.trim(),root:root,q:q,bass:bass,tones:CHORD_Q[q].map(function(i){return (root+i)%12}),exact:normQuality(m[2])!==null};
}
function chordSym(c,flats){var N=flats?FLAT_NAMES:SHARP_NAMES; return N[c.root]+c.q+(c.bass!==null?'/'+N[c.bass]:'');}
function transposeChord(sym,semis,flats){var c=parseChord(sym); if(!c) return sym; var N=flats?FLAT_NAMES:SHARP_NAMES; c.root=(c.root+semis+120)%12; if(c.bass!==null) c.bass=(c.bass+semis+120)%12;
  if(!c.exact){ var m=/^[A-G][#b♯♭]?(m?6\/9|[^\/]*)/.exec(sym.trim()); return N[c.root]+(m?m[1]:c.q)+(c.bass!==null?'/'+N[c.bass]:''); } /* keep extensions we have no shape for (7b9, maj9, 13...) */
  return chordSym(c,flats);}
/* Open shapes: 6 digits low to high, x = muted */
var OPEN_SHAPES={
  'C':'x32010','Cmaj7':'x32000','C7':'x32310','Cadd9':'x32030','C6':'x32210',
  'D':'xx0232','Dm':'xx0231','D7':'xx0212','Dmaj7':'xx0222','Dsus4':'xx0233','Dsus2':'xx0230','Dm7':'xx0211','D5':'xx023x',
  'E':'022100','Em':'022000','E7':'020100','Em7':'020000','Emaj7':'021100','E5':'022xxx','Esus4':'002200','E7sus4':'020200',
  'A':'x02220','Am':'x02210','A7':'x02020','Am7':'x02010','Amaj7':'x02120','Asus4':'x02230','Asus2':'x02200','A5':'x022xx','Aadd9':'x02420','A6':'x02222',
  'G':'320003','G7':'320001','Gmaj7':'320002','G6':'320000','Gsus4':'330013','G5':'355xxx','Gadd9':'320203',
  'B7':'x21202','Bm':'x24432','Em6':'022020',
  'A9':'x02423','Am9':'x02413',
  'F':'133211','Fmaj7':'xx3210','Fm':'133111','F7':'131211'
};
/* Movable shapes as offsets from the barre fret r. */
var E_SHAPES={'':[0,2,2,1,0,0],'m':[0,2,2,0,0,0],'7':[0,2,0,1,0,0],'m7':[0,2,0,0,0,0],'maj7':[0,2,1,1,0,0],'sus4':[0,2,2,2,0,0],'sus2':[0,2,4,4,0,0],'5':[0,2,2,null,null,null],'6':[0,2,2,1,2,0],'m6':[0,2,2,0,2,0],'dim':[0,1,2,0,null,null],'7sus4':[0,2,0,2,0,0]};
var A_SHAPES={'':[null,0,2,2,2,0],'m':[null,0,2,2,1,0],'7':[null,0,2,0,2,0],'m7':[null,0,2,0,1,0],'maj7':[null,0,2,1,2,0],'sus4':[null,0,2,2,3,0],'sus2':[null,0,2,2,0,0],'5':[null,0,2,2,null,null],'6':[null,0,2,2,2,2],'m6':[null,0,2,2,1,2],'dim':[null,0,1,2,1,null],'m7b5':[null,0,1,0,1,null],'add9':[null,0,2,4,2,0],'9':[null,0,-1,0,0,0],'m9':[null,0,-2,0,0,0],'dim7':[null,0,1,2,1,2],'aug':[null,0,3,2,2,1],'7sus4':[null,0,2,0,3,0]};
var E_SHAPES_X={'aug':[0,3,2,1,1,0],'add9':[0,2,4,1,0,0],'9':[0,2,0,1,0,2],'m9':[0,2,0,0,0,2],'m7b5':[0,null,0,0,-1,null],'dim7':[0,1,2,0,2,null]};
function shapeFromOffsets(off,r){return off.map(function(o){return o===null?-1:r+o});}
function offsetsFit(off,r){return off.every(function(o){return o===null||r+o>=0});}  /* a shape that dips below its root fret cannot start at the nut */
/* Slash chords people meet most, low to high; anything else is worked out by slashShape */
var SLASH_SHAPES={'G/B':'x20003','D/F#':'200232','C/E':'032010','Am/G':'302210','C/G':'332010','D/A':'x00232','A/E':'002220','F/C':'x33211','A/C#':'x42220','E/G#':'422100','C/B':'x22010','Em/D':'xx0000','G/D':'xx0003','G/F#':'2x0003','F/G':'3x3211','G#/C':'x31114','A7/C#':'x42223'};
/* put the named bass note on a low string under one of the chord's own shapes; null when no hand could reach it */
function slashShape(c){
  var t=SLASH_SHAPES[SHARP_NAMES[c.root]+c.q+'/'+SHARP_NAMES[c.bass]]; if(t) return t.split('').map(function(ch){return ch==='x'?-1:+ch});
  var plain={sym:c.sym,root:c.root,q:c.q,bass:null,tones:c.tones,exact:c.exact}, best=null;
  chordShapeOptions(plain).forEach(function(o){
    for(var b=0;b<3;b++) for(var oct=0;oct<=12;oct+=12){
      var f=o.frets.slice(), bf=(c.bass-LOW_OPEN[b]%12+12)%12+oct; if(bf>12) continue; for(var i=0;i<b;i++) f[i]=-1; f[b]=bf;
      var have={}, on=[]; f.forEach(function(x,i){ if(x<0) return; on.push(i); if(i!==b) have[(LOW_OPEN[i]+x)%12]=1; }); if(on.length<3) continue;
      if(!c.tones.every(function(pc){return have[pc]||pc===c.bass||pc===(c.root+7)%12})) continue;
      if(on.some(function(i){return i!==b&&LOW_OPEN[i]+f[i]<=LOW_OPEN[b]+bf})) continue;
      var fr=f.filter(function(x){return x>0}), lo=fr.length?Math.min.apply(null,fr):0, hi=fr.length?Math.max.apply(null,fr):0, open=f.indexOf(0)>=0;
      if(hi-lo>3||(open?fr.length:1+fr.filter(function(x){return x>lo}).length)>4) continue;
      var score=hi+(6-on.length)*.5; if(!best||score<best.score) best={score:score,f:f};
    }
  });
  return best?best.f:null;
}
/* chordShape(sym) -> {frets:[6], base, barre, open} ; frets -1 = muted, 0 = open. */
function chordShape(sym){
  var c=typeof sym==='string'?parseChord(sym):sym; if(!c) return null;
  if(c.bass!==null&&c.bass!==undefined&&c.bass!==c.root){ var sl=slashShape(c); if(sl) return mkShape(sl,c); }
  var key=SHARP_NAMES[c.root]+c.q, fkey=FLAT_NAMES[c.root]+c.q;
  var s=OPEN_SHAPES[key]||OPEN_SHAPES[fkey];
  if(s) return mkShape(s.split('').map(function(ch){return ch==='x'?-1:+ch}),c);
  var cands=[];
  var re=(c.root-4+12)%12, ra=(c.root-9+12)%12;
  function cand(off,r){ if(off) cands.push(shapeFromOffsets(off,offsetsFit(off,r)?r:r+12)); }
  cand(E_SHAPES[c.q],re); cand(A_SHAPES[c.q],ra);
  if(!cands.some(function(f){return maxFret(f)<=12})) cand(E_SHAPES_X[c.q],re);
  if(!cands.length) return null;
  cands.sort(function(a,b){return maxFret(a)-maxFret(b)});
  return mkShape(cands[0],c);
}
function maxFret(f){return Math.max.apply(null,f)}
function mkShape(frets,c){
  var fr=frets.filter(function(x){return x>0}), lo=fr.length?Math.min.apply(null,fr):0;
  var barre=false; if(lo>0&&frets.indexOf(0)<0){var a=frets.indexOf(lo),z=frets.lastIndexOf(lo); barre=z-a>=3;}
  return {frets:frets,base:Math.max(1,lo>4?lo:1),barre:barre,lo:lo,open:lo===0||frets.indexOf(0)>=0};
}
function chordShapeNotes(sh){var out=[]; sh.frets.forEach(function(f,i){if(f>=0) out.push(LOW_OPEN[i]+f)}); return out;}
/* How hard is the change a -> b?  Counts fingers that must move, and finds a finger that can stay put. */
function changeInfo(a,b){
  var sa=chordShape(a), sb=chordShape(b); if(!sa||!sb) return {moves:null,anchor:null,hard:false,tip:'No shape on file for one of these chords.'};
  var moves=0, anchor=null;
  for(var i=0;i<6;i++){
    var fa=sa.frets[i], fb=sb.frets[i];
    if(fb>0){ if(fa===fb){ if(!anchor) anchor={string:i,fret:fb}; } else moves++; }
  }
  var names=['low E','A','D','G','B','high E'];
  var tip;
  if(anchor) tip='Keep your finger on the '+names[anchor.string]+' string, fret '+anchor.fret+'. It does not move.';
  else if(sa.barre||sb.barre) tip='Slide the whole shape. Let the barre finger lead.';
  else tip='No shared finger. Lift everything and land all fingers together.';
  return {moves:moves,anchor:anchor,hard:moves>=3&&!anchor,tip:tip};
}
/* All shapes we know for a chord: its open shape (if any) plus movable E-shape and A-shape barres that fit on the first 12 frets. */
function chordShapeOptions(sym){
  var c=typeof sym==='string'?parseChord(sym):sym; if(!c) return []; var out=[], key=SHARP_NAMES[c.root]+c.q, fkey=FLAT_NAMES[c.root]+c.q, s=OPEN_SHAPES[key]||OPEN_SHAPES[fkey];
  if(s) out.push({name:'Open',frets:s.split('').map(function(ch){return ch==='x'?-1:+ch})});
  var re=(c.root-4+12)%12, ra=(c.root-9+12)%12, eo=E_SHAPES[c.q]||E_SHAPES_X[c.q], ao=A_SHAPES[c.q];
  function add(name,off,r){ if(!off||!offsetsFit(off,r)) return; var f=shapeFromOffsets(off,r); if(maxFret(f)>12) return; if(out.some(function(o){return o.frets.join()===f.join()})) return; out.push({name:name,frets:f}); }
  add(re===0?'E-shape (open)':'E-shape barre',eo,re); add(ra===0?'A-shape (open)':'A-shape barre',ao,ra);
  return out;
}
