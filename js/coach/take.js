/* Coach, part 1: measure a recorded take against the beat. Pure signal code (no DOM), so tests can feed it synthetic audio.
   It finds the start of every strum or note to well under a millisecond, lines each one up with the click, and turns the numbers
   into findings a player can act on, including ones too small to hear. The audio never leaves the device: only the summary text
   built at the end (ctSummaryText) is sent to the person's own model, if they set one up. */
var CTA={tick:4400,tickHi:5200,lp:2400};
var CT_METERS={'4/4':{bpb:4,sub:0},'3/4':{bpb:3,sub:0},'2/4':{bpb:2,sub:0},'6/8':{bpb:2,sub:3},'12/8':{bpb:4,sub:3}};

/* ---------- the session plan: song, meter, chords, tempo ladder ---------- */
function ctNum(v,lo,hi,def){ if(v===null||v===''||typeof v==='boolean') return def; v=+v; return isFinite(v)?Math.max(lo,Math.min(hi,Math.round(v))):def; }
/* chords come as "G D Em C", "G:8 D:4" (beats), an array of those, or [{chord:'G',beats:8}] */
function ctParseChords(v,bpc){
  var arr=Array.isArray(v)?v:String(v||'').replace(/[|,]+/g,' ').trim().split(/\s+/), out=[];
  arr.forEach(function(t){
    var sym,beats=bpc;
    if(t&&typeof t==='object'){ sym=String(t.chord||t.sym||t.name||''); if(t.beats) beats=+t.beats; }
    else { var m=/^(.+?)(?::(\d+(?:\.\d+)?))?$/.exec(String(t||'').trim()); if(!m) return; sym=m[1]; if(m[2]) beats=+m[2]; }
    sym=sym.trim(); if(!sym||(typeof parseChord==='function'&&!parseChord(sym))) return;
    out.push({sym:sym,beats:Math.max(1,Math.min(32,Math.round(beats)||bpc))});
  });
  return out.slice(0,64);
}
function ctChordsText(chords,bpc){ return chords.map(function(c){ return c.sym+(c.beats!==bpc?':'+c.beats:''); }).join(' '); }
function ctLadderStart(target){ return target>70?60:target; }
function ctLadderStep(start,target){ return Math.max(4,Math.min(10,Math.round((target-start)/8))); }
/* merge a partial plan (from the form or from the model) into a full one */
function ctPlan(o,base){
  base=base||{}; o=o||{}; var p={};
  p.title=String(o.title!==undefined&&o.title!==null?o.title:(base.title||'')).slice(0,80);
  p.timeSig=CT_METERS[o.timeSig]?o.timeSig:(CT_METERS[base.timeSig]?base.timeSig:'4/4');
  p.bpb=CT_METERS[p.timeSig].bpb;
  p.bpc=ctNum(o.beatsPerChord!==undefined?o.beatsPerChord:base.bpc,1,32,p.bpb);
  p.capo=ctNum(o.capo!==undefined?o.capo:base.capo,0,11,0);
  var ch=o.chords!==undefined?ctParseChords(o.chords,p.bpc):null;
  p.chords=(ch&&ch.length)?ch:(base.chords||[]).map(function(c){ return {sym:c.sym,beats:(o.beatsPerChord!==undefined&&c.beats===base.bpc)?p.bpc:c.beats}; });
  p.target=ctNum(o.bpm!==undefined&&o.bpm!==null?o.bpm:(o.target!==undefined?o.target:base.target),30,260,ctNum(base.target,30,260,90));
  var targetChanged=base.target!==undefined&&p.target!==base.target;
  p.start=ctNum(o.start!==undefined?o.start:(targetChanged||base.start===undefined?ctLadderStart(p.target):base.start),30,p.target,ctLadderStart(p.target));
  p.step=ctNum(o.step!==undefined?o.step:(targetChanged||base.step===undefined?ctLadderStep(p.start,p.target):base.step),1,30,4);
  p.bpm=ctNum(o.practice!==undefined?o.practice:(targetChanged||o.start!==undefined||base.bpm===undefined?p.start:base.bpm),30,p.target,p.start);
  p.secs=ctNum(o.takeSeconds!==undefined?o.takeSeconds:base.secs,15,180,60);
  p.strum=String(o.strum!==undefined&&o.strum!==null?o.strum:(base.strum||'')).slice(0,24);
  p.guide=/^(click|countin|free)$/.test(o.guide)?o.guide:(base.guide||'click');
  p.notes=String(o.notes!==undefined&&o.notes!==null?o.notes:(base.notes||'')).slice(0,400);
  return p;
}
/* the chord that sounds at beat k (the chord list loops) and whether beat k is a chord change */
function ctChordAt(plan,k){
  var cs=plan.chords; if(!cs||!cs.length) return null;
  var cyc=0,i; for(i=0;i<cs.length;i++) cyc+=cs[i].beats;
  var r=((Math.floor(k)%cyc)+cyc)%cyc, acc=0;
  for(i=0;i<cs.length;i++){ if(r<acc+cs[i].beats){ var prev=cs[(i+cs.length-1)%cs.length].sym; return {sym:cs[i].sym,idx:i,change:r===acc&&prev!==cs[i].sym&&k>0,prev:prev,next:cs[(i+1)%cs.length].sym,left:acc+cs[i].beats-r}; } acc+=cs[i].beats; }
  return null;
}
/* the setups the model put in its answer: ```json blocks (a trailing comma or a fence left open is forgiven), or else the last {...}
   that has chords or a tempo */
