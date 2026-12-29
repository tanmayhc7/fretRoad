/* A play-along for every step of the daily routine: hear how the step should sound, see where to play it, and read how to tell
   that yours is right. The sound is made on the device (a plucked string whose pitch can bend, wobble and slide), never a recording.
   Where a step's demo comes from, first match wins:
   1. the coach wrote one with the step ([[demo: ...]] inside the step, kept in day.demos), or was asked for one ("Ask my coach");
   2. the Daily warm-up step plays the exercise the app picked for today;
   3. the step's own words are read on the device (sdInfer): bends, vibrato, slides, hammer-ons, scales, chords, strum patterns.
   So plans made before demos existed get them too. A step none of these can read says so instead of playing something unrelated.
   Notation (sdParse):  "60 bpm; Plain note: G5*2 | Quarter-tone bend: G5b1/4*3 | With vibrato: G5b1/4~*4"
     <string><fret> with strings E A D G B e (E thick low, e thin high); *n = beats (1 when left out); - = rest; + = together (A3+B1);
     after the fret: b1/4 b1/2 b1 b2 = bend by that many whole steps, add r to release it; ~ gentle vibrato, ~~ wide;
     h hammer-on, p pull-off, / slide, each from the note before;  (Am) down-strum, (Am)u up-strum, (Am)x muted chuck.
     "| Name: ..." starts a named part. "ring;" after the tempo lets picked notes ring on. */
var SD={open:'',day:'',shut:false,play:null,timer:0,raf:0,nodes:[],bufs:{},click:null,loop:false,only:-1,at:-1,cur:-1,bpm:0,bpmKey:'',used:null,run:false,drawn:'',host:null,board:null,busy:'',fail:''};
if(window.__FRETROAD_TEST) window.__FRETROAD_TEST.SD=SD;
var SD_ROW={e:0,B:1,G:2,D:3,A:4,E:5}, SD_MAXF=17;
var SD_STEP={'1/4':.25,'¼':.25,'1/2':.5,'½':.5,'3/4':.75,'1':1,'1.5':1.5,'2':2,'':1};

/* ---------- notation -> {bpm, ring, phrases:[{name, ev:[{len, notes:[{s,f}], bend, rel, vib, t, up, mute, chord}]}]} or null ---------- */
function sdParse(txt){
  var D={bpm:60,ring:false,phrases:[]},s=String(txt||'').replace(/\s+/g,' ').trim(),n=0,beats=0,bad=false,head;
  while((head=/^(?:(\d{2,3}) ?bpm|(ring)) ?[;,] ?/i.exec(s))){ if(head[1]) D.bpm=Math.max(30,Math.min(200,+head[1])); else D.ring=true; s=s.slice(head[0].length); }
  s.split('|').forEach(function(part){
    part=part.trim(); if(!part) return; var m=/^([^:|]{1,60}): +/.exec(part),P={name:m?m[1].trim():'',ev:[]}; if(m) part=part.slice(m[0].length);
    part.split(' ').forEach(function(tok){ if(!tok) return; var e=sdTok(tok,P.ev[P.ev.length-1]); if(!e){ bad=true; return; } P.ev.push(e); n++; beats+=e.len; });
    if(P.ev.some(function(e){ return e.notes.length; })) D.phrases.push(P);
  });
  return bad||!D.phrases.length||D.phrases.length>12||n>160||beats*60/D.bpm>90?null:D;
}
function sdTok(tok,prev){
  var L=/^(.+?)(?:\*(\d{1,2}(?:\.\d+)?|\.\d+))?$/.exec(tok),b=L[1],len=L[2]===undefined?1:+L[2],m; if(!(len>0&&len<=16)) return null;
  var e={len:len,notes:[],bend:0,rel:false,vib:0,t:'',up:false,mute:false,chord:''};
  if(b==='-') return e;
  if((m=/^\(([^()]+)\)([ux]?)$/.exec(b))){ var sh=sdShape(m[1]); if(!sh) return null; e.chord=m[1]; e.up=m[2]==='u'; e.mute=m[2]==='x'; e.notes=sh; return e; }
  var ps=b.split('+'); if(ps.length>6) return null;
  for(var i=0;i<ps.length;i++){
    m=/^([eBGDAE])(\d{1,2})(?::[0-4x])?(?:b(1\/4|1\/2|3\/4|1\.5|[12¼½])?(r?))?([hp\/]?)(~{0,2})$/.exec(ps[i]); if(!m||+m[2]>SD_MAXF) return null;
    var s=SD_ROW[m[1]]; if(e.notes.some(function(x){ return x.s===s; })) return null; e.notes.push({s:s,f:+m[2]});
    if(/b/.test(ps[i])){ if(!+m[2]) return null; e.bend=SD_STEP[m[3]||'']*2; e.rel=!!m[4]; } e.t=m[5]; e.vib=m[6].length;
  }
  /* a legato note needs a note before it on the same string */
  if(e.t&&(e.notes.length>1||!prev||prev.notes.length!==1||prev.notes[0].s!==e.notes[0].s||prev.notes[0].f===e.notes[0].f)) e.t='';
  return e;
}
/* a chord's sounding notes, low string first, or null when there is no shape for that exact symbol. Demos sound and draw in standard tuning */
function sdShape(sym){
  if(!/^[A-G]/.test(sym)) return null; var c=parseChord(sym); if(!c||!c.exact) return null; var sh=chordShapeStd(c); if(!sh) return null;
  var o=[]; sh.frets.forEach(function(f,i){ if(f>=0) o.push({s:5-i,f:f}); }); return o;
}

