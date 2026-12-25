/* Sandbox: the chords of a key (I ii iii IV V vi vii° in major), shown one at a time on the neck.
   Seven-note scales build their own triads. Pentatonic and blues scales have no chord set of their own,
   so they borrow the chords of their parent key (major pentatonic -> major, minor pentatonic / blues -> natural minor). */
var KC_MAJOR=[0,2,4,5,7,9,11], KC_LETTERS='CDEFGAB';
var KC_ROMAN=['I','II','III','IV','V','VI','VII'];
var kcIndex=0, kcTimer=null;

/* The seven-note scale the chords come from, and whether it was borrowed. */
function kcParent(scaleName){
  var sc=SCALES[scaleName];
  if(sc.length===7) return {sc:sc, name:scaleName, borrowed:false};
  var major=sc.indexOf(4)>-1;
  return {sc:major?SCALES['Major']:SCALES['Natural minor'], name:major?'Major':'Natural minor', borrowed:true};
}
/* Spell the scale with one letter per degree; try the sharp and the flat name of the root and keep the one with fewer accidentals. */
function kcSpell(root,sc){
  function spell(letter){
    var out=[], acc=0;
    for(var i=0;i<7;i++){
      var L=KC_LETTERS[(letter+i)%7], natural=NOTE_PC[L], pc=(root+sc[i])%12, d=((pc-natural+18)%12)-6;
      if(Math.abs(d)>1) return null;
      if(d) acc++;
      out.push({ascii:L+(d>0?'#':d<0?'b':''), pretty:L+(d>0?'♯':d<0?'♭':'')});
    }
    return {names:out, acc:acc};
  }
  var best=null;
  for(var l=0;l<7;l++){ var d=((root-NOTE_PC[KC_LETTERS[l]]+18)%12)-6; if(Math.abs(d)>1) continue; var s=spell(l); if(s&&(!best||s.acc<best.acc)) best=s; }
  if(best) return best.names;
  return sc.map(function(i){var n=SHARP_NAMES[(root+i)%12]; return {ascii:n, pretty:n.replace('#','♯')};});
}
/* [{roman, sym (ascii, parseable), name (pretty), q, quality word, tones:[pc]}] */
function keyChords(root,scaleName){
  var p=kcParent(scaleName), sc=p.sc, names=kcSpell(root,sc), out=[];
  for(var i=0;i<7;i++){
    var third=(sc[(i+2)%7]-sc[i]+12)%12, fifth=(sc[(i+4)%7]-sc[i]+12)%12;
    var q=third===4&&fifth===7?'':third===3&&fifth===7?'m':third===3&&fifth===6?'dim':third===4&&fifth===8?'aug':'';
    var d=sc[i]-KC_MAJOR[i], rn=(d<0?'♭':d>0?'♯':'')+(third===3?KC_ROMAN[i].toLowerCase():KC_ROMAN[i])+(q==='dim'?'°':q==='aug'?'+':'');
    var word={'':'major','m':'minor','dim':'diminished','aug':'augmented'}[q];
    out.push({roman:rn, sym:names[i].ascii+q, name:names[i].pretty+(q==='dim'?'°':q==='m'?'m':q==='aug'?'+':''), q:q, word:word,
      root:(root+sc[i])%12, tones:[0,third,fifth].map(function(x){return (root+sc[i]+x)%12})});
  }
  return {chords:out, parent:p, names:names};
}
function kcData(){ return keyChords(+$('#sKey').value, $('#sScale').value); }
function kcCurrent(){ return kcData().chords[kcIndex]; }

/* Rebuild the buttons only when the key or scale changes, so keyboard focus survives picking a chord. */
function kcButtons(){
  var host=$('#sKeyChords'), data=kcData(), sig=data.chords.map(function(c){return c.roman+c.name}).join();
  if(host.dataset.sig===sig){ [].forEach.call(host.children,function(b,i){ b.classList.toggle('on',i===kcIndex); b.setAttribute('aria-pressed',i===kcIndex?'true':'false'); }); return; }
  host.dataset.sig=sig; host.innerHTML='';
  data.chords.forEach(function(c,i){
    var b=document.createElement('button'); b.type='button'; b.className='kc-btn'+(i===kcIndex?' on':''); b.setAttribute('aria-pressed',i===kcIndex?'true':'false');
    var r=document.createElement('span'); r.className='kc-rn'; r.textContent=c.roman;
    var n=document.createElement('span'); n.className='kc-nm'; n.textContent=c.name;
    b.appendChild(r); b.appendChild(n); b.title=c.name+' ('+c.word+')';
    b.addEventListener('click',function(){ kcStop(); kcSelect(i,true); });
    host.appendChild(b);
  });
}
function kcSelect(i,play){
  kcIndex=(i+7)%7; fillShapes(); drawScale();
  if(play) kcStrum();
}
/* Easier versions only apply in the one-shape view, where they are drawn. */
function kcEasyOn(){ return $('#sMode').value!=='keys'||$('#sKView').value==='shape'; }
function kcStrum(){ var sh=(kcEasyOn()&&typeof easyCurrent==='function'?easyCurrent():null)||currentShape(); if(sh) strum(sh.frets.map(function(f,i){return f<0?null:LOW_OPEN[i]+f}).filter(function(x){return x!==null}),.05); }

