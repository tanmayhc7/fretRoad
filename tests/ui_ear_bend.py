"""Call and Response (js/call-response.js) and Bend Check (js/bend-check.js): the rules on a fake microphone, then synthetic
guitar sound, bends included, through the real pitch detector.   Run: python3 tests/ui_ear_bend.py   (SHOTS=dir saves previews)"""
import os, sys, json
import numpy as np
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html'); SHOTS=os.environ.get('SHOTS')
if SHOTS: os.makedirs(SHOTS,exist_ok=True)
res=[]; errs=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''))
ids=[1,2,3,4,5,6,7]
SAVE={'done':ids,'passed':ids,'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1}
def page(b,save=SAVE,w=1280,h=900):
    ctx=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("""()=>{ window.micStart=function(cb){ Mic.on=true; Mic.an=null; Mic.gate=.01; cb(true); }; window.micStop=function(){ Mic.on=false; Mic.an=null; };
      window.hear=function(m){ ecHeard({midi:m,pc:m%12,name:NAMES[m%12]}); };
      /* a bend: base for .2 s, a rise, a hold (off = cents away from the target), then silence */
      window.bend=function(off,o){ o=o||{}; var it=BN.it,b=bnMidi()+(o.tune||0),to=it.b+off/100,T=performance.now()+1e7,L=[],i; BN.muteUntil=0; if(!o.ring) for(i=0;i<4;i++) bnFeed({rms:0,note:null},T+=40); for(i=0;i<(o.base===undefined?5:o.base);i++) L.push(0); for(i=1;i<=6;i++) L.push(to*i/6); for(i=0;i<(o.hold===undefined?14:o.hold);i++) L.push(to+(o.vib?Math.sin(i*1.3)*o.vib:0));
        L.forEach(function(x){ if(BN.busy) return; T+=40; bnFeed({rms:.05,note:{f:440*Math.pow(2,(b+x-69)/12),name:'x',midi:0,pc:0,cents:0}},T); }); for(i=0;i<5&&!BN.busy;i++) bnFeed({rms:0,note:null},T+=40); }; }""")
    return pg
def start(pg,id):
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); pg.evaluate("location.hash='practice-%s'"%id); pg.wait_for_selector('#v-play:not([hidden])'); pg.locator('#pResult .btn.primary').click(); pg.wait_for_selector('#pMain:not([hidden])')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=page(b); ev=pg.evaluate
    check('phrases: right length, inside the neck, never the same note twice running',ev("()=>{ for(var i=0;i<4000;i++){ var n=2+i%6,P=ecPhrase(n); if(P.seq.length!==n||P.seq.some(m=>!niCell(m))||P.seq.some((m,j)=>j&&m%12===P.seq[j-1]%12)) return JSON.stringify(P); } return true; }")==True)
    start(pg,'callresponse')
    check('starts on two notes and names the first',ev("EC.seq.length")==2 and pg.locator('#pSeq .chip').all_inner_texts()[1]=='?' and pg.locator('#pSeq .chip').all_inner_texts()[0]==ev("NAMES[EC.seq[0]%12]"))
    ev("hear(EC.seq[0]+12)"); check('any octave counts',ev("EC.k")==1)
    ev("hear(EC.seq[0])"); check('the last note still ringing is not a mistake',ev("EC.miss")==0)
    if SHOTS: pg.screenshot(path=SHOTS+'/desktop-1-call-response.png')
    ev("hear(EC.seq[1])"); check('phrase complete is clean',ev("PL.clean===1&&EC.busy"))
    ev("hear(EC.seq[0])"); check('notes between phrases are ignored',ev("EC.miss===0&&PL.clean===1"))
    pg.wait_for_function("PL.i===1&&!EC.busy"); ev("hear(EC.seq[0]); hear(EC.seq[1])"); check('two clean in a row: a note longer, and remembered',ev("EC.len===3&&save.echo.len===3"))
    pg.wait_for_function("PL.i===2&&!EC.busy"); ev("hear(EC.seq[0]+1)"); check('a wrong first note is told where to start','It starts on' in pg.inner_text('#pFb'))
    ev("hear(EC.seq[0])"); ev("()=>{var a=EC.seq[1]%12,x=[0,1,2,3,4,5,6,7].find(k=>k!==a&&k!==EC.seq[0]%12); hear(48+x); hear(48+x)}"); d=ev("EC.seq[1]>EC.seq[0]"); check('stuck: says higher or lower',('higher' if d else 'lower') in pg.inner_text('#pFb'),pg.inner_text('#pFb'))
    check('mic line fits the drill','click the notes' in pg.evaluate("()=>{var o=Mic.on; Mic.on=false; micUI(false); var t=$('#micState').textContent; Mic.on=o; return t;}"))
    # finish by clicking the neck
    ev("()=>{ for(;EC.k<EC.seq.length;){ var c=niCell(EC.seq[EC.k]); document.querySelector('#boardP .hit[data-s=\"'+c.s+'\"][data-f=\"'+c.f+'\"]').dispatchEvent(new MouseEvent('click',{bubbles:true})); } }"); check('clicks on the neck answer too, and a miss is not clean',ev("EC.busy&&PL.clean===2&&PL.mistakes===1"))
    pg.wait_for_function("PL.i===3&&!EC.busy"); pg.locator('#pActs .btn',has_text='Show me').click(); ev("EC.seq.forEach(hear)"); check('shown notes do not count as clean; two rough ones shorten the phrase',ev("PL.clean===2&&EC.len===2"))
    ev("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); pg.wait_for_timeout(2800); check('leaving stops the drill',ev("PL.state==='idle'&&!NI.timer") and pg.is_visible('#v-map'))
    start(pg,'callresponse'); 
    for i in range(8): pg.wait_for_function("PL.i===%d&&!EC.busy"%i); ev("clearTimeout(EC.t); EC.seq.forEach(hear); clearTimeout(EC.t); PL.i<7?(PL.i++,ecRound()):0")
    ev("PL.i++; ecStop(); showPlayResult()"); check('result','8 of 8 clean' in pg.inner_text('#pResult') and 'phrases of 6 notes' in pg.inner_text('#pResult'),pg.inner_text('#pResult'))
    # ---- bends ----
    ev("save.bend=undefined"); start(pg,'bends')
    check('names the bend',pg.inner_text('#pPrompt')=='Bend D a half step, up to D♯',pg.inner_text('#pPrompt'))
    ev("bend(0,{hold:0,base:20})"); 
    ev("bend(-40)"); check('flat bend is named and measured','40 cents flat' in pg.inner_text('#pFb'),pg.inner_text('#pFb'))
    # let go after a flat bend: the string rings on at its own pitch, then fades
    ev("()=>{ var T=performance.now()+1.5e7,i; for(i=0;i<4;i++) bnFeed({rms:0,note:null},T+=40); for(i=0;i<5+20+20;i++) bnFeed({rms:.05*Math.pow(.97,i),note:{f:440*Math.pow(2,(bnMidi()+(i<5?0:i<25?.6:0)-69)/12),name:'D'}},T+=40); for(i=0;i<6;i++) bnFeed({rms:0,note:null},T+=40); }")
    check('a bend let go is not judged a second time','40 cents flat' in pg.inner_text('#pFb') and ev("BN.it.tries")==2,pg.inner_text('#pFb'))
    ev("bend(35)"); check('sharp bend','35 cents sharp' in pg.inner_text('#pFb'),pg.inner_text('#pFb'))
    ev("bend(-8,{tune:.2})"); check('in tune, even when the guitar is 20 cents sharp',ev("BN.busy") and '8 cents flat' in pg.inner_text('#pFb'),pg.inner_text('#pFb'))
    if SHOTS: pg.screenshot(path=SHOTS+'/desktop-2-bend-check.png')
    pg.wait_for_function("PL.i===1&&!BN.busy"); ev("BN.muteUntil=0; var T9=performance.now()+2e7; for(var i=0;i<4;i++) bnFeed({rms:0,note:null},T9+=40); for(var i=0;i<20;i++) bnFeed({rms:.05,note:{f:440*Math.pow(2,(bnMidi()-69)/12),name:'D'}},T9+=40); for(i=0;i<5;i++) bnFeed({rms:0,note:null},T9+=40);")
    check('a plain note is not a failed bend','no bend yet' in pg.inner_text('#pFb') and ev("BN.it.tries")==0,pg.inner_text('#pFb'))
    ev("bend(0,{base:1})"); check('bending straight after the pick works',ev("BN.busy"),pg.inner_text('#pFb'))
    pg.wait_for_function("PL.i===2&&!BN.busy"); ev("bend(5,{vib:.12})"); check('light vibrato on top still reads in tune',ev("BN.busy"),pg.inner_text('#pFb'))
    pg.wait_for_function("PL.i===3&&!BN.busy"); ev("var T8=performance.now()+3e7; for(var i=0;i<4;i++) bnFeed({rms:0,note:null},T8+=40); for(var i=0;i<10;i++) bnFeed({rms:.05,note:{f:110,name:'A'}},T8+=40)"); check('another note: told where to start','I hear A' in pg.inner_text('#pFb'),pg.inner_text('#pFb'))
    for i in range(3): ev("clearTimeout(BN.t); BN.busy=false; bend(0)")
    ev("()=>{ for(;PL.state==='bend'&&BN.it;){ clearTimeout(BN.t); BN.busy=false; bnNext(); } }"); check('result','of 6 clean' in pg.inner_text('#pResult') and 'bends average' in pg.inner_text('#pResult'),pg.inner_text('#pResult'))
    check('coach gets it',ev("/Bend Check/.test(bnCoachText())&&coachSystem().indexOf('Bend Check (measured')>0"))
    # ---- synthetic strings through the real detector ----
    sr=48000
    def tone(f):   # f = pitch curve in Hz per sample; a few harmonics, dying away
        ph=2*np.pi*np.cumsum(f)/sr; t=np.arange(len(f))/sr; return sum(np.sin(h*ph)/h**1.2*np.exp(-(.8+.25*h)*t) for h in range(1,9))*.25+np.random.default_rng(1).normal(0,.001,len(f))
    def curve(m,b,cents):
        t=np.arange(int(sr*2.2))/sr; q=np.clip((t-.25)/.35,0,1); s=q*q*(3-2*q)*(b+cents/100); return 440*2**((m+s-69)/12)
    READ="""a=>{ var buf=Float32Array.from(a.x),W=4096,out=[]; Mic.gate=.006; Mic.buf=new Float32Array(W); window.ac0=window.ac; if(!ac) initAudio(); Object.defineProperty(ac,'sampleRate',{value:48000,configurable:true}); var at=0; Mic.an={getFloatTimeDomainData:function(d){ d.set(buf.subarray(at,at+W)); }}; BN.muteUntil=0; NI.muteUntil=0; var T=performance.now()+(window.TT=(window.TT||1e8)+1e6);
      if(a.kind==='bend') for(at=0;at<4;at++) bnFeed({rms:0,note:null},T+=40);
      for(at=0;at+W<buf.length;at+=1920){ if(a.kind==='bend'){ if(!BN.busy) bnFeed(micRead(),T+=40); } else niFeed(micRead(),T+=40); } var z=0; for(;z<6;z++) (a.kind==='bend'?(BN.busy||bnFeed({rms:0,note:null},T+=40)):niFeed({rms:0,note:null},T+=40)); Mic.an=null; }"""
    start(pg,'bends'); bad=[]
    for i in range(6):
        pg.wait_for_function("PL.i===%d&&!BN.busy"%i); it=ev("({m:bnMidi(),b:BN.it.b})")
        for c in (-25 if it['b']==.5 else -45,0):
            ev("save.bend={off:[]}"); ev(READ,{'x':tone(curve(it['m'],it['b'],c)).astype('float32').round(5).tolist(),'kind':'bend'}); got=ev("save.bend.off")
            if len(got)!=1 or abs(got[0]-c)>8: bad.append((it,c,got,pg.inner_text('#pFb')))
        if i<5: ev("()=>{ if(!BN.busy){ bnNext(); } }")
    check('real detector: every bend measured within 8 cents',not bad,bad)
    ev("()=>{ window.heard=[]; niStart(n=>heard.push(n.midi)); }"); notes=[52,55,57,57,60,62,64,67,69,71]
    x=np.concatenate([tone(np.full(int(sr*.45),440*2**((m-69)/12))) for m in notes]); ev(READ,{'x':x.astype('float32').round(5).tolist(),'kind':'note'})
    check('real detector: ten notes in a row, a repeated one included',ev("heard")==notes,ev("heard")); ev("niStop()")
    # ---- phone ----
    ph=page(b,w=390,h=844); start(ph,'bends'); ph.evaluate("bend(-40)"); check('phone: no sideways page scroll',ph.evaluate("document.documentElement.scrollWidth<=390"))
    if SHOTS: ph.screenshot(path=SHOTS+'/phone-1-bend-check.png')
    start(ph,'callresponse')
    if SHOTS: ph.screenshot(path=SHOTS+'/phone-2-call-response.png')
    b.close()
check('no page errors',not errs,errs)
print('%d checks, %d failed'%(len(res),res.count(False))); sys.exit(0 if all(res) else 1)
