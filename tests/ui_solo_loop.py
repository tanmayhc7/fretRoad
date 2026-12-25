"""Loop one part of a song (js/songs/loop.js) and the solo coach (js/songs/solo.js) on the play-along screen, with the real band
clock and a fake microphone. (Notes through the real detector: ui_ear_bend.py.)   Run: python3 tests/ui_solo_loop.py   (SHOTS=dir saves previews)"""
import os, sys, json, struct, base64, math
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html'); SHOTS=os.environ.get('SHOTS')
if SHOTS: os.makedirs(SHOTS,exist_ok=True)
res=[]; errs=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''))
SONG='[Verse]\nG       D\nla la   la\nEm      C\nla la   la\n[Chorus]\nC   G   D   D\noh  oh  oh  oh\n[Verse]\nG       D\nla la   la\n'
ids=[1,2,3]
SAVE={'done':ids,'passed':ids,'best':{},'intro':True,'story':'jordan','chSeen':[1,2],'tour':1,'songs':[{'id':'s1','title':'Test Song','text':SONG}]}
def page(b,w=1280,h=1000,save=SAVE):
    ctx=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce')
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("""()=>{ window.micStart=function(cb){ Mic.on=true; Mic.an=null; Mic.gate=.01; cb(true); }; window.micStop=function(){ Mic.on=false; Mic.an=null; };
      window.hear=function(pc,ago,m){ m=m||(60+(pc%12)); soHeard({midi:m,pc:m%12,name:NAMES[m%12],t:performance.now()-(ago||0)+SO_LAG}); };
      window.idxs=[]; var js=jamShow; jamShow=function(i,b){ if(b===0) idxs.push(i); return js.apply(this,arguments); }; }""")
    return pg
