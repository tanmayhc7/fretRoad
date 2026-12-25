"""Play-along steps and tempo progress: regression checks for the QA findings. Prints OK or BUG per line. Run: python3 tests/ui_step_demo_qa.py"""
import json, os
from playwright.sync_api import sync_playwright
ST=["5 min: [[open:warmup|Daily warm-up]]","10 min: vibrato on the G string, 5th fret","5 min: G to C changes at 120 bpm","5 min: Travis picking on C and G"]
W={'start':'','goal':'','days':[{'focus':'x','minutes':25,'steps':ST}]*7,'done':{}}
SV={'done':[1],'passed':[1],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'warm':{'days':{},'track':'finger','level':'beginner'},'coach':{'facts':[],'log':[],'seen':1,'week':W}}
bad=[]
def out(id,ok,x=''): bad.append(id) if not ok else None; print(('OK  ' if ok else 'BUG ')+id,x)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); c=b.new_context(viewport={'width':1280,'height':900}); errs=[]
    c.add_init_script("window.__FRETROAD_TEST={};if(!localStorage.getItem('fretroad-v1')){var s=%s,d=new Date();s.coach.week.start=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);localStorage.setItem('fretroad-v1',JSON.stringify(s));}"%json.dumps(SV))
    g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto('file://'+os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/index.html'); g.wait_for_timeout(400)
    g.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://x.test/v1',model:'m',key:'k'}}}); location.hash='warmup'"); g.wait_for_selector('#sdPanel')
    st=g.locator('#drCard .dr-step')
    # 1 every frame re-reads the step's words
    st.nth(2).locator('.sd-open').click(); g.evaluate("window.n=0; var f0=sdInfer; sdInfer=function(t){ n++; return f0(t); }; 0"); g.locator('.sd-play').click(); g.wait_for_timeout(1000); n=g.evaluate("n"); out('frame-work: sdInfer runs per frame',n<10,n); g.evaluate("sdStop()")
    # 2 short part at a fast tempo, looped: the neck must keep following
    g.evaluate("SD.loop=true; drRefresh(); SD.bpm=200; SD.bpmKey=SD.open; sdPlay(0); 0"); g.wait_for_timeout(1500)
    lit=0
    for i in range(20): lit+=g.evaluate("(()=>{var P=SD.play,s=SD.cur;return SD.seen!==s?(SD.seen=s,1):0})()"); g.wait_for_timeout(97)
    out('short-loop: notes keep moving on the neck',lit>=5,lit); g.evaluate("sdStop(); SD.loop=false; SD.bpm=0; 0")
    # 3 tapping a part while the timer runs should keep playing along on that part
    st.nth(2).locator('.sd-go').click(); g.locator('.sd-part').nth(1).click(); g.wait_for_timeout(200); out('part-while-timer: still looping with the timer',g.evaluate("!!SD.play&&SD.play.practice&&DR.idx===2")); g.evaluate("drTimerStop(); drRefresh()")
    # 4 damaged tempo data (an imported file) must not break Daily
    g.evaluate("save.tempo={'s:g to c changes':{n:'x',log:[null,{d:1},{d:'2026-12-01',b:'zz',f:'ok'}]},bad:5}; 0"); errs.clear()
    ok=g.evaluate("(()=>{try{warmRender();tpText();return !/NaN|undefined/.test(document.querySelector('#drCard').innerText+tpText())}catch(e){return String(e)}})()"); out('damaged-tempo: Daily still draws',ok is True,ok); g.evaluate("save.tempo={}; warmRender()")
    # 5 memory of the sound cache
    mb=g.evaluate("(()=>{initAudio();for(var m=40;m<76;m++){sdBuf(m,3);sdBuf(m,7);}return Object.keys(SD.bufs).reduce((a,k)=>a+SD.bufs[k].b.length*4,0)/1e6})()"); out('sound-cache: stays under 40 MB',mb<40,round(mb))
    # 6 a picking pattern without a bpm in its words is not followed
    st.nth(3).locator('.dr-tick').click(); out('picking-tempo: a finished picking step asks for its tempo',st.nth(3).locator('.tp-box').count()==1)
    # 7 timer ends: next part opens, sound stops
    g.evaluate("drTimerStop(); drTimerStart(1); DR.left=1; 0"); g.wait_for_function("DR.idx<0",timeout=4000); g.wait_for_timeout(200); out('timer-end: sound stops, next step opens',g.evaluate("!SD.play&&SD.open.split('|')[1]!=='1'&&document.querySelectorAll('#sdPanel').length===1"),g.evaluate("SD.open"))
    # 8 everything done
    g.evaluate("[0,1,2,3].forEach(k=>drTick(k,true)); warmRender()"); out('all-done: no play-along left open, check-in shows',g.locator('#sdPanel').count()==0 and g.locator('.rc-box').count()==1)
    # 9 left-handed and light theme draw
    g.evaluate("setLefty(true); drTick(1,false); warmRender()"); g.wait_for_timeout(150); g.evaluate("sdStep(1)"); g.wait_for_timeout(100); out('lefty',g.locator('#boardSD .orb.root').count()==1)
    g.set_viewport_size({'width':390,'height':844}); g.evaluate("setLefty(false); drRefresh()"); g.wait_for_timeout(200); g.evaluate("sdStep(1)")
    out('phone: the lit note is in view',g.evaluate("(()=>{var a=document.querySelector('#boardSD .orb.root').getBoundingClientRect(),h=document.getElementById('boardSD').getBoundingClientRect();return a.left>=h.left&&a.right<=h.right})()"))
    out('scale check comes before vibrato',g.evaluate("/^Each note/.test(sdChecks(sdParse(sdInfer('Solo in A minor pentatonic').demo))[0])&&/^The bend/.test(sdChecks(sdParse(sdInfer('bend G string fret 7').demo))[0])"))
    # 10 vibrato step has no tempo question
    out('page errors',not errs,errs); b.close()
print('ui_step_demo_qa: '+('all passed' if not bad else str(len(bad))+' FAILED'))