function kcDraw(){
  var data=kcData(), c=data.chords[kcIndex], root=+$('#sKey').value, sc=SCALES[$('#sScale').value], ints=$('#sShow').value==='ints', view=$('#sKView').value;
  var spelled={}; data.names.forEach(function(n,i){spelled[(root+data.parent.sc[i])%12]=n.pretty});
  function label(pc){ return ints?INTS[(pc-c.root+12)%12]:(spelled[pc]||NAMES[pc]); }
  kcButtons();
  $('#sShapeLbl').style.display=$('#sEasyLbl').style.display=view==='shape'?'':'none'; $('#sEasyNote').hidden=view!=='shape';
  boardS.clearOrbs(); boardS.clearLinks();
  if(view==='shape'){
    var sh=currentShape(), ez=null;
    if(typeof easyFill==='function'){ easyFill(); ez=easyCurrent(); easyNote(ez,sh&&sh.frets); }
    if(!sh) toast('No shape on file for '+c.name+'.');
    else if(ez) easyDraw(boardS,ez,parseChord(c.sym),label);
    else sh.frets.forEach(function(f,i){ var s=5-i; if(f<0){ boardS.mute(s); return; } var pc=finderMidi(s,f)%12; boardS.orb('s'+s+','+f,{s:s,f:f,label:label(pc),kind:pc===c.root?'root kc-root':'tone'}); });
  } else {
    for(var s=0;s<6;s++)for(var f=0;f<=FRETS;f++){
      var pc=pcOf(s,f), inChord=c.tones.indexOf(pc)>-1, inScale=sc.indexOf((pc-root+12)%12)>-1, key='s'+s+','+f;
      if(inChord) boardS.orb(key,{s:s,f:f,label:label(pc),kind:(inScale?(pc===c.root?'root':'tone'):'ghost')+(pc===c.root?' kc-root':'')});
      else if(inScale){ boardS.orb(key,{s:s,f:f,label:label(pc),kind:'scale'}); boardS.dim(key,true); }
    }
  }
  kcExplain(data,c);
}
function kcExplain(data,c){
  var out=$('#sKeyOut'), key=data.names[0].pretty, kname=key+' '+data.parent.name.toLowerCase(), sc=SCALES[$('#sScale').value], root=+$('#sKey').value;
  var outside=c.tones.filter(function(pc){return sc.indexOf((pc-root+12)%12)<0});
  out.innerHTML='';
  function p(cls,txt){ var e=document.createElement('p'); if(cls) e.className=cls; e.textContent=txt; out.appendChild(e); return e; }
  p('kc-now',c.roman+'  ·  '+c.name+'  ·  '+c.word);
  p('kc-tones','Notes in this chord: '+c.tones.map(function(pc){var n=data.names.filter(function(x,i){return (root+data.parent.sc[i])%12===pc})[0]; return n?n.pretty:NAMES[pc];}).join(', ')+'.');
  p('', 'The chords of '+kname+' are '+data.chords.map(function(x){return x.name}).join(', ')+'. Built on each note of the scale in turn, they come out '+data.chords.map(function(x){return x.word}).join(', ')+'.');
  if(data.parent.borrowed) p('kc-note','A '+$('#sScale').value.toLowerCase()+' scale has only '+sc.length+' notes, so it has no chord set of its own. These are the chords of its parent key, '+kname+'.');
  if(outside.length&&$('#sKView').value!=='shape') p('kc-note','The chord\'s root has a bold ring. Dashed rings are chord notes that sit outside your '+$('#sScale').value.toLowerCase()+' shape. Faded dots are scale notes that are not in this chord.');
  else if($('#sKView').value!=='shape') p('kc-note','The chord\'s root has a bold ring. Faded dots are scale notes that are not in this chord.');
}

function kcStop(){ if(kcTimer){ clearInterval(kcTimer); kcTimer=null; } var b=$('#sKPlay'); if(b) b.textContent='Play through'; }
function kcPlayThrough(){
  if(kcTimer){ kcStop(); return; }
  $('#sKPlay').textContent='Stop';
  kcSelect(0,true);
  kcTimer=setInterval(function(){
    if($('#v-sand').hidden||$('#sMode').value!=='keys'){ kcStop(); return; }
    if(kcIndex===6){ kcSelect(0,true); kcStop(); return; }  /* end on the home chord */
    kcSelect(kcIndex+1,true);
  },2000);
}
(function(){
  $('#sKPrev').addEventListener('click',function(){ kcStop(); kcSelect(kcIndex-1,true); });
  $('#sKNext').addEventListener('click',function(){ kcStop(); kcSelect(kcIndex+1,true); });
  $('#sKPlay').addEventListener('click',kcPlayThrough);
  $('#sKView').addEventListener('change',function(){ drawScale(); });
  $('#sMode').addEventListener('change',function(){ if($('#sMode').value!=='keys') kcStop(); });
})();
