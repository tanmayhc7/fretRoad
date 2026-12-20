/* Song picks: songs the player can play with the chords they already know, in the music they like, at their tempo.
   Runs on this device from a built-in list, so it spends no tokens. "Ask the coach for more" is the only part that uses the model.
   save.picks = {genre:'en'|'bw'|'both', known:[chord symbols] (null = worked out from progress)}
   The list holds song titles, artists and chord progressions only (no lyrics). Bollywood entries use the four-chord versions
   that beginner lessons teach; the film recording may sit in another key, so a capo matches it. Tempos marked approx are a
   comfortable starting tempo, not a measured one. */
var SP_GENRES=[['en','English and Hollywood'],['bw','Bollywood and Hindi'],['both','Both']];
var SP_SONGS=[
  /* English, pop, rock, film */
  {t:"Knockin' on Heaven's Door",a:'Bob Dylan',f:'Pat Garrett and Billy the Kid',g:'en',ch:'G D Am:8 G D C:8',bpm:69},
  {t:'Stand By Me',a:'Ben E. King',f:'Stand By Me',g:'en',ch:'G:8 Em:8 C D G:8',bpm:118,note:'Capo 2 for the original key.'},
  {t:'Shallow',a:'Lady Gaga and Bradley Cooper',f:'A Star Is Born',g:'en',ch:'Em D G:8 C G D:8',bpm:96,note:'Simplified verse and pre-chorus.'},
  {t:'Let It Be',a:'The Beatles',g:'en',ch:'C:2 G:2 Am:2 F:2 C:2 G:2 F:2 C:2',bpm:72},
  {t:'Take Me Home, Country Roads',a:'John Denver',g:'en',ch:'G Em D C',bpm:82,note:'Capo 2 for the original key.'},
  {t:'Riptide',a:'Vance Joy',g:'en',ch:'Am G C:8',bpm:102},
  {t:'A Horse with No Name',a:'America',g:'en',ch:'Em D',bpm:123,note:'Two-chord simplification.'},
  {t:'Brown Eyed Girl',a:'Van Morrison',g:'en',ch:'G C G D',bpm:150},
  {t:'Three Little Birds',a:'Bob Marley',g:'en',ch:'A D A E',bpm:74},
  {t:'Sweet Home Alabama',a:'Lynyrd Skynyrd',g:'en',ch:'D:2 C:2 G:4',bpm:98},
  {t:'Zombie',a:'The Cranberries',g:'en',ch:'Em C G D',bpm:84},
  {t:'Every Breath You Take',a:'The Police',g:'en',ch:'G:8 Em:8 C D G:8',bpm:117,note:'Simplified chords.'},
  {t:'Wonderwall',a:'Oasis',g:'en',ch:'Em G D A',bpm:87,note:'Capo 2. Simplified from Em7, G, Dsus4, A7sus4.'},
  {t:"I'm Yours",a:'Jason Mraz',g:'en',ch:'G D Em C',bpm:150,note:'Capo 4 for the original key.'},
  {t:'Bad Moon Rising',a:'Creedence Clearwater Revival',g:'en',ch:'D A:2 G:2 D:4',bpm:179},
  {t:'Someone Like You',a:'Adele',g:'en',ch:'G Bm Em C',bpm:67,note:'Capo 2 for the original key.'},
  /* Bollywood and Hindi film (easy versions) */
  {t:'Tum Hi Ho',a:'Arijit Singh',f:'Aashiqui 2',g:'bw',ch:'Em C G D',bpm:70,approx:true},
  {t:'Kabira',a:'Tochi Raina and Rekha Bhardwaj',f:'Yeh Jawaani Hai Deewani',g:'bw',ch:'G D Em C',bpm:75,approx:true},
  {t:'Ilahi',a:'Arijit Singh',f:'Yeh Jawaani Hai Deewani',g:'bw',ch:'G D Em C',bpm:100,approx:true},
  {t:'Tera Ban Jaunga',a:'Akhil Sachdeva and Tulsi Kumar',f:'Kabir Singh',g:'bw',ch:'G D Em C',bpm:75,approx:true},
  {t:'Kaise Hua',a:'Vishal Mishra',f:'Kabir Singh',g:'bw',ch:'Em C G D',bpm:70,approx:true},
  {t:'Jeena Jeena',a:'Atif Aslam',f:'Badlapur',g:'bw',ch:'G D Em C',bpm:80,approx:true},
  {t:'Khairiyat',a:'Arijit Singh',f:'Chhichhore',g:'bw',ch:'Em C G D',bpm:70,approx:true},
  {t:'Phir Le Aaya Dil',a:'Arijit Singh',f:'Barfi!',g:'bw',ch:'Em C G D',bpm:70,approx:true},
  {t:'Tera Hone Laga Hoon',a:'Atif Aslam',f:'Ajab Prem Ki Ghazab Kahani',g:'bw',ch:'G D Em C',bpm:85,approx:true},
  {t:'Roobaroo',a:'A. R. Rahman',f:'Rang De Basanti',g:'bw',ch:'G C D Em',bpm:105,approx:true},
  {t:'Hasi Ban Gaye',a:'Ami Mishra',f:'Hamari Adhuri Kahani',g:'bw',ch:'C G Am F',bpm:70,approx:true},
  {t:'Raabta',a:'Arijit Singh',f:'Agent Vinod',g:'bw',ch:'C G Am F',bpm:85,approx:true},
  {t:'Hawayein',a:'Arijit Singh',f:'Jab Harry Met Sejal',g:'bw',ch:'C G Am F',bpm:80,approx:true},
  {t:'Agar Tum Saath Ho',a:'Arijit Singh and Alka Yagnik',f:'Tamasha',g:'bw',ch:'C G Am F',bpm:70,approx:true},
  {t:'Dil Diyan Gallan',a:'Atif Aslam',f:'Tiger Zinda Hai',g:'bw',ch:'C G Am F',bpm:75,approx:true},
  {t:'Pehla Nasha',a:'Udit Narayan and Sadhana Sargam',f:'Jo Jeeta Wohi Sikandar',g:'bw',ch:'C F G Am',bpm:85,approx:true},
  {t:'Tum Se Hi',a:'Mohit Chauhan',f:'Jab We Met',g:'bw',ch:'D A Bm G',bpm:80,approx:true}
];
/* chords offered in the "chords I can play" editor */
var SP_CHORDS=['C','D','E','G','A','Am','Em','Dm','E7','A7','D7','G7','B7','C7','F','Bm','F#m','C#m','Bb'];
var SP={open:false};
function spPrefs(){ var P=save.picks; if(!P||typeof P!=='object') P=save.picks={}; if(!SP_GENRES.some(function(g){ return g[0]===P.genre; })) P.genre=null;
  if(P.known!==null&&P.known!==undefined&&!Array.isArray(P.known)) P.known=null;
  if(Array.isArray(P.known)&&P.known.some(function(x){ return typeof x!=='string'||!parseChord(x); })) P.known=P.known.filter(function(x){ return typeof x==='string'&&parseChord(x); });  /* a hand-edited backup */
  return P; }
