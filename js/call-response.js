/* Call and Response (#practice-callresponse): the app plays a short phrase, the player plays it back by ear. Phrases start at two
   notes and grow after two clean answers in a row, and shrink after two rough ones. Any octave counts. Without a mic the answer
   can be clicked on the neck. Runs inside the play screen (play.js); notes come from note-in.js. save.echo = {len: 2-7} */
var EC={len:2,up:0,down:0,seq:[],names:[],k:0,miss:0,shown:false,busy:false,t:0},EC_GAP=.48;
PRACTICE.push({id:'callresponse',name:'Call and Response',desc:'Hear a short phrase, then play it back on your guitar by ear.',needs:2,kind:'call',type:'play',tier:'Intermediate',rounds:8,
  primer:['You hear a short phrase, then it is your turn: play it back, one note at a time, in any octave. The first note is named for you.','Hum the phrase before you reach for the guitar. If you can hum it, you can find it.','Phrases start at two notes. Two clean answers in a row make them longer.']});
function ecLen(){ var n=save.echo&&typeof save.echo==='object'?Math.round(+save.echo.len):0; return n>=2&&n<=7?n:2; }
function ecPhrase(len){
  var r=rnd(12),kind=pick(['minor pentatonic','major pentatonic']),iv=SCL[kind].iv,pool=[],m; for(m=52;m<=71;m++) if(iv.indexOf((m-r+120)%12)>-1) pool.push(m);
  var i=2+rnd(pool.length-4),out=[pool[i]]; while(out.length<len){ var d=pick([-2,-1,-1,1,1,2]),j=i+d; if(j<0||j>=pool.length||(out.length>1&&pool[j]===out[out.length-2]&&Math.random()<.7)) continue; i=j; out.push(pool[i]); }
  return {seq:out,key:NAMES[r]+' '+kind};
}
function ecStart(M0){ ecStop();
  EC.len=ecLen(); EC.up=EC.down=0; PL.state='call'; for(var i=0;i<M0.rounds;i++) PL.items.push({}); niStart(ecHeard,{hold:80}); ecRound();
}
function ecStop(){ clearTimeout(EC.t); if(NI.cb===ecHeard) niStop(); EC.busy=true; }
function ecRound(){
  var P=ecPhrase(EC.len),d=''; EC.seq=P.seq; EC.key=P.key; EC.k=0; EC.miss=0; EC.shown=false; EC.busy=false; niSkip();   /* the last note of the phrase before may still ring */
  $('#pStep').textContent='Phrase '+(PL.i+1)+' of '+PL.items.length+' · '+EC.len+' notes';
  PL.items.forEach(function(_,i){ d+='<i class="'+(i<PL.i?'ok':(i===PL.i?'on':''))+'"></i>'; }); $('#pDots').innerHTML=d;
  $('#pPrompt').textContent='Listen, then play it back'; boardP.clearOrbs(); boardP.clearLinks(); ecDraw();
  var a=$('#pActs'); a.innerHTML=''; mkBtn(a,'Hear it again','',ecPlay); mkBtn(a,'Show me the notes','',ecShow); mkBtn(a,'Skip','quiet',function(){ if(!EC.busy){ EC.miss++; ecEnd(); } });
  playSetFb(''); typeInto($('#pBubble'),'It starts on '+NAMES[EC.seq[0]%12]+'. '+(Mic.on?'Play it back on your guitar, any octave.':'Turn on the mic and play it back, or click the notes on the neck.'));
  ecPlay();
}
function ecPlay(){
  if(!soundOn) toast('Sound is off. Turn it on in the top bar to hear the phrase.'); clicksCancel(CUED);
  EC.seq.forEach(function(m,i){ pluck(m,.15+i*EC_GAP,.8); }); niMute((.15+EC.seq.length*EC_GAP)*1000+700,EC.seq);
}
function ecDraw(){ $('#pSeq').innerHTML=EC.seq.map(function(m,i){ return '<span class="chip'+(i<EC.k?' ok':(i===EC.k?' on':''))+'">'+(i<EC.k||!i||EC.shown?NAMES[m%12]:'?')+'</span>'; }).join(''); }
function ecShow(){ if(EC.busy) return; EC.shown=true; ecDraw(); boardP.clearOrbs(); EC.seq.forEach(function(m,i){ var c=niCell(m); if(c) boardP.orb('e'+c.s+','+c.f,{s:c.s,f:c.f,kind:i?'scale':'root',label:NAMES[m%12]}); }); boardP.see(); playSetFb('Here are the notes. Play them, then listen again without looking. This phrase will not count as clean.'); }
/* n = {pc, midi, name}, from the mic or from a click on the neck */
function ecHeard(n){
  if(PL.state!=='call'||EC.busy) return; var want=EC.seq[EC.k]%12;
  if(n.pc===want){
    var c=n.at||niCell(n.midi); if(c){ boardP.orb('g'+EC.k,{s:c.s,f:c.f,kind:'found',label:NAMES[want]}); boardP.burst(c.s,c.f,'#63d8c3'); }
    EC.k++; ecDraw(); if(EC.k>=EC.seq.length) return ecEnd(); playSetFb('Yes. '+(EC.seq.length-EC.k)+' to go.','good'); return;
  }
  if(EC.k&&n.pc===EC.seq[EC.k-1]%12) return;   /* the last right note, still ringing or played again */
  EC.miss++; var up=EC.k&&EC.seq[EC.k]>EC.seq[EC.k-1];
  playSetFb('I heard '+n.name+'. '+(EC.k?(EC.miss>1?'The next note is '+(up?'higher':'lower')+' than '+NAMES[EC.seq[EC.k-1]%12]+'.':'Hum the phrase and try again from there.'):'It starts on '+NAMES[want]+'.'),'bad');
}
function ecClick(s,f){ if(PL.state!=='call') return; niMute(1200,[OPEN[s]+f]); ecHeard({midi:OPEN[s]+f,pc:pcOf(s,f),name:NAMES[pcOf(s,f)],at:{s:s,f:f}}); }
function ecEnd(){
  EC.busy=true; var clean=!EC.miss&&!EC.shown; PL.done++; if(clean) PL.clean++; else PL.mistakes++;
  var was=EC.len; if(clean){ EC.down=0; if(++EC.up>=2){ EC.up=0; EC.len=Math.min(7,EC.len+1); } } else { EC.up=0; if(++EC.down>=2){ EC.down=0; EC.len=Math.max(2,EC.len-1); } }
  if(EC.len!==was){ save.echo={len:EC.len}; persist(); }
  EC.k=EC.seq.length; ecDraw(); playSetFb((clean?'Played back clean, in '+EC.key+'.':'That phrase was '+EC.seq.map(function(m){ return NAMES[m%12]; }).join(' ')+', in '+EC.key+'.')+(EC.len>was?' Next one is a note longer.':(EC.len<was?' The next one is a note shorter.':'')),clean?'good':'');
  EC.t=setTimeout(function(){ PL.i++; if(PL.i>=PL.items.length){ ecStop(); showPlayResult(); } else ecRound(); },clean?1500:2600);
}
function ecNote(){ return 'You are on phrases of '+EC.len+' notes. '; }
