"""Daily routine from the coach plan: the coach asks before setting a plan up, an agreed ```week block turns the Daily screen
into today's routine (parts with minutes, a part-by-part timer that keeps running on other screens, ticks per day), the warm-up
ticks its part, finishing every part logs the day, the routine repeats after day 7, and it can be set aside and brought back.
Mocked model. Run: python3 tests/ui_routine.py"""
import os, json, time
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'warm':{'days':{},'track':'finger','level':'intermediate'},
      'coach':{'facts':[{'t':'practice time: 20 minutes a day','d':0}],'log':[],'seen':1}}
PROPOSE="""Here is a plan that fits 20 minutes a day:

- 5 min: Daily warm-up
- 10 min: fingerpicking, Travis pattern
- 5 min: soloing over a jam track

Want this as your daily routine?
[[choices: Yes, set it up | Change something]]"""
DAY={"focus":"Fingerpicking and soloing","minutes":20,"steps":["5 min: [[open:warmup|Daily warm-up]]","10 min: Travis picking on C and G at 60 bpm, [[open:songs|Songs]]","5 min: **solo** in A minor pentatonic over a jam track"]}
AGREED="Done, it is your daily routine now.\n\n```week\n"+json.dumps({"new":True,"goal":"Fingerpick a whole song at 80 bpm","days":[DAY]*6+[{"focus":"Light day","minutes":10,"steps":["10 min: play anything you like"]}]})+"\n```"
def reply(body):
    u=body['messages'][-1]['content']
    if u.startswith('Yes, set it up'): return AGREED
    if 'practice plan' in u.lower(): return PROPOSE
    return 'ok'
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    seen=[]
    def handle(route):
        body=json.loads(route.request.post_data); seen.append(body)
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':reply(body)}}]}))
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden]) .jam-head')
    check('no routine card before a plan',pg.locator('#drCard').count()==0)
    pg.evaluate("location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])')
    idle="!CO.busy&&!document.querySelector('#coMsgs .wait')"
    pg.evaluate("coachSend('Make me a practice plan')"); pg.wait_for_function(idle,timeout=10000)
    check('prompt tells the coach to ask before setting the routine up','Yes, set it up' in seen[-1]['messages'][0]['content'] and 'daily routine' in seen[-1]['messages'][0]['content'])
    check('a proposed plan is not saved yet',pg.evaluate("!coachMem().week"))
    pg.locator('#coMsgs .co-msg.coach').last.locator('.co-choice',has_text='Yes, set it up').click(); pg.wait_for_function(idle,timeout=10000)
    check('agreeing saves the plan',pg.evaluate("!!coachMem().week&&coachMem().week.days.length===7"))
    last=pg.locator('#coMsgs .co-msg.coach').last
    check('reply says it is the daily routine, with a button',('daily routine' in last.inner_text()) and last.locator('.btn',has_text='Open my daily routine').count()==1)
    last.locator('.btn',has_text='Open my daily routine').click(); pg.wait_for_selector('#v-warm:not([hidden]) #drCard')
    card=pg.locator('#drCard')
    check('routine card shows today\'s focus, minutes and day',"Fingerpicking and soloing" in card.inner_text() and '20 minutes' in card.inner_text() and 'Day 1 of 7' in card.inner_text(),card.inner_text()[:200])
    check('three parts with minutes, no raw link or bold syntax',card.locator('.dr-step').count()==3 and card.locator('.dr-min').all_inner_texts()==['5 min','10 min','5 min'] and '[[' not in card.inner_text() and '**' not in card.inner_text())
    check('links become buttons (the warm-up is spelled out in its step instead)',card.locator('.dr-text .co-link').count()==1)
    check('only the coach\'s routine, no exercise of the app\'s own beside it',pg.locator('#warmRoot .wcard').count()==0)
    # warm-up logged ticks its part
    pg.locator('#sdPanel .btn',has_text='Mark as practised').click()
    check('warm-up ticks the routine\'s warm-up part',pg.evaluate("coachMem().week.ticks[ymd(new Date())].indexOf(0)>=0") and pg.locator('#drCard .dr-step').nth(0).get_attribute('class').find('done')>=0)
    # timer: start part 2, leave to Songs, the pill keeps counting
    pg.locator('#drCard .dr-step').nth(1).locator('.btn',has_text='Start 10 min').click()
    check('timer runs on the part',pg.locator('#drCard .dr-step.run .dr-clock').count()==1)
    pg.locator('#drCard .dr-step').nth(1).locator('.co-link').click(); pg.wait_for_selector('#v-songs:not([hidden])')
    pg.wait_for_timeout(1300)
    check('pill keeps the timer going on another screen',pg.is_visible('#drPill') and pg.evaluate("DR.idx===1&&DR.left<600"))
    pg.evaluate("DR.left=1"); pg.wait_for_function("DR.idx<0",timeout=4000)
    check('when time is up the part ticks off and the pill goes',pg.evaluate("coachMem().week.ticks[ymd(new Date())].indexOf(1)>=0") and pg.locator('#drPill').count()==0)
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden]) #drCard')
    pg.locator('#drCard .dr-step').nth(2).locator('.dr-tick').click(); pg.wait_for_timeout(200)
    check('all parts done: the day counts in the plan and the calendar',pg.evaluate("cxDayDone(coachMem().week,ymd(new Date()))&&save.warm.days.hasOwnProperty(ymd(new Date()))") and 'All done' in pg.locator('#drCard').inner_text())
    pg.screenshot(path=os.path.join(HERE,'out','routine-done.png')) if os.path.isdir(os.path.join(HERE,'out')) else None
    # repeats after day 7
    pg.evaluate("coachMem().week.start=(function(){var d=new Date(); d.setDate(d.getDate()-9); return ymd(d);})(); persist(); warmRender();")
    check('after day 7 the routine repeats the week','repeating' in pg.locator('#drCard').inner_text() and 'Day 3' in pg.locator('#drCard').inner_text() and pg.locator('#drCard .btn',has_text='Plan my next week').count()==1)
    # set aside and bring back (without a model; with one, Daily is the coach's)
    check('with a model there is no plain Daily to go back to',pg.locator('#drCard .btn',has_text='Set the routine aside').count()==0)
    pg.evaluate("localStorage.removeItem(AI.cfgKey); aiDailyRefresh()")
    pg.locator('#drCard .btn',has_text='Set the routine aside').click()
    check('set aside: plain Daily screen with a way back',pg.locator('#drCard').count()==0 and pg.locator('.dr-back .btn').count()==1)
    pg.locator('.dr-back .btn').click()
    check('brought back',pg.locator('#drCard').count()==1)
    # phone
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(200)
    check('fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check('no page errors',not errs,errs)
    b.close()
print('ui_routine: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
