"""Neck memory (js/neck.js), the note listener (js/note-in.js) and answering quizzes on a real guitar (js/quiz-mic.js).
Run: python3 tests/ui_neck.py   (SHOTS=dir saves previews)"""
import os, sys, json, subprocess
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html'); SHOTS=os.environ.get('SHOTS'); OUT=os.path.join(HERE,'out')+'/'
if SHOTS: os.makedirs(SHOTS,exist_ok=True)
res=[]; errs=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1}
def page(b,save=SAVE,w=1280,h=900,**k):
    ctx=b.new_context(viewport={'width':w,'height':h},**k)
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])'); return pg
DAY=864e5
# a fake open microphone, and a way to pluck notes into it: 40 ms readings
FAKE="""()=>{ window.micStart=function(cb){ Mic.on=true; Mic.an=null; Mic.gate=.01; cb(true); }; window.micStop=function(){ Mic.on=false; Mic.an=null; };
  window.T0=performance.now()+1e6; NI.muteUntil=0;
  window.play=function(m,ms){ for(var t=0;t<ms;t+=40){ T0+=40; niFeed({rms:.1*Math.exp(-t/900),note:{midi:m,pc:m%12,cents:3,f:440}},T0); } T0+=40; niFeed({rms:0,note:null},T0); T0+=40; niFeed({rms:0,note:null},T0); }; }"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=page(b); ev=pg.evaluate
    # ---- schedule ----
    check('map card is offered once a stop is cleared','See your neck' in pg.inner_text('#nkCard'))
    ev("nkNote(3,2,true)"); check('a first right answer comes back tomorrow',ev("nkGet(3,2).b===1&&nkGet(3,2).d===nkDueAt(1)"))
    ev("nkNote(3,2,true)"); check('answering again the same day does not move it on',ev("nkGet(3,2).b")==1)
    seq=ev("""()=>{ var out=[]; for(var i=0;i<7;i++){ var e=nkGet(3,2); e.d=Date.now()-1000; nkNote(3,2,true); out.push(Math.round((e.d-nkDueAt(0))/864e5)); } return out; }""")
    check('right answers after a gap: 3, 7, 14, 30, 60 days',seq==[3,7,14,30,60,60,60],seq)
    ev("nkNote(3,2,false)"); check('a miss starts it over',ev("nkGet(3,2).b===0&&nkGet(3,2).d<Date.now()+7e5"))
    ev("nkNote(3,2,true)"); check('and a right answer after a miss is back tomorrow',ev("nkGet(3,2).b===1&&nkGet(3,2).d===nkDueAt(1)"))
    ev("()=>{var e=nkGet(3,2); e.b=2; e.d=0; nkNote(3,2,true,true)}"); check('a slow right answer stays in its box',ev("nkGet(3,2).b")==2)
    ev("save.neck={c:{'0,0':'x','1,1':{b:null},'2,2':{b:99,d:5}}}"); check('a date far in the future is pulled back',ev("()=>{save.neck.c['4,4']={b:2,d:4e12,t:1,a:1,m:0}; return nkGet(4,4).d===nkDueAt(3)}")); check('damaged data is cleaned',ev("nkGet(0,0)===null&&nkGet(1,1)===null&&nkGet(2,2).b===6"))
    # ---- quizzes feed it ----
    ev("save.neck={}; location.hash='practice-hunt'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    if pg.is_visible('#qResult'): pg.locator('#qResult .btn.primary').click()
    ev("()=>{ Q.queue=[QB.findNote(1),QB.noteAt()]; Q.i=0; Q.total=2; Q.queue.forEach((q,i)=>q.key=i?'noteAt':'findNote'); renderQ(); }")
    c=ev("()=>{var q=Q.queue[0]; for(var f=0;f<=12;f++) if(pcOf(q.click.s,f)===q.click.pc){ onCellQ(q.click.s,f); return [q.click.s,f]; }}")
    check('finding a note in a drill teaches the map',ev("([s,f])=>nkGet(s,f).b",c)==1)
    pg.locator('#qActs .btn.primary').click(); ev("pickChoice(Q.queue[1].choices.findIndex(c=>!c.ok))")
    check('naming one wrong marks that place',ev("()=>{var o=Q.queue[1].board[0]; return nkGet(o.s,o.f).b===0&&nkGet(o.s,o.f).m===1}"))
    # ---- review ----
    ev("""()=>{ save.neck={c:{}}; for(var f=0;f<9;f++) save.neck.c['5,'+f]={b:f%5+1,d:Date.now()-1000*(f+1),t:1,a:3,m:0}; for(f=0;f<9;f++) save.neck.c['4,'+f]={b:4,d:nkDueAt(9),t:1,a:3,m:f%2};
      save.adapt={k:{fifthOf:{a:3,m:0,r:[1,1,1],lv:2,t:Date.now()-20*864e5},octave:{a:1,m:0,r:[1],lv:5,t:Date.now()}},stop:{},det:{n:0}}; persist(); location.hash='neck'; }"""); pg.wait_for_selector('#v-neck:not([hidden])')
    check('neck map counts',ev("JSON.stringify(nkCount())")=='{"new":60,"learn":0,"due":9,"known":9,"all":78}',ev("JSON.stringify(nkCount())"))
    check('map says how many are ready (9 notes and a topic)','9 notes and 1 older quiz topic are ready' in pg.inner_text('#nkLead'),pg.inner_text('#nkLead'))
    pg.evaluate("document.querySelector('#boardN .hit[data-s=\"4\"][data-f=\"3\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))")
    check('clicking a place explains it','C, fret 3 on the A string: known. 2 right of 3, back in 9 days.'==pg.inner_text('#nkSay'),pg.inner_text('#nkSay'))
    if SHOTS: pg.screenshot(path=SHOTS+'/desktop-1-neck-map.png')
    pg.locator('#nkActs .btn.primary').click(); pg.wait_for_selector('#v-quiz:not([hidden])')
    check('review asks the due notes, the quiet topic and new ones',ev("Q.mode==='neck'&&Q.queue.length===12&&Q.queue.filter(q=>q.nk&&q.nk.s===5&&q.nk.f<9).length===9&&Q.queue.some(q=>q.key==='fifthOf')"),ev("Q.queue.map(q=>q.key+JSON.stringify(q.nk))"))
    if SHOTS: pg.screenshot(path=SHOTS+'/desktop-2-review.png')
    ANS="()=>{var q=Q.queue[Q.i]; if(q.choices) pickChoice(q.choices.findIndex(c=>c.ok)); else { for(var f=0;f<=12;f++) if(pcOf(q.click.s,f)===q.click.pc&&(q.click.f===undefined||f===q.click.f)) return onCellQ(q.click.s,f); }}"
    for i in range(12): ev(ANS); pg.locator('#qActs .btn.primary').click()
    check('result','12 of 12 remembered' in pg.inner_text('#qResult') and 'Keep going' not in pg.inner_text('#qResult'),pg.inner_text('#qResult'))
    check('reviewed notes moved on',ev("nkCount().due")==0)
    ev("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); check('map card names the next review','next review is tomorrow' in pg.inner_text('#nkCard'),pg.inner_text('#nkCard'))
    if SHOTS: pg.locator('#nkCard').scroll_into_view_if_needed(); pg.screenshot(path=SHOTS+'/desktop-3-map-card.png')
    check('coach gets the summary',ev("/Neck memory/.test(nkCoachText())&&coachSystem().indexOf('Neck memory')>0"))
    check('review with nothing due and the neck full goes to the map of the neck',ev("()=>{ for(var s=0;s<6;s++)for(var f=0;f<13;f++) save.neck.c[s+','+f]={b:4,d:nkDueAt(5),t:1,a:1,m:0}; save.adapt={}; location.hash='neckreview'; return nkSession().length }")==0); pg.wait_for_selector('#v-neck:not([hidden])')
    pg.locator('#nkActs .btn',has_text='Practise anyway').click(); pg.wait_for_selector('#v-quiz:not([hidden])'); check('extra practice works',ev("Q.mode==='neck'&&Q.queue.length===8"))
    for i in range(8): ev(ANS); pg.locator('#qActs .btn.primary').click()
    pg.locator('#qResult .btn',has_text='See your neck').click(); pg.wait_for_selector('#v-neck:not([hidden])',timeout=3000); check('and leads back to the neck, dates unmoved',ev("nkCount().known===78"))
    check('every review question has one right answer',ev("()=>{ for(var s=0;s<6;s++)for(var f=0;f<13;f++)for(var i=0;i<6;i++){ var q=nkAsk(s,f); if(q.choices?q.choices.filter(c=>c.ok).length!==1||NAMES[pcOf(s,f)]!==q.choices.find(c=>c.ok).label:pcOf(s,f)!==q.click.pc) return s+','+f; } return true; }")==True)
    # ---- answering on the guitar ----
    ev(FAKE); ev("location.hash='practice-hunt'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    if pg.is_visible('#qResult'): pg.locator('#qResult .btn.primary').click()
    ev("""()=>{ var q=nkAsk(3,2); while(q.kind!=='click') q=nkAsk(3,2); var q2=QB.fifthOf(2); q2.key='fifthOf'; var q3=QB.noteAt(); q3.key='noteAt'; var q4=QX.melodyNeck(3,true); q4.key='melodyNeck'; var q5=nkAsk(3,5); while(q5.kind!=='click') q5=nkAsk(3,5); Q.queue=[q,q2,q3,q4,q5]; Q.i=0; Q.total=5; Q.marks=[]; Q.first=0; renderQ(); }""")
    pg.locator('#qMic button').click(); check('mic button turns on',pg.inner_text('#qMic button')=='Stop listening')
    ev("NI.muteUntil=0; play(41,600)"); 
    check('a wrong note is a wrong answer',ev("Q.answered&&Q.marks[0]==='no'"),pg.inner_text('#qMic span'))
    ev("Q.marks=[]; Q.queue[0].missed=false; renderQ(); NI.muteUntil=0; play(64,600)")
    check('the right name in the wrong octave is a hint, not a miss',ev("!Q.answered") and 'not the one asked for' in pg.inner_text('#qMic span'),pg.inner_text('#qMic span'))
    ev("play(52,120)"); check('a brushed string does not count',ev("!Q.answered"))
    ev("play(52,600)"); check('the right pitch answers it',ev("Q.answered&&Q.marks[0]==='ok'"))
    pg.locator('#qActs .btn.primary').click(); ev("NI.muteUntil=0"); ev("()=>{var a=NAMES.indexOf(Q.queue[1].choices.find(c=>c.ok).label); play(48+a,600)}")
    check('a theory question can be answered by playing the note',ev("Q.answered&&Q.marks[1]==='ok'"))
    pg.locator('#qActs .btn.primary').click(); check('a question that points at a fret cannot be played',not pg.is_visible('#qMic'))
    ev(ANS); pg.locator('#qActs .btn.primary').click(); ev("NI.muteUntil=0"); ev("()=>{ Q.queue[3].seq.forEach(pc=>play(48+pc,400)); }")
    check('a melody can be played note by note',ev("Q.answered&&Q.marks[3]==='ok'"),ev("JSON.stringify([Q.queue[3].seq,Q.queue[3].k,Q.queue[3].bad])"))
    pg.locator('#qActs .btn.primary').click(); ev("NI.muteUntil=0; NI.mid=55; NI.fired=false; qmNext()"); ev("()=>{ for(var i=0;i<12;i++){ T0+=40; niFeed({rms:.05,note:{midi:55,pc:7,cents:0}},T0); } }")
    check('a string still ringing from the last answer is ignored',ev("!Q.answered"))
    ev("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); check('leaving the quiz closes the mic',ev("!Mic.on&&!NI.timer"))
    ev("location.hash='practice-hunt'"); pg.wait_for_selector('#v-quiz:not([hidden])'); check('the next quiz listens again',ev("Mic.on"))
    ev("qmOff()")
    # ---- phone, light, left-handed ----
    ph=page(b,{**SAVE,'neck':{'c':{'%d,%d'%(s,f):{'b':(s+f)%5,'d':4e12 if (s*f)%4 else 1,'t':1,'a':2,'m':0} for s in range(6) for f in range(8)}}},w=390,h=844)
    ph.evaluate("location.hash='neck'"); ph.wait_for_selector('#v-neck:not([hidden])')
    check('phone: no sideways page scroll',ph.evaluate("document.documentElement.scrollWidth<=390"),ph.evaluate("document.documentElement.scrollWidth"))
    if SHOTS: ph.screenshot(path=SHOTS+'/phone-1-neck-map.png')
    ph.evaluate("location.hash='practice-hunt'"); ph.wait_for_selector('#v-quiz:not([hidden])')
    if SHOTS: 
        if ph.is_visible('#qResult'): ph.locator('#qResult .btn.primary').click()
        ph.screenshot(path=SHOTS+'/phone-2-quiz-mic.png')
    b.close()
    # ---- a real recording through the real microphone path ----
    if not os.path.exists(OUT+'a2.wav'): subprocess.check_call([sys.executable,HERE+'/mkwav.py'])
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+OUT+'a2.wav'])
    pg=page(b,permissions=['microphone']); pg.evaluate("location.hash='practice-hunt'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    if pg.is_visible('#qResult'): pg.locator('#qResult .btn.primary').click()
    pg.evaluate("()=>{ Q.queue=[{key:'findNote',kind:'click',prompt:'Click an A on the A string.',click:{s:4,pc:9},explain:''}]; Q.i=0; Q.total=1; renderQ(); }")
    pg.locator('#qMic button').click()
    try: pg.wait_for_function("Q.answered",timeout=15000)
    except Exception: pass
    check('an open A string, recorded, answers the question',pg.evaluate("Q.answered&&Q.marks[0]==='ok'"),pg.inner_text('#qMic'))
    b.close()
check('no page errors',not errs,errs)
print('%d checks, %d failed'%(len(res),res.count(False))); sys.exit(0 if all(res) else 1)