var CT_FENCE=/```(?:json|setup)?[ \t]*\n?([\s\S]*?)(?:```|$)/gi;
function ctLoose(s){
  s=String(s).trim(); var a=s.search(/[{\[]/),z=Math.max(s.lastIndexOf('}'),s.lastIndexOf(']'))+1; if(a!==0||!z) return null; s=s.slice(0,z);
  try{ return JSON.parse(s); }catch(e){} try{ return JSON.parse(s.replace(/,(\s*[}\]])/g,'$1')); }catch(e){ return null; }
}
function ctPlansFromText(t){
  t=String(t||'').replace(/```(?:remember|memory|week|chart)[ \t]*\n?[\s\S]*?(?:```|$)/gi,''); var out=[],m,o,re=new RegExp(CT_FENCE.source,'gi');
  while((m=re.exec(t))){ if(!m[0]) break; o=ctPlanObj(ctLoose(m[1])); if(o) out.push(o); } if(out.length) return out;
  var a=t.lastIndexOf('{'); while(a>=0){ var b=t.indexOf('}',a); if(b>a){ var s=t.slice(a,b+1); if(/"(chords|bpm|target|timeSig|start|practice)"/.test(s)&&(o=ctPlanObj(ctLoose(s)))) return [o]; } a=a>0?t.lastIndexOf('{',a-1):-1; }
  return out;
}
function ctPlanFromText(t){ return ctPlansFromText(t)[0]||null; }
function ctPlanObj(o){ if(o&&typeof o==='object'&&o.setup&&typeof o.setup==='object') o=o.setup; return o&&typeof o==='object'&&('chords' in o||'bpm' in o||'target' in o||'timeSig' in o||'practice' in o||'start' in o)?o:null; }
/* hide the setup block only: other fenced blocks (tab, chord boxes) stay, and the chat shows them as code */
function ctStripPlan(t){ return String(t||'').replace(/```[a-z]*[ \t]*\n?([\s\S]*?)(?:```|$)/gi,function(all,body){ return ctPlanObj(ctLoose(body))?'':all; }).replace(/\n{3,}/g,'\n\n').trim(); }

/* ---------- signal helpers ---------- */
function ctBiquad(x,type,f,q,sr){
  var w=2*Math.PI*f/sr,c=Math.cos(w),s=Math.sin(w),al=s/(2*q),b0,b1,b2,a0=1+al,a1=-2*c,a2=1-al;
  if(type==='lp'){ b0=(1-c)/2; b1=1-c; b2=(1-c)/2; } else if(type==='hp'){ b0=(1+c)/2; b1=-(1+c); b2=(1+c)/2; } else { b0=al; b1=0; b2=-al; }
  b0/=a0; b1/=a0; b2/=a0; a1/=a0; a2/=a0;
  var n=x.length,y=new Float32Array(n),x1=0,x2=0,y1=0,y2=0,i,v,o;
  for(i=0;i<n;i++){ v=x[i]; o=b0*v+b1*x1+b2*x2-a1*y1-a2*y2; x2=x1; x1=v; y2=y1; y1=o; y[i]=o; }
  return y;
}
/* zero-phase (forward then backward) so filtering never shifts a strum in time */
function ctFiltfilt(x,type,f,q,sr){ var y=ctBiquad(x,type,f,q,sr); y.reverse(); y=ctBiquad(y,type,f,q,sr); y.reverse(); return y; }
/* keep 70 Hz to 2.4 kHz: the guitar's attack lives there, the 4.4 kHz click does not; then thin out to about 11 kHz */
function ctPrep(x,sr){
  var y=ctFiltfilt(x,'hp',70,.707,sr); y=ctFiltfilt(y,'lp',CTA.lp,.707,sr); y=ctFiltfilt(y,'lp',CTA.lp,.707,sr);
  var d=Math.max(1,Math.floor(sr/11000)),n=Math.floor(y.length/d),z=new Float32Array(n);
  for(var i=0;i<n;i++) z[i]=y[i*d];
  return {y:z,sr:sr/d};
}
/* fine loudness curve of the 1 to 2.4 kHz band (a pick attack is bright, a chord that has rung for a while is not), RMS over a
   centred 1.5 ms window, one value per sample. Centred and zero-phase, so it never shifts a strum in time. */
function ctEnv(z0,sr){
  var z=ctFiltfilt(z0,'hp',1000,.707,sr),n=z.length,h=Math.max(1,Math.round(sr*.00075)),cs=new Float64Array(n+1),e=new Float32Array(n),i;
  for(i=0;i<n;i++) cs[i+1]=cs[i]+z[i]*z[i];
  for(i=0;i<n;i++){ var a=Math.max(0,i-h),b=Math.min(n,i+h+1); e[i]=Math.sqrt((cs[b]-cs[a])/(b-a)); }
  return e;
}
function ctPct(arr,p){ if(!arr.length) return 0; var s=Array.prototype.slice.call(arr).sort(function(a,b){return a-b}); return s[Math.min(s.length-1,Math.max(0,Math.floor(p*(s.length-1))))]; }