function spSongChords(s){ var out=[]; ctParseChords(s.ch,4).forEach(function(c){ if(out.indexOf(c.sym)<0) out.push(c.sym); }); return out; }
/* chords worked out from progress, until the player edits the list themselves */
function spGuessKnown(){
  var k={},add=function(a){ a.forEach(function(x){ k[x]=1; }); };
  if(isPassed(24)) add(['Em']); if(isPassed(25)) add(['Am','C','G','D','E','A']);
  if(isPassed(3)) add(['A']); if(isPassed(4)) add(['Am']);
  if(coreStarted()) add(['C','D','E','G','A','Am','Em','Dm']);   /* the core chapters are for players who already strum open chords */
  if(save.best&&save.best.open>=7) add(['C','D','E','G','A','Am','Em','Dm']);
  if(CHAPTERS.length>4&&chapterDone(4)) add(['F','Bm']);
  return SP_CHORDS.filter(function(c){ return k[c]; });
}
function spKnown(){ var P=spPrefs(); return Array.isArray(P.known)?P.known:spGuessKnown(); }
/* the same chord under another name counts (A#/Bb); a 7th chord is close enough to its triad only if the player knows the 7th */
function spSame(a,b){ var x=parseChord(a),y=parseChord(b); return !!(x&&y&&x.root===y.root&&x.q===y.q&&x.bass===y.bass); }
function spKnows(sym,known){ return known.some(function(k){ return spSame(k,sym); }); }
/* best clean tempo from the coach's take log, else null */
function spComfy(){ var M=save.coach&&Array.isArray(save.coach.log)?save.coach.log:[],b=0; M.forEach(function(t){ if(t&&t.clean&&t.bpm>b) b=t.bpm; }); return b||null; }
function spMatch(){
  var P=spPrefs(),known=spKnown(),g=P.genre||'both';
  var list=SP_SONGS.filter(function(s){ return g==='both'||s.g===g; }).map(function(s){ var cs=spSongChords(s),miss=cs.filter(function(c){ return !spKnows(c,known); }); return {s:s,cs:cs,miss:miss}; });
  var comfy=spComfy(),near=function(x){ return comfy?Math.abs(x.s.bpm-comfy):x.s.bpm; };
  return {ready:list.filter(function(x){ return !x.miss.length; }).sort(function(a,b){ return near(a)-near(b); }),
          one:list.filter(function(x){ return x.miss.length===1; }).sort(function(a,b){ return near(a)-near(b); }),known:known,comfy:comfy};
}
function spHasEasy(sym){ if(typeof easyVersions!=='function'||typeof chordShape!=='function') return false; try{ var sh=chordShape(sym); return !!(sh&&easyVersions(sym,sh.frets||sh).length); }catch(e){ return false; } }
function spDraw(){
  var host=$('#spRoot'); if(!host) return; var P=spPrefs(); host.innerHTML=''; host.className='gcard sp';
  var h=document.createElement('h2'); h.textContent='Songs you can play'; host.appendChild(h);
  var sub=document.createElement('p'); sub.className='jsub'; host.appendChild(sub);
  if(!P.genre){ sub.textContent='What do you like to listen to? Picks use the chords you know, at your tempo.';
    var r=document.createElement('div'); r.className='row sp-genres'; host.appendChild(r);
    SP_GENRES.forEach(function(g){ mkBtn(r,g[1],'',function(){ spSetGenre(g[0]); }); }); return; }
  var m=spMatch(); sub.textContent=(m.known.length?'With '+m.known.join(', '):'Tell us which chords you can play')+(m.comfy?' · your clean tempo so far: '+m.comfy+' bpm':'')+'.';
  var bar=document.createElement('div'); bar.className='row sp-bar'; host.appendChild(bar);
  var sel=document.createElement('select'); sel.id='spGenre'; sel.setAttribute('aria-label','Music you like');
  SP_GENRES.forEach(function(g){ var o=document.createElement('option'); o.value=g[0]; o.textContent=g[1]; if(g[0]===P.genre) o.selected=true; sel.appendChild(o); });
  sel.addEventListener('change',function(){ spSetGenre(sel.value); }); bar.appendChild(sel);
  var eb=mkBtn(bar,SP.open?'Done':'Chords I can play','',function(){ SP.open=!SP.open; spDraw(); }); eb.setAttribute('aria-expanded',SP.open?'true':'false');
  if(typeof aiConfigured==='function'&&aiConfigured()) mkBtn(bar,'Ask the coach for more','quiet',spAskCoach);
  if(SP.open) spEditor(host,m.known);
  spList(host,'Ready now',m.ready,m.comfy,false);
  spList(host,'One new chord away',m.one.slice(0,8),m.comfy,true);
  if(!m.ready.length&&!m.one.length){ var e=document.createElement('p'); e.className='empty'; e.textContent='Nothing here yet. Add the chords you can play, or try both kinds of music.'; host.appendChild(e); }
  var fine=document.createElement('p'); fine.className='jsub sp-fine'; fine.textContent=P.genre==='en'?'Chords are the common open-chord versions.':'Bollywood picks use the easy four-chord versions most beginner lessons teach, and their tempos are a starting point. The film recording may be in another key: put on a capo to match it.'; host.appendChild(fine);
}
function spEditor(host,known){
  var box=document.createElement('div'); box.className='sp-edit chips'; box.setAttribute('role','group'); box.setAttribute('aria-label','Chords I can play'); host.appendChild(box);
  SP_CHORDS.forEach(function(c){ var on=spKnows(c,known),b=document.createElement('button'); b.className='sp-chord'+(on?' on':''); b.textContent=c; b.setAttribute('aria-pressed',on?'true':'false');
    b.addEventListener('click',function(){ var P=spPrefs(),k=spKnown().slice(),i=-1; k.forEach(function(x,j){ if(spSame(x,c)) i=j; }); if(i>-1) k.splice(i,1); else k.push(c); P.known=SP_CHORDS.filter(function(x){ return k.indexOf(x)>-1; }); persist(); spDraw(); var f=document.querySelectorAll('#spRoot .sp-chord')[SP_CHORDS.indexOf(c)]; if(f) f.focus(); });
    box.appendChild(b); });
}
function spList(host,label,items,comfy,showMiss){
  if(!items.length) return; var h=document.createElement('h3'); h.className='sp-h'; h.textContent=label; host.appendChild(h);
  var grid=document.createElement('div'); grid.className='songgrid sp-grid'; host.appendChild(grid);
  items.forEach(function(x){ var s=x.s,c=document.createElement('div'); c.className='songcard sp-card';
    var t=document.createElement('h3'); t.textContent=s.t; c.appendChild(t);
    var meta=document.createElement('p'); meta.className='meta'; meta.textContent=s.a+(s.f?' · '+s.f:'')+' · '+(s.approx?'start around ':'')+s.bpm+' bpm'; c.appendChild(meta);
    var chips=document.createElement('div'); chips.className='chips'; x.cs.forEach(function(sym){ var i=document.createElement('i'); i.textContent=sym; if(x.miss.indexOf(sym)>-1) i.className='sp-new'; chips.appendChild(i); }); c.appendChild(chips);
    var notes=[]; if(showMiss&&x.miss[0]) notes.push('New chord: '+x.miss[0]+(spHasEasy(x.miss[0])?'. The Sandbox chord view has an easier version.':'.'));
    var st=spStart(s,comfy); if(st<s.bpm) notes.push('Your tempo ladder starts at '+st+' bpm.'); if(s.note) notes.push(s.note);
    if(notes.length){ var n=document.createElement('p'); n.className='jsub'; n.textContent=notes.join(' '); c.appendChild(n); }
    var a=document.createElement('div'); a.className='acts'; c.appendChild(a);
    mkBtn(a,'Practise with the coach','primary',function(){ spPractise(s,comfy); });
    grid.appendChild(c); });
}
/* start the ladder at the player's clean tempo when the song is faster than that */
function spStart(s,comfy){ var ls=typeof ctLadderStart==='function'?Math.min(s.bpm,ctLadderStart(s.bpm)):s.bpm;
  if(!comfy) return ls; return Math.max(30,Math.min(s.bpm,comfy<s.bpm?comfy:Math.max(ls,s.bpm-6))); }  /* a new song starts a little under full tempo even when the player is already faster */
