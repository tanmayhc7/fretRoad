/* Take comparison: two recorded takes side by side, with a timing diff. Worked out on this device; no tokens unless the player
   presses "Ask the coach about the difference".
   A compact copy of each take (strum timings in whole ms, missed beats, chord-change timings) is kept in save.coach.tl, the last
   TC_KEEP, so takes from different days can be compared. It travels with "Download progress" like the rest of save.coach. */
var TC_KEEP=12, TC={a:null,b:null};
function tcList(){ var M=save.coach; if(!M||typeof M!=='object') return []; if(!Array.isArray(M.tl)) M.tl=[];
  if(M.tl.some(function(x){ return !tcValid(x); })) M.tl=M.tl.filter(tcValid);
  M.tl.forEach(tcClean); return M.tl; }
/* a hand-edited backup may hold odd points: keep only what can be drawn */
function tcClean(x){ var num=function(v){ return typeof v==='number'&&isFinite(v); };
  if(x.pts.some(function(p){ return !Array.isArray(p)||!num(p[0])||!num(p[1]); })) x.pts=x.pts.filter(function(p){ return Array.isArray(p)&&num(p[0])&&num(p[1]); });
  if(!Array.isArray(x.missed)||x.missed.some(function(k){ return !num(k); })) x.missed=(Array.isArray(x.missed)?x.missed:[]).filter(num);
  if(!Array.isArray(x.pairs)||x.pairs.some(function(p){ return !p||typeof p.p!=='string'||!num(p.m); })) x.pairs=(Array.isArray(x.pairs)?x.pairs:[]).filter(function(p){ return p&&typeof p.p==='string'&&num(p.m); });
  ['sd','mean','drift','ok','cov'].forEach(function(k){ if(x[k]!==null&&x[k]!==undefined&&!num(x[k])) x[k]=k==='sd'?0:null; });
  if(typeof x.title!=='string') x.title=String(x.title||''); if(!num(x.d)) x.d=0; if(typeof x.id!=='string') x.id=String(x.id); }
function tcValid(x){ return x&&typeof x==='object'&&Array.isArray(x.pts)&&typeof x.bpm==='number'&&x.bpb>0&&x.nb>0; }
/* called when a take is analysed */
function tcKeep(t){
  var S=t.S; if(!S||!S.list||!(S.nBeats>0)||S.n<4) return;   /* a silent take has no timing to compare */
  if(typeof coachMem==='function') coachMem(); var list=tcList();
  var pts=S.list.filter(function(x){ return x.in&&!x.stray; }).map(function(x){ return [Math.round(x.pos*100)/100,Math.round(x.dev*1000)]; });
  var pairs=S.change&&S.change.pairs?S.change.pairs.filter(function(c){ return c.n>=2; }).slice(0,8).map(function(c){ return {p:String(c.pair).slice(0,24),m:Math.round(c.mean*1000),n:c.n}; }):[];
  list.push({id:Date.now().toString(36)+Math.floor(Math.random()*1e3).toString(36),d:Date.now(),n:t.n,title:String(t.plan.title||ctChordsText(t.plan.chords,t.plan.bpc)).slice(0,60),
    bpm:t.bpm,mode:S.mode,sd:Math.round(S.sdLocal*1000),mean:S.mode==='click'?Math.round(S.mean*1000):null,drift:S.mode==='click'?Math.round(S.drift*1000):null,
    clean:!!S.clean,bpb:S.bpb,nb:S.nBeats,cov:typeof S.coverage==='number'?Math.round(S.coverage*1000)/1000:null,missed:(S.missed||[]).slice(0,400),pts:pts.slice(0,1200),pairs:pairs,ok:S.chords?Math.round(S.chords.ok*100):null});
  while(list.length>TC_KEEP) list.shift(); persist();
  TC.a=list.length>1?list[list.length-2].id:null; TC.b=list[list.length-1].id; tcDraw();
}
function tcGet(id){ return tcList().filter(function(x){ return x.id===id; })[0]||null; }
function tcName(x){ var d=new Date(x.d); return d.toLocaleDateString(undefined,{month:'short',day:'numeric'})+' '+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+' · '+x.title+' · '+x.bpm+' bpm'; }
/* per bar: mean absolute offset in ms, or null where the bar has fewer than two strums */
function tcBars(x){ var nbars=Math.ceil(x.nb/x.bpb),sum=[],cnt=[]; for(var i=0;i<nbars;i++){ sum.push(0); cnt.push(0); }
  x.pts.forEach(function(p){ var b=Math.floor(p[0]/x.bpb); if(b>=0&&b<nbars){ sum[b]+=Math.abs(p[1]); cnt[b]++; } });
  return sum.map(function(s,i){ return cnt[i]>=2?s/cnt[i]:null; }); }
