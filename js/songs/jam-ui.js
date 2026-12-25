/* Play-along view: scrolling chart, now/next chord diagrams with finger tips, backing band, live chord check and change drills. */
var J={built:false,title:'',chart:null,sym:[],seq:[],snd:[],bpm:80,bpc:4,bpb:4,style:'band',tr:0,capo:0,idx:0,running:false,listening:false,cur:null,log:[],drill:null,raf:0,lastSample:0,count:true,solo:'',orig:null,drillT:0,back:null,micWait:false,loop:null,re:false};
function leaveJam(){ if(!J.built) return; clearTimeout(J.drillT); if(typeof recLeave==='function') recLeave(); if(J.running) jamStop(); if(J.listening||J.micWait) jamListen(false); soLeave(); cancelAnimationFrame(J.raf); }
function jamBuild(){
  if(J.built) return; J.built=true;
  $('#jamRoot').innerHTML=
  '<div class="jam-head"><button class="btn" id="jBack">Songs</button><div><h1 id="jTitle"></h1><p class="jsub" id="jSub"></p></div></div>'+
  '<div class="stage">'+
   '<div class="gcard now"><span class="lab">Now</span><div class="bigname" id="jNowName">&nbsp;</div><div id="jNowDia" class="dia"></div><div class="beats" id="jBeats" aria-hidden="true"></div></div>'+
   '<div class="gcard next"><span class="lab">Next <b id="jIn"></b></span><div class="bigname sm" id="jNextName">&nbsp;</div><div id="jNextDia" class="dia"></div><p class="tip" id="jTip"></p></div>'+
   '<div class="gcard feed"><span class="lab">Listening</span><div class="heard" id="jHeard">Mic is off. Tap "Listen to me" and strum along.</div><div class="log" id="jLog" aria-live="polite"></div></div>'+
  '</div>'+
  '<div class="jctl">'+
   '<button class="btn primary big" id="jGo">Start</button>'+
   '<label>Tempo <input type="range" id="jBpm" min="40" max="180" step="2"><b id="jBpmV"></b></label>'+
   '<label>Beats per chord <select id="jBpc"><option>2</option><option>3</option><option selected>4</option><option>6</option><option>8</option></select></label>'+
   '<label>Time <select id="jBpb"><option value="4">4/4</option><option value="3">3/4</option></select></label>'+
   '<label>Backing <select id="jStyle"><option value="click">Click only</option><option value="strum">Guitar strum</option><option value="band" selected>Full band</option></select></label>'+
   '<label>Volume <input type="range" id="jVol" min="0" max="1" step=".05" value=".8"></label>'+
   '<label>Capo <select id="jCapo"></select></label>'+
   '<label>Key <span class="tr"><button class="btn" id="jTrM" aria-label="Down a semitone">&minus;</button><b id="jTrV">0</b><button class="btn" id="jTrP" aria-label="Up a semitone">+</button></span></label>'+
   '<label class="chk"><input type="checkbox" id="jCount" checked> Count in</label>'+'<label class="chk"><input type="checkbox" class="lefty-toggle"> Left-handed</label>'+'<label class="chk">Tuning <select class="tuning-select" aria-label="Tuning"><option value="std">Standard</option><option value="dadgad">DADGAD</option></select></label>'+
   '<button class="btn" id="jMic">Listen to me</button><button class="btn" id="jCoach">Coach me on this song</button>'+
  '</div>'+
  '<div class="chartwrap" id="jChart"></div>'+
  '<div class="gcard stats"><h3>Your chord changes</h3><p class="jsub">Time from the beat to a clean strum, averaged. Slow ones are your homework.</p><div id="jStats"></div></div>';
  var cs=$('#jCapo'); for(var i=0;i<=9;i++){var o=document.createElement('option'); o.value=i; o.textContent=i?('Capo '+i):'No capo'; cs.appendChild(o);}
  $('#jBack').addEventListener('click',function(){location.hash='songs'});
  $('#jGo').addEventListener('click',function(){J.running?jamStop():jamStart()});
  $('#jBpm').addEventListener('input',function(){J.bpm=+this.value; $('#jBpmV').textContent=J.bpm; bkSetBpm(J.bpm); if(typeof castTempo==='function') castTempo();});
  $('#jBpc').addEventListener('change',function(){J.bpc=+this.value; jamRestartIfRunning()});
  $('#jBpb').addEventListener('change',function(){J.bpb=+this.value; jamRestartIfRunning()});
  $('#jStyle').addEventListener('change',function(){J.style=this.value; BK.style=J.style;});
  $('#jVol').addEventListener('input',function(){BK.vol=+this.value; if(BK.out) BK.out.gain.value=BK.vol;});
  $('#jCapo').addEventListener('change',function(){J.capo=+this.value; jamRebuildSeq(); jamRestartIfRunning();});
  $('#jTrM').addEventListener('click',function(){jamTranspose(-1)}); $('#jTrP').addEventListener('click',function(){jamTranspose(1)});
  $('#jCount').addEventListener('change',function(){J.count=this.checked});
  soBuild(); syncLefty(); if(typeof syncTuning==="function") syncTuning();
  $('#jMic').addEventListener('click',function(){jamListen(!J.listening)});
  $('#jCoach').addEventListener('click',function(){ var id=/^#jam-(.+)$/.exec(location.hash); if(id) location.hash='coach-'+id[1]; });
}
function jamSetSong(title,seqArr,chart,opts){
  if(J.running) jamStop(); soLeave(); J.loop=null; opts=opts||{}; J.title=title; J.chart=chart; J.orig=seqArr.slice(); J.tr=0; J.capo=opts.capo||0; J.bpm=opts.bpm||80; J.bpc=opts.bpc||4; J.bpb=opts.bpb||4; J.solo=opts.solo||''; J.drill=null; J.back=null; J.idx=0; J.log=[]; J.head=opts.head||null; J.sub=opts.sub||''; J.keyName=opts.keyName||'';
  J.useFlats=jamFlats(); clearTimeout(J.drillT); var db=$('#jDrillBar'); if(db) db.remove();
  $('#jTitle').textContent=title; $('#jBpm').value=J.bpm; $('#jBpmV').textContent=J.bpm; $('#jBpc').value=String(J.bpc); $('#jBpb').value=String(J.bpb); $('#jCapo').value=String(J.capo); $('#jTrV').textContent='0';
  jamRebuildSeq(); renderChartDom(); lpBuild(); jamShow(0); jamStats();
  jamSub();
  $('#jLog').innerHTML=''; $('#jHeard').textContent=J.listening?'Listening. Strum when you are ready.':'Mic is off. Tap "Listen to me" and strum along.';
}
/* the line under the title: the key follows the Key buttons, so it always names what is on screen */
function jamSub(){
  if(J.head){ var h=J.head(J.tr); J.title=h.title; J.solo=h.solo; $('#jTitle').textContent=h.title; }
  var sub=J.keyName?'Key of '+(J.tr?transposeChord(J.keyName,J.tr,J.useFlats):J.keyName):J.sub;
  $('#jSub').textContent=sub+(J.solo?(sub?' · ':'')+'Solo with: '+J.solo:'');
}
function jamRebuildSeq(){
  J.sym=J.orig.map(function(s){return J.tr?transposeChord(s,J.tr,J.useFlats):s});
  J.seq=J.drill?J.drill.pair.slice():J.sym.slice();
  J.snd=J.seq.map(function(s){return J.capo?transposeChord(s,J.capo,false):s});
}
/* write the new key the way it is usually written: E major with sharps, E flat major with flats */
function jamFlats(){
  if(!J.tr) return J.orig.some(function(s){return /^[A-G]b/.test(s)}); var k=parseChord(J.keyName||J.orig[0]||''); if(!k) return false; var r=(k.root+J.tr)%12;
  return (/^m(?!aj)/.test(k.q)?[0,2,3,5,7,10]:[1,3,5,8,10]).indexOf(r)>-1;
}
function jamTranspose(d){ J.tr=(J.tr+d+12)%12; J.useFlats=jamFlats(); if(J.tr>6) $('#jTrV').textContent=(J.tr-12); else $('#jTrV').textContent='+'+J.tr; if(J.tr===0) $('#jTrV').textContent='0'; if(!J.drill) jamSub();
  else { J.drill.pair=J.drill.pair.map(function(s){return transposeChord(s,d,J.useFlats)}); var db=$('#jDrillBar'); if(db) db.firstChild.textContent='Drilling '+J.drill.pair.join(' ↔ '); $('#jSub').textContent='Drill '+J.drill.pair.join(' ↔ ')+' · starts slow and speeds up after four clean changes.'; }
  jamRebuildSeq(); renderChartDom(); jamStats(); jamShow(J.idx); jamRestartIfRunning(); }
function renderChartDom(){ renderChartRows(); lpMark(); }
function renderChartRows(){
  var host=$('#jChart'); host.innerHTML=''; var n=0;
  if(!J.chart){ var seqDiv=document.createElement('div'); seqDiv.className='cl bars'; J.sym.forEach(function(s,i){var b=document.createElement('span'); b.className='seg'; b.dataset.i=i; b.innerHTML='<b class="ch">'+s+'</b><span class="ly">&nbsp;</span>'; seqDiv.appendChild(b)}); host.appendChild(seqDiv); return; }
  J.chart.sections.forEach(function(sec){
    if(sec.name){var h=document.createElement('div'); h.className='sec'; h.textContent=sec.name; host.appendChild(h);}
    sec.lines.forEach(function(l){
      var d=document.createElement('div'); d.className='cl'; if(l.blank){d.className='cl gap'; host.appendChild(d); return;}
      if(!l.chords.length){d.className='cl plain'; d.textContent=l.text; host.appendChild(d); return;}
      var first=l.chords[0].at; if(first>0&&l.text.slice(0,first).trim()){var s0=document.createElement('span'); s0.className='seg'; s0.innerHTML='<b class="ch">&nbsp;</b>'; var ly=document.createElement('span'); ly.className='ly'; ly.textContent=l.text.slice(0,first); s0.appendChild(ly); d.appendChild(s0);}
      l.chords.forEach(function(c,k){
        var end=k+1<l.chords.length?l.chords[k+1].at:l.text.length, seg=document.createElement('span'); seg.className='seg'; seg.dataset.i=n;
        var sym=J.tr?transposeChord(c.sym,J.tr,J.useFlats):c.sym; seg.innerHTML='<b class="ch"></b><span class="ly"></span>'; seg.querySelector('.ch').textContent=sym; seg.querySelector('.ly').textContent=l.text.slice(c.at,end)||' ';
        seg.addEventListener('click',function(){ if(!J.drill&&!J.running){J.idx=+seg.dataset.i; jamShow(J.idx)} }); d.appendChild(seg); n++;
      });
      host.appendChild(d);
    });
  });
}
function jamShow(i,beat,bpc){
  var len=J.seq.length; if(!len) return; i=((i%len)+len)%len; J.idx=i;
  var cur=J.seq[i], lp=lpOn(), nxt=J.seq[lp&&i===lp.b?lp.a:(i+1)%len]; if(SO.on&&!J.running&&!recPlaying()) soBoard(parseChord(J.snd[i]));
  $('#jNowName').textContent=cur; $('#jNowDia').innerHTML=chordDiagram(cur,{w:150});
  $('#jNextName').textContent=nxt; $('#jNextDia').innerHTML=chordDiagram(nxt,{w:112});
  var info=changeInfo(cur,nxt), same=cur===nxt;
  $('#jTip').innerHTML=same?'Same chord again. Keep it ringing.':'<b>'+(info.moves===null?'':info.moves+(info.moves===1?' finger moves. ':' fingers move. '))+(info.hard?'This one is tricky. ':'')+'</b>'+info.tip;
  var segs=document.querySelectorAll('#jChart .seg'); for(var k=0;k<segs.length;k++) segs[k].classList.toggle('now',+segs[k].dataset.i===(J.drill?-1:i)&&segs[k].dataset.i!==undefined);
  var now=document.querySelector('#jChart .seg.now'); if(now&&!SO.on&&(J.running||(typeof recPlaying==='function'&&recPlaying()))) now.scrollIntoView({block:'center',behavior:'smooth'});
  var bd=$('#jBeats'), bp=bpc||J.bpc; if(bd.children.length!==bp){bd.innerHTML=''; for(var b=0;b<bp;b++) bd.appendChild(document.createElement('i'));}
  for(var b2=0;b2<bd.children.length;b2++) bd.children[b2].className=(beat!==undefined&&b2<=beat)?(b2===beat?'on cur':'on'):'';
  $('#jIn').textContent=(beat===undefined)?'':('in '+(bp-beat)+(bp-beat===1?' beat':' beats'));
}
function jamStart(){
  if(!J.seq.length) return; if(typeof recPause==='function') recPause(); J.cur=null; J.log=[]; SO.ch=[]; $('#jLog').innerHTML='';
  var ok=bkStart({bpm:J.bpm,bpc:J.bpc,bpb:J.bpb,style:J.style,seq:lpCut(J.snd),loop:true,countIn:J.count?1:0,vol:+$('#jVol').value});
  if(!ok){toast('Audio is not available in this browser.'); return;}
  J.running=true; $('#jGo').textContent='Stop'; $('#jGo').classList.remove('primary'); cancelAnimationFrame(J.raf); J.raf=requestAnimationFrame(jamTick);
}
/* the count is over, or was cut short: the card says again whether it is listening */
function jamHeardIdle(){ var h=$('#jHeard'); if(/^Count in/.test(h.textContent)) h.textContent=J.listening?'Listening. Strum when you are ready.':'Mic is off. Tap "Listen to me" and strum along.'; }
function jamStop(){ bkStop(); jamHeardIdle(); J.running=false; $('#jGo').textContent='Start'; $('#jGo').classList.add('primary'); $('#jBeats').querySelectorAll('i').forEach(function(i){i.className=''}); $('#jIn').textContent=''; J.cur=null; if(!J.re) soEnd(); }
function jamRestartIfRunning(){ if(J.running){J.re=true; jamStop(); J.re=false; jamStart();} else jamShow(J.idx); }
function jamListen(on){
  var btn=$('#jMic'); if(on) soOff();
  if(!on){ J.micWait=false; clStop(); micStop(); J.listening=false; btn.textContent='Listen to me'; $('#jHeard').textContent='Mic is off. Tap "Listen to me" and strum along.'; return; }
  if(J.micWait) return;   /* already on its way */
  btn.textContent='Starting...'; J.micWait=true;
  micStart(function(ok,msg){
    if(!J.micWait){ btn.textContent='Listen to me'; return; } J.micWait=false;   /* left the song while the mic was starting */
    if(!ok){btn.textContent='Listen to me'; $('#jHeard').textContent=msg||'Could not start the mic.'; return;}
    clStart(); J.listening=true; btn.textContent='Stop listening'; $('#jHeard').textContent='Listening. Strum when you are ready.';
  });
}
document.addEventListener('miclost',function(){ if(!J.listening) return; jamListen(false); $('#jHeard').textContent='The microphone stopped: it was unplugged or switched off. Tap "Listen to me" to go on.'; });
function jamTick(){
  J.raf=requestAnimationFrame(jamTick); if(!ac) return;
  while(BK.q.length&&BK.q[0].t<=ac.currentTime){ jamEvent(BK.q.shift()); }
  if(J.listening&&J.cur&&!J.cur.count&&ac.currentTime-J.lastSample>.05){ J.lastSample=ac.currentTime; jamHear(); }
}
function jamEvent(e){
  if(e.count){ $('#jIn').textContent=''; $('#jHeard').textContent='Count in... '+e.left; jamShow(lpOn()?J.loop.a:0,undefined); return; }
  if(e.end){jamStop(); return;}
  var lp=lpOn(),i=e.idx+(lp?lp.a:0),n=J.seq.length;
  jamHeardIdle(); if(e.beat===0) soChord(i,performance.now()-(ac.currentTime-e.t)*1000);
  if(e.beat===0){ jamFinishSlot(); J.cur={slot:e.slot,idx:i,sym:e.sym,start:e.t,run:0,runStart:null,done:false,prev:J.seq[lp&&i===lp.a?lp.b:(i+n-1)%n],shown:J.seq[i]}; }
  jamShow(i,e.beat,e.bpc);
}
function jamHear(){
  var c=J.cur; if(!c) return; var r=clSample(c.sym); if(!r) return;
  if(r.quiet){ $('#jHeard').textContent='Waiting for a strum...'; $('#jHeard').className='heard'; c.run=0; c.runStart=null; return; }
  if(r.ok){ if(!c.runStart) c.runStart=ac.currentTime; c.run++; $('#jHeard').textContent='Hearing '+c.shown+'. Nice.'; $('#jHeard').className='heard good';
    if(c.run>=3&&!c.done){ c.done=true; c.delay=Math.max(0,c.runStart-c.start); jamRecord(c,true); } }
  else { c.run=0; c.runStart=null; var hd=r.heard&&J.capo?transposeChord(r.heard,-J.capo,J.useFlats):r.heard;   /* name it by its shape, like the chart does */ $('#jHeard').textContent='Hearing '+(hd||'?')+(c.shown!==hd?'. You need '+c.shown+'.':''); $('#jHeard').className='heard bad'; }
}
function jamFinishSlot(){ var c=J.cur; if(!c||c.done||!J.listening||c.count) return; c.done=true; c.delay=null; jamRecord(c,false); }
function jamRecord(c,hit){
  if(!c.prev||c.prev===c.shown){ return; }
  var key=c.prev+'>'+c.shown; if(!save.chg) save.chg={}; var s=save.chg[key]||(save.chg[key]={n:0,sum:0,miss:0});
  s.n++; if(hit) s.sum+=c.delay; else s.miss++; persist();
  var beat=60/J.bpm, late=hit&&c.delay>beat*.6, chip=document.createElement('span'); chip.className='chip '+(hit?(late?'late':'good'):'miss');
  chip.textContent=c.prev+' → '+c.shown+' '+(hit?(c.delay<.12?'on the beat':c.delay.toFixed(1)+'s late'):'missed'); $('#jLog').insertBefore(chip,$('#jLog').firstChild); while($('#jLog').children.length>6) $('#jLog').removeChild($('#jLog').lastChild);
  jamStats();
  if(J.drill){ var good=hit&&!late; J.drill.streak=good?J.drill.streak+1:0; if(J.drill.streak>=4&&J.bpm<J.drill.target){ J.drill.streak=0; J.bpm=Math.min(J.drill.target,J.bpm+4); BK.bpm=J.bpm; if(typeof castTempo==='function') castTempo(); $('#jBpm').value=J.bpm; $('#jBpmV').textContent=J.bpm; $('#jSub').textContent='Drill '+J.drill.pair.join(' ↔ ')+' · speeding up: '+J.bpm+' of '+J.drill.target+' bpm'; } }
}
function jamStats(){
  var el=$('#jStats'); if(!el) return; var rows=[]; var chg=save.chg||{};
  var pairs={}; J.sym.forEach(function(s,i){var n=J.sym[(i+1)%J.sym.length]; if(s!==n) pairs[s+'>'+n]=1});
  Object.keys(pairs).forEach(function(k){ var s=chg[k]; var a=k.split('>'), info=changeInfo(a[0],a[1]); rows.push({k:k,a:a,n:s?s.n:0,avg:s&&s.n-s.miss>0?s.sum/(s.n-s.miss):null,miss:s?s.miss:0,hard:info.hard,moves:info.moves}); });
  rows.sort(function(x,y){return (y.avg===null?(y.hard?9:0):y.avg+y.miss*.5)-(x.avg===null?(x.hard?9:0):x.avg+x.miss*.5)});
  if(!rows.length){el.textContent='This song has no chord changes.'; return;}
  el.innerHTML=''; rows.slice(0,8).forEach(function(r){
    var d=document.createElement('div'); d.className='srow';
    var label=r.a[0]+' → '+r.a[1], note=r.n?(r.avg===null?'no clean strums yet':'avg '+r.avg.toFixed(1)+'s'+(r.miss?', '+r.miss+' missed':'')):(r.hard?'looks hard':'not tried yet');
    d.innerHTML='<b></b><span></span>'; d.querySelector('b').textContent=label; d.querySelector('span').textContent=note+(r.moves!==null?' · '+r.moves+(r.moves===1?' finger':' fingers'):'');
    mkBtn(d,'Drill','',function(){jamDrill(r.a[0],r.a[1])}); el.appendChild(d);
  });
}
function jamDrill(a,b){
  if(J.running) jamStop(); clearTimeout(J.drillT); if(!J.back) J.back={bpm:J.bpm,bpc:J.bpc}; J.drill={pair:[a,b],streak:0,target:Math.max(70,J.back.bpm)}; J.bpm=56; J.bpc=4; $('#jBpm').value=J.bpm; $('#jBpmV').textContent=J.bpm; $('#jBpc').value='4';
  jamRebuildSeq(); jamShow(0); $('#jSub').textContent='Drill '+a+' ↔ '+b+' · starts slow and speeds up after four clean changes.';
  var bar=$('#jChart'); if(!$('#jDrillBar')){var d=document.createElement('div'); d.id='jDrillBar'; d.className='drillbar'; bar.parentNode.insertBefore(d,bar);}
  $('#jDrillBar').innerHTML=''; var t=document.createElement('span'); t.textContent='Drilling '+a+' ↔ '+b; $('#jDrillBar').appendChild(t); mkBtn($('#jDrillBar'),'Back to the song','',function(){jamEndDrill()});
  if(!J.listening) jamListen(true); J.drillT=setTimeout(function(){jamStart()},400);
}
function jamEndDrill(){ clearTimeout(J.drillT); if(J.running) jamStop(); J.drill=null; var d=$('#jDrillBar'); if(d) d.remove(); if(J.back){ J.bpm=J.back.bpm; J.bpc=J.back.bpc; J.back=null; } $('#jBpm').value=J.bpm; $('#jBpmV').textContent=J.bpm; $('#jBpc').value=String(J.bpc); jamRebuildSeq(); renderChartDom(); jamShow(0); jamSub(); }
function showJam(id){
  showView('jam'); jamBuild(); if(typeof chMountJam==='function') chMountJam();
  var m=/^j:([a-z0-9-]+):(\d+)$/.exec(id);
  if(m){ var j=JAMS.filter(function(x){return x.id===m[1]})[0]; if(!j){location.hash='songs';return;} var key=+m[2];
    jamSetSong(j.name+' in '+KEYN(key),jamSeq(j,key),null,{bpm:j.bpm,bpc:j.bpc,solo:j.solo(key),sub:j.desc,head:function(tr){ var k=(key+tr)%12; return {title:j.name+' in '+KEYN(k),solo:j.solo(k)}; }}); recOnSong(null); return; }
  var s=songsList().filter(function(x){return x.id===id})[0]; if(!s){location.hash='songs';return;}
  var ch=parseChart(s.text,s.title); if(typeof recMigrate==='function') recMigrate(s,ch); var an=s.an||{}; REC.chartCapo=ch.capo; jamSetSong(s.title,ch.seq,ch,{capo:an.capo!==undefined&&(an.cc===undefined||an.cc===ch.capo)?an.capo:ch.capo,   /* a capo changed in the chart since counts */ bpm:an.bpm,bpc:an.bpc,bpb:an.bpb,keyName:ch.keyGuess}); recOnSong(s.id);
}
