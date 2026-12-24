"""Demos for the routine's steps (js/coach/step-demo.js), tempo progress (tempo-log.js) and Daily with a model connected: the
notation, what is read from a step's own words, the real pitch of bends and vibrato (rendered offline and measured), the card's
explainers and buttons, the coach's own demos, and Daily with and without a model. Mocked model. Run: python3 tests/ui_step_demo.py"""
import os, json
import numpy as np
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''))
STEPS=["5 min: [[open:warmup|Daily warm-up]]","10 min: Quarter tone bends on G string, 5th fret of C, then add gentle vibrato","5 min: G to C changes at 60 bpm","5 min: play anything you like"]
WEEK={'start':'','goal':'Solo with feeling','days':[{'focus':'Bends','minutes':25,'steps':STEPS}]*7,'done':{}}
def save(week=True):
    return {'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'warm':{'days':{},'track':'finger','level':'intermediate'},'coach':{'facts':[],'log':[],'seen':1,**({'week':WEEK} if week else {})}}
def pitch(x,sr,a,b,lo=150,hi=700):
    """cents-accurate pitch of x between a and b seconds: autocorrelation with a parabolic peak"""
    s=x[int(a*sr):int(b*sr)]; s=(s-s.mean())*np.hanning(len(s)); n=len(s); F=np.fft.rfft(s,4*n); r=np.fft.irfft(np.abs(F)**2)[:n]; w=np.hanning(n); W=np.fft.irfft(np.abs(np.fft.rfft(w,4*n))**2)[:n]; r=r[:n//2]/W[:n//2]
    i0,i1=int(sr/hi),int(sr/lo); k=i0+int(np.argmax(r[i0:i1])); p=k+.5*(r[k-1]-r[k+1])/(r[k-1]-2*r[k]+r[k+1]); return 69+12*np.log2(sr/p/440)
RENDER="""async (dsl)=>{ var D=sdParse(dsl),spb=60/D.bpm,T=sdLay(D,spb,-1),keepA=ac,keepM=master,keepB=SD.bufs; var o=new OfflineAudioContext(1,Math.ceil((T.secs+.5)*48000),48000); ac=o; master=o.destination; SD.bufs={};
  T.ev.forEach((v,i)=>sdSound(T,i,.05,D.ring)); var r=await o.startRendering(); ac=keepA; master=keepM; SD.bufs=keepB; SD.nodes=[]; return {x:Array.from(r.getChannelData(0)),at:T.ev.map(v=>[v.x+.05,v.d])}; }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); errs=[]
    def page(sv,ai=True,reply=None,size=(1280,900)):
        ctx=b.new_context(viewport={'width':size[0],'height':size[1]}); seen=[]
        ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')){ var s=%s,d=new Date(),k=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); if(s.coach.week) s.coach.week.start=k; localStorage.setItem('fretroad-v1',JSON.stringify(s)); }}catch(e){}"%json.dumps(sv))
        def handle(route):
            body=json.loads(route.request.post_data); seen.append(body)
            route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':reply or 'ok'}}]}))
        ctx.route('https://models.example.test/**',handle); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
        if ai: pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}}); aiAnswered()")
        return pg,seen
    def daily(pg): pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden]) .jam-head')
    pg,seen=page(save(),reply='```demo\n'+json.dumps({"how":"Improvise on the high strings.","demo":"80 bpm; Lick: B5 B8 e5~*2","check":"It should sing."})+'\n```')
    # notation
    P=lambda d: pg.evaluate("d=>sdParse(d)",d)
    d=P("60 bpm; Plain note: G5*2 | Quarter-tone bend: G5b1/4*3 | Both: A3+B1 - (Am)u*.5 (Am)x G5 G7h G5p~~")
    check('notation: tempo, names, lengths, bends, chords, legato',d and d['bpm']==60 and [x['name'] for x in d['phrases']]==['Plain note','Quarter-tone bend','Both'] and d['phrases'][1]['ev'][0]['bend']==.5 and d['phrases'][1]['ev'][0]['len']==3 and d['phrases'][2]['ev'][2]['up'] and d['phrases'][2]['ev'][5]['t']=='h' and d['phrases'][2]['ev'][6]['vib']==2)
    check('notation: anything odd is refused, not guessed',all(P(x) is None for x in ['','H5','G','G25','G5b9','(Zz)','(Aim)','G5 banana','60 bpm;','G0b1','G5*0','G5*99','<img src=x>']))
    # words
    I=lambda t: pg.evaluate("t=>{var i=sdInfer(t);return i&&i.demo}",t)
    q=I(STEPS[1]); check("T's bend step: G string, 5th fret, plain, too far, bend, bend with vibrato",q and 'G5*2' in q and 'G6*2' in q and 'G5b1/4*3' in q and 'G5b1/4~*4' in q and 'G5b1*' not in q,q)
    check('steps with nothing to play get no demo',[I(x) for x in ['play anything you like','Listen to a song by Eric Clapton','ear training: sing the root','quarter notes with a click at 80 bpm','Say the notes on the low E and A strings','Tune up','Take a break and stretch']]==[None]*7)
    check('chords: only real chord names',pg.evaluate("['G to C changes','A good strum on E minor','Record a take of G C D G','Switch from A to D','Bm barre','A steady strum'].map(t=>sdChords(t).join(' '))")==['G C','Em','G C D','A D','Bm',''],pg.evaluate("['G to C changes','A good strum on E minor','Record a take of G C D G','Switch from A to D','Bm barre','A steady strum'].map(t=>sdChords(t).join(' '))"))
    check('scale notes are all in the scale, every key and box',pg.evaluate("(()=>{for(var k in {'minor pentatonic':1,'major pentatonic':1,'blues':1,'major':1,'natural minor':1,'dorian':1}) for(var r=0;r<12;r++) for(var b=1;b<6;b++){ var s=sdScale(r,k,b); if(!s||s.length<8) return [k,r,b]; var up=0,set=scpcs(r,k); for(var n of s){ var m=OPEN[n.s]+n.f; if(set.indexOf(m%12)<0||n.f<0||n.f>17||m<=up) return [k,r,b,n]; up=m; } } return true})()")==True)
    # every daily exercise can be played
    check('every warm-up on every level and track has a demo',pg.evaluate("Object.keys(FINGER_EX).every(l=>['strum','finger'].every(t=>warmPool(l,t).every(x=>{var D=sdWarmDemo(x);return D&&D.phrases.length&&sdChecks(D).length})))"))
    # the sound itself
    pg.evaluate("initAudio()")
    r=pg.evaluate(RENDER,"60 bpm; G5*2 G5b1/4*3 G5b1*3 G5~*4 G5 G7/*2 e12*2 E0*2"); x=np.array(r['x']); at=r['at']; sr=48000
    m=lambda i,a,z,**k: pitch(x,sr,at[i][0]+a,at[i][0]+z,**k)
    pl,qt,wh=m(0,.3,1.5),m(1,1.2,2.6),m(2,1.2,2.6)
    check('the plain note is a true C',abs(pl-60)<.06,pl); check('the quarter-tone bend lands half way to the next fret',abs(qt-60.5)<.07,qt); check('the whole-step bend lands on D',abs(wh-62)<.07,wh)
    check('the bend starts from the fretted note',abs(m(1,.02,.17)-60)<.12,m(1,.02,.17))
    tr=[pitch(x,sr,at[3][0]+t,at[3][0]+t+.05) for t in np.arange(1.4,3.2,.02)]; check('gentle vibrato moves about a third of a semitone, never flat',.18<max(tr)-min(tr)<.4 and min(tr)>59.9,(min(tr),max(tr)))
    check('the slide arrives two frets up',abs(pitch(x,sr,at[5][0]+.5,at[5][0]+1.4)-62)<.07)
    check('high and low strings are in tune',abs(m(6,.3,1.2)-76)<.07 and abs(m(7,.3,1.8,lo=60,hi=200)-40)<.07,(m(6,.3,1.2),m(7,.3,1.8,lo=60,hi=200)))
    # the card, with a model connected
    daily(pg); card=pg.locator('#drCard'); st=card.locator('.dr-step')
    check('coach mode: only the coach\'s steps, no app-picked exercise card or level rows',pg.locator('#warmRoot .wcard').count()==0 and pg.locator('#warmRoot > .lvlrow').count()==0 and st.count()==4 and pg.locator('#warmRoot .cal').count()==1)
    wt=st.nth(0).inner_text(); ex=pg.evaluate("sdWarmEx()"); check('the warm-up step names today\'s exercise and says what to do',ex['name'] in wt and ex['text'][:40] in wt,wt)
    check('steps explain how to play and what to listen for',all(('Sounds right when' if i else 'How to tell yours is right') in st.nth(i).inner_text() for i in (0,1,2)) and 'G string, fret 5 (C)' in st.nth(1).inner_text() and 'C and C♯' in st.nth(1).inner_text() and '320003' in st.nth(2).inner_text())
    # the play-along
    check('the first step still to do is open, with the full neck and its timer',st.nth(0).locator('#sdPanel #boardSD svg').count()==1 and '5:00' in st.nth(0).locator('.sd-clock').inner_text() and st.nth(0).locator('.orb.ghost').count()>1)
    check('the whole warm-up is there, not a piece of it',pg.evaluate("sdFor(drToday().day,0,drSteps(drToday().day)[0]).D.phrases.length===(sdWarmEx().anim?faParse(sdWarmEx().anim).length:new Set(sdWarmEx().pick.chords).size)"))
    st.nth(1).locator('.sd-open').click(); check('one play-along at a time',pg.locator('#sdPanel').count()==1 and st.nth(1).locator('#sdPanel .sd-part').count()==4)
    pg.locator('.sd-next').click(); pg.locator('.sd-next').click(); check('note by note',pg.evaluate("SD.at===1&&document.querySelector('#boardSD .orb.root text').textContent==='6'"))
    pg.locator('.sd-prev').click(); check('and back',pg.evaluate("SD.at")==0)
    pg.locator('#sdPanel .sd-part').nth(2).click(); pg.wait_for_function("SD.play&&SD.play.T.ev.length===1&&/quarter tone/.test(document.querySelector('.sd-sub').textContent)",timeout=4000)
    pg.wait_for_function("(document.querySelector('.sd-bent').getAttribute('d')||'').split('L').length===3",timeout=4000); check('one part on its own; the string bends on the neck',True)
    pg.wait_for_function("!SD.play",timeout=6000); check('it stops by itself and the string goes back',pg.locator('.sd-play').inner_text()=='Hear it once' and pg.evaluate("SD.nodes.length===0&&!document.querySelector('.sd-bent').getAttribute('d')&&![].some.call(document.querySelectorAll('#boardSD .str'),e=>e.style.opacity)"))
    pg.locator('#sdPanel .sd-n').nth(1).click(); check('tempo',pg.evaluate("SD.bpm")==62)
    pg.locator('#sdPanel .sd-go').click(); check('start the timer: counts in, plays along with the click',pg.evaluate("DR.idx===1&&SD.play&&SD.play.practice&&SD.play.click&&SD.play.lead===4&&Math.abs(SD.play.spb-60/62)<1e-6"))
    pg.wait_for_function("/Get ready/.test(document.querySelector('#sdPanel .dr-now').textContent)",timeout=3000); pg.wait_for_function("document.querySelector('#boardSD .orb.root')",timeout=8000)
    pg.wait_for_function("/^9:5/.test(document.querySelector('#sdPanel .sd-clock').textContent)",timeout=3000); check('the big clock runs',True)
    pg.evaluate("drRefresh()"); check('a redraw of the card keeps it playing',pg.evaluate("!!SD.play") and pg.locator('#sdPanel').count()==1)
    pg.locator('#sdPanel .sd-go').click(); check('pause stops both',pg.evaluate("DR.paused&&!SD.play")); pg.locator('#sdPanel .sd-go').click(); check('resume starts both',pg.evaluate("!DR.paused&&!!SD.play"))
    pg.evaluate("location.hash='map'"); pg.wait_for_function("!SD.play&&!SD.nodes.length"); check('leaving Daily stops the sound, the timer goes on',pg.evaluate("DR.idx===1&&!DR.paused")); daily(pg)
    pg.evaluate("drTimerStop(); drRefresh()")
    # ask the coach
    st.nth(3).locator('.dr-ctl .sd-ask').click(); pg.wait_for_selector('#drCard .dr-step:nth-child(4) #sdPanel',timeout=6000)
    check('asked: the coach\'s how, demo and check are saved and shown',pg.evaluate("save.coach.week.days[0].demos[3].d")=='80 bpm; Lick: B5 B8 e5~*2' and 'Improvise on the high strings.' in st.nth(3).inner_text() and 'It should sing.' in st.nth(3).inner_text())
    check('the request names the step','play anything you like' in seen[-1]['messages'][-1]['content'])
    # swap the warm-up
    st.nth(0).locator('.sd-open').click(); pg.locator('#sdPanel .wlist summary').click(); n=pg.locator('#sdPanel .wpick').count(); other=pg.locator('#sdPanel .wpick:not(.on)').first; nm=other.inner_text(); other.click()
    check('13 warm-ups to pick from; picking one makes it today\'s',n==13 and nm in st.nth(0).inner_text() and pg.evaluate("sdWarmEx().name")==nm,(n,nm))
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); daily(pg); check('the pick stays after leaving Daily',nm in st.nth(0).inner_text())
    # tempo
    st.nth(2).locator('.dr-tick').click(); tb=st.nth(2).locator('.tp-box'); check('a finished step with a tempo asks how it felt','60 bpm' in tb.inner_text())
    tb.locator('.tp-n').nth(1).click(); tb.locator('.btn',has_text='Comfortable').click()
    k=pg.evaluate("Object.keys(save.tempo)[0]"); check('saved with the tempo played',pg.evaluate("k=>save.tempo[k].log.map(x=>[x.b,x.f])",k)==[[62,'ok']] and k=='s:g to c changes',k)
    check('ticking the warm-up logs the day, unticking takes it back',(st.nth(0).locator('.dr-tick').click(),pg.evaluate("save.warm.days[dayKey()]===warmData().pick.id"))[1] and (st.nth(0).locator('.dr-tick').click(),not pg.evaluate("save.warm.days.hasOwnProperty(dayKey())"))[1])
    pg.evaluate("()=>{var l=save.tempo['s:g to c changes'].log; var y=new Date(); y.setDate(y.getDate()-1); l[0].d=ymd(y); l[0].b=70; drTick(2,false); persist(); drRefresh();}")
    check('next day: starts a little above the comfortable tempo','comfortable at 70 bpm. Try 74' in st.nth(2).inner_text() and pg.evaluate("sdFor(drToday().day,2,drSteps(drToday().day)[2]).D.bpm")==74,st.nth(2).inner_text())
    check('a new tempo in the wording is still the same exercise',pg.evaluate("tpStep({text:'G to C changes at 72 bpm'}).key")=='s:g to c changes')
    st.nth(2).locator('.dr-tick').click(); st.nth(2).locator('.tp-box .btn',has_text='Comfortable').click(); check('progress is shown','Up 4 bpm' in st.nth(2).inner_text())
    pg.evaluate("cxAsk('t','x','y')"); pg.wait_for_timeout(300); s=seen[-1]['messages'][0]['content']
    check('the coach sees the tempos, and is told to use them and to write demos','70 bpm comfortable' in s and '74 bpm comfortable' in s and 'Tempos follow the player' in s and 'STEP DEMOS' in s)
    # the coach's own plan
    w=pg.evaluate("t=>cxWeekParse(t)",'```week\n'+json.dumps({"new":True,"days":[{"focus":"x","steps":["5 min: [[open:warmup|Daily warm-up]]","5 min: vibrato [[demo: 60 bpm; Plain: G5*2 | Vibrato: G5~*4]]","5 min: broken [[demo: H9 oops]]",{"text":"bends","minutes":5,"demo":"G5b1/2"},""]}]*7})+'\n```')
    dd=w['days'][0]; check('plan steps: words and demos kept apart, a broken demo dropped',dd['steps']==["5 min: [[open:warmup|Daily warm-up]]","5 min: vibrato","5 min: broken","5 min: bends"] and [bool(x) for x in dd['demos']]==[False,True,False,True],dd)
    # phone
    pg.set_viewport_size({'width':390,'height':844}); st.nth(1).locator('.sd-open').click(); pg.wait_for_timeout(300)
    check('fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    # connected, no plan
    p2,_=page(save(False)); daily(p2); check('connected without a plan: ask the coach, no app exercise',p2.locator('.dr-none .btn',has_text='Make my practice plan').count()==1 and p2.locator('.wcard').count()==0)
    # no model
    p3,_=page(save(False),ai=False); daily(p3); check('no model: the app\'s own exercise, with the list to pick from',p3.locator('.wcard').count()==1 and p3.locator('.wcard .wpick').count()==13 and p3.locator('.lvlrow').count()==2)
    p3.locator('.wcard .btn',has_text='Mark as practised').click(); check('no model: the tempo question follows',p3.evaluate("!W.ex.bpm")or p3.locator('.wcard .tp-box').count()==1)
    p3.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}}); aiAnswered(); aiDailyRefresh()"); check('connecting a model hands Daily to the coach at once',p3.locator('.dr-none').count()==1 and p3.locator('.wcard').count()==0)
    check('no page errors',not errs,errs)
    b.close()
print('ui_step_demo: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