/* ---------- onsets: where each strum or note starts ---------- */
function ctOnsets(z,sr,prog){
  /* "super flux": compare each frame with the loudest of its neighbouring bins a few frames back, so a ringing chord that slowly
     swells and fades (strings beating against each other) does not look like a new strum, but a pick attack does */
  var N=512,H=32,LAG=3,nF=Math.max(0,Math.floor((z.length-N)/H)),win=anHann(N),re=new Float32Array(N),im=new Float32Array(N),hist=[],flux=new Float32Array(nF);
  var lo=Math.max(2,Math.floor(70*N/sr)),hi=Math.min(N/2-1,Math.floor(CTA.lp*N/sr));
  for(var q=0;q<=LAG;q++) hist.push(new Float32Array(N/2));
  return anLoop(nF,500,function(f){
    var o=f*H,i,k,s=0,cur=hist[f%(LAG+1)],old=hist[(f+1)%(LAG+1)]; for(i=0;i<N;i++) re[i]=z[o+i]*win[i]; im.fill(0); anFft(re,im);
    for(k=0;k<N/2;k++) cur[k]=Math.log(1+1000*Math.sqrt(re[k]*re[k]+im[k]*im[k])/(N/4));
    if(f>=LAG) for(k=lo;k<=hi;k++){ var ref=Math.max(old[k-1],old[k],old[k+1]),d=cur[k]-ref; if(d>0) s+=d; } flux[f]=s;
  },prog).then(function(){ return ctPick(flux,z,sr,N,H); });
}
function ctPick(flux,z,sr,N,H){
  var nF=flux.length,fr=sr/H,w=Math.round(fr*.08),cs=new Float64Array(nF+1),i,pk=[];
  for(i=0;i<nF;i++) cs[i+1]=cs[i]+flux[i];
  var delta=Math.max(ctPct(flux,.99)*.12,ctPct(flux,.5)*2,1e-6);
  for(i=1;i<nF-1;i++){ var v=flux[i]; if(v<flux[i-1]||v<=flux[i+1]) continue; var a=Math.max(0,i-w),b=Math.min(nF,i+w+1); if(v>=(cs[b]-cs[a])/(b-a)+delta) pk.push({f:i,v:v}); }
  /* a strum is a burst of attacks (one per string) a few ms apart: group them, and take the first one that matters as the start */
  var groups=[],g=null; pk.forEach(function(p){ if(g&&(p.f-g.last)/fr<.05){ g.ps.push(p); g.last=p.f; if(p.v>g.v) g.v=p.v; } else { g={ps:[p],last:p.f,v:p.v}; groups.push(g); } });
  var env=ctEnv(z,sr),floor=Math.max(1e-5,ctPct(env.subarray(0,Math.min(env.length,Math.round(sr*20))),.1)),res=[];
  var offs=[],miss=[];
  groups.forEach(function(g){ var f0=g.ps.filter(function(p){ return p.v>=g.v*.3; })[0].f,tc=(f0*H+N/2)/sr,r=ctRefine(env,sr,tc,floor);
    if(r){ r.v=g.v; offs.push(tc-r.t); res.push(r); } else miss.push({tc:tc,v:g.v,amp:env[Math.min(env.length-1,Math.round(tc*sr))]}); });
  /* an attack buried in a loud ringing chord: place it from the detector, shifted by the usual gap between the two */
  var off=offs.length?ctPct(offs,.5):0; miss.forEach(function(m){ res.push({t:m.tc-off,amp:m.amp,rise:0,v:m.v,rough:true}); });
  res.sort(function(a,b){ return a.t-b.t; });
  return res.filter(function(r,i){ return !i||r.t-res[i-1].t>.05; });
}
/* the exact start, near the first attack of the burst: where the bright part of the sound has climbed 10% of the way from the
   quiet (or the chord still ringing) just before it to the top of that first attack */
function ctRefine(env,sr,tc,floor){
  var n=env.length,i0=Math.max(0,Math.round((tc-.012)*sr)),i1=Math.min(n-1,Math.round((tc+.012)*sr)),p=i0,i;
  for(i=i0;i<=i1;i++) if(env[i]>env[p]) p=i;
  var j0=Math.max(0,p-Math.round(.025*sr)),bi=p; for(i=p;i>=j0;i--) if(env[i]<env[bi]) bi=i;
  var base=env[bi],peak=env[p]; if(peak-base<floor*2||peak<base*1.15) return null;
  var th=base+.1*(peak-base); for(i=bi+1;i<p&&env[i]<th;i++);
  var frac=env[i]!==env[i-1]?(th-env[i-1])/(env[i]-env[i-1]):1;
  return {t:(i-1+frac)/sr,amp:peak,rise:peak-base};
}

/* ---------- lining the strums up with the beat ---------- */
function ctAssign(on,t0,spb,sub){ return on.map(function(o){ var b=(o.t-t0)/spb,p=Math.round(b*sub)/sub; return {t:o.t,amp:o.amp,rise:o.rise,v:o.v,rough:!!o.rough,b:b,pos:p,dev:(b-p)*spb}; }); }
/* how finely the player divides the beat: quarters, eighths, triplets (shuffle) or sixteenths */
function ctPickSub(on,t0,spb,pref){
  /* weighted by how clear each attack is, so faint swells of a ringing chord hardly count */
  var fr={},n=0; on.forEach(function(o){ n+=o.v||1; });
  /* a steady early or late lean (uncalibrated audio delay) would otherwise make eighths look like triplets */
  var near=on.map(function(o){ var b=(o.t-t0)/spb; return b-Math.round(b); }).filter(function(d){ return Math.abs(d)<.15; }).sort(function(a,b){ return a-b; }),off=near.length>=4?near[near.length>>1]:0;
  [1,2,3,4].forEach(function(s){ var sp=spb/s,tol=Math.min(.07,.35*sp),k=0; on.forEach(function(o){ var b=(o.t-t0)/spb-off; if(Math.abs(b*s-Math.round(b*s))*sp<=tol) k+=o.v||1; }); fr[s]=n?k/n:0; });
  if(pref===3&&fr[3]>=.85) return 3;
  if(fr[1]>=.88) return 1;
  if(fr[2]>=.85&&fr[2]>=fr[3]-.04) return 2;
  if(fr[3]>=.85&&fr[3]>fr[2]+.04) return 3;
  if(fr[4]>=.8) return fr[3]>fr[4]+.05?3:4;
  var best=1; [2,3,4].forEach(function(s){ if(fr[s]>fr[best]+.03) best=s; }); return best;
}
function ctRegress(xs,ys){ var n=xs.length,mx=0,my=0,i,sxx=0,sxy=0; if(n<2) return null; for(i=0;i<n;i++){ mx+=xs[i]; my+=ys[i]; } mx/=n; my/=n;
  for(i=0;i<n;i++){ sxx+=(xs[i]-mx)*(xs[i]-mx); sxy+=(xs[i]-mx)*(ys[i]-my); } if(!sxx) return null; var b=sxy/sxx; return {a:my-b*mx,b:b}; }
/* no click to compare with: find the player's own steady grid (tempo near the hint, starting on their first strum) */
function ctFit(on,t0,spb,pref){
  if(on.length<4) return {t0:t0,spb:spb,sub:pref||2};
  var first=on.filter(function(o){ return o.t>=t0-.25*spb&&o.t<t0+16*spb; }),best=-1,bs=spb,r;
  for(r=.85;r<=1.18;r+=.0025){ var s=spb/r,sc=0; first.forEach(function(o){ var x=(o.t-t0)/s*2,d=Math.abs(x-Math.round(x))/2; sc+=(o.v||1)*Math.exp(-.5*Math.pow(d/.04,2)); }); if(sc>best){ best=sc; bs=s; } }
  spb=bs; var sub=pref||2;
  [8,16,32,64,1e9].forEach(function(W){
    var win=on.filter(function(o){ return o.t>=t0-.5*spb&&o.t<t0+W*spb; }); sub=ctPickSub(win,t0,spb,pref);
    var a=ctAssign(win,t0,spb,sub).filter(function(x){ return Math.abs(x.dev)<.3*spb/sub; });
    var g=ctRegress(a.map(function(x){return x.pos}),a.map(function(x){return x.t})); if(g&&a.length>=4&&g.b>0){ t0=g.a; spb=g.b; }
  });
  return {t0:t0,spb:spb,sub:ctPickSub(on.filter(function(o){return o.t>=t0-.5*spb}),t0,spb,pref)};
}
function ctMean(a){ var s=0; for(var i=0;i<a.length;i++) s+=a[i]; return a.length?s/a.length:0; }
function ctSd(a){ if(a.length<2) return 0; var m=ctMean(a),s=0; for(var i=0;i<a.length;i++) s+=(a[i]-m)*(a[i]-m); return Math.sqrt(s/(a.length-1)); }

