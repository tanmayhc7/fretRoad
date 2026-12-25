/* Solo coach on the play-along screen: listens to single notes while the band plays and says how each one sits on the chord of that
   moment: a chord tone, a scale note or an outside note, and whether the first note after a change lands on the new chord.
   Everything is counted at sounding pitch, so capo and key change are included. Notes come from note-in.js.
   save.solo = the last ten solos: [{d, s: song, n: notes, c: chord tones, o: outside, l: landings, ln: changes met}] */
var SO={on:false,wait:0,ch:[],n:0,c:0,o:0,l:0,ln:0,third:0,thirds:0,lit:'',scale:null,tok:0,id:'',early:null},boardSo=null;
var SO_SCALE={blues:'blues',pop:'major',folk:'major',minor:'natural minor',andalus:'natural minor','ii-v-i':'major',dorian:'dorian',mixo:'mixolydian',lydian:'lydian',phrygian:'phrygian'};
var SO_INT=['root','flat 2nd','2nd','minor 3rd','major 3rd','4th','flat 5th','5th','sharp 5th','6th','flat 7th','major 7th'];
/* the scale to solo with, at sounding pitch: from the jam track, or from the song's key */
function soScale(){
  var m=/^#jam-j:([a-z0-9-]+):(\d+)$/.exec(location.hash),r,k; if(m&&SO_SCALE[m[1]]){ r=+m[2]; k=SO_SCALE[m[1]]; }
  else { var c=parseChord(J.keyName||''); if(!c) return null; r=c.root; k=/^m(?!aj)/.test(c.q)?'natural minor':'major'; }
  r=(r+J.tr+J.capo)%12; var pcs=scpcs(r,k),ok=pcs.slice(); if(k==='blues') scpcs(r,'mixolydian').forEach(function(p){ if(ok.indexOf(p)<0) ok.push(p); });   /* over a blues the sweet notes belong too */
  return {r:r,k:k,name:soName(r,k)+' '+k,pcs:pcs,ok:ok};
}
/* names at sounding pitch, spelled like the chart; with a capo the sounding key decides */
function soFlats(r,k){ return J.capo?(/minor|dorian|phrygian/.test(k||'')?[0,2,3,5,7,10]:[1,3,5,8,10]).indexOf(r)>-1:!!J.useFlats; }
function soName(pc,k){ var s=SO.scale; return (k?soFlats(pc,k):(s?soFlats(s.r,s.k):!!J.useFlats))?FLAT_NAMES[pc].replace('b','♭'):NAMES[pc]; }
function soBuild(){
  if($('#jSolo')) return; var b=document.createElement('button'); b.className='btn'; b.id='jSolo'; b.textContent='Solo coach'; $('#jMic').parentNode.insertBefore(b,$('#jMic').nextSibling); b.addEventListener('click',function(){ SO.on||SO.wait?soOff():soOn(); });
  var d=document.createElement('div'); d.className='gcard solo'; d.id='jSoloCard'; d.hidden=true;
  d.innerHTML='<span class="lab">Solo coach</span><p class="so-now" id="soNow"></p><p class="jsub" id="soLine"></p><div class="so-bars" id="soBars" hidden></div><div class="so-sum" id="soSum" role="status"></div><div id="boardSo" class="board-wrap"></div><p class="jsub" id="soKey"></p>';
  var st=document.querySelector('#jamRoot .jctl'); st.parentNode.insertBefore(d,st.nextSibling);
}
function soReset(){ SO.ch=[]; SO.n=SO.c=SO.o=SO.l=SO.ln=SO.third=SO.thirds=0; SO.early=null; }
function soOn(){
  if(J.listening||J.micWait) jamListen(false); if(J.drill) jamEndDrill();
  var tok=++SO.tok; SO.wait=1; SO.id=location.hash.replace(/^#jam-/,'').replace(/^(j:[a-z0-9-]+):\d+$/,'$1'); $('#jSolo').textContent='Starting...';
  micStart(function(ok,msg){
    if(tok!==SO.tok) return; SO.wait=0;   /* switched off, or left the song, while the mic was starting */
    if(!ok){ $('#jSolo').textContent='Solo coach'; $('#jSoloCard').hidden=false; soSay(msg||'Could not start the mic.'); return; }
    SO.on=true; soReset(); $('#jSolo').textContent='Stop solo coach'; $('#jSoloCard').hidden=false; $('#soSum').textContent=''; $('#soBars').hidden=true; niStart(soHeard,{hold:70});
    soSay(J.running?'Listening. Play single notes.':'Press Start and play single notes over the band.'); soBoard();
  });
}
function soOff(msg){
  if(!SO.on&&!SO.wait){ return; } if(SO.on) soEnd(); SO.tok++; SO.on=false; SO.wait=0; niStop(); micStop(); $('#jSolo').textContent='Solo coach'; SO.ch=[];
  soSay(msg||''); if(!$('#soSum').textContent&&!msg) $('#jSoloCard').hidden=true;
}
function soSay(t,kind){ var e=$('#soNow'); e.textContent=t; e.className='so-now'+(kind?' '+kind:''); }
/* the song changed under the coach: a new song, or the page was left */
function soLeave(){ if(SO.on||SO.wait) soOff(); var c=$('#jSoloCard'); if(c){ c.hidden=true; $('#soSum').textContent=''; } }
/* a chord begins: idx in J.snd, at = when it sounds (performance.now) */
function soChord(idx,at){
  if(!SO.on) return; var sym=J.snd[idx],c=parseChord(sym||''); if(!c) return; var p=SO.ch[SO.ch.length-1];
  SO.ch.push({sym:sym,shown:J.seq[idx],c:c,at:at,change:!!p&&p.sym!==sym,met:false}); if(SO.ch.length>4) SO.ch.shift(); soBoard(c);
  var h=SO.ch[SO.ch.length-1],e=SO.early; SO.early=null; if(e&&Math.abs(at-e.t)<400) soLand(h,e.t,e.tone,e.iv);
}
/* the chord a note belongs to. A note played just ahead of the change belongs to the new chord, also when that change is still to come */
function soAt(t){
  var next=null; if(J.running&&BK.on&&ac) for(var i=0;i<BK.q.length;i++){ var e=BK.q[i]; if(!e.count&&!e.end&&e.beat===0){ var at=performance.now()+(e.t-ac.currentTime)*1000; if(at-120<=t) next={sym:e.sym,idx:e.idx}; break; } }
  if(next){ var c=parseChord(next.sym); if(c) return {c:c,early:true,shown:J.seq[next.idx+(lpOn()?J.loop.a:0)]}; }
  for(var k=SO.ch.length-1;k>=0;k--) if(SO.ch[k].at-120<=t) return SO.ch[k]; return SO.ch[0]||null;
}
/* the band's own bass can reach the mic from the speakers: those notes are not the player's */
function soBand(m){ var p=SO.ch[SO.ch.length-1]; if(!J.running||J.style!=='band'||!p) return false; var r=bkRootMidi(p.sym); return m===r||m===r+bkFifth(p.sym); }
/* the listener needs a moment to be sure of a pitch, so a note began a little before the time it reports */
var SO_LAG=85;
function soHeard(n){
  if(!SO.on) return; var t0=n.t-SO_LAG,nm=soName(n.pc),h=soAt(t0); if(!h||!(J.running||recPlaying())){ soSay('That is '+nm+'. '+(J.running?'Wait for the count.':(recPlaying()?(REC.marks.length?'Wait for the first chord.':'Mark the chord changes first, so I know which chord is playing.'):'Press Start and play over the band.'))); return; }
  if(soBand(n.midi)) return;
  var iv=(n.pc-h.c.root+12)%12,tone=h.c.tones.indexOf(n.pc)>-1||h.c.bass===n.pc,sc=SO.scale,out=!tone&&!!sc&&sc.ok.indexOf(n.pc)<0,name=chordSym(h.c,sc?soFlats(sc.r,sc.k):J.useFlats)+(J.capo&&h.shown?' (your '+h.shown+' shape)':'');
  SO.n++; if(tone) SO.c++; if(out) SO.o++; if(h.early){ SO.early={t:t0,tone:tone,iv:iv}; } else soLand(h,t0,tone,iv);
  soSay(nm+(tone?': the '+SO_INT[iv]+' of '+name+'.':(out?': outside the scale. Slide on to a lit note.':(sc?': in the scale, passing over '+name+'.':': not in '+name+', a passing note.'))),tone?'good':(out?'bad':'')); soBars();
}
/* the first note near a chord change: did it land on the new chord? */
function soLand(h,t,tone,iv){ if(!h.change||h.met) return; h.met=true; if(t-h.at>Math.min(1200,60000/J.bpm*1.5)) return; SO.ln++; if(h.c.tones.some(function(p){ var d=(p-h.c.root+12)%12; return d===3||d===4; })) SO.thirds++; if(tone){ SO.l++; if(iv===3||iv===4) SO.third++; } }
function soPct(a,b){ return b?Math.round(a/b*100):0; }
function soBars(){
  var b=$('#soBars'); b.hidden=false; b.innerHTML=''; [['Notes',String(SO.n)],['On the chord',soPct(SO.c,SO.n)+'%'],['Changes landed',SO.ln?SO.l+' of '+SO.ln:'none yet'],['Outside',SO.scale?soPct(SO.o,SO.n)+'%':'no key known']].forEach(function(x){ var d=document.createElement('div'),s=document.createElement('strong'),i=document.createElement('span'); s.textContent=x[1]; i.textContent=x[0]; d.appendChild(s); d.appendChild(i); b.appendChild(d); });
}
function soList(){ return Array.isArray(save.solo)?save.solo.filter(function(x){ return x&&typeof x==='object'&&['n','c','o','l','ln'].every(function(k){ return typeof x[k]==='number'&&isFinite(x[k]); })&&x.n>0; }):[]; }
/* the band stopped: sum up, compare with the last solo over the same song, keep it */
function soEnd(){
  if(!SO.on) return; if(!SO.n){ soReset(); return; }
  var el=$('#soSum'); if(SO.n<12){ el.textContent='That was '+SO.n+(SO.n===1?' note':' notes')+'. Play once round the chords and I can tell you more.'; soReset(); return; }
  var id=SO.id,was=soList().filter(function(x){ return x.s===id; }).pop(),c=soPct(SO.c,SO.n),land=soPct(SO.l,SO.ln),o=soPct(SO.o,SO.n);
  var t=SO.n+' notes, '+c+'% on the chord'+(SO.ln?', and you landed '+SO.l+' of '+SO.ln+' chord changes':'')+'. ';
  if(was){ var w=soPct(was.c,was.n),d=c-w; t+=Math.abs(d)<4?'About the same as last time ('+w+'%). ':(d>0?'Up from '+w+'% last time. ':'Last time it was '+w+'%. '); }
  el.textContent=t+soTip(c,land,o);
  save.solo=soList().concat([{d:Date.now(),s:id,t:String(J.title).slice(0,60),n:SO.n,c:SO.c,o:SO.o,l:SO.l,ln:SO.ln}]).slice(-10); persist(); soReset();
}
function soTip(c,land,o){
  if(o>25) return 'Next time, stay on the lit notes for one full round before you add anything else.';
  if(SO.ln>=4&&land<50) return 'Next time, pick one thing: when the chord changes, make your first note one from the new chord. On the neck those are gold.';
  if(c<35) return 'Next time, end each phrase on a gold note and let it ring.';
  if(SO.thirds>=4&&SO.third/SO.thirds<.25) return 'Good control of the chords. Next, try landing on the third of each new chord: it says the most about it.';
  return 'That follows the chords well. Next, leave a bar empty now and then, and answer yourself.';
}
/* the neck: scale notes, with the notes of the chord of this moment lit */
function soBoard(c){
  var h=$('#boardSo'); if(!h) return; var std=typeof tuningId!=='function'||tuningId()==='std',sc=SO.scale=soScale(); $('#soLine').textContent=(sc?'Scale: '+sc.name+'. ':'I do not know the key of this song, so only the chord notes light up. ')+'Use headphones, so the mic hears you and not the band.';
  h.hidden=!std; $('#soKey').textContent=std?'Gold: in the chord right now. Outlined: in the scale.'+(J.capo?' Frets are counted from the nut, and start at your capo.':''):'The neck picture is only for standard tuning.'; if(!std) return;
  if(!boardSo) boardSo=createBoard(h,function(s,f){ pluck(OPEN[s]+f); boardSo.vib(s); }); c=c||(SO.ch.length?SO.ch[SO.ch.length-1].c:parseChord(J.snd[J.idx]||''));
  var tones=c?c.tones:[],key=[sc&&sc.name,tones.join(),J.capo].join('|'); if(key===SO.lit) return; SO.lit=key; boardSo.clearOrbs();
  for(var s=0;s<6;s++) for(var f=J.capo;f<=FRETS;f++){ var p=pcOf(s,f),t=tones.indexOf(p)>-1; if(t||(sc&&sc.pcs.indexOf(p)>-1)) boardSo.orb('s'+s+','+f,{s:s,f:f,kind:t?'tone':'ghost',label:NAMES[p]}); }
}
document.addEventListener('miclost',function(){ if(SO.on) soOff('The microphone stopped: it was unplugged or switched off.'); });
function soCoachText(){
  var L=soList(); if(!L.length) return ''; return 'Solo coach (single notes heard over the band, last '+Math.min(3,L.length)+'): '+L.slice(-3).map(function(x){ return '"'+(x.t||'a song')+'" '+x.n+' notes, '+soPct(x.c,x.n)+'% chord tones'+(x.ln?', '+soPct(x.l,x.ln)+'% of changes landed':'')+', '+soPct(x.o,x.n)+'% outside'; }).join('; ')+'.';
}
