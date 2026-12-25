/* Loop one part of a song or jam track on the play-along screen: a named section of the chart, or any stretch the player picks by
   tapping its first and last chord. J.loop = {a, b, name}, places in the song's chord order. The band, the recording and the TV
   follow it; a change drill leaves it aside until the drill is over. */
var LP={pick:0,a:0,secs:[]};
function lpOn(){ return J.loop&&!J.drill?J.loop:null; }
function lpCut(list){ var l=lpOn(); return l?list.slice(l.a,l.b+1):list; }
/* the chart's named parts that hold chords, as stretches of J.sym */
function lpSections(){
  var out=[],n=0,seen={}; if(!J.chart) return out;
  J.chart.sections.forEach(function(sec){ var k=0; sec.lines.forEach(function(l){ k+=l.chords?l.chords.length:0; }); if(k) out.push({a:n,b:n+k-1,name:sec.name||''}); n+=k; });
  out.forEach(function(s,i){ if(!s.name) s.name='Part '+(i+1); seen[s.name]=(seen[s.name]||0)+1; });
  var at={}; out.forEach(function(s){ if(seen[s.name]>1){ at[s.name]=(at[s.name]||0)+1; s.name+=' ('+at[s.name]+')'; } });
  return out.length>1?out:[];
}
function lpBuild(){
  var row=$('#jLoopRow'); if(!row){ row=document.createElement('div'); row.id='jLoopRow'; row.className='jloop'; var ch=$('#jChart'); ch.parentNode.insertBefore(row,ch);
    row.innerHTML='<label>Loop <select id="jLoop"></select></label><span id="jLoopMsg" role="status"></span>';
    $('#jLoop').addEventListener('change',function(){ var v=this.value; if(v==='pick') lpPick(); else if(v==='all') lpSet(null); else if(v!=='own'){ var s=LP.secs[+v]; lpSet(s); } });
    ch.addEventListener('click',lpTap,true);   /* before the chart's own click, which moves the song to that chord */
  }
  J.loop=null; LP.pick=0; LP.secs=lpSections(); lpDraw();
}
function lpDraw(){
  var s=$('#jLoop'); if(!s) return; var l=J.loop,at=l?LP.secs.findIndex(function(x){ return x.a===l.a&&x.b===l.b; }):-1; s.innerHTML='';
  function add(v,t){ var o=document.createElement('option'); o.value=v; o.textContent=t; s.appendChild(o); }
  add('all','Whole song'); LP.secs.forEach(function(x,i){ add(String(i),x.name); }); if(l&&at<0) add('own',l.name); if(J.sym.length>1) add('pick','Pick on the chart...');
  s.value=LP.pick?'pick':(l?(at<0?'own':String(at)):'all'); $('#jLoopRow').hidden=J.sym.length<2;
  $('#jLoopMsg').textContent=LP.pick===1?'Tap the first chord of the part on the chart.':(LP.pick===2?'Now tap its last chord.':(l?lpText(l):'')); lpMark();
}
/* the band can always loop a part; the recording needs to know where that part is */
function lpText(l){ var n=(l.b-l.a+1)+(l.b===l.a?' chord':' chords'); return typeof REC!=='undefined'&&REC.audio&&!lpSpan()?'The band loops these '+n+'. For the recording, mark the changes first, so I know where they are.':'Playing '+n+' round and round.'; }
function lpMark(){
  var l=J.loop; document.querySelectorAll('#jChart .seg').forEach(function(e){ var i=e.dataset.i===undefined?-1:+e.dataset.i; e.classList.toggle('inloop',!!l&&!LP.pick&&i>=l.a&&i<=l.b); e.classList.toggle('first',LP.pick===2&&i===LP.a); });
  $('#jChart').classList.toggle('picking',!!LP.pick);
}
function lpPick(){ if(J.running) jamStop(); if(typeof recPause==='function') recPause(); if(J.drill) jamEndDrill(); J.loop=null; LP.pick=1; lpDraw(); }
function lpTap(e){
  if(!LP.pick) return; e.stopPropagation(); var g=e.target.closest&&e.target.closest('.seg'); if(!g||g.dataset.i===undefined) return; var i=+g.dataset.i;
  if(LP.pick===1){ LP.a=i; LP.pick=2; lpDraw(); return; }
  var a=Math.min(i,LP.a),b=Math.max(i,LP.a); lpSet(a===0&&b===J.sym.length-1?null:{a:a,b:b,name:a===b?'Chord '+(a+1):'Chords '+(a+1)+' to '+(b+1)});
}
function lpSet(s){
  LP.pick=0; if(J.drill) jamEndDrill(); J.loop=s?{a:s.a,b:s.b,name:s.name}:null; J.idx=s?s.a:0; lpDraw();
  if(typeof recPlaying==='function'&&recPlaying()) lpRec(true); else jamRestartIfRunning();
}
/* where the looped part begins and ends in the recording, from the marks; null when it is not marked */
function lpSpan(){
  var l=lpOn(),m=REC.marks; if(!l||m[l.a]===undefined) return null; var end=m[l.b+1];
  if(end===undefined){ if(m[l.b]===undefined) return null; end=l.b?m[l.b]+Math.max(.5,m[l.b]-m[l.b-1]):Infinity; }   /* the last chord has no mark after it: take it as long as the one before */
  var d=REC.audio&&REC.audio.duration; return {from:Math.max(0,m[l.a]),to:d?Math.min(end,d-.08):end};
}
/* called on every frame while the recording plays */
function lpRec(jump){
  var p=REC.tapping?null:lpSpan(); if(!p||!REC.audio) return; var t=REC.audio.currentTime;
  if(jump||t>=p.to||t<p.from-1.5){ REC.audio.currentTime=Math.max(0,p.from-(jump?.6:0)); }
}
