/* Answer quiz questions on a real guitar. Off until the player taps "Answer on my guitar"; clicking always works too.
   A played answer locks in once the note has held for about a third of a second, so a brushed string does not count.
   The microphone hears pitch, not strings: a note asked for on one string is accepted at that pitch wherever it was played. */
var QM={want:false,busy:false,gen:0};
/* choice questions whose answer is a note worked out in the head. Never the ones that point at a fret: playing that fret would give it away */
var QM_SAY=['fifthOf','thirdOf','thirdMinor','pDeg','bDeg','pBlue','mDeg','bNextLetter','bBetween','scMiss1','scDeg1','exMiss','exDeg'];
function qmKind(q){
  if(!q) return ''; if(q.kind==='click'||q.kind==='clicks') return q.kind;
  return QM_SAY.indexOf(q.key)>-1&&q.choices&&q.choices.every(function(c){ return NAMES.indexOf(c.label)>-1; })?'say':'';
}
function qmRender(){
  var row=$('#qMic'); if(!row) return; var q=Q.queue[Q.i],k=Q.active&&!Q.answered?qmKind(q):'';
  row.hidden=!qmKind(q); if(row.hidden) return;
  var b=row.querySelector('button'),on=QM.want&&Mic.on; b.disabled=QM.busy; b.textContent=QM.busy?'Starting the mic…':(on?'Stop listening':'Answer on my guitar'); b.setAttribute('aria-pressed',on?'true':'false');
  if(on&&k) qmSay(k==='clicks'?'Listening. Play the notes in order, any octave.':(k==='say'?'Listening. Play the answer on any string, and let it ring.':'Listening. Play the note and let it ring.')+(typeof tuningId==='function'&&tuningId()!=='std'?' Quizzes use standard tuning.':''));
  else if(!on&&!QM.err) qmSay('');
}
function qmSay(t){ $('#qMic span').textContent=t; }
/* a new question: whatever is still ringing belongs to the last one */
function qmNext(){ if(QM.want&&Mic.on) niSkip(); qmRender(); }
function qmToggle(){
  if(QM.busy) return; if(QM.want&&Mic.on){ qmOff(); return; }
  QM.want=true; qmOpen();
}
function qmOpen(){
  var g=++QM.gen; QM.busy=true; QM.err=''; qmRender();
  micStart(function(ok,msg){
    if(g!==QM.gen) return; QM.busy=false;
    if(!ok){ QM.want=false; QM.err=msg||'The microphone did not start.'; qmRender(); qmSay(QM.err); return; }
    niStart(qmHeard,{hold:320}); qmRender();
  });
}
function qmOff(){ QM.want=false; QM.err=''; qmPause(); qmRender(); }
/* leaving the quiz closes the mic; the next quiz opens it again if it was on */
function qmPause(){ QM.gen++; QM.busy=false; niStop(); if(Mic.on||Mic.pending) micStop(); }
function qmEnter(){ if(QM.want&&!QM.busy) qmOpen(); }
function qmMute(ms,notes){ if(QM.want) niMute(ms,notes); }
function qmHeard(n){
  var q=Q.queue[Q.i],k=qmKind(q); if(!k||!Q.active||Q.answered||$('#qMain').hidden) return;
  if(k==='say'){
    var i=q.choices.map(function(c){ return c.label; }).indexOf(NAMES[n.pc]); if(i<0){ qmSay('I heard '+n.name+', which is not one of the answers. Play one of the four.'); return; }
    qmSay('I heard '+n.name+'.'); pickChoice(i); return;
  }
  if(k==='clicks'){ if(q.k&&n.pc===q.seq[q.k-1]&&q.seq[q.k]!==n.pc) return;   /* the last right note, plucked again or still ringing */
    var m=n.midi; while(m>OPEN[0]+FRETS) m-=12; while(m<OPEN[5]) m+=12; var c=niCell(m); if(c){ onCellQ(c.s,c.f,true); if(!Q.answered) qmSay('I heard '+n.name+'.'); } return; }
  var at=niCell(n.midi,q.click.s),there=at&&at.s===q.click.s&&(q.click.f===undefined||at.f===q.click.f);
  if(n.pc===q.click.pc&&!there){ qmSay('That is '+n.name+', but not the one asked for: listen for a '+(n.midi<OPEN[q.click.s]?'higher':'different')+' octave on the '+SNAME[q.click.s]+' string.'); return; }
  if(!at){ var mm=n.midi; while(mm>OPEN[0]+FRETS) mm-=12; while(mm<OPEN[5]) mm+=12; at=niCell(mm); }
  qmSay('I heard '+n.name+'.'); if(at) onCellQ(at.s,at.f,true);
}
document.addEventListener('miclost',function(){ if(!QM.want||$('#v-quiz').hidden) return; qmOff(); qmSay('The microphone stopped: it was unplugged or switched off. Tap the button to go on, or click the neck.'); });
$('#qMic button').addEventListener('click',qmToggle);