def song(pg,h):
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='jam-%s'"%h); pg.wait_for_selector('#v-jam:not([hidden])')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); pg=page(b); ev=pg.evaluate; song(pg,'s1')
    # ---- loop ----
    check('sections offered, repeated names numbered',pg.locator('#jLoop option').all_inner_texts()==['Whole song','Verse (1)','Chorus','Verse (2)','Pick on the chart...'],pg.locator('#jLoop option').all_inner_texts())
    pg.select_option('#jLoop',label='Chorus'); check('chorus is marked on the chart',ev("[...document.querySelectorAll('#jChart .seg.inloop')].map(e=>+e.dataset.i)")==[4,5,6,7])
    ev("()=>{ $('#jCount').checked=false; J.count=false; J.bpm=180; J.bpc=2; BK.bpm=180; idxs=[]; }"); pg.click('#jGo'); pg.wait_for_function("idxs.length>=6",timeout=15000)
    check('the band plays only the chorus, round and round',ev("idxs.slice(0,6)")==[4,5,6,7,4,5],ev("idxs")); check('and plays its chords',ev("BK.seq")==['C','G','D','D'])
    ev("jamShow(7)"); check('next after the last chord is the first of the loop',pg.inner_text('#jNextName')=='C')
    if SHOTS: pg.screenshot(path=SHOTS+'/desktop-1-loop.png',full_page=True)
    ev("idxs=[]"); pg.select_option('#jLoop',label='Whole song'); pg.wait_for_function("idxs.length>=2"); check('back to the whole song while playing',ev("idxs.slice(0,2)")==[0,1] and ev("BK.seq.length")==10,ev("idxs")); pg.click('#jGo')
    pg.select_option('#jLoop','pick'); check('asks for the first chord','first chord' in pg.inner_text('#jLoopMsg'))
    pg.locator('#jChart .seg[data-i="6"]').click(); check('then the last','last chord' in pg.inner_text('#jLoopMsg')); pg.locator('#jChart .seg[data-i="3"]').click()
    check('picked backwards works too',ev("J.loop")=={'a':3,'b':6,'name':'Chords 4 to 7'} and pg.input_value('#jLoop')=='own',ev("J.loop"))
    pg.click('#jTrP'); check('key change keeps the loop',ev("BK.on===false&&J.loop.a===3&&document.querySelectorAll('#jChart .seg.inloop').length===4"))
    pg.click('#jTrM'); ev("()=>{ jamDrill('G','D'); clearTimeout(J.drillT); }"); check('a drill leaves the loop aside',ev("lpOn()===null&&J.snd.length===2")); ev("jamEndDrill()"); check('and gives it back',ev("lpOn().a===3")); ev("jamListen(false)")
    pg.select_option('#jLoop','pick'); pg.locator('#jChart .seg[data-i="2"]').click(); pg.locator('#jChart .seg[data-i="2"]').click(); check('one chord alone',ev("J.loop.name")=='Chord 3'); ev("idxs=[]"); pg.click('#jGo'); pg.wait_for_function("idxs.length>=3"); check('one chord loops',ev("idxs.every(i=>i===2)")); pg.click('#jGo')
    # the recording follows the loop
    sr=8000; pcm=b''.join(struct.pack('<h',int(3000*math.sin(i*.2))) for i in range(sr*11)); wav=b'RIFF'+struct.pack('<I',36+len(pcm))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,sr,sr*2,2,16)+b'data'+struct.pack('<I',len(pcm))+pcm
    ev("b=>{ var u=Uint8Array.from(atob(b),c=>c.charCodeAt(0)); recAttach(new Blob([u],{type:'audio/wav'}),'t.wav',false); REC.marks=[0,1,2,3,4,5,6,7,8,9]; recRender(); lpSet({a:3,b:4,name:'x'}); }",base64.b64encode(wav).decode()); pg.wait_for_function("REC.audio.duration>10")
    ev("()=>{ window.pos=[]; recPlay(); window.pt=setInterval(function(){ pos.push(REC.audio.currentTime); },50); }"); pg.wait_for_timeout(3600); pos=ev("pos"); check('the recording stays between the marks of the loop',min(pos[4:])>=2.3 and max(pos[4:])<=5.15 and any(y<x-1 for x,y in zip(pos,pos[1:])),pos)
    ev("lpSet({a:9,b:9,name:'y'})"); pg.wait_for_timeout(2600); check('a loop at the very end starts over instead of stopping',ev("recPlaying()&&REC.audio.currentTime>8"),ev("REC.audio.currentTime")); ev("clearInterval(pt); recBeginTap()"); check('marking the changes uses the whole song',ev("J.loop===null&&REC.tapping")); ev("recEndTap(false)")
    song(pg,'j:blues:9'); check('a new song starts without a loop',ev("J.loop===null") and pg.locator('#jLoop option').all_inner_texts()==['Whole song','Pick on the chart...'])
    # ---- solo coach ----
    pg.click('#jSolo'); check('coach opens with scale and headphones line','A blues' in pg.inner_text('#soLine') and 'headphones' in pg.inner_text('#soLine') and pg.is_visible('#boardSo'))
    ev("hear(9)"); check('before Start: asks to start','Press Start' in pg.inner_text('#soNow') and ev("SO.n")==0)
    lit=lambda: set(ev("[...document.querySelectorAll('#boardSo .orb.tone text')].map(e=>e.textContent)")); check('chord notes of A7 are gold',lit()=={'A','C♯','E','G'},lit())
    ev("()=>{ $('#jCount').checked=false; J.count=false; J.bpm=100; J.bpc=2; BK.bpm=100; idxs=[]; }"); pg.click('#jGo'); pg.wait_for_function("idxs.length>=1")
    ev("hear(1)"); check('major third of the chord',pg.inner_text('#soNow')=='C♯: the major 3rd of A7.',pg.inner_text('#soNow'))
    ev("hear(0)"); check('scale note over the chord','in the scale' in pg.inner_text('#soNow'),pg.inner_text('#soNow'))
    ev("hear(8)"); check('outside note','outside' in pg.inner_text('#soNow')); ev("hear(0,0,45)"); check('the band\'s own bass is not counted',ev("SO.n")==3)
    pg.wait_for_function("idxs[idxs.length-1]===4",timeout=15000); check('D7 lights up',lit()=={'D','F♯','A','C'},lit()); ev("hear(6)"); check('landed on the change',ev("[SO.l,SO.ln,SO.third]")==[1,1,1],ev("[SO.l,SO.ln,SO.third]"))
    ev("hear(1,2500)"); check('a late report is judged on the chord it was played over','A7' in pg.inner_text('#soNow'),pg.inner_text('#soNow'))
    check('the page stays with the coach instead of scrolling to the chart',ev("(()=>{ var n=0,o=Element.prototype.scrollIntoView; Element.prototype.scrollIntoView=function(){ n++; }; jamShow(4,0); Element.prototype.scrollIntoView=o; return n; })()")==0)
    # a note played just ahead of the next change (D7 to A7)
    pg.wait_for_function("(()=>{ if(J.idx!==5) return false; var e=BK.q.find(e=>e.beat===0); if(!e||e.t-ac.currentTime>.1) return false; hear(4); return true; })()",polling=10,timeout=15000); check('a note just ahead of the change counts for the new chord','5th of A7' in pg.inner_text('#soNow'),pg.inner_text('#soNow')); pg.wait_for_function("J.idx===6"); check('and lands it',ev("[SO.l,SO.ln]")==[2,2],ev("[SO.l,SO.ln]"))
    if SHOTS: pg.locator('#jSoloCard').scroll_into_view_if_needed(); pg.screenshot(path=SHOTS+'/desktop-2-solo-coach.png')
    ev("()=>{ for(var i=0;i<10;i++) hear(9); }"); n=ev("SO.n"); ev("()=>{ $('#jBpm').value=110; J.bpm=110; jamRestartIfRunning(); }"); check('a restart of the band keeps the count',ev("SO.n")==n)
    pg.click('#jGo'); s=pg.inner_text('#soSum'); check('summary',s.startswith('%d notes, '%n) and 'landed 2 of 2' in s,s); check('saved',ev("save.solo.length===1&&save.solo[0].s==='j:blues'"),ev("save.solo"))
    pg.click('#jGo'); pg.wait_for_function("SO.ch.length>0"); ev("()=>{ for(var i=0;i<13;i++) hear(8); }"); pg.click('#jSolo'); s=pg.inner_text('#soSum'); check('second solo is compared, with one thing to try','Last time it was' in s and 'lit notes' in s,s); check('coach off: mic off',ev("!SO.on&&!Mic.on&&!NI.timer")); pg.click('#jGo')
    check('the AI coach is told',ev("coachSystem().indexOf('Solo coach (single notes')>0"))
    # capo: the board starts at the capo, chords sound higher
    song(pg,'s1'); pg.select_option('#jCapo','2'); pg.click('#jSolo'); check('capo: sounding key, nothing below the capo','A major' in pg.inner_text('#soLine') and ev("[...document.querySelectorAll('#boardSo .orb')].length>0") and lit()=={'A','C♯','E'},(pg.inner_text('#soLine'),lit()))
    ev("()=>{ J.count=false; }"); pg.click('#jGo'); pg.wait_for_function("SO.ch.length>0"); ev("hear(1)"); check('names the shape too',pg.inner_text('#soNow')=='C♯: the major 3rd of A (your G shape).',pg.inner_text('#soNow'))
    pg.click('#jMic'); check('listening to chords takes over from the solo coach',ev("J.listening&&!SO.on&&!NI.timer")); pg.click('#jSolo'); check('and the other way round',ev("!J.listening&&SO.on"))
    ev("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); check('leaving stops it all',ev("!SO.on&&!J.running&&!NI.timer&&!Mic.on"))
    ev("save.solo=[null,5,{n:3},{n:'x'}]"); check('damaged solo history is ignored',ev("soCoachText()")=='')
    song(pg,'j:pop:7'); pg.click('#jSolo'); pg.click('#jGo'); ev("location.hash='jam-j:blues:9'"); pg.wait_for_function("/blues/.test(J.title)"); check('going straight to another song stops the band and the coach',ev("!J.running&&!BK.on&&!SO.on"))
    ev("window.micStart=function(cb){ cb(false,window.micMsg); }; micMsg='The microphone is blocked for this page. Allow it in your browser, or tap \"I played it\" to check yourself.'"); pg.click('#jSolo'); a1=pg.inner_text('#soNow'); ev("micMsg='No microphone was found. You can still tap \"I played it\".'"); pg.click('#jSolo'); a2=pg.inner_text('#soNow'); ev("micMsg='Audio is not available in this browser.'"); pg.click('#jSolo')
    check('mic trouble is told without the drill button',(a1,a2,pg.inner_text('#soNow'))==('The microphone is blocked for this page. Allow it in your browser.','No microphone was found.','Audio is not available in this browser.'),(a1,a2,pg.inner_text('#soNow')))
    # a phone
    ph=page(b,390,844); song(ph,'j:dorian:2'); ph.click('#jSolo'); ph.evaluate("J.count=false"); ph.click('#jGo'); ph.wait_for_function("SO.ch.length>0"); ph.evaluate("hear(5)"); check('phone: no sideways page scroll',ph.evaluate("document.documentElement.scrollWidth<=390"),ph.evaluate("document.documentElement.scrollWidth"))
    if SHOTS: ph.locator('#jSoloCard').scroll_into_view_if_needed(); ph.screenshot(path=SHOTS+'/phone-1-solo-coach.png')
    b.close()
check('no page errors',not errs,errs)
print('%d checks, %d failed'%(len(res),res.count(False))); sys.exit(0 if all(res) else 1)
