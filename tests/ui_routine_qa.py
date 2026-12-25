"""Daily routine: regression checks for the PR 43 QA findings (a new player lands on the routine, the paused bar shows on other screens, the calendar refreshes, the timer stops without a plan, short plans are labelled right). Run: python3 tests/ui_routine_qa.py"""
import json,sys,os
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); URL='file://'+os.environ.get('FR_PAGE',os.path.dirname(HERE)+'/index.html')
DAY={"focus":"Fingerpicking","minutes":20,"steps":["5 min: [[open:warmup|Daily warm-up]]","10 min: Travis picking","5 min: solo"]}
def mk(save_extra):
    s={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[],'log':[],'seen':1}}
    s.update(save_extra); return s
res=[]
def check(n,ok,x=''):
    res.append(ok); print(('PASS ' if ok else 'FAIL ')+n+(' '+str(x) if x and not ok else ''))
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(save):
        ctx=b.new_context(viewport={'width':1280,'height':900})
        ctx.add_init_script("window.__FRETROAD_TEST={};localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(save)))
        pg=ctx.new_page(); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])'); return pg
    setweek="(function(d){var M=coachMem(); M.week={start:ymd(new Date()),goal:'g',days:d,made:1,done:{}}; persist();})"
    # B1: a player who never opened Daily before gets the track picker instead of the routine
    pg=page(mk({}))
    pg.evaluate(setweek+"(%s)"%json.dumps([DAY]*7))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden])'); pg.wait_for_timeout(300)
    check('B1 new player: Open my daily routine shows the routine',pg.locator('#drCard').count()==1,pg.locator('#warmRoot').inner_text()[:120])
    pg.context.close()
    base=mk({'warm':{'days':{},'track':'finger','level':'intermediate'}})
    # B2: paused timer, then leave Daily: the bottom bar stays hidden
    pg=page(base); pg.evaluate(setweek+"(%s)"%json.dumps([DAY]*7))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#drCard')
    pg.locator('#drCard .dr-step').nth(1).locator('.btn',has_text='Start').click()
    pg.locator('#drCard .dr-step').nth(1).locator('.btn',has_text='Pause').click()
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.wait_for_timeout(1500)
    check('B2 paused part: bar visible on another screen',pg.locator('#drPill').is_visible())
    # B3: last part finished by the timer: calendar / warm card not refreshed
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#drCard')
    pg.evaluate("drTick(0,true);drTick(1,true);warmRender()")
    pg.locator('#drCard .dr-step').nth(2).locator('.btn',has_text='Start').click()
    pg.evaluate("DR.left=1"); pg.wait_for_function("DR.idx<0",timeout=4000); pg.wait_for_timeout(200)
    logged=pg.evaluate("save.warm.days.hasOwnProperty(ymd(new Date()))")
    check('B3 timer finishes last part: calendar shows today practised',logged and pg.locator('#warmRoot .cal .day.today.ok').count()==1 and pg.locator('#warmRoot .wcard .btn',has_text='Practised today').count()==1)
    pg.context.close()
    # B4: forgetting the plan while a part runs leaves a hidden timer that later toasts
    pg=page(base); pg.evaluate(setweek+"(%s)"%json.dumps([DAY]*7))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#drCard')
    pg.locator('#drCard .dr-step').nth(1).locator('.btn',has_text='Start').click()
    pg.evaluate("delete coachMem().week; persist(); drPill();")
    pg.wait_for_timeout(1200)
    check('B4 plan gone: the timer stops',pg.evaluate("DR.timer===0&&DR.idx<0"),pg.evaluate("[DR.timer,DR.idx]"))
    pg.context.close()
    # B5: a 3-day plan labels day 4 as "Day 2 of 7" (wrong day count)
    pg=page(base)
    pg.evaluate("(function(d){var M=coachMem(),t=new Date(); t.setDate(t.getDate()-3); M.week={start:ymd(t),goal:'g',days:d,made:1,done:{}}; persist();})(%s)"%json.dumps([{"focus":"A","minutes":5,"steps":["5 min: a"]},{"focus":"B","minutes":5,"steps":["5 min: b"]},{"focus":"C","minutes":5,"steps":["5 min: c"]}]))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#drCard')
    t=pg.locator('#drCard .dr-sub').inner_text()
    check('B5 3-day plan, 4th day: label is consistent with the plan length',' of 7' not in t or 'repeating' in t,t)
    pg.context.close()
    b.close()
print('ui_routine_qa: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
