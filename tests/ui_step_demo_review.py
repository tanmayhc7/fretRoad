"""Play-along steps, tempo progress and coach-led Daily: regression checks for the PR 48 review findings.
Run: python3 tests/ui_step_demo_review.py"""
import json, os
from playwright.sync_api import sync_playwright
URL='file://'+os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/index.html'
ST=["5 min: [[open:warmup|Daily warm-up]]","10 min: vibrato on the G string, 5th fret","5 min: G to C changes at 60 bpm","5 min: play anything"]
def week(steps=ST): return {'start':'','goal':'','made':1,'days':[{'focus':'x','minutes':25,'steps':steps}]*7,'done':{}}
def SV(w=True,**warm): return {'done':[1],'passed':[1],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'warm':{'days':{},**({'track':'finger','level':'beginner'} if not warm else warm)},'coach':{'facts':[],'log':[],'seen':1,**({'week':week()} if w is True else ({'week':w} if w else {}))}}
bad=[]
def check(n,ok,x=''):
    if not ok: bad.append(n)
    print(('PASS ' if ok else 'FAIL ')+n,x if not ok else '')
YDAY="(()=>{var y=new Date();y.setDate(y.getDate()-1);return ymd(y)})()"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); errs=[]
    def page(sv,ai=True):
        c=b.new_context(viewport={'width':1280,'height':900})
        c.add_init_script("window.__FRETROAD_TEST={};if(!localStorage.getItem('fretroad-v1')){var s=%s,d=new Date();if(s.coach.week)s.coach.week.start=d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);localStorage.setItem('fretroad-v1',JSON.stringify(s));}"%json.dumps(sv))
        c.route('https://x.test/**',lambda r:r.abort()); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL); g.wait_for_timeout(300)
        if ai: g.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://x.test/v1',model:'m',key:'k'}}})")
        return g
    def daily(g): g.evaluate("location.hash='warmup'"); g.wait_for_selector('#v-warm:not([hidden]) .jam-head'); g.wait_for_timeout(80)
    g=page(SV()); daily(g); st=g.locator('#drCard .dr-step')
    # sound button
    st.nth(2).locator('.sd-open').click(); g.locator('.sd-play').click(); g.locator('#snd').click(); g.wait_for_timeout(50); check('sound off stops the play-along',g.evaluate("!soundOn&&!SD.play"))
    g.locator('.sd-play').click(); g.locator('#snd').click(); g.wait_for_timeout(50); check('sound on leaves it playing',g.evaluate("soundOn&&!!SD.play")); g.evaluate("sdStop()")
    # rounds
    g.locator('#sdPanel .sd-go').click(); check('playing along loops on the beat, with no beat added',g.evaluate("Math.abs(SD.play.round/SD.play.spb-8)<1e-6"),g.evaluate("SD.play.round/SD.play.spb"))
    check('captions are not read out while it plays',g.locator('#sdPanel .dr-cap').get_attribute('aria-live')=='off')
    g.evaluate("location.hash='map'"); g.wait_for_timeout(80); check('leaving stops it',g.evaluate("!SD.play")); daily(g); g.wait_for_timeout(150); check('coming back with the timer running plays along again',g.evaluate("DR.idx===2&&!!SD.play&&SD.play.practice")); g.evaluate("drTimerStop(); drRefresh()")
    check('captions are read again after it stops',g.locator('#sdPanel .dr-cap').get_attribute('aria-live')=='polite')
    # calendar
    box=g.evaluate_handle("document.querySelector('#warmRoot').children[1]")
    st.nth(3).locator('.dr-tick').focus(); g.keyboard.press('Enter'); g.wait_for_timeout(60); check('ticking a step leaves the ask box and the focus alone',box.evaluate('e=>e.isConnected') and g.evaluate("document.activeElement===document.querySelectorAll('#drCard .dr-step')[3].querySelector('.dr-tick')")); g.keyboard.press('Enter')
    st.nth(0).locator('.dr-tick').click(); g.wait_for_timeout(60); check('ticking the warm-up shows on the calendar and the streak at once',g.locator('.cal .day.today.ok').count()==1 and '1 day in a row' in g.locator('#v-warm .jam-head').inner_text()); st.nth(0).locator('.dr-tick').click()
    # warm-up logged earlier, step unticked: the list still works
    g.evaluate("warmData().days[dayKey()]='b-backforth'; warmRender()"); st.nth(0).locator('.sd-open').click() if g.locator('#sdPanel .wlist').count()==0 else None
    g.locator('#sdPanel .wlist summary').click(); g.locator('#sdPanel .wpick',has_text='One finger per fret').click(); check('picking works after the warm-up was logged',g.evaluate("sdWarmEx().id")=='b-onestring' and 'One finger per fret' in st.nth(0).inner_text())
    # switching resets part and tempo
    g.evaluate("warmData().days={}; warmData().track='strum'; warmPickId(warmPool('beginner','strum').filter(x=>x.pick)[0].id); warmRender()"); g.locator('#sdPanel .sd-part').nth(1).click(); g.locator('#sdPanel .sd-n').nth(1).click()
    g.evaluate("SD.only===1||0"); g.locator('#sdPanel .wlist').evaluate("e=>e.open=true"); g.locator('#sdPanel .wpick',has_text='One finger per fret').click(); g.wait_for_timeout(50)
    check('a new warm-up starts whole and at its own tempo',g.evaluate("SD.only===-1&&sdBpm(sdNow())===50")); st.nth(0).locator('.dr-tick').click(); check('and its tempo question too','50 bpm' in st.nth(0).locator('.tp-box').inner_text())
    # tempo
    g.evaluate("save.tempo={'s:g to c changes':{n:'G to C',log:[{d:%s,b:80,f:'ok',t:Date.now()-864e5}]}}; coachMem().week.made=Date.now(); warmRender()"%YDAY)
    check("the coach's tempo wins when the plan is newer",g.evaluate("sdFor(drToday().day,2,drSteps(drToday().day)[2]).D.bpm")==60 and 'Try 84' not in st.nth(2).inner_text() and '80 bpm' in st.nth(2).inner_text(),st.nth(2).inner_text())
    g.evaluate("coachMem().week.made=Date.now()-3*864e5; warmRender()"); check('an older plan follows the player',g.evaluate("sdFor(drToday().day,2,drSteps(drToday().day)[2]).D.bpm")==84)
    K="t=>tpStep({text:t}).key"
    check('box 1 and box 4 are different exercises, a new tempo is not',g.evaluate(K,'A minor pentatonic box 1 at 60 bpm')!=g.evaluate(K,'A minor pentatonic box 4 at 60 bpm') and g.evaluate(K,'A minor pentatonic box 1 at 60 bpm')==g.evaluate(K,'A minor pentatonic box 1 at 72 bpm') and g.evaluate(K,'x'*90+' one at 60 bpm')!=g.evaluate(K,'x'*90+' two at 60 bpm'))
    # words
    I=lambda t: g.evaluate("t=>{var i=sdInfer(t);return i?i.demo:''}",t)
    a,c=I('Pull-offs on the high e string from fret 3 to open'),I('Hammer on from the open D string to fret 2'); check('open strings in hammer-ons and pull-offs','e3 e0p' in a and 'D0 D2h' in c,(a,c))
    check('open strings alone','G0 G2h' in I('Hammer-ons from the open G string'),I('Hammer-ons from the open G string'))
    d=I('Palm-muted power chords E5 to A5 at 80 bpm'); check('palm muting is not a chuck',')x' not in d and '(E5)' in d,d); check('a muted low string is not a chuck',')x' not in I('Strum D with the low E muted')); check('muted strums still are',')x' in I('Muted strums on Em') and ')x' in I('Funky chucks on Em'))
    # demos kept through an update
    g.evaluate("(()=>{var w=coachMem().week;w.days=JSON.parse(JSON.stringify(w.days));w.days[0].demos=[null,null,null,{d:'60 bpm; G5',how:'Do this.',check:''}];cxWeekApply({days:w.days.map(d=>({focus:d.focus,minutes:d.minutes,steps:d.steps.slice()}))})})()"); check('a demo the player asked for survives an update of the plan',g.evaluate("(coachMem().week.days[0].demos||[])[3]&&coachMem().week.days[0].demos[3].how")=='Do this.')
    check('coach requests get time to write a week of demos',g.evaluate("aiTimeout({task:'coach'})>=240000"))
    # connected but never answered
    h=page(SV(False)); daily(h); check('a model that never answered does not take the exercise away',h.locator('.wcard').count()==1 and h.locator('.dr-none').count()==0)
    n0=h.locator('.wcard h2').inner_text(); h.locator('.btn',has_text='Try a different one').click(); n1=h.locator('.wcard h2').inner_text(); h.evaluate("location.hash='map'"); h.wait_for_timeout(80); daily(h); h.locator('.btn',has_text='Try a different one').click(); n2=h.locator('.wcard h2').inner_text(); check('try a different one always gives a different one',len({n0,n1,n2})==3,(n0,n1,n2))
    h.evaluate("aiAnswered(); showWarm()"); check('once it has answered, Daily is the coach\'s',h.locator('.dr-none').count()==1)
    h.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://y.test/v1',model:'m',key:'k'}}}); showWarm()"); check('a different, untried model starts over',h.locator('.wcard').count()==1)
    # track
    k=page(SV(week(["5 min: [[open:warmup|Daily warm-up]]","5 min: strum G to C changes at 60 bpm, ring finger on fret 3"]),nothing=1)); daily(k); check('a strumming plan that names a finger is still a strumming plan',k.evaluate("save.warm.track")=='strum')
    # plan, no model: one thing sounds at a time, real tempo asked
    m=page(SV(),ai=False); daily(m); s2=m.locator('#drCard .dr-step'); m.locator('.wcard .btn',has_text='Start the timer').click(); m.wait_for_timeout(100); s2.nth(2).locator('.btn',has_text='Start 5 min').click(); m.wait_for_timeout(100)
    check('a step stops the warm-up card',m.evaluate("!W.timer&&!FA.playing&&!!SD.play")); m.locator('.wcard > .row .btn.primary').click(); m.wait_for_timeout(100); check('and the card stops the step',m.evaluate("!!W.timer&&!SD.play&&DR.paused"))
    m.evaluate("metroSet('bpm',96)"); m.locator('.wcard .btn',has_text='Mark as practised').click(); check('the warm-up tempo question has the tempo played','96 bpm' in s2.nth(0).locator('.tp-box').inner_text())
    sent=m.evaluate("(()=>{var o=[],c=castConnected,s=castSend;castConnected=()=>true;castSend=x=>o.push(x);save.tempo={};save.tempo['w:'+W.ex.id]={n:'x',log:[{d:%s,b:90,f:'ok'}]};castDaily();castConnected=c;castSend=s;return [o[0].bpm,W.ex.bpm]})()"%YDAY); check('the TV gets the tempo on screen',sent[0]==(94 if sent[1] else 0),sent)
    check('no page errors',not errs,errs); b.close()
print('ui_step_demo_review: '+('all passed' if not bad else str(len(bad))+' FAILED'))