/* the analyser leaves missed beats empty when under 60% of beats were strummed, so coverage is the truer number */
function tcMissRate(x){ if(typeof x.cov==='number') return Math.max(0,1-x.cov); return x.nb?x.missed.length/x.nb:0; }
function tcDraw(){
  if(!CO.built) return; var host=$('#tcCard');
  if(!host){ host=document.createElement('div'); host.id='tcCard'; host.className='gcard tc-card'; var after=$('#coTakes'); after.parentNode.insertBefore(host,after.nextSibling); }
  var list=tcList(); host.hidden=list.length<2; if(host.hidden){ host.innerHTML=''; return; }
  if(!tcGet(TC.b)) TC.b=list[list.length-1].id; if(!tcGet(TC.a)||TC.a===TC.b) TC.a=list[list.length-2].id===TC.b?list[list.length-1].id:list[list.length-2].id; if(TC.a===TC.b) TC.a=list[0].id;
  host.innerHTML='<span class="lab">Compare two takes</span><div class="tc-pick"><label class="fld">Take A <select id="tcA"></select></label><label class="fld">Take B <select id="tcB"></select></label></div>'+
    '<div class="co-tiles" id="tcTiles"></div><p class="tc-sum" id="tcSum"></p><canvas id="tcTl" height="230" aria-label="Both takes, strum by strum: take A on top, take B below"></canvas>'+
    '<p class="jsub co-key">Top half is take A, bottom half is take B, lined up bar by bar. The strip between them shows each bar: green where B is tighter than A, pink where it is looser.</p>'+
    '<ul class="co-find" id="tcPairs"></ul><div class="row" id="tcRow"></div>';
  ['tcA','tcB'].forEach(function(id){ var sel=$('#'+id); list.slice().reverse().forEach(function(x){ var o=document.createElement('option'); o.value=x.id; o.textContent=tcName(x); sel.appendChild(o); });
    sel.value=id==='tcA'?TC.a:TC.b; sel.addEventListener('change',function(){ if(id==='tcA') TC.a=sel.value; else TC.b=sel.value; tcDraw(); }); });
  var A=tcGet(TC.a),B=tcGet(TC.b),d=tcDiff(A,B),tiles=$('#tcTiles');
  tcTile(tiles,'steadiness, ms','±'+A.sd+' → ±'+B.sd,-(B.sd-A.sd),3);
  if(A.mean!==null&&B.mean!==null) tcTile(tiles,'off the click, ms',tcSigned(A.mean)+' → '+tcSigned(B.mean),Math.abs(A.mean)-Math.abs(B.mean),3);
  if(A.drift!==null&&B.drift!==null) tcTile(tiles,'drift, ms',tcSigned(A.drift)+' → '+tcSigned(B.drift),Math.abs(A.drift)-Math.abs(B.drift),5);
  tcTile(tiles,'beats missed',Math.round(tcMissRate(A)*100)+'% → '+Math.round(tcMissRate(B)*100)+'%',(tcMissRate(A)-tcMissRate(B))*100,2);
  if(A.ok!==null&&B.ok!==null) tcTile(tiles,'chords right',A.ok+'% → '+B.ok+'%',B.ok-A.ok,3);
  $('#tcSum').textContent=d.text;
  var ul=$('#tcPairs'); d.pairs.forEach(function(p){ var li=document.createElement('li'); li.className=p.better?'sev0':(p.worse?'sev2':'sev1'); li.textContent=p.text; ul.appendChild(li); });
  tcCanvas(A,B);
  if(typeof aiConfigured==='function'&&aiConfigured()) mkBtn($('#tcRow'),'Ask the coach about the difference','',function(){ coachSend(tcReport(A,B,d)); });
}
function tcSigned(v){ return (v<0?'−':'+')+Math.abs(v); }
/* better is a number where above zero means B improved; deadband hides tiny changes */
function tcTile(host,label,value,better,dead){ coachTile(host,label,value,better>dead?'good':(better<-dead?'bad':'')); }
function tcDiff(A,B){
  var out=[],pairs=[],sdD=B.sd-A.sd;
  if(Math.abs(sdD)>=3) out.push('Take B is '+(sdD<0?'steadier':'less steady')+' by '+Math.abs(sdD)+' ms (±'+A.sd+' → ±'+B.sd+').'); else out.push('Steadiness is about the same (±'+A.sd+' vs ±'+B.sd+' ms).');
  if(A.mean!==null&&B.mean!==null&&Math.abs(Math.abs(B.mean)-Math.abs(A.mean))>=4) out.push('It sits '+(Math.abs(B.mean)<Math.abs(A.mean)?'closer to':'further from')+' the click ('+tcSigned(A.mean)+' → '+tcSigned(B.mean)+' ms).');
  if(B.bpm!==A.bpm) out.push('B is '+Math.abs(B.bpm-A.bpm)+' bpm '+(B.bpm>A.bpm?'faster':'slower')+', so a small loss in steadiness can still be progress.');
  var map={}; A.pairs.forEach(function(p){ map[p.p]=p; });
  B.pairs.forEach(function(p){ var q=map[p.p]; if(!q) return; var dm=Math.abs(p.m)-Math.abs(q.m);
    pairs.push({better:dm<=-8,worse:dm>=8,text:'Change '+p.p+': '+tcSigned(q.m)+' → '+tcSigned(p.m)+' ms'+(dm<=-8?', smoother':(dm>=8?', rougher':', about the same'))}); });
  pairs.sort(function(x,y){ return (y.worse-x.worse)||(y.better-x.better); });
  var bad=pairs.filter(function(p){ return p.worse; })[0],good=pairs.filter(function(p){ return p.better; })[0];
  if(good) out.push(good.text.replace(/^Change /,'The ')+'.'); if(bad) out.push('Watch '+bad.text.replace(/^Change /,'the ').replace(/, rougher$/,'')+'.');
  return {text:out.join(' '),pairs:pairs};
}
function tcReport(A,B,d){
  function line(x,k){ return k+': '+ymd(new Date(x.d))+', "'+x.title+'", '+x.bpm+' bpm, spread ±'+x.sd+' ms'+(x.mean!==null?', average '+tcSigned(x.mean)+' ms vs the click, drift '+tcSigned(x.drift)+' ms':'')+', '+Math.round(tcMissRate(x)*100)+'% beats missed'+(x.ok!==null?', chords right '+x.ok+'%':''); }
  return 'Compare these two takes and tell me what changed and what to work on next.\n'+line(A,'Take A')+'\n'+line(B,'Take B')+'\nWhat the app saw: '+d.text+(d.pairs.length?'\nChord changes: '+d.pairs.map(function(p){ return p.text; }).join('; '):'');
}
function tcCanvas(A,B){
  var cv=$('#tcTl'),w=cv.clientWidth||600,h=230,dpr=window.devicePixelRatio||1; cv.width=w*dpr; cv.height=h*dpr; var g=cv.getContext('2d'); g.scale(dpr,dpr); g.clearRect(0,0,w,h);
  var css=getComputedStyle(document.body),haze=(css.getPropertyValue('--haze')||'#aaa').trim()||'#aaa';
  var bars=Math.max(Math.ceil(A.nb/A.bpb),Math.ceil(B.nb/B.bpb)),padL=26,iw=w-padL-6,laneH=92,strip=14,span=Math.max(40,Math.min(120,Math.max(A.sd,B.sd)*3));
  function X(barPos){ return padL+barPos/Math.max(1,bars)*iw; }
  function lane(x,top,label){
    var mid=top+laneH/2; g.strokeStyle='rgba(238,234,248,.12)'; for(var b=0;b<=bars;b++){ g.beginPath(); g.moveTo(X(b),top); g.lineTo(X(b),top+laneH); g.stroke(); }
    g.strokeStyle='rgba(238,234,248,.45)'; g.beginPath(); g.moveTo(padL,mid); g.lineTo(padL+iw,mid); g.stroke();
    g.fillStyle=haze; g.font='12px sans-serif'; g.fillText(label,4,top+14);
    x.pts.forEach(function(p){ var a=Math.abs(p[1]),px=X(p[0]/x.bpb),py=mid-Math.max(-1,Math.min(1,p[1]/span))*laneH/2;
      g.fillStyle=a<15?'#63d8c3':(a<30?'#e6b95f':'#f2708f'); g.beginPath(); g.arc(px,py,p[0]%1?2.2:3,0,7); g.fill(); });
    g.fillStyle='#f2708f'; x.missed.forEach(function(k){ g.fillRect(X(k/x.bpb)-1,top+laneH-5,2,5); });
  }
  lane(A,4,'A'); lane(B,4+laneH+strip+8,'B');
  var ba=tcBars(A),bb=tcBars(B),sy=4+laneH+4;
  for(var i=0;i<bars;i++){ var a=ba[i],b=bb[i]; if(a===null||a===undefined||b===null||b===undefined){ g.fillStyle='rgba(238,234,248,.06)'; }
    else { var dd=b-a; g.fillStyle=dd<=-3?'rgba(99,216,195,'+Math.min(.9,.3+Math.abs(dd)/30)+')':(dd>=3?'rgba(242,112,143,'+Math.min(.9,.3+Math.abs(dd)/30)+')':'rgba(238,234,248,.16)'); }
    g.fillRect(X(i)+1,sy,Math.max(1,X(i+1)-X(i)-2),strip); }
}