function spPractise(s,comfy){
  if(typeof coachNew!=='function') return;
  coachNew({title:s.t+' · '+s.a,chords:s.ch,beatsPerChord:4,bpm:s.bpm,start:spStart(s,comfy),timeSig:'4/4'});
  location.hash='coach';
}
function spSetGenre(g){ var P=spPrefs(); P.genre=g; persist();
  var words={en:'English and Hollywood songs',bw:'Bollywood and Hindi film songs',both:'both English/Hollywood and Bollywood/Hindi songs'}[g];
  if(typeof coachRemember==='function') coachRemember(['music taste: '+words]);
  spDraw(); }
function spAskCoach(){
  var m=spMatch(),P=spPrefs(),g={en:'English or Hollywood',bw:'Bollywood or Hindi film',both:'English, Hollywood, Bollywood or Hindi'}[P.genre||'both'];
  var msg='Suggest five '+g+' songs I can play with only these chords: '+(m.known.join(', ')||'the open chords')+(m.comfy?'. My clean tempo so far is '+m.comfy+' bpm':'')+'. Skip these, I already have them: '+SP_SONGS.filter(function(s){ return P.genre==='both'||s.g===P.genre; }).map(function(s){ return s.t; }).join(', ')+'. For each, give the chords in order and a starting tempo, then ask which one to set up.';
  location.hash='coach';
  addEventListener('hashchange',function f(){ removeEventListener('hashchange',f); if(location.hash==='#coach'&&typeof coachSend==='function') coachSend(msg); });
}