/* ---------- a step's words -> notation, for plans without demos ---------- */
var SD_NUM={'1':0,'2':1,'3':2,'4':3,'5':4,'6':5,'first':0,'second':1,'third':2,'fourth':3,'fifth':4,'sixth':5}, SD_LET='eBGDAE';
var SD_KEY='([A-G])(#|♯|b|♭| ?-?sharp| ?-?flat)?';
function sdPc(l,a){ return pcFromName(l+(!a?'':(/#|♯|sharp/.test(a)?'#':'b'))); }
/* {demo: notation, note: what was assumed} or null */
function sdInfer(text){
  var raw=drPlain(text).replace(/[’`]/g,"'"),bm=TP_BPM.exec(raw),bpm=bm?Math.max(40,Math.min(160,+bm[1])):0;
  raw=raw.replace(/\b(?:no|without)\s+(?:any\s+)?(?:bend(?:s|ing)?|vibrato|slid(?:es|ing))\b/gi,' ');
  raw=raw.replace(/\b(?:Major|Minor|Pentatonic|Blues|Natural|Harmonic|Melodic|Dorian|Mixolydian|Phrygian|Lydian|Locrian|Scale|Box|Mode)\b/g,function(x){ return x.toLowerCase(); });
  /* palm muting is not a dead strum, and neither is one string kept quiet */
  var palm=/palm[- ]?mut/i.test(raw); raw=raw.replace(/palm[- ]?mut(?:ed|ing|e|es)?/gi,' ');
  var t=raw.toLowerCase(),out=null,note='';
  /* "fret 5 up to fret 9", "the 8th fret (index)": the words between two frets say nothing about which frets */
  raw=raw.replace(/\b(?:up|down|back) to\b/gi,'to').replace(/\b(\d{1,2}(?:st|nd|rd|th)? frets?|frets? \d{1,2}) \([^()\d]{1,40}\)/gi,'$1');
  /* the picking fingers P-I-M-A are not chords */
  raw=raw.replace(/\bP[- ]?I[- ]?M(?:[- ]?[AIM])*\b/g,' ');
  /* strings: "G string", "low E and A strings", "3rd string", "string 3" */
  var str=[],m,re=/\b(low |high |thin |thick )?([A-Ga-g])(?=[ -]strings?\b|(?:\s*(?:,|and\b|&|to\b)\s*(?:the\s+)?(?:low |high )?[A-Ga-g]\b)+[ -]strings?\b)/g;
  while((m=re.exec(raw))){ var L=m[2].toUpperCase(),q=(m[1]||'').trim(); if(m[2]==='a'&&!q&&!/(?:\bthe|\band|,|&)\s*$/.test(raw.slice(0,m.index))&&/^ strings?\b/.test(raw.slice(re.lastIndex))) continue; /* "pick a string" */ var r=L==='E'?(/high|thin/.test(q)||(!q&&m[2]==='e')?0:5):SD_LET.indexOf(L); if(r>=0&&str.indexOf(r)<0) str.push(r); }
  if(!str.length&&(m=/\b(?:([1-6])(?:st|nd|rd|th)|(first|second|third|fourth|fifth|sixth)) string\b/.exec(t)||/\bstring ([1-6])\b/.exec(t))) str.push(SD_NUM[m[1]||m[2]]);
  /* frets: "5th fret", "fret 5", "frets 5 and 7", "5th to 7th fret" */
  var fr=[],span=false; function addF(x){ x=+x; if(x>=0&&x<=SD_MAXF&&fr.indexOf(x)<0) fr.push(x); }
  if((m=/\bfrets?\s+(\d{1,2})((?:\s*(?:-|–|to|and|,|&)\s*(?:the\s+)?(?:fret\s+)?\d{1,2})*)/.exec(t))){ addF(m[1]); (m[2].match(/\d+/g)||[]).forEach(addF); span=/^\s*(?:-|–|to)\s*(?:the\s+)?(?:fret\s+)?\d+$/.test(m[2]); }
  if(!fr.length&&(m=/\b(\d{1,2})(?:st|nd|rd|th)?(?:[ -]frets?)?(?:\s*(-|–|to|and|&)\s*(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?)?[ -]frets?\b/.exec(t))){ addF(m[1]); if(m[3]) addF(m[3]); span=!!m[3]&&/-|–|to/.test(m[2]); }
  /* anything else between the two: "from the 8th fret with your pinky to the 5th fret" */
  if(!span){ var fx=/\b(\d{1,2})(?:st|nd|rd|th)[ -]fret\b|\bfret (\d{1,2})\b/g; while((m=fx.exec(t))) addF(m[1]||m[2]); }
  var legato=/hammer|pull[- ]?off|\btrill/.test(t); if(legato&&/\bopen\b/.test(t)) addF(0);
  /* scales: "A minor pentatonic box 1", "C major scale" */
  var sc=new RegExp('\\b'+SD_KEY+'[ -]+(major pentatonic|minor pentatonic|pentatonic minor|pentatonic major|pentatonic|minor blues|major blues|blues|natural minor|harmonic minor|melodic minor|dorian|mixolydian|phrygian|lydian|locrian|major|minor|maj|min)\\b(?: (scale|box|mode))?').exec(raw);
  if(!sc&&(m=new RegExp('\\b'+SD_KEY+'m pentatonic\\b').exec(raw))) sc=[m[0],m[1],m[2],'minor pentatonic'];
  /* "major scale in G", "minor pentatonic box 1 in E": the key after the name */
  if(!sc){ var after=new RegExp('\\b(major pentatonic|minor pentatonic|pentatonic|minor blues|major blues|blues|natural minor|harmonic minor|melodic minor|dorian|mixolydian|phrygian|lydian|locrian|major|minor)(?: (scale|mode))?(?:,? box [1-5],?)?,? (?:in|of|on) (?:the key of )?'+SD_KEY+'(?![A-Za-z#♯♭]| string)').exec(raw);
    if(after&&(after[2]||!/^(major|minor)$/.test(after[1]))&&!(/blues/.test(after[1])&&!after[2]&&!/\b(?:box|scale|solo|lick|lead|improvis)/.test(t)))   /* "12-bar blues in A" is a chord progression */
      sc=[after[0],after[3],after[4],after[1],after[2]||'scale']; }
  if(sc&&/^(major|minor|maj|min)$/.test(sc[3])&&!sc[4]) sc=null;
  var kind=null,root=null; if(sc){ root=sdPc(sc[1],sc[2]); kind={'pentatonic minor':'minor pentatonic','pentatonic':'minor pentatonic','pentatonic major':'major pentatonic','minor blues':'blues','minor':'natural minor','min':'natural minor','maj':'major'}[sc[3]]||sc[3]; }
  else if(/pentatonic/.test(t)){ root=9; kind=/major pentatonic/.test(t)?'major pentatonic':'minor pentatonic'; note='Your step does not name a key, so this is in A.'; }
  var box=(m=/\b(?:box|position|shape) ?([1-5])\b/.exec(t))||(m=/\b([1-5])(?:st|nd|rd|th) (?:box|shape|pattern)\b/.exec(t))?+m[1]:(m=/\b(first|second|third|fourth|fifth) (?:box|shape|pattern)\b/.exec(t))?SD_NUM[m[1]]+1:1;

  var bend=/\bbend/.test(t),vib=/vibrato/.test(t),slide=/\b(slide|slides|sliding)\b/.test(t),ham=/hammer/.test(t),pull=/pull[- ]?off/.test(t),trill=/\btrill/.test(t);
  if(bend||vib||slide||ham||pull||trill){
    var quarter=/(quarter|¼|1\/4)[ -]?(tone|step|note bend)|quarter bend|blues curl|\bcurl/.test(t),more=/\bstep and a half|\bone and a half (?:steps|tones)|\b1(?:\.5| ?1\/2|½)[ -]?(?:steps?|tones?)/.test(t),half=!more&&/(half|½|1\/2)(?:[ -]a)?[ -]?(tone|step)|semitone|half bend/.test(t);
    var amt=quarter?.25:(half?.5:(more?1.5:1)),how=quarter?'1/4':(half?'1/2':(more?'1.5':'1')),given=fr.filter(function(f){ return f>0; }),s=str.length?str[0]:2,base=root!==null&&/pentatonic|blues/.test(kind)?((root-4+12)%12||12):5;
    var f=given.length?given[0]:(quarter?base:(bend||vib?base+2:base)); if(f>12&&!given.length) f-=12;
    var N=function(x){ return SD_LET[s]+x; };
    if(!str.length||!given.length) note=sdSpotNote(str.length,given.length,s,f);
    var up=given.length>1&&given[1]!==f?given[1]:Math.min(SD_MAXF,f+2);
    if(legato&&fr.indexOf(0)>=0){ up=given.length?given[0]:2; if(!slide&&!bend&&!vib) f=0; if(!given.length) note=str.length?'':'Your step does not name a string, so this uses the '+SNAME[s]+' string.'; }
    else if(given.length===1&&!bend&&!vib){ if(f>2&&new RegExp('to (?:the )?(?:fret )?'+f+'\\b|to (?:the )?'+f+'(?:st|nd|rd|th)\\b').test(t)) up=f-2; if(!note) note='Your step names one fret, so this uses fret '+up+' for the other.'; }
    var lo=Math.min(f,up),hi=Math.max(f,up),P=[];
    if(bend){
      var tgt=f+Math.round(amt*2),wide=/wide/.test(t);
      P.push('Plain note, no bend: '+N(f)+'*2');
      if(quarter){ if(f+1<=SD_MAXF) P.push('One fret up, too far: '+N(f+1)+'*2'); }
      else if(tgt<=SD_MAXF) P.push('The note to reach: '+N(tgt)+'*2');
      P.push((quarter?'Quarter-tone':(half?'Half-step':(more?'Step-and-a-half':'Whole-step')))+' bend: '+N(f)+'b'+how+'*3');
      if(/release/.test(t)) P.push('Bend and release: '+N(f)+'b'+how+'r*4');
      if(vib) P.push('Bend, then '+(wide?'wide':'gentle')+' vibrato: '+N(f)+'b'+how+(wide?'~~':'~')+'*4');
    } else if(vib) P.push('Plain note: '+N(f)+'*2',(/wide/.test(t)?'Wide':'Gentle')+' vibrato: '+N(f)+(/wide/.test(t)?'~~':'~')+'*4');
    if(slide) P.push('Slide up: '+N(lo)+' '+N(hi)+'/*2','Slide down: '+N(hi)+' '+N(lo)+'/*2');
    if(ham) P.push('Hammer-on: '+N(lo)+' '+N(hi)+'h '+N(lo)+' '+N(hi)+'h');
    if(pull) P.push('Pull-off: '+N(hi)+' '+N(lo)+'p '+N(hi)+' '+N(lo)+'p');
    if(trill) P.push('Trill: '+N(lo)+'*.5 '+[1,2,3,4].map(function(){ return N(hi)+'h*.5 '+N(lo)+'p*.5'; }).join(' '));
    out=(bpm||60)+' bpm; '+P.join(' | ');
  }
  else if(kind){
    /* "in open position": one octave inside the first four frets */
    var low=/\b(?:open|first|1st) position\b/.test(t)&&!/\bbox\b/.test(t),run=low?sdLowScale(root,kind):sdScale(root,kind,box); if(!run) return null;
    var seq=run.concat(run.slice(0,-1).reverse()).map(function(x){ return SD_LET[x.s]+x.f+(/quarter[- ]notes?|(?:one|1) note (?:per|a|each|every) (?:beat|click)/.test(t)?'*1':(/sixteenth|16th/.test(t)?'*.25':'*.5')); }).join(' '),nm=NAMES[root]+' '+kind+(low?', open position':/pentatonic|blues/.test(kind)?', box '+box:'');
    out=(bpm||72)+' bpm; '+nm+', up and down: '+seq;
    if(/solo|improvis|lick|phras|jam/.test(t)&&/^(minor pentatonic|blues)$/.test(kind)){ var o=(root-4+12)%12; if(o+3<=SD_MAXF) out+=' | One example phrase: B'+o+'*.5 B'+(o+3)+'*.5 B'+o+'*.5 G'+(o+2)+'*.5 G'+o+'*.5 G'+(o+2)+'*.5 D'+(o+2)+'~*3'; }
  }
  else if(/\bopen strings\b/.test(t)&&!fr.length&&!/chord|strum|alternate|down[- ]?up|travis|finger ?-?(?:pick|style)|arpeggi/.test(t)){
    var os=/open strings\s*[:(,]?\s*((?:(?:low |high )?[A-Ga-g]\b[\s,\-–]*(?:and\s+)?){2,8})/.exec(raw),ol=os?(os[1].match(/\b[A-Ga-g]\b/g)||[]):[];
    var or=ol.length>1?ol.map(function(x,i){ return x==='e'||(x==='E'&&i===ol.length-1&&i>0)?0:SD_LET.indexOf(x.toUpperCase()); }):(str.length?str:[5,4,3,2,1,0]); if(or.some(function(x){ return x<0; })) return null;
    out=(bpm||60)+' bpm; Open strings: '+or.map(function(x){ return SD_LET[x]+'0'; }).join(' ');
  }
  else if(/spider|chromatic|1[- ,]+2[- ,]+3[- ,]+4\b/.test(t)&&!/chord/.test(t)){
    var o2=fr.length&&fr[0]>0&&fr[0]<=12?fr[0]:1,rows=str.length?str:[5,4,3]; out=(bpm||60)+' bpm; '+rows.map(function(x){ return [0,1,2,3].map(function(i){ return SD_LET[x]+(o2+i)+'*.5'; }).join(' '); }).join(' | ');
  }
  else {
    var ch=sdChords(raw),pat=sdPattern(raw),muted=/\bmuted (?:strum|string|chord|stroke|hit|scratch|down|up|eighth|sixteenth|quarter)|\bchuck|\bchk\b|\bscratch(?:es|ing)? strum/.test(t); if(palm) note='The demo rings without palm muting. Rest the side of your picking hand on the strings by the bridge to make each stroke short and thick.';
    /* a small triad on three named strings is not the full chord: leave that one to the coach */
    if(/\btriads?\b/.test(t)&&/\bstrings?\b/.test(t)) return null;
    var two=/\bevery (?:2|two) beats\b|\b(?:2|two) beats (?:each|per chord|a chord|on each)\b/.test(t)&&!pat?[['D',1],['D',1]]:null;
    /* "one strum per bar", "two strums each", "strum once" */
    var few=/\b(one|two|1|2|a single)(?: slow| long| full)? (?:down[- ]?)?strums? (?:(?:per|a|on|for|every|in) )?(?:each|every|per|a|bar|chord|measure)\b(?! beat)/.exec(t)||/\bstrum(?: (?:it|each(?: chord| one)?|the chord|every chord))? (once|twice)\b(?! (?:per|a|every|each) beat)/.exec(t);
    if(few&&!pat&&!two){ var whole=/\b(?:3\/4|6\/8)\b|\bwaltz/.test(t)?3:4,nn=/two|2|twice/.test(few[1])?2:1; two=nn===2?[['D',whole/2],['D',whole/2]]:[['D',whole]]; }
    if(ch.length){
      if(/travis|finger ?-?pick|fingerstyle/.test(t)||/arpeggi/.test(t)){ var tr=/travis/.test(t); out=(bpm||60)+' bpm; ring; '+ch.map(function(c){ return c+': '+sdPicked(c,tr); }).join(' | '); }
      else out=(bpm||70)+' bpm; '+ch.map(function(c){ return c+': '+(pat||two||sdPlain(t)).map(function(p){ return p[0]==='-'?'-*'+p[1]:'('+c+')'+(muted||p[0]==='X'?'x':(p[0]==='U'?'u':''))+'*'+p[1]; }).join(' '); }).join(' | ');
    }
    else if(pat||muted||/\bstrum/.test(t)){
      note=(note?note+' ':'')+'Your step does not name a chord, so this uses Em.'; out=(bpm||70)+' bpm; Strum: '+(pat||sdPlain(t)).map(function(p){ return p[0]==='-'?'-*'+p[1]:'(Em)'+(muted||p[0]==='X'?'x':(p[0]==='U'?'u':''))+'*'+p[1]; }).join(' ');
    }
    else if(/alternate pick|down[- ]?up pick|\bdown-up-down/.test(t)){ var a=SD_LET[str.length?str[0]:2]+(fr[0]||0); out=(bpm||60)+' bpm; Down, up, down, up: '+[1,2,3,4,5,6,7,8].map(function(){ return a+'*.5'; }).join(' '); }
    else if(str.length&&fr.length){ if(span&&fr.length===2){ var a0=fr[0],b0=fr[1]; fr=[]; for(var q0=a0;a0<=b0?q0<=b0:q0>=b0;q0+=a0<=b0?1:-1) fr.push(q0); } out=(bpm||60)+' bpm; '+str.map(function(x){ return fr.map(function(y){ return SD_LET[x]+y; }).join(' '); }).join(' '); }
  }
  return out&&sdParse(out)?{demo:out,note:note}:null;
}
function sdSpotNote(hasS,hasF,s,f){ return 'Your step does not name a '+(!hasS&&!hasF?'spot':(hasS?'fret':'string'))+', so this uses the '+SNAME[s]+' string, fret '+f+'.'; }
/* pentatonic and blues boxes (two notes a string, plus the blue note), and one octave of any seven-note scale from the low E string */
function sdScale(root,kind,box){
  var K=SCL[kind]; if(!K) return null; var iv=K.iv,five=/pentatonic|blues/.test(kind),o=[],r=(root-4+12)%12,s,f,i;
  if(five){
    /* boxes are counted on the minor shape; a major pentatonic shares them with its relative minor, three frets lower */
    var maj=/^major/.test(kind),mr=(r-(maj?3:0)+12)%12,mi=[0,3,5,7,10],start=mr+mi[box-1];
    var set=iv.map(function(x){ return (root+x)%12; }),pent=mi.map(function(x){ return (mr+4+x)%12; });
    /* the same box an octave lower or higher when it does not fit on the neck */
    var fit=function(st){ var q=[],m=40+st,k; if(st<0) return null; for(s=5;s>=0;s--){ k=0; while(k<2){ f=m-OPEN[s]; if(f>SD_MAXF||(f<0&&set.indexOf(m%12)>=0)) return null; if(pent.indexOf(m%12)>=0){ q.push({s:s,f:f}); k++; } else if(set.indexOf(m%12)>=0) q.push({s:s,f:f}); m++; }
      if(set.indexOf(m%12)>=0&&pent.indexOf(m%12)<0&&m-OPEN[s]<=SD_MAXF){ q.push({s:s,f:m-OPEN[s]}); m++; } } return q; };
    /* the picture shows 12 frets: a place where the whole box is on it comes first */
    var c=[fit(start),fit(start-12),fit(start+12)].filter(Boolean); return c.filter(function(q){ return q.every(function(n){ return n.f<=FRETS; }); })[0]||c[0]||null;
  }
  if(r+3>SD_MAXF) return null; s=5;
  for(i=0;i<=iv.length;i++){ var mm=40+r+(i<iv.length?iv[i]:12); while(s>0&&mm-OPEN[s]>r+3&&mm>=OPEN[s-1]) s--; o.push({s:s,f:mm-OPEN[s]}); }
  return o;
}
/* one octave up from the lowest root, as low on the neck as it goes (open strings and the first four frets) */
function sdLowScale(root,kind){
  var K=SCL[kind]; if(!K) return null; var m0=40+(root-4+12)%12;
  return K.iv.concat([12]).map(function(x){ var m=m0+x,s=0; while(OPEN[s]>m) s++; return {s:s,f:m-OPEN[s]}; });
}
/* chord names in a sentence, in order, at most four different ones; words that only look like chords ("A", "E string") are left out */
function sdChords(raw){
  var t=raw.replace(new RegExp('\\b'+SD_KEY+' (major|minor)(?: chord)?\\b(?! (?:pentatonic|scale|blues))','g'),function(_,l,a,q){ return l+(a?(/#|♯|sharp/.test(a)?'#':'b'):'')+(q==='minor'?'m':''); })
    .replace(/\b(?:low |high )?[A-G](?:\s*(?:,|and\b|&|to\b)\s*(?:the\s+)?(?:low |high )?[A-G])*[ -]strings?\b/gi,' ').replace(/\bkey of [A-G][#b♯♭]?m?\b/g,' ').replace(/\b[DUX](?:[- ]*[DUX])+\b/g,function(x){ return /-|U|X/.test(x)&&!/^D( D)*$/.test(x)?' ':x; });
  var re=/(^|[\s(,\/→>-])([A-G][#b♯♭]?(?:maj7|maj9|m7b5|m7|m9|m6|m|dim7?|aug|sus[24]|add9|7sus4|[5679])?(?:\/[A-G][#b♯♭]?)?)(?=$|[\s),.;:!?→>\/-])/g,m,o=[];
  while((m=re.exec(t))){ re.lastIndex=m.index+m[0].length; var c=m[2];
    if(c==='A'){ var after=t.slice(re.lastIndex),before=t.slice(0,m.index+m[1].length); if(!/^\s*(?:$|[,.;:)→>\/-]|to\b|and\b|chord|barre|shape|at\b|[A-G](?![a-z])|\d)/.test(after)&&!/(?:\bto|\band|[A-G][#b♯♭]?m?7?|[,→>-])\s*$/.test(before)) continue; }
    if(o.indexOf(c)<0&&sdShape(c)) o.push(c); }
  return o.slice(0,4);
}
/* a plain bar of downstrokes in the step's own time signature */
function sdPlain(t){ return /\b6\/8\b/.test(t)?[1,2,3,4,5,6].map(function(){ return ['D',.5]; }):(/\b3\/4\b|\bwaltz/.test(t)?[1,2,3]:[1,2,3,4]).map(function(){ return ['D',1]; }); }
/* strokes with no rests written ("D D U U D U"): the hand keeps moving, so downs fall on the beats and ups between them */
function sdGrid(strokes,raw){
  if(/\b6\/8\b/.test(raw)&&strokes.length===6) return strokes.map(function(c){ return [c,.5]; });   /* one stroke per eighth is a whole bar of 6/8 */
  var bar=/\b(?:3\/4|6\/8)\b|\bwaltz/i.test(raw)?6:8,o=[]; strokes.forEach(function(c){ if((c==='D'&&o.length%2)||(c==='U'&&o.length%2===0)) o.push('-'); o.push(c); });
  if(o.length%2) o.push('-'); if(bar%o.length===0){ var one=o.slice(); while(o.length<bar) o=o.concat(one); } while(o.length%bar) o.push('-'); if(o.length>16) return null;
  return o.map(function(c){ return [c,.5]; });
}
/* "D-DU-UDU" (eighths) or "D DU UDU" (a gap is a longer strum) -> [[stroke, beats], ...] */
function sdPattern(raw){
  var m=/(?:^|[\s:("'])((?:[DUX-]){4,16})(?=$|[\s,.;)"'])/.exec(raw); if(m&&/U|X/.test(m[1])&&/D/.test(m[1])&&(m[1].length%4===0||/-/.test(m[1])||m[1].length===6)){ if(/DD|UU/.test(m[1])&&!/-|X/.test(m[1])){ var g=sdGrid(m[1].split(''),raw); if(g) return g; } return m[1].split('').map(function(c){ return [c,.5]; }); }
  if(/\bD\s+DU\s+UDU\b/.test(raw)) return 'D-DU-UDU'.split('').map(function(c){ return [c,.5]; });
  if((m=/(?:^|[\s:("'])([DUX](?:[ ,]+[DUX]){3,15})(?=$|[\s,.;)"'])/.exec(raw))&&/U/.test(m[1])&&/D/.test(m[1])) return sdGrid(m[1].match(/[DUX]/g),raw);
  if(/strum|chord/i.test(raw)&&(m=/\b(?:down|up)(?:(?:[\s,\-–]|\band\b|\bthen\b)+(?:down|up|rest)\b){2,15}/i.exec(raw))){
    var w=m[0].match(/down|up|rest/gi).map(function(x){ return x.charAt(0).toUpperCase(); });   /* rests spelled out: every word is an eighth */
    return w.indexOf('R')>=0?w.map(function(c){ return [c==='R'?'-':c,.5]; }):sdGrid(w,raw); }
  if(/down[- ]up/i.test(raw)&&/strum/i.test(raw)) return 'DUDUDUDU'.split('').map(function(c){ return [c,.5]; });
  return null;
}
/* one bar of picking for a chord: Travis (bass on every beat, thin strings between) or a rolling arpeggio */
function sdPicked(c,travis){
  var n=sdShape(c),L=function(x){ return SD_LET[x.s]+x.f; },top=n.filter(function(x){ return x.s<=2; }),low=n.filter(function(x){ return x.s>=3; }),b=low[0]||n[0],alt=low.filter(function(x){ return x!==b; })[0]||b;
  while(top.length<3) top.push(top[top.length-1]||b); /* low string first: G, B, e */
  return (travis?[b,top[1],alt,top[0],b,top[1],alt,top[0]]:[b,top[0],top[1],top[2],top[1],top[0]]).map(function(x){ return L(x)+'*.5'; }).join(' ');
}

/* ---------- today's Daily exercise, spelled out ---------- */
function sdWarmEx(){
  if(typeof exerciseFor!=='function'||!warmLevel()||!warmTrack()) return null; var w=warmData(),k=dayKey(),d=w.days.hasOwnProperty(k)&&!(w.pick&&w.pick.d===k)?warmFind(w.days[k]):null;
  return d||warmToday();
}
function sdWarmDemo(x){
  var D={bpm:tpStart('w:'+x.id,x.bpm)||50,ring:false,phrases:[]};
  function ev(notes,len,o){ var e={len:len,notes:notes,bend:0,rel:false,vib:0,t:'',up:false,mute:false,chord:''}; for(var k in o) e[k]=o[k]; return e; }
  try{
    if(x.anim) faParse(x.anim,{nofinger:x.nofinger}).forEach(function(p){ D.phrases.push({name:'',ev:p.steps.map(function(n){ return ev([{s:n.s,f:n.f,fin:n.fin}],1/(x.per||1),{t:n.t}); })}); });
    else if(x.pick){ var pk=x.pick,sl=pkParse(pk.kind,pk.pattern); D.ring=pk.kind!=='strum';
      pk.chords.filter(function(c,i,a){ return a.indexOf(c)===i; }).forEach(function(c){ var C=pkChord(c),all=pkSounding(C).map(function(n){ return {s:n.row,f:n.fret}; });
        D.phrases.push({name:c,ev:sl.map(function(q){
          if(q.parts) return ev(q.parts.map(function(p){ return pkPart(C,p); }).filter(Boolean).map(function(n){ return {s:n.row,f:n.fret}; }),1/pk.per,{});
          return q.t==='-'?ev([],1/pk.per,{}):ev(all,1/pk.per,{chord:c,up:q.t==='U',mute:q.t==='X',acc:q.acc}); })}); }); }
  }catch(e){ return null; }
  return D.phrases.length?D:null;
}

/* when the coach wrote this day */
function sdMade(day){ var w=cxWeek(); return +day.made||(w&&+w.made)||0; }
/* ---------- which demo a step gets: {D, note, src, how, check, warm} ---------- */
function sdFor(day,k,step){
  var made=sdMade(day),c=Array.isArray(day.demos)?day.demos[k]:null,D=c&&typeof c==='object'&&c.d?sdParse(c.d):null;
  /* play it at the tempo the player has reached */
  function pace(D){ D.at=D.bpm; var tp=sdTp(step,null,D); if(tp) D.bpm=tpStart(tp.key,tp.bpm,made); return D; }
  if(D) return {D:pace(D),note:'',src:'coach',how:c.how||'',check:c.check||''};
  if(sdIsPlainWarm(step)){ var x=sdWarmEx(); D=x&&sdWarmDemo(x); return D?{D:D,note:'',src:'warm',how:'',check:'',warm:x}:null; }
  var i=sdInfer(step.text); return i?{D:pace(sdParse(i.demo)),note:i.note,src:'words',how:'',check:''}:null;
}
/* the warm-up step that names no exercise of its own: the app fills in today's */
function sdIsPlainWarm(s){ return /\[\[open:warmup\b/i.test(s.text)||/^(?:(?:do )?(?:your |the )?daily )?warm[- ]?up(?: exercises?| routine)?[.!]?$/i.test(drPlain(s.text)); }
/* how to tell yours is right, from what the demo plays */
function sdChecks(D){
  var o=[],E=[]; D.phrases.forEach(function(p){ p.ev.forEach(function(e){ E.push(e); }); });
  function has(fn){ return E.filter(fn)[0]; } var N=function(n,x){ return NAMES[(OPEN[n.s]+n.f+(x||0))%12]; };
  var b=has(function(e){ return e.bend; }),v=has(function(e){ return e.vib; });
  if(b){ var n=b.notes[0],a=b.bend;
    if(a===.5) o.push('The bend should sound a little sour, between '+N(n)+' and '+N(n,1)+'. If it turns into a clean '+N(n,1)+' (the next fret), you pushed too far. If you hear no change, push a bit more.');
    else if(a%1===0) o.push('The bend should land exactly on '+N(n,a)+(n.f+a<=SD_MAXF?', the same sound as fret '+(n.f+a)+'. Play fret '+(n.f+a)+' first, then bend fret '+n.f+' until they match.':'.'));
    else o.push('The bend should stop between '+N(n,Math.floor(a))+' and '+N(n,Math.ceil(a))+'.'); }
  var lead=D.phrases[0].ev,run=lead.length>6&&!lead.some(function(e){ return e.chord||e.bend||e.vib; }); if(run&&(b||v)) o.unshift('Each note should ring until the next one starts, all equally loud and evenly spaced.');
  if(v) o.push(v.bend?'For the vibrato, reach the bend first, then ease it down and back up in small, even waves. The bend itself should not fade away.':'The vibrato should be slow, even waves that always come back to the same note. If the waves speed up or the note sounds out of tune, make them smaller.');
  if(has(function(e){ return e.t==='h'||e.t==='p'; })) o.push('The hammered or pulled note should be nearly as loud as the picked one, with no second pick.');
  if(has(function(e){ return e.t==='/'; })) o.push('The slide should be one unbroken sound that stops clean on the last fret. If it dies on the way, keep pressing while you move.');
  if(has(function(e){ return e.mute; })) o.push('A muted strum should be a dry "chk" with no note in it.');
  var ch=has(function(e){ return e.chord&&!e.mute; }); if(ch){ o.push('Every string of the chord should ring, with no buzz or dead string.'); if(D.phrases.length>1) o.push('Each new chord should land on beat 1. If it comes late, slow down until it does not.'); }
  if(!o.length) o.push(D.ring?'The notes should ring into each other, evenly spaced, with the bass a little louder.':'Each note should ring until the next one starts, all equally loud and evenly spaced.');
  return o;
}

/* ---------- sound ---------- */
/* a plucked string that rings about six seconds. Its exact pitch (a period of N-.5 samples) is known, so sdVoice can correct it: a quarter tone is only 50 cents */
function sdBuf(m,secs){
  var k=m+'/'+secs; if(SD.bufs[k]) return SD.bufs[k]; var ks=Object.keys(SD.bufs); if(ks.length>=24) delete SD.bufs[ks[0]]; /* about a megabyte each */
  var sr=ac.sampleRate,f=440*Math.pow(2,(m-69)/12),N=Math.max(2,Math.round(sr/f+.5)),len=Math.floor(sr*secs),b=ac.createBuffer(1,len,sr),d=b.getChannelData(0),line=new Float32Array(N),g=Math.pow(10,-3/(f*6)),prev=0,idx=0,mx=0,mean=0,i,j;
  for(i=0;i<N;i++){ prev=prev*.55+(Math.random()*2-1)*.45; line[i]=prev; mean+=prev/N; } for(i=0;i<N;i++) line[i]-=mean;
  for(j=0;j<len;j++){ var c=line[idx],n=line[(idx+1)%N]; d[j]=c; line[idx]=(c+n)*.5*g; idx=(idx+1)%N; if(Math.abs(c)>mx) mx=Math.abs(c); }
  if(mx>0) for(j=0;j<len;j++) d[j]/=mx;
  return SD.bufs[k]={b:b,fix:f*(N-.5)/sr};
}
/* semitones above the fretted note, x seconds into an event that lasts d seconds */
function sdOff(e,x,d){
  var v=0,at=Math.min(.18,d*.2),up=Math.min(.32,d*.3),S=function(q){ q=Math.max(0,Math.min(1,q)); return q*q*(3-2*q); };
  if(e.bend){ v=e.bend*S((x-at)/up); if(e.rel) v*=1-S((x-d*.55)/up); }
  if(e.vib){ var from=e.bend?at+up+.25:Math.min(.4,d*.25),deep=e.vib>1?.6:.3; if(e.bend) deep=Math.min(deep,e.bend*.6); if(x>from){ var w=deep*Math.min(1,(x-from)/.3)*(1-Math.cos(2*Math.PI*(e.vib>1?5.5:5)*(x-from)))/2; v+=e.bend?-w:w; } }
  return v;
}
/* one picked note at time `at`, with the legato notes that follow it: parts = [{e, x (start), d (length), off (semitones from the first)}] */
function sdVoice(midi,at,dur,vel,parts,dest){
  var B=sdBuf(midi,dur>2.2?7:3),s=ac.createBufferSource(),g=ac.createGain(),lp=ac.createBiquadFilter(); s.buffer=B.b; lp.type='lowpass'; lp.frequency.value=3800;
  var moves=parts&&parts.some(function(p){ return p.off||p.e.bend||p.e.vib; });
  if(moves){ var n=Math.max(2,Math.ceil(dur*200)),c=[];
    for(var i=0;i<n;i++){ var x=i/(n-1)*dur,j=0; while(j<parts.length-1&&x>=parts[j+1].x) j++; var p=parts[j],off=p.off;
      if(p.e.t==='/'&&j){ var from=parts[j-1].off,q=Math.min(1,(x-p.x)/Math.min(.2,p.d*.4)); off=from+Math.round((p.off-from)*q); }
      c[i]=B.fix*Math.pow(2,(off+sdOff(p.e,x-p.x,p.d))/12); }
    /* small steps, not setValueCurveAtTime: Chromium drops that curve when another value is set just before it */
    s.playbackRate.value=c[0]; for(i=0;i<n;i++) s.playbackRate.setValueAtTime(c[i],at+i/(n-1)*dur); }
  else s.playbackRate.value=B.fix;
  g.gain.setValueAtTime(vel,at); g.gain.setValueAtTime(vel,at+Math.max(.01,dur-.05)); g.gain.linearRampToValueAtTime(0,at+dur+.03);
  s.connect(lp); lp.connect(g); g.connect(dest||master); s.start(at); s.stop(at+dur+.05);
  SD.nodes.push(s); s.onended=function(){ var i=SD.nodes.indexOf(s); if(i>=0) SD.nodes.splice(i,1); };
}
/* lay the demo out in seconds: {ev:[{e, p, x, d}], secs}. A beat of silence between named parts, so they do not run together */
function sdLay(D,spb,only){
  var T={ev:[],secs:0},x=0; D.phrases.forEach(function(p,i){ if(only>=0&&i!==only) return; if(T.ev.length&&p.name&&!p.ev.some(function(e){ return e.chord; })&&!D.ring) x+=spb;
    p.ev.forEach(function(e){ T.ev.push({e:e,p:i,x:x,d:e.len*spb}); x+=e.len*spb; }); });
  T.secs=x; return T;
}
function sdSound(T,i,t0,ring){
  var v=T.ev[i],e=v.e,at=t0+v.x; if(!e.notes.length) return;
  if(e.chord){ var L=e.up?e.notes.slice().reverse().slice(0,4):e.notes; L.forEach(function(n,k){ sdVoice(OPEN[n.s]+n.f,at+k*.013,e.mute?.045:v.d,(e.mute?.3:.42)*(e.acc?1.35:1)); }); return; }
  if(e.t&&i&&T.ev[i-1].p===v.p) return; /* sounded by the picked note it belongs to */
  var parts=[{e:e,x:0,d:v.d,off:0}],dur=v.d,j=i+1; while(j<T.ev.length&&T.ev[j].e.t&&T.ev[j].p===v.p){ parts.push({e:T.ev[j].e,x:T.ev[j].x-v.x,d:T.ev[j].d,off:T.ev[j].e.notes[0].f-e.notes[0].f}); dur+=T.ev[j].d; j++; }
  var nx=j; e.notes.forEach(function(n){ var d=dur; if(ring){ for(j=nx;j<T.ev.length&&T.ev[j].p===v.p;j++) if(T.ev[j].e.notes.some(function(q){ return q.s===n.s; })) break; d=Math.max(dur,Math.min(2.5,(j<T.ev.length?T.ev[j].x:T.secs)-v.x)); }
    sdVoice(OPEN[n.s]+n.f,at,d,.75,parts); });
}
function sdTickAt(t){ var o=ac.createOscillator(),g=ac.createGain(); o.type='triangle'; o.frequency.value=930; g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.12,t+.003); g.gain.exponentialRampToValueAtTime(.0001,t+.06); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t+.08); SD.nodes.push(o); o.onended=function(){ var i=SD.nodes.indexOf(o); if(i>=0) SD.nodes.splice(i,1); }; }
/* play the open step's demo. only = one part of it (-1 all); practice = along with the step's timer: a bar of count-in, the click,
   round and round until the timer ends */
/* the click keeps time; when just listening it stays out of the way of bends and vibrato, where the pitch is what to listen for */
function sdClickOn(D,practice){ return SD.click!==null?SD.click:(!!practice||!D.phrases.some(function(p){ return p.ev.some(function(e){ return e.bend||e.vib; }); })); }
function sdPlay(only,practice){
  var g=sdNow(); if(!g) return; sdStop(); initAudio(); if(!ac){ toast('Sound is not available on this device.'); return; } audioWake(); if(!soundOn) toast('Sound is off. Turn it on in the top bar to hear the demo.');
  /* one exercise sounds at a time */
  if(MT.on) metroStop(); if(W.timer||FA.playing||(window.PK&&PK.playing)) warmStop();
  SD.only=only===undefined||only===null?-1:only; SD.at=-1; var spb=60/sdBpm(g),T=sdLay(g.D,spb,SD.only),lead=practice?4:0;
  var click=sdClickOn(g.D,practice);
  var t0=ac.currentTime+.15+lead*spb;
  SD.play={T:T,spb:spb,t0:t0,from:t0,round:(Math.ceil(T.secs/spb-.01)+(practice?0:1))*spb,next:0,beat:-lead,lead:lead,click:click,ring:g.D.ring,key:SD.open,practice:!!practice};
  sdLive(false); sdFeed(); SD.timer=setInterval(sdFeed,100); SD.raf=requestAnimationFrame(sdFrame); sdButtons();
}
/* a screen reader follows the caption note by note, but not while the notes are sounding */
function sdLive(on){ var c=$('#sdPanel .dr-cap'); if(c) c.setAttribute('aria-live',on?'polite':'off'); }
/* back on Daily, or on this tab, with a step's timer still running: play along again */
function sdResume(){ var t=drToday(),s=t&&DR.idx>=0&&!DR.paused&&DR.day===t.key&&drSteps(t.day)[DR.idx]; if(s&&!SD.play&&!SD.shut&&drOnDaily()&&sdFor(t.day,DR.idx,s)) sdTimer(DR.idx,true); }
function sdBpm(g){ return SD.bpm&&SD.bpmKey===SD.open?SD.bpm:tpClamp(g.D.bpm); }
function sdFeed(){
  var P=SD.play; if(!P) return; var now=ac.currentTime,to=now+1.2,loop=P.practice||SD.loop;
  for(;;){
    while(P.next<P.T.ev.length&&P.t0+P.T.ev[P.next].x<to){ var late=now-(P.t0+P.T.ev[P.next].x); if(late<.05&&soundOn) sdSound(P.T,P.next,P.t0,P.ring); P.next++; }
    while((P.click||P.beat<0)&&P.beat*P.spb<P.T.secs-.01&&P.t0+P.beat*P.spb<to){ if(P.t0+P.beat*P.spb>=now&&soundOn) sdTickAt(P.t0+P.beat*P.spb); P.beat++; }
    if(P.next<P.T.ev.length||P.t0+P.round>=to||!loop) break;
    /* whole beats between rounds, so the click never skips */
    P.looped=true; P.t0+=P.round; P.next=0; P.beat=P.click&&!P.practice?-1:0;
  }
  if(P.next>=P.T.ev.length&&now>P.t0+P.T.secs+.1&&!loop) sdStop();
}
function sdStop(){ clearInterval(SD.timer); SD.timer=0; cancelAnimationFrame(SD.raf); SD.nodes.splice(0).forEach(function(n){ n.onended=null; try{ n.stop(); }catch(e){} try{ n.disconnect(); }catch(e){} }); var was=SD.play; SD.play=null; if(was){ sdLive(true); sdShow(null,0); sdButtons(); } }
/* the note before or after the one last shown, one at a time */
function sdStep(d){
  var g=sdNow(); if(!g) return; var was=SD.at; if(SD.play){ was=SD.cur; } sdStop(); var spb=60/sdBpm(g),T=sdLay(g.D,spb,SD.only),i=(was===undefined?-1:was)+d;
  while(i>=0&&i<T.ev.length&&!T.ev[i].e.notes.length) i+=d; if(i>=T.ev.length) return; if(i<0){ SD.at=-1; sdShow(null,0); return; }
  SD.at=i; initAudio(); if(ac&&soundOn){ audioWake(); var e={},q; for(q in T.ev[i].e) e[q]=T.ev[i].e[q]; e.t=''; sdSound({ev:[{e:e,p:0,x:0,d:Math.max(T.ev[i].d,1)}],secs:1},0,ac.currentTime+.03,false); }
  sdShow(T.ev[i],0,i,T.ev.length);
}
/* sound off mid-demo stops what is already queued; leaving Daily stops the demo */
addEventListener('hashchange',function(){ if(SD.play) sdStop(); });
document.addEventListener('visibilitychange',function(){ if(document.hidden){ if(SD.play) sdStop(); } else sdResume(); });
$('#snd').addEventListener('click',function(){ setTimeout(function(){ if(!soundOn&&SD.play) sdStop(); },0); }); /* after the button's own handler */

/* ---------- picture: the same neck as the Daily exercises, with the note to play lit up, bent and wobbling as it sounds ---------- */
function sdNow(){ return SD.g&&SD.gKey===SD.open&&$('#sdPanel')?SD.g:sdFind(); }
function sdFind(){ var t=drToday(); if(!t||!SD.open) return null; var a=SD.open.split('|'); if(a[0]!==t.key) return null; var st=drSteps(t.day)[+a[1]]; return st?sdFor(t.day,+a[1],st):null; }
/* one board, built once and moved into whichever step is open. It shows 12 frets; a note above that is written, not drawn */
function sdBoard(){
  if(!SD.host){ SD.host=document.createElement('div'); SD.host.className='board-wrap'; SD.host.id='boardSD'; SD.host.hidden=true; document.body.appendChild(SD.host); SD.board=createBoard(SD.host,function(s,f){ pluck(OPEN[s]+f); SD.board.vib(s); }); SD.host.hidden=false; SD.host.remove();
    var p=document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('class','sd-bent'); SD.host.querySelector('.links').parentNode.insertBefore(p,SD.host.querySelector('.orbs')); SD.bent=p; }
  return SD.host;
}
/* light one event of the laid-out demo (null: where the first part starts); x = seconds into it, i of n = its place in the demo */
function sdShow(v,x,i,n){
  var box=$('#sdPanel'),g=sdNow(); if(!box||!g||!SD.board) return; var D=g.D,pi=v?v.p:(SD.only>=0&&SD.only<D.phrases.length?SD.only:0),ph=D.phrases[pi],live=v?v.e.notes:[],k=v?ph.ev.indexOf(v.e):-1,B=SD.board;
  var tag=SD.open+'/'+pi+'/'+(v?i:-1); if(!v) i=-1;
  if(SD.drawn!==tag||!box.dataset.on){ SD.drawn=tag; box.dataset.on='1'; B.clearOrbs(); var seen={};
    var put=function(m,kind){ var q=m.s+','+m.f; if(seen[q]||m.f>FRETS) return; seen[q]=1; B.orb(q,{s:m.s,f:m.f,kind:kind,label:String(m.f)}); };
    live.forEach(function(m){ put(m,v.e.mute?'scale':'root'); if(v&&SD.play) B.vib(m.s); });
    ph.ev.forEach(function(e,j){ if(j>k) e.notes.forEach(function(m){ put(m,'ghost'); }); }); ph.ev.forEach(function(e,j){ if(j<k) e.notes.forEach(function(m){ put(m,'found'); }); });
    /* on a narrow screen the neck scrolls sideways: bring the notes of this part into view */
    var fs=(live.length?live:ph.ev.reduce(function(a,e){ return a.concat(e.notes); },[])).filter(function(m){ return m.f<=FRETS; }),H=SD.host,room=H.scrollWidth-H.clientWidth;
    if(room>4&&fs.length){ var mx=fs.reduce(function(a,m){ return a+cellX(m.f); },0)/fs.length/1180*H.scrollWidth; var off=0; if(save.lefty){ mx=H.scrollWidth-mx; off=room; } /* left-handed necks scroll right to left: scrollLeft runs from -room to 0 */ if(!v||mx<H.scrollLeft+off+50||mx>H.scrollLeft+off+H.clientWidth-50) H.scrollLeft=mx-H.clientWidth/2-off; }
    var nx=D.phrases[pi+1]; if(nx&&SD.only<0) nx.ev.filter(function(e){ return e.notes.length; })[0].notes.forEach(function(m){ put(m,'hint'); });
    [].forEach.call(box.querySelectorAll('.sd-part'),function(b,j){ b.classList.toggle('on',!!v&&j===pi); });
    var first=ph.ev.filter(function(e){ return e.notes.length; })[0],now=box.querySelector('.dr-now'),sub=box.querySelector('.sd-sub'),hi=live.concat(v?[]:first.notes).some(function(m){ return m.f>FRETS; });
    if(!v){ now.textContent='Press '+(box.querySelector('.sd-go')&&!SD.run?'Start the timer, or hear it once':'Hear it'); sub.textContent='First: '+sdSay(first); }
    else if(live.length){ now.textContent=ph.name||sdShort(v.e); sub.textContent=sdSay(v.e); } if(hi) sub.textContent+=' (Past the 12th fret, so it is not on this picture.)';
    var seq=box.querySelector('.sd-seq'); seq.innerHTML=''; ph.ev.forEach(function(e,j){ var c=document.createElement('span'); c.className='chip'+(j<k?' ok':(j===k?' on':'')); c.textContent=sdChip(e); seq.appendChild(c); });
    box.querySelector('.dr-prog i').style.width=(v?100*(i+1)/n:0)+'%'; }
  /* the bend and the vibrato, drawn: the string leaves its line and the dot goes with it */
  var off=v&&live.length===1&&live[0].f&&live[0].f<=FRETS?sdOff(v.e,x,v.d):0,m0=live[0],bent=!!off,o=SD.host.querySelector('.orb.root');
  if(SD.lift!==undefined){ var ls=SD.host.querySelector('.str[data-s="'+SD.lift+'"]'); if(ls) ls.style.opacity=''; SD.lift=undefined; }
  SD.bent.setAttribute('d',''); if(bent&&o){ var dy=(m0.s<=2?1:-1)*(off*9+3),X=cellX(m0.f),Y=rowY(m0.s); /* thin strings are pushed toward the thick ones, thick strings pulled the other way */
    SD.bent.setAttribute('d','M62 '+Y+' L'+X+' '+(Y+dy)+' L1156 '+Y); SD.lift=m0.s; SD.host.querySelector('.str[data-s="'+m0.s+'"]').style.opacity='0'; o.setAttribute('transform','translate('+X+','+(Y+dy)+')'); }
  else if(o&&m0&&live.length===1&&m0.f<=FRETS) o.setAttribute('transform','translate('+cellX(m0.f)+','+rowY(m0.s)+')');
}
function sdFrame(){
  var P=SD.play; if(!P) return; SD.raf=requestAnimationFrame(sdFrame); var x=ac.currentTime-P.from,i,k=-1;
  if(x<0&&P.lead){ var b=Math.floor(x/P.spb)+P.lead+1,box=$('#sdPanel'); if(box&&b>0&&SD.ready!==b){ SD.ready=b; box.querySelector('.dr-now').textContent='Get ready: '+b; box.querySelector('.sd-sub').textContent='The first note comes in after 4 clicks.'; } return; }
  SD.ready=0; if(x<0) return; if(P.looped) x%=P.round;
  for(i=0;i<P.T.ev.length;i++) if(P.T.ev[i].x<=x) k=i; if(k<0||x>=P.T.ev[k].x+P.T.ev[k].d+P.spb) return;
  SD.cur=k; var v=P.T.ev[k]; if(v.e.notes.length) sdShow(v,RM&&!v.e.bend?0:Math.min(x-v.x,v.d),k,P.T.ev.length);
}
/* one event in words, and in one chip */
var SD_FIN=['','index','middle','ring','little'];
function sdSay(e){
  if(!e||!e.notes.length) return ''; if(e.chord) return e.mute?'Muted strum: rest your fingers on the strings, do not press.':(e.up?'Strum up on ':'Strum down on ')+e.chord+'.';
  if(e.notes.length>1) return 'Together: '+e.notes.map(function(n){ return SNAME[n.s]+' string '+(n.f?'fret '+n.f:'open'); }).join(' and ')+'.';
  var n=e.notes[0],w=SNAME[n.s]+' string, '+(n.f?'fret '+n.f:'open')+' ('+NAMES[(OPEN[n.s]+n.f)%12]+')',fg=n.fin>0?' '+SD_FIN[n.fin].charAt(0).toUpperCase()+SD_FIN[n.fin].slice(1)+' finger ('+n.fin+').':'';
  if(e.t) return {h:'Hammer on to ',p:'Pull off to ','/':'Slide to '}[e.t]+'the '+w+'.'+fg;
  var A={'0.5':'a quarter tone, half the way to the next fret','1':'a half step, one fret higher','1.5':'three quarters of a step','2':'a whole step, two frets higher','3':'a step and a half, three frets higher','4':'two whole steps, four frets higher'}[String(e.bend)];
  return 'Pick the '+w+(e.bend?', and '+(n.s<=2?'push the string up toward your chin':'pull the string down toward the floor')+' by '+A+(e.rel?', then let it back down':''):'')+(e.vib?(e.bend?'. Then rock':', then rock')+' it in '+(e.vib>1?'wide':'small')+', even waves':'')+'.'+fg;
}
function sdShort(e){ if(e.chord) return (e.mute?'Muted ':(e.up?'Up: ':'Down: '))+e.chord; return (e.t?{h:'Hammer on: ',p:'Pull off to: ','/':'Slide to: '}[e.t]:'')+e.notes.map(function(n){ return SNAME[n.s]+' string, '+(n.f?'fret '+n.f:'open'); }).join(' + '); }
function sdChip(e){ if(!e.notes.length) return '·'; if(e.chord) return e.mute?'✕':(e.up?'↑':'↓'); var a={'0.5':'¼','1':'½','1.5':'¾','2':'1','3':'1½','4':'2'}[String(e.bend)]; return (e.t==='/'?'/':'')+e.notes.map(function(n){ return n.f; }).join('+')+(e.t!=='/'?e.t:'')+(e.bend?'↷'+a:'')+(e.vib?(e.vib>1?'≈':'~'):''); }

/* ---------- in the routine card ---------- */
function sdButtons(){ var p=$('#sdPanel'); if(!p) return; var b=p.querySelector('.sd-play'),P=SD.play; if(b) b.textContent=P&&!P.practice?'Stop':'Hear it once'; }
function sdKey(t,k){ return t.key+'|'+k; }
function sdSig(t,k,s){ var x=sdIsPlainWarm(s)?sdWarmEx():null,c=Array.isArray(t.day.demos)&&t.day.demos[k]; return [t.key,k,x?x.id:s.text,(c&&c.d)||''].join('|'); }
/* which step's play-along is open: the one tapped, the one the timer is on, or the first one still to do (coach's Daily only) */
function sdOpenKey(t){
  if(SD.day!==t.key){ SD.day=t.key; SD.open=''; SD.shut=false; } var st=drSteps(t.day),a=drTicks(t),cur=SD.open?+SD.open.split('|')[1]:-1;
  if(cur>=0&&(cur>=st.length||!sdFor(t.day,cur,st[cur]))) { SD.open=''; cur=-1; }
  if(!SD.open&&!SD.shut&&warmCoached()) for(var j=0;j<st.length;j++) if(a.indexOf(j)<0&&sdFor(t.day,j,st[j])){ SD.open=sdKey(t,j); break; }
  return SD.open;
}
/* the timer and the play-along go together (called from daily-routine.js) */
function sdTimer(k,on){
  var t=drToday(); if(!t) return; var s=drSteps(t.day)[k]; if(!on){ sdStop(); return; } if(!s) return;
  if(!sdFor(t.day,k,s)){ sdStop(); if(warmCoached()&&!SD.busy&&!/\[\[open:/i.test(s.text)&&SD.fail!==sdKey(t,k)) sdAsk(t,k,s); return; }
  if(SD.open!==sdKey(t,k)){ SD.open=sdKey(t,k); SD.only=-1; } SD.shut=false; drRefresh(); if(drOnDaily()) sdPlay(SD.only,true);
}
/* a step was ticked: close its play-along, and the next one still to do opens */
function sdTicked(k){ if(SD.open&&+SD.open.split('|')[1]===k){ sdStop(); SD.open=''; SD.only=-1; } }
/* what a step gets in the card: what to do, the play-along or the button that opens it, and the tempo question; called by drCard */
function sdMount(li,body,ctl,t,s,k){
  var warm=sdIsPlainWarm(s),x=warm?sdWarmEx():null,key=sdKey(t,k),g=sdFor(t.day,k,s),open=!!g&&SD.open===key,ticked=drTicks(t).indexOf(k)>=0;
  if(x) body.appendChild(sdLine('Today: '+x.name+(x.bpm?', '+tpStart('w:'+x.id,x.bpm)+' bpm':'')+'. ',x.text));
  var c=Array.isArray(t.day.demos)&&t.day.demos[k]; if(c&&c.how) body.appendChild(sdLine('How: ',c.how));
  /* the tempo: where to start today, and once the step is done, how it felt */
  var tp=sdTp(s,x,g&&g.D);
  if(tp){ var hint=tpHint(tp.key,x?0:sdMade(t.day),tp.bpm); if(hint&&!tpToday(tp.key)){ var hp=sdLine('',hint); hp.classList.add('tp-hint'); body.appendChild(hp); }
    if(ticked) li.appendChild(tpAsk(tp.key,tp.name,SD.used&&SD.used.sig===sdSig(t,k,s)?SD.used.bpm:(x&&W.played&&W.played.id===x.id?W.played.bpm:tpStart(tp.key,tp.bpm,x?0:sdMade(t.day))),drRefresh)); }
  if(g&&!ticked){ var how=x||(c&&c.how)?'':sdHow(g.D); if(how) body.appendChild(sdLine('How: ',how)); if(!open) body.appendChild(sdLine('Sounds right when: ',g.check||sdChecks(g.D)[0])); }
  if(g){ var tb=mkBtn(ctl,open?'Close':'Play along','quiet sd-open',function(){ if(SD.open===key){ sdStop(); SD.open=''; SD.shut=true; drRefresh(); return; } sdStop(); SD.open=key; SD.shut=false; SD.only=-1; SD.at=-1; SD.fail=''; drRefresh(); var q=$('#sdPanel'); if(q&&q.scrollIntoView) q.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'}); });
    tb.setAttribute('aria-expanded',open?'true':'false'); tb.setAttribute('aria-label',(open?'Close the play-along: ':'Play along and hear how it should sound: ')+(x?x.name:drPlain(s.text))); }
  else mkBtn(ctl,SD.busy===key?'Asking your coach...':'Show me how','quiet sd-ask',function(){ sdAsk(t,k,s); }).disabled=!!SD.busy;
  if(!g&&SD.fail===key) li.appendChild(sdNote('Your coach did not send a play-along that works. Try again, or ask in the coach chat.','sd-fail'));
  if(open) li.appendChild(sdPanel(t,k,s,g));
}
/* the exercise a step's tempo is kept under. A step that names no tempo uses its demo's, unless it is about pitch (a bend, vibrato) */
function sdTp(s,x,D){ return x?(x.bpm?{key:'w:'+x.id,name:x.name,bpm:x.bpm}:null):(sdIsPlainWarm(s)?null:tpStep(s,D&&D.at&&!D.phrases[0].ev.concat(D.phrases[D.phrases.length-1].ev).some(function(e){ return e.bend||e.vib&&D.phrases[0].ev.length<7; })?D.at:0)); }
function sdLine(lab,txt){ var p=document.createElement('p'),b=document.createElement('b'); p.className='dr-what'; b.textContent=lab; p.appendChild(b); p.appendChild(document.createTextNode(txt)); return p; }
/* what to do with your hands, in a sentence or two, from what the demo plays */
function sdHow(D){
  var E=[]; D.phrases.forEach(function(p){ E=E.concat(p.ev.filter(function(e){ return e.notes.length; })); });
  var ch=[]; E.forEach(function(e){ if(e.chord&&ch.indexOf(e.chord)<0) ch.push(e.chord); });
  if(ch.length) return 'Shapes from the low E to the high e string (x is not played): '+ch.map(function(c){ var f=['x','x','x','x','x','x'],big=false; sdShape(c).forEach(function(n){ f[5-n.s]=n.f; if(n.f>9) big=true; }); return c+' '+f.join(big?'-':''); }).join(', ')+'.';
  var T=E.filter(function(e){ return e.bend||e.vib; }).pop(); if(T&&D.phrases[0].ev.length<7) return sdSay(T);
  var seen={},L=[]; E.forEach(function(e,i){ if(e.t&&!seen[e.t]&&E[i-1]){ seen[e.t]=1; L.push((E[i-1].t?'':sdSay(E[i-1])+' ')+sdSay(e)); } }); if(L.length) return L.join(' ');
  var a=E[0],hi=E.reduce(function(m,e){ return OPEN[e.notes[0].s]+e.notes[0].f>OPEN[m.notes[0].s]+m.notes[0].f?e:m; },a),w=function(e){ return SNAME[e.notes[0].s]+' string, '+(e.notes[0].f?'fret '+e.notes[0].f:'open'); };
  if(D.ring){ var o=D.phrases[0].ev.filter(function(e){ return e.notes.length; }).slice(0,8).map(function(e){ return e.notes.map(function(n){ return SNAME[n.s]; }).join(' with '); }),cs=D.phrases.map(function(p){ return p.name; }).filter(sdShape);
    return (cs.length?'Hold '+cs.join(', then ')+'. ':'')+'Thumb on the thick strings, fingers on the thin ones, in this order: '+o.join(', ')+'.'; }
  return hi===a?sdSay(a):'Start on the '+w(a)+', one note at a time, up to the '+w(hi)+(E[E.length-1]===hi?'.':', and back.');
}
function sdNote(txt,cls){ var p=document.createElement('p'); p.className='jsub '+(cls||''); p.textContent=txt; return p; }
/* the play-along: neck, the note to play in words, the notes of this part, tempo, and the step's timer */
function sdPanel(t,k,s,g){
  /* another exercise in this place (a swap, a new plan, a new demo) starts whole and at its own tempo */
  var sig=sdSig(t,k,s); if(SD.sig!==sig){ SD.sig=sig; SD.only=-1; SD.at=-1; SD.bpm=0; }
  var key=sdKey(t,k),run=DR.idx===k&&DR.day===t.key,P=document.createElement('div'); P.id='sdPanel'; P.className='sd-panel'; P.setAttribute('role','group'); P.setAttribute('aria-label','Play along'); SD.run=run; SD.drawn=''; SD.g=g; SD.gKey=key;
  function mk(tag,cls,par){ var e=document.createElement(tag); e.className=cls; (par||P).appendChild(e); return e; }
  if(g.note) P.appendChild(sdNote(g.note,'sd-assume'));
  if(tuningId()!=='std') P.appendChild(sdNote('This play-along is in standard tuning.','sd-assume'));
  P.appendChild(sdBoard());
  var cap=mk('div','dr-cap'); cap.setAttribute('aria-live',SD.play?'off':'polite'); mk('div','dr-now',cap); mk('p','jsub sd-sub',cap); var seq=mk('div','seq sd-seq',cap); seq.setAttribute('aria-label','The notes in this part'); mk('i','',mk('div','dr-prog',cap)).parentNode.setAttribute('aria-hidden','true');
  if(g.D.phrases.length>1&&g.D.phrases.every(function(p){ return p.name; })){ var parts=mk('div','row sd-parts'); parts.setAttribute('role','group'); parts.setAttribute('aria-label','Hear one part');
    g.D.phrases.forEach(function(p,i){ mkBtn(parts,(i+1)+'. '+p.name,'sd-part',function(){ sdPlay(i,DR.idx===k&&DR.day===t.key&&!DR.paused); }); }); }
  var row=mk('div','row sd-row'); mkBtn(row,'Hear it once','sd-play',function(){ if(SD.play&&!SD.play.practice) sdStop(); else { if(DR.idx===k&&!DR.paused) drTimerPause(); sdPlay(); } });
  mkBtn(row,'‹ Note','sd-prev',function(){ sdStep(-1); }).setAttribute('aria-label','Previous note'); mkBtn(row,'Note ›','sd-next',function(){ sdStep(1); }).setAttribute('aria-label','Next note');
  function opt(txt,on,fn){ var l=mk('label','dr-opt',row),c=document.createElement('input'); c.type='checkbox'; c.checked=on; l.appendChild(c); l.appendChild(document.createTextNode(' '+txt)); c.addEventListener('change',function(){ fn(c.checked); }); }
  opt('Loop',SD.loop,function(v){ SD.loop=v; }); opt('Click',sdClickOn(g.D,SD.play?SD.play.practice:run),function(v){ SD.click=v; if(SD.play) sdPlay(SD.only,SD.play.practice); });
  var tr=mk('div','row sd-tempo'),val=document.createElement('b'),sl=document.createElement('input'); sl.type='range'; sl.min=30; sl.max=200; sl.setAttribute('aria-label','Tempo in beats per minute');
  function tempo(v,quiet){ v=Math.max(30,Math.min(200,v)); SD.bpm=v; SD.bpmKey=key; SD.used={sig:sig,bpm:v}; val.textContent=v+' bpm'; sl.value=v; if(!quiet&&SD.play) sdPlay(SD.only,SD.play.practice); }
  tr.appendChild(document.createTextNode('Tempo')); mkBtn(tr,'−','sd-n',function(){ tempo(sdBpm(g)-2); }).setAttribute('aria-label','Slower'); tr.appendChild(val); mkBtn(tr,'+','sd-n',function(){ tempo(sdBpm(g)+2); }).setAttribute('aria-label','Faster'); tr.appendChild(sl);
  sl.addEventListener('input',function(){ tempo(+sl.value,true); }); sl.addEventListener('change',function(){ tempo(+sl.value); }); var b0=sdBpm(g); val.textContent=b0+' bpm'; sl.value=b0;
  if(s.mins&&drTicks(t).indexOf(k)<0){ var clk=mk('div','wtimer sd-clock'); clk.textContent=drFmt(run?Math.max(0,DR.left):s.mins*60); var r3=mk('div','row');
    if(run){ mkBtn(r3,DR.paused?'Resume':'Pause','primary sd-go',drTimerPause); mkBtn(r3,'Done','',function(){ drTimerStop(); drStepDone(k); }); }
    else { mkBtn(r3,'Start the timer','primary sd-go',function(){ drTimerStart(k); }); mkBtn(r3,'Mark as practised','',function(){ drStepDone(k); }); } }
  mk('b','sd-h').textContent='How to tell yours is right';
  function list(a){ var ul=mk('ul','sd-checks'); a.forEach(function(c){ var li=document.createElement('li'); li.textContent=c; ul.appendChild(li); }); }
  list(g.check?[g.check]:sdChecks(g.D)); if(g.warm&&g.warm.plan&&(!s.mins||s.mins===5)){ mk('b','sd-h').textContent='Your five minutes'; list(g.warm.plan); }
  P.appendChild(sdNote('The brass dot is the note to play now, teal dots are played, dashed dots come next, and the ring is where the next part starts. The timer counts you in, then plays round and round so you can play along.','sd-legend'));
  if(g.warm&&warmCoached()&&drTicks(t).indexOf(k)<0){ var re=function(){ sdStop(); W.ex=warmToday(); SD.bpm=0; drRefresh(); },sw=warmList(g.warm,re); [warmTrackRow(re),warmLevelRow(re)].forEach(function(e){ sw.insertBefore(e,sw.children[1]); }); P.appendChild(sw); }
  if(g.src!=='warm') mkBtn(mk('div','row'),SD.busy===key?'Asking your coach...':'Not what this step means? Ask my coach','quiet sd-ask',function(){ sdAsk(t,k,s); }).disabled=!!SD.busy;
  if(SD.fail===key) P.appendChild(sdNote('Your coach did not send a play-along that works, so this one stays. Try again, or ask in the coach chat.','sd-fail'));
  setTimeout(function(){ if(!SD.play) sdShow(null,0); sdButtons(); },0); return P;
}

/* ---------- ask the coach for one step's demo ---------- */
var CX_DEMO='The player does not know how to do one step of their routine (below), or what it should sound like. Reply with one block fenced with ```demo and ```, holding JSON like {"how": "Fret the G string at fret 5 with your ring finger, pick it once, and push it up only a little.", "demo": "60 bpm; Plain note: G5*2 | Quarter-tone bend: G5b1/4*3", "check": "It should sound between C and C sharp; a clean C sharp is too far."}. "how" says exactly what to do in at most three short sentences (which fingers, strings, frets, tempo, how many times), "demo" plays it in the notation under STEP DEMOS (under 30 seconds, no notes outside what the step asks for), and "check" is one or two sentences on how they can hear that theirs is right. Nothing outside the block.';
function sdReply(txt){
  var m=/```(?:demo|json)?[ \t]*\n?([\s\S]*?)```/i.exec(String(txt||'')),o; try{ o=JSON.parse((m?m[1]:String(txt)).trim()); }catch(e){ return null; }
  if(!o||typeof o!=='object') return null; var d=sdClean(o.demo); if(!d) return null; function T(x){ return typeof x==='string'?x.replace(/\s+/g,' ').trim().slice(0,400):''; }
  return {d:d,how:T(o.how),check:T(o.check)};
}
function sdClean(d){ d=typeof d==='string'?d.replace(/\s+/g,' ').trim().slice(0,1500):''; return d&&sdParse(d)?d:''; }
function sdAsk(t,k,s){
  if(SD.busy||cxNeedAI()) return; var key=sdKey(t,k),ref=save,w=t.w,day=t.day,step=day.steps&&day.steps[k]; SD.busy=key; SD.fail=''; drRefresh();
  cxAsk('demo','Today\'s focus is "'+day.focus+'". The step: '+(s.mins?s.mins+' min: ':'')+drPlain(s.text),CX_DEMO).then(function(txt){
    if(ref!==save) return; var r=sdReply(txt); if(!r||cxWeek()!==w||(day.steps&&day.steps[k])!==step) throw new Error('no demo');
    if(!Array.isArray(day.demos)) day.demos=[]; while(day.demos.length<=k) day.demos.push(null); day.demos[k]=r; persist(); sdStop(); SD.open=key; SD.shut=false; SD.only=-1; SD.bpm=0;
  }).catch(function(){ if(ref===save) SD.fail=key; }).then(function(){ SD.busy=''; if(ref!==save) return; drRefresh(); if(DR.idx===k&&DR.day===t.key&&!DR.paused&&drOnDaily()&&SD.open===key) sdPlay(-1,true); });
}

/* ---------- demos inside a plan from the coach ---------- */
/* "10 min: bends [[demo: ...]]" -> {text, demo} (demo null when missing or not playable) */
function sdSplit(step){
  var d=''; if(step&&typeof step==='object'){ var mn=ctNum(step.minutes,0,120,0),tx=String(step.text||step.step||step.do||step.name||''); d=String(step.demo||'').replace(/^\[\[demo:|\]\]$/gi,''); step=(mn&&!drStep(tx).mins?mn+' min: ':'')+tx; }
  step=String(step).replace(/\[\[demo:([^\]]*)(?:\]\]|$)/gi,function(_,x){ d=d||x; return ''; }); d=sdClean(d);
  return {text:step.replace(/\s+/g,' ').trim(),demo:d?{d:d,how:'',check:''}:null};
}
/* a day's steps as the coach wrote them, demos included, for when the coach reworks the day */
function sdFull(day){ return (day.steps||[]).map(function(s,k){ var c=Array.isArray(day.demos)&&day.demos[k]; return s+(c&&c.d?' [[demo: '+c.d+']]':''); }); }