/* chord heard just after a strum, judged against the chord that should sound (capo applied) */
function ctChordCheck(z,sr,t,tNext,expected){
  var s=Math.round((t+.03)*sr),e=Math.min(z.length,Math.round(Math.min(tNext-.01,t+.3)*sr)),len=e-s; if(len<sr*.07) return null;
  var N=2048; len=Math.min(len,N); var re=new Float32Array(N),im=new Float32Array(N),i;
  for(i=0;i<len;i++) re[i]=z[s+i]*(.5-.5*Math.cos(2*Math.PI*i/(len-1)));
  anFft(re,im); var mag=new Float32Array(N/2); for(i=0;i<N/2;i++) mag[i]=Math.sqrt(re[i]*re[i]+im[i]*im[i]);
  var c=chromaFromSpectrum(mag,sr,N),j=clJudge(c.chroma,c.total,expected); if(j.quiet) return null; return {ok:j.ok,heard:j.heard};
}

/* ---------- the whole take ----------
   rec = {x: Float32Array, sr}; o = {mode:'click'|'countin'|'free', spb, beatT0 (beat 1 in the recording's time, before latency),
   nBeats, lat (seconds, speaker + mic delay), calibrated, plan} */
function ctAnalyze(rec,o,prog){
  var P=ctPrep(rec.x,rec.sr),plan=o.plan||{bpb:4,chords:[]},meter=CT_METERS[plan.timeSig]||{bpb:plan.bpb||4,sub:0};
  return ctOnsets(P.y,P.sr,prog).then(function(on){
    var lat=o.lat||0,t0,spb=o.spb,sub,nBeats=o.nBeats||0,mode=o.mode||'click';
    /* decide the grid from the clear strums only, so faint swells of a ringing chord cannot make it look like triplets */
    var medV=ctPct(on.map(function(x){return x.v}),.75),strong=on.filter(function(x){ return x.v>=medV*.45; });
    if(mode==='click'){ t0=o.beatT0+lat; sub=ctPickSub(strong.filter(function(x){ return x.t>t0-.5*spb&&x.t<t0+(nBeats+.5)*spb; }),t0,spb,meter.sub); }
    else {
      var start=mode==='countin'?o.beatT0+lat:null;
      if(start===null){ var loud=on.length?ctPct(on.map(function(x){return x.amp}),.5)*.4:0, f=strong.filter(function(x){ return x.amp>=loud||x.v>=medV; })[0]   /* the very first strum rises out of silence, so it can measure soft while its attack is sharp */; start=f?f.t:0; }
      var fit=ctFit(strong.filter(function(x){ return x.t>start-.5*spb; }),start,spb,meter.sub); t0=fit.t0; spb=fit.spb; sub=fit.sub;
      var last=on.length?on[on.length-1].t:t0; var nb=Math.max(1,Math.floor((last-t0)/spb+.15)+1); nBeats=mode==='countin'&&nBeats?Math.min(nBeats,nb+plan.bpb):nb;
    }
    var S=ctStats(ctAssign(on,t0,spb,sub),{spb:spb,sub:sub,bpb:plan.bpb||meter.bpb,nBeats:nBeats,plan:plan,mode:mode,t0:t0,setBpm:o.setBpm||Math.round(60/o.spb),calibrated:!!o.calibrated,lat:lat,prefSub:meter.sub});
    /* how much of the take was played: the last strum against the length that was recorded */
    if(o.nBeats&&on.length) S.played=Math.min(1,(on[on.length-1].t-t0+spb)/(o.nBeats*o.spb));
    /* chords: only where the chart says what should sound, and not on the up-strum just before a change (open strings there are normal) */
    if(plan.chords&&plan.chords.length&&typeof clJudge==='function'){
      var good=S.list.filter(function(x){ return !x.stray&&x.in; }),cr=[];
      good.forEach(function(x,i){
        var beat=Math.floor(x.pos+1e-6),c=ctChordAt(plan,beat); if(!c) return; if(x.pos%1&&ctChordAt(plan,Math.ceil(x.pos)).change) return;
        var nx=good[i+1]?good[i+1].t:x.t+.4,snd=plan.capo&&typeof transposeChord==='function'?transposeChord(c.sym,plan.capo,false):c.sym;
        var j=ctChordCheck(P.y,P.sr,x.t,nx,snd); if(!j) return; x.chord={exp:c.sym,ok:j.ok,heard:j.heard,bar:Math.floor(beat/S.bpb)}; cr.push(x.chord);
      });
      S.chords=ctChordStats(cr,plan);
    }
    S.findings=ctFindings(S);
    /* strum direction, strings that did not ring, fret buzz (tone.js): estimates, so they never decide the tempo ladder */
    if(typeof ctTone==='function'&&S.n>=8){ try{ S.tone=ctTone(rec.x,rec.sr,S,plan); S.findings=S.findings.concat(S.tone.findings).sort(function(p,q){ return q.sev-p.sev; }); }catch(e){ S.tone=null; } }
    S.clean=ctClean(S);
    return S;
  });
}
/* slots per beat of a one-bar strum pattern: two in simple time, three in 6/8 and 12/8; 0 when the pattern is not one bar long */
function ctPatPer(pat,bpb,compound){ return compound&&pat.length===bpb*3?3:(pat.length===bpb*2?2:0); }
function ctStats(a,o){
  var spb=o.spb,sub=o.sub,bpb=o.bpb,sp=spb/sub,strayTol=Math.min(.4*sp,.12),endPos=o.nBeats-1/sub+.01,S={mode:o.mode,spb:spb,bpm:60/spb,sub:sub,bpb:bpb,nBeats:o.nBeats,setBpm:o.setBpm,calibrated:o.calibrated,lat:o.lat,t0:o.t0,prefSub:o.prefSub};
  a.forEach(function(x){ x.in=x.pos>-.01&&x.pos<=endPos; x.stray=x.in&&Math.abs(x.dev)>strayTol; });
  /* a faint blip between the counts is far more likely a ringing chord swelling than a real strum: leave it out. Loud ones count as strays. */
  var onGrid=a.filter(function(x){ return x.in&&!x.stray; }),ref=ctPct(onGrid.map(function(x){return x.v||1}),.5);
  a=a.filter(function(x){ return !(x.stray&&(x.rough||(x.v||1)<ref*.85)); });
  /* two strums on one count: the one nearer the count is the strum, the other is a stray */
  var slot={}; a.forEach(function(x){ if(!x.in||x.stray) return; var k=Math.round(x.pos*sub); if(slot[k]){ var y=slot[k]; if(Math.abs(x.dev)<Math.abs(y.dev)){ y.stray=true; slot[k]=x; } else x.stray=true; } else slot[k]=x; });
  /* timing numbers use only strums whose start could be pinned exactly; the rest still count as "played" */
  S.list=a; var gAll=a.filter(function(x){ return x.in&&!x.stray; }),g=gAll.filter(function(x){ return !x.rough; }),devs=g.map(function(x){return x.dev});
  S.rough=gAll.length-g.length;
  S.n=g.length; S.strays=a.filter(function(x){ return x.stray; }); S.early=a.filter(function(x){ return !x.in&&x.pos<0&&x.pos>-bpb; }).length;
  S.dur=o.nBeats*spb; S.mean=ctMean(devs); S.sd=ctSd(devs); S.median=ctPct(devs,.5);
  var down=g.filter(function(x){ return Math.abs(x.pos-Math.round(x.pos))<1e-6; }),off=g.filter(function(x){ return Math.abs(x.pos-Math.round(x.pos))>=1e-6; });
  S.downN=down.length; S.downMean=ctMean(down.map(function(x){return x.dev})); S.offN=off.length; S.offMean=ctMean(off.map(function(x){return x.dev}));
  S.byBeat=[]; for(var k=0;k<bpb;k++){ var d=down.filter(function(x){ return ((Math.round(x.pos)%bpb)+bpb)%bpb===k; }).map(function(x){return x.dev}); S.byBeat.push({n:d.length,mean:ctMean(d),sd:ctSd(d)}); }
  /* drift against the click: how far the average moves from the first strum to the last */
  var rg=ctRegress(g.map(function(x){return x.t-o.t0}),devs); S.drift=rg&&g.length>=8?rg.b*(g[g.length-1].t-g[0].t):0;
  /* steadiness without the drift: spread around the player's own trend line, so one slow drift is not counted as shaky strums */
  g.forEach(function(x){ x.res=rg&&g.length>=8?x.dev-(rg.a+rg.b*(x.t-o.t0)):x.dev-S.mean; }); S.sdAll=ctSd(g.map(function(x){return x.res}));
  /* steadiness is judged on the beats themselves; soft up-strums inside a ringing chord are harder to pin down, so they get their own number */
  var isDown=function(x){ return Math.abs(x.pos-Math.round(x.pos))<1e-6; },dRes=g.filter(isDown).map(function(x){return x.res}),oRes=g.filter(function(x){return !isDown(x)}).map(function(x){return x.res});
  S.sdLocal=dRes.length>=8?ctSd(dRes):S.sdAll; S.sdOff=oRes.length>=6?ctSd(oRes):0;
  /* the player's own tempo, over the whole take and in two-bar windows */
  var rt=ctRegress(g.map(function(x){return x.pos}),g.map(function(x){return x.t})); S.playedBpm=rt&&rt.b>0?60/rt.b:S.bpm;
  S.tempo=[]; for(var w=0;w*bpb<o.nBeats;w++){ var lo=w*bpb,hi=lo+2*bpb,ws=g.filter(function(x){ return x.pos>=lo&&x.pos<hi; }); if(ws.length>=4){ var r2=ctRegress(ws.map(function(x){return x.pos}),ws.map(function(x){return x.t})); if(r2&&r2.b>0) S.tempo.push({bar:w,bpm:60/r2.b}); } }
  var ts=S.tempo; S.tempoStart=ts.length>=4?ctMean(ts.slice(0,2).map(function(t){return t.bpm})):0; S.tempoEnd=ts.length>=4?ctMean(ts.slice(-2).map(function(t){return t.bpm})):0;
  /* beats with no strum: only meaningful when the player strums on most beats */
  var has={}; gAll.forEach(function(x){ if(Math.abs(x.pos-Math.round(x.pos))<1e-6) has[Math.round(x.pos)]=1; });
  /* a beat the strum pattern leaves silent (the "-" in D-DU-UDU) is not a missed beat */
  var pat=String(o.plan&&o.plan.strum||'').toUpperCase().replace(/[^DUX\-]/g,''),per=ctPatPer(pat,bpb,o.prefSub===3),rest=function(k){ return !!per&&pat[((k%bpb)+bpb)%bpb*per]==='-'; };
  /* no pattern set: a beat (never beat 1) left silent in nearly every bar is part of the pattern being played, as in D-DU-UDU */
  S.restBeats=[]; if(!per){ var whole=Math.floor(o.nBeats/bpb),on1=0; for(k=0;k<o.nBeats;k++) if(has[k]) on1++;
    if(whole>=4&&on1/o.nBeats>=.6) for(var rb=1;rb<bpb;rb++){ var sil=0; for(k=0;k<whole;k++) if(!has[k*bpb+rb]) sil++; if(sil>=whole*.85) S.restBeats.push(rb); }
    if(S.restBeats.length) rest=function(k){ return S.restBeats.indexOf(((k%bpb)+bpb)%bpb)>=0; }; }
  var hit=0,missed=[],due=0; for(k=0;k<o.nBeats;k++){ if(has[k]){ hit++; due++; } else if(!rest(k)){ missed.push(k); due++; } }
  /* stretches (a bar, or as long as the longest chord) with no strum at all: someone who strums once per chord on purpose has none,
     someone who stopped early has many */
  var span=bpb,bh={}; (o.plan&&o.plan.chords||[]).forEach(function(c){ if(c.beats>span) span=c.beats; }); gAll.forEach(function(x){ bh[Math.floor(x.pos/span+1e-6)]=1; });
  S.gaps=0; for(k=0;k*span<o.nBeats;k++) if(!bh[k]) S.gaps++; S.gapMax=Math.max(1,o.nBeats/span*.1); S.patSet=!!per;
  S.coverage=due?hit/due:0; S.missed=S.coverage>=.6?missed:[]; S.missedBars=ctUniq(S.missed.map(function(k){ return Math.floor(k/bpb); }));
  /* bars */
  var nb=Math.ceil(o.nBeats/bpb); S.bars=[];
  for(var b=0;b<nb;b++){ var bs=g.filter(function(x){ return Math.floor(x.pos/bpb+1e-9)===b; }).map(function(x){return x.res}),c=o.plan&&o.plan.chords&&o.plan.chords.length?ctChordAt(o.plan,b*bpb):null;
    S.bars.push({bar:b,n:bs.length,mean:ctMean(bs),sd:ctSd(bs),chord:c?c.sym:''}); }
  S.badBars=S.bars.filter(function(r){ return r.n>=2&&(Math.abs(r.mean)>Math.max(.025,2.5*S.sdLocal/Math.sqrt(r.n))||r.sd>Math.max(.035,2*S.sdLocal)); })
    .sort(function(p,q){ return Math.abs(q.mean)+q.sd-(Math.abs(p.mean)+p.sd); });
  /* chord changes: the strum on the beat where the chord changes, compared with every other down-beat */
  if(o.plan&&o.plan.chords&&o.plan.chords.length>1){
    var ch=[],other=[],pairs={};
    down.forEach(function(x){ var c=ctChordAt(o.plan,Math.round(x.pos)); if(c&&c.change){ ch.push(x.dev); var key=c.prev+' → '+c.sym; (pairs[key]=pairs[key]||[]).push(x.dev); } else other.push(x.dev); });
    var worst=null; Object.keys(pairs).forEach(function(key){ var m=ctMean(pairs[key]); if(pairs[key].length>=2&&(!worst||m>worst.late)) worst={pair:key,late:m-ctMean(other),n:pairs[key].length}; });
    S.change={n:ch.length,mean:ctMean(ch),others:ctMean(other),worst:worst,pairs:Object.keys(pairs).map(function(key){ return {pair:key,n:pairs[key].length,mean:ctMean(pairs[key])}; })};
  }
  var amps=g.map(function(x){return x.amp}),am=ctMean(amps),one=down.filter(function(x){ return ((Math.round(x.pos)%bpb)+bpb)%bpb===0; }).map(function(x){return x.amp}),rest=down.filter(function(x){ return ((Math.round(x.pos)%bpb)+bpb)%bpb!==0; }).map(function(x){return x.amp});
  S.dyn=amps.length>=8?{cv:am?ctSd(amps)/am:0,accent:ctMean(rest)?ctMean(one)/ctMean(rest):1}:null;
  return S;
}
function ctUniq(a){ var o=[]; a.forEach(function(v){ if(o.indexOf(v)<0) o.push(v); }); return o; }
function ctChordStats(cr,plan){
  if(cr.length<4) return null; var ok=cr.filter(function(c){return c.ok}).length,bars={},per={};
  cr.forEach(function(c){ var b=bars[c.bar]||(bars[c.bar]={n:0,bad:0,heard:{},exp:c.exp}); b.n++; if(!c.ok){ b.bad++; if(c.heard) b.heard[c.heard]=(b.heard[c.heard]||0)+1; } var p=per[c.exp]||(per[c.exp]={n:0,ok:0}); p.n++; if(c.ok) p.ok++; });
  var wrong=[]; Object.keys(bars).forEach(function(k){ var b=bars[k]; if(b.n>=2&&b.bad/b.n>=.6){ var h=Object.keys(b.heard).sort(function(x,y){return b.heard[y]-b.heard[x]})[0]||'?'; wrong.push({bar:+k,exp:b.exp,heard:h}); } });
  return {n:cr.length,ok:ok/cr.length,wrongBars:wrong.sort(function(x,y){return x.bar-y.bar}),per:per};
}
function ctMs(v){ return Math.round(Math.abs(v)*1000)+' ms'; }
function ctBarList(a){ var s=a.slice(0,8).map(function(b){return b+1}).join(', '); return s+(a.length>8?' and '+(a.length-8)+' more':''); }
/* findings, worst first. sev 3 = clear problem, 2 = you can hear it, 1 = too small for most people to hear, 0 = going well */
function ctFindings(S){
  var F=[]; function add(sev,kind,text){ F.push({sev:sev,kind:kind,text:text}); }
  if(S.n<8){ add(3,'quiet','I only heard '+S.n+' clear strums. Play closer to the microphone or a bit louder, and strum on the beats.'); return F; }
  if(S.played<.6) add(2,'early','You stopped playing after about '+Math.round(S.played*100)+'% of the take, so it does not count towards the next tempo. Play to the end, or pick a shorter take.');
  if(S.restBeats&&S.restBeats.length) add(0,'rest','You leave out beat '+S.restBeats.map(function(b){ return b+1; }).join(' and ')+' in every bar, so I count that as your strum pattern. If it is not, type the pattern under Strum in the setup.');
  var sd=S.sdLocal*1000;
  if(sd<12) add(0,'steady','Very steady: your strums sit within about ±'+Math.round(sd)+' ms of the beat. That is studio-tight.');
  else if(sd<20) add(0,'steady','Steady: about ±'+Math.round(sd)+' ms around the beat.');
  else if(sd<30) add(1,'steady','Slightly uneven: about ±'+Math.round(sd)+' ms around the beat. Most people will not hear it, but it softens the groove.');
  else if(sd<45) add(2,'steady','Uneven timing: about ±'+Math.round(sd)+' ms around the beat. That is audible as a loose feel.');
  else add(3,'steady','Timing wanders a lot: about ±'+Math.round(sd)+' ms around the beat. Slow down until every strum lands on the click.');
  var m=S.mean*1000,am=Math.abs(m),dir=m<0?'ahead of':'behind';
  if(S.mode==='click'){
    if(!S.calibrated){ if(am>=20) add(1,'offset','You average '+Math.round(am)+' ms '+dir+' the click, but this device is not calibrated, so part of that may be audio delay. Press Calibrate for an exact number.'); }
    else if(am<8) add(0,'offset','Right on the click on average ('+(m<0?'':'+')+Math.round(m)+' ms).');
    else if(am<20) add(1,'offset','You sit '+Math.round(am)+' ms '+dir+' the click on average. Too small for most people to hear, but it makes the feel '+(m<0?'pushy (rushing).':'lazy (dragging).'));
    else add(am<40?2:3,'offset','You play '+Math.round(am)+' ms '+dir+' the click on average: '+(m<0?'rushing.':'dragging.'));
    var dr=S.drift*1000; if(Math.abs(dr)>=15) add(Math.abs(dr)<35?1:(Math.abs(dr)<70?2:3),'drift','You drift '+(dr<0?'ahead of':'behind')+' the click as the take goes on, by about '+Math.round(Math.abs(dr))+' ms from start to end. '+(dr<0?'You are speeding up.':'You are slowing down.'));
  } else {
    var ratio=S.playedBpm/S.setBpm; if(Math.abs(ratio-1)>.03) add(Math.abs(ratio-1)>.08?2:1,'tempo','You played at about '+Math.round(S.playedBpm)+' bpm; the set tempo is '+S.setBpm+'.');
    if(S.tempoStart&&S.tempoEnd){ var ch=S.tempoEnd/S.tempoStart-1; if(Math.abs(ch)>.025) add(Math.abs(ch)>.06?2:1,'drift',(ch>0?'You sped up':'You slowed down')+' from about '+Math.round(S.tempoStart)+' to '+Math.round(S.tempoEnd)+' bpm.'); }
  }
  if(S.sdOff*1000>=35&&S.sdOff>S.sdLocal*1.8) add(1,'offsteady','Your off-beat strums (the "and"s) wander more than your beats: about ±'+Math.round(S.sdOff*1000)+' ms. Soft up-strums are harder to measure exactly, so take this one as a hint.');
  if(S.sub===3&&S.prefSub!==3) add(0,'feel','You are playing with a shuffle (triplet) feel. If the song is straight, even up and down strums will fix it.');
  if(S.sub===2&&S.offN>=6&&S.downN>=6){ var sw=(S.offMean-S.downMean)*1000; if(Math.abs(sw)>=12) add(Math.abs(sw)<25?1:2,'offbeat','Your off-beat strums (the "and"s, usually up-strums) land '+Math.round(Math.abs(sw))+' ms '+(sw>0?'late':'early')+' compared with your down-beats. '+(sw>0?'That adds a swing the song may not have. Keep the arm moving evenly, down and up.':'You are rushing the up-strums.')); }
  S.byBeat.forEach(function(b,i){ if(b.n<4) return; var d=(b.mean-S.downMean)*1000; if(Math.abs(d)>=15) add(Math.abs(d)<30?1:2,'beat','Beat '+(i+1)+' of each bar tends to come '+Math.round(Math.abs(d))+' ms '+(d<0?'early':'late')+' compared with your other beats.'+(i===0&&d>0?' Usually that is the chord change landing late.':'')); });
  if(S.change&&S.change.n>=3){ var c=(S.change.mean-S.change.others)*1000; if(c>=12) add(c<25?1:(c<50?2:3),'change','Strums on a chord change come '+Math.round(c)+' ms later than your other strums'+(S.change.worst&&S.change.worst.late>0?', worst on '+S.change.worst.pair+' ('+ctMs(S.change.worst.late)+')':'')+'. Start moving to the next chord on the last up-strum before it.'); }
  if(S.missed.length){ var fm=S.missed.length/S.nBeats; add(fm>.1?3:(fm>.04?2:1),'missed','No strum on '+S.missed.length+' beat'+(S.missed.length>1?'s':'')+' (bar'+(S.missedBars.length>1?'s ':' ')+ctBarList(S.missedBars)+').'); }
  if(S.strays.length>=2){ var fs=S.strays.length/(S.n+S.strays.length); add(fs>.1?2:1,'stray',S.strays.length+' strums landed between the counts (around '+S.strays.slice(0,4).map(function(x){ return 'bar '+(Math.floor(x.b/S.bpb)+1); }).join(', ')+'). Usually a hesitation or an extra strum.'); }
  if(S.badBars.length) add(S.badBars.length>3?2:1,'bars','Shakiest bars: '+S.badBars.slice(0,5).map(function(b){ return 'bar '+(b.bar+1)+(b.chord?' ('+b.chord+')':'')+' '+ctMs(b.mean)+(b.mean<0?' early':' late')+(b.sd>.03?' and uneven':''); }).join('; ')+'.');
  if(S.chords){ var cw=S.chords.wrongBars; if(cw.length) add(cw.length>2?2:1,'chord','The chord sounded wrong in '+cw.slice(0,4).map(function(w){ return 'bar '+(w.bar+1)+' ('+w.exp+', heard '+w.heard+')'; }).join(', ')+(cw.length>4?' and '+(cw.length-4)+' more':'')+'. Chord reading is a best guess, so check by ear.'); else if(S.chords.ok>=.85) add(0,'chord','The chords sounded right ('+Math.round(S.chords.ok*100)+'% of strums).'); }
  if(S.dyn){ if(S.dyn.cv>.55) add(1,'dyn','Your strums vary a lot in volume. Keep the arm even, with a small push on beat 1.'); else if(S.dyn.accent<1.05&&S.bpb>2) add(1,'dyn','Beat 1 is no louder than the others. A small accent there helps you (and anyone listening) feel the bar.'); }
  F.sort(function(p,q){ return q.sev-p.sev; }); return F;
}
/* good enough to move up the tempo ladder */
function ctClean(S){
  if(S.n<8||S.played<.6) return false; if(S.coverage<.6&&(S.patSet||S.gaps>S.gapMax)) return false;   /* most of the take was not played */
  var ok=S.sdLocal<=.028&&S.missed.length<=Math.max(1,S.nBeats*.05)&&S.strays.length<=Math.max(1,(S.n+S.strays.length)*.08);
  if(S.mode==='click'){ ok=ok&&Math.abs(S.drift)<=.04&&(!S.calibrated||Math.abs(S.mean)<=.03); }
  else ok=ok&&(!S.tempoStart||Math.abs(S.tempoEnd/S.tempoStart-1)<=.04);
  if(S.chords) ok=ok&&S.chords.ok>=.75; return ok;
}
/* tempo ladder: up a step after a clean take, stay after a close one, down a step after a rough one */
function ctLadderNext(plan,S){
  var b=plan.bpm,step=plan.step||4,sd=S.sdLocal*1000;
  if(S.clean){ if(b>=plan.target) return {bpm:b,move:'top',msg:'Clean take at the song tempo, '+b+' bpm. You have it.'}; var n=Math.min(plan.target,b+step); return {bpm:n,move:'up',msg:'Clean take at '+b+' bpm. Next take: '+n+' bpm.'}; }
  if(S.n>=8&&(sd>45||(S.chords&&S.chords.ok<.5))&&b-step>=Math.max(30,plan.start-2*step)){ var d=b-step; return {bpm:d,move:'down',msg:'That one was rough at '+b+' bpm. Next take a step slower: '+d+' bpm.'}; }
  return {bpm:b,move:'stay',msg:'Stay at '+b+' bpm for another take'+(S.n>=8&&sd>28?' (aim for ±28 ms or tighter; you were ±'+Math.round(sd)+' ms).':'.')};
}
/* what the model gets: numbers and findings, never audio */
function ctSummaryText(S,plan,take,prev,next){
  var L=[],f=function(v){ return (v<0?'':'+')+Math.round(v*1000)+' ms'; };
  L.push('Take '+take+' of "'+(plan.title||'untitled')+'": '+plan.timeSig+', chords '+(ctChordsText(plan.chords,plan.bpc)||'none given')+(plan.capo?', capo '+plan.capo:'')+'.');
  L.push('Practice tempo '+plan.bpm+' bpm (song tempo '+plan.target+', ladder from '+plan.start+' in steps of '+plan.step+'). Guide: '+({click:'click all the way',countin:'count-in only, then no click',free:'no click at all'})[S.mode]+'. Take length '+Math.round(S.dur)+' s, '+S.nBeats+' beats.');
  L.push('Strums counted: '+S.n+', strays: '+S.strays.length+', beats with a strum: '+Math.round(S.coverage*100)+'%. Grid: '+({1:'quarter notes',2:'eighth notes',3:'triplets (shuffle)',4:'sixteenth notes'})[S.sub]+'.');
  if(S.n<8){ L.push('Too few strums to measure any timing, so there is none to report.','Findings from the app: '+S.findings.map(function(x){ return x.text; }).join(' ')); if(next) L.push('Tempo ladder decision: '+next.msg); return L.join('\n'); }
  if(S.mode==='click') L.push('Against the click: average '+f(S.mean)+' (negative = ahead/rushing, positive = behind/dragging)'+(S.calibrated?'':' (device delay not calibrated, so treat the average as approximate)')+', spread ±'+Math.round(S.sd*1000)+' ms (beats ±'+Math.round(S.sdLocal*1000)+' ms and off-beats ±'+Math.round(S.sdOff*1000)+' ms once the drift is taken out), drift over the take '+f(S.drift)+'.');
  else L.push('No click: played at '+Math.round(S.playedBpm)+' bpm overall, '+(S.tempoStart?'from about '+Math.round(S.tempoStart)+' to '+Math.round(S.tempoEnd)+' bpm':'tempo curve too short')+'; spread around their own grid ±'+Math.round(S.sdLocal*1000)+' ms.');
  if(S.sub===2) L.push('Down-beats average '+f(S.downMean)+' ('+S.downN+'), off-beats '+f(S.offMean)+' ('+S.offN+').');
  L.push('By beat of the bar: '+S.byBeat.map(function(b,i){ return (i+1)+': '+(b.n?f(b.mean)+' ±'+Math.round(b.sd*1000):'none'); }).join(', ')+'.');
  if(S.change&&S.change.pairs.length) L.push('On chord changes: '+S.change.pairs.map(function(p){ return p.pair+' '+f(p.mean)+' (x'+p.n+')'; }).join(', ')+'; other down-beats '+f(S.change.others)+'.');
  if(S.badBars.length) L.push('Shakiest bars (relative to their trend): '+S.badBars.slice(0,6).map(function(b){ return (b.bar+1)+(b.chord?' '+b.chord:'')+' '+f(b.mean)+' ±'+Math.round(b.sd*1000); }).join('; ')+'.');
  if(S.missed.length) L.push('Beats with no strum in bars: '+ctBarList(S.missedBars)+'.');
  if(S.chords) L.push('Chords sounded right on '+Math.round(S.chords.ok*100)+'% of strums'+(S.chords.wrongBars.length?'; wrong in '+S.chords.wrongBars.slice(0,6).map(function(w){ return 'bar '+(w.bar+1)+' ('+w.exp+', heard '+w.heard+')'; }).join(', '):'')+'.');
  var tt=typeof ctToneText==='function'?ctToneText(S.tone):''; if(tt) L.push(tt);
  if(S.dyn) L.push('Volume: variation '+Math.round(S.dyn.cv*100)+'%, beat 1 vs other beats x'+S.dyn.accent.toFixed(2)+'.');
  if(prev&&!(prev.n2<8)) L.push('Previous take ('+prev.bpm+' bpm): spread ±'+Math.round(prev.sdLocal*1000)+' ms'+(prev.mode==='click'?', average '+f(prev.mean):'')+'.');
  L.push('Findings from the app: '+S.findings.map(function(x){ return '['+['good','subtle','audible','clear problem'][x.sev]+'] '+x.text; }).join(' '));
  if(next) L.push('Tempo ladder decision: '+next.msg);
  return L.join('\n');
}
