"""Coach easy wins: regression checks for the code-review and QA findings (chord tones by interval, check-ins kept across plan
updates, quiz row redrawn, 'shape'/'am' parsing, bare chord names, one-day plans, Forget everything clears quiz data, quiz button
after a failed request, answer kept when the Ask box reopens). Mocked model. Run: python3 tests/ui_coach_here_qa.py"""
import os, json
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'warm':{'days':{},'track':'finger','level':'intermediate'},'coach':{'facts':[{'t':'a: b','d':0}],'log':[],'seen':1}}
DAY={"focus":"G to C changes","minutes":10,"steps":["5 min: [[open:warmup|Daily warm-up]]","5 min: changes"]}
mode={'fail':False}
def handle(route):
    body=json.loads(route.request.post_data)
    if mode['fail']: route.fulfill(status=500,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body='{}'); return
    txt='Answer.' 
    if '```day' in body['messages'][0]['content']: txt='Up.\n```day\n'+json.dumps(DAY)+'\n```'
    route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':txt}}]}))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    ok=lambda spec: pg.evaluate("(function(){var q=cqBuild(%s); return q?q.choices.filter(function(c){return c.ok}).map(function(c){return c.label}):null})()"%json.dumps(spec))
    check('third of Dsus4 is rejected (no third)',ok({'type':'chordtone','chord':'Dsus4','tone':'third'}) is None)
    check('seventh of C6 is rejected',ok({'type':'chordtone','chord':'C6','tone':'seventh'}) is None)
    check('fifth of C5 is G',ok({'type':'chordtone','chord':'C5','tone':'fifth'})==['G'])
    check('seventh of G7 is F',ok({'type':'chordtone','chord':'G7','tone':'seventh'})==['F'])
    pg.evaluate("location.hash='sandbox'"); pg.wait_for_selector('#v-sand:not([hidden])')
    P=lambda t: pg.evaluate("JSON.stringify(spParse(%s))"%json.dumps(t))
    check('"G chord shape 2" stays a chord','"mode":"chord"' in P('G chord shape 2'),P('G chord shape 2'))
    check('"I am learning the C major scale" is C major','"key":0' in P('I am learning the C major scale') and '"Major"' in P('I am learning the C major scale'))
    check('bare "Am" is the A minor chord','"chord":"Am"' in P('Am'),P('Am'))
    check('"E minor" is the E minor chord','"chord":"Em"' in P('E minor'),P('E minor'))
    check('"Bb" alone is the B flat chord','"chord":"A#"' in P('Bb'),P('Bb'))
    # check-ins survive a plan update; one-day plan never rewrites today
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")
    pg.evaluate("var k=ymd(new Date()); coachMem().week={start:k,days:[%s,%s],made:1,done:{},checks:{}}; coachMem().week.checks[k]='hard'; persist(); cxWeekApply({fresh:false,goal:'',days:[%s,%s]});"%((json.dumps(DAY),)*4))
    check('check-ins kept when the coach updates the plan',pg.evaluate("coachMem().week.checks[ymd(new Date())]")=='hard')
    pg.evaluate("coachMem().week={start:ymd(new Date()),days:[{focus:'Only day',minutes:5,steps:['5 min: play']}],made:1,done:{}}; persist(); location.hash='warmup'"); pg.wait_for_selector('#drCard')
    pg.locator('#drCard .dr-tick').click(); pg.wait_for_timeout(200); pg.locator('#drCard .rc-row .btn',has_text='Too easy').click(); pg.wait_for_timeout(500)
    check('one-day plan: today is not rewritten',pg.evaluate("coachMem().week.days[0].focus")=='Only day' and 'single day' in pg.inner_text('#drCard .rc-note'))
    # Forget everything clears quiz data
    pg.evaluate("coachMem().quiz={title:'x',specs:[{type:'note',string:'B',fret:3}]}; coachMem().quizMiss=['q']; persist(); location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])')
    check('quiz row shows the last quiz after returning to the coach','Take my last quiz again' in pg.inner_text('#cqRow'))
    pg.evaluate("document.getElementById('coMemClear').click();document.getElementById('coMemClear').click()")
    check('Forget everything clears the quiz and its misses',pg.evaluate("!coachMem().quiz&&!coachMem().quizMiss"))
    # failed quiz request with a redraw in between
    mode['fail']=True; pg.evaluate("cqDraw(); document.querySelector('#cqRow .btn').click(); cxCardDraw();")
    pg.wait_for_function("!CQ.busy",timeout=10000); pg.wait_for_timeout(200)
    check('quiz button usable again after a failed request',not pg.evaluate("document.querySelector('#cqRow .btn').disabled"))
    mode['fail']=False
    # answer kept when reopening the box
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])')
    pg.click('#v-songs .ch-open'); pg.locator('#v-songs .ch-sugg .btn').first.click(); pg.wait_for_selector('#v-songs .ch-ans .row .btn',timeout=8000)
    pg.click('#v-songs .ch-open'); pg.click('#v-songs .ch-open')
    check('answer still there after closing and reopening',pg.locator('#v-songs .ch-ans:not([hidden])').count()==1 and 'Answer.' in pg.inner_text('#v-songs .ch-panel'))
    check('no page errors',not errs,errs)
    b.close()
print('ui_coach_here_qa: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
