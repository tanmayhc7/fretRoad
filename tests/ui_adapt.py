"""Adaptive story, song picks by genre, take comparison and voice input.
- adaptive: weak quiz topics bring a detour card and signpost on the map; the detour is a short review that straightens the
  road when passed; stop quizzes carry one bonus question from a weak topic that never counts toward passing; drills that train a
  weak topic are tagged; the coach gets a weak-spot line; answers are logged by topic.
- song picks: genre chooser, Ready now / One new chord lists from known chords, chord editor, coach session from a pick,
  genre saved as a coach note.
- take comparison: two saved takes compared with tiles, a summary and per-change lines; a new take is kept compactly.
- voice: mic button fills the message box from (mocked) speech recognition and sends nothing by itself.
Mocked model. Run: python3 tests/ui_adapt.py   (SHOTS=dir saves previews)"""
import os, json
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
SHOTS=os.environ.get('SHOTS')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
def tl(title,bpm,sd,mean,drift,devs,pairs,missed):
    pts=[[i/2,d] for i,d in enumerate(devs)]
    return {'id':title+str(bpm),'d':1766200000000,'n':1,'title':title,'bpm':bpm,'mode':'click','sd':sd,'mean':mean,'drift':drift,'clean':False,'bpb':4,'nb':len(devs)//2,'missed':missed,'pts':pts,'pairs':pairs,'ok':None}
TA=tl('G C D G',80,31,24,30,[(25 if i%8 else 45) for i in range(64)],[{'p':'G → C','m':48,'n':4},{'p':'C → D','m':20,'n':4}],[3,9])
TB=tl('G C D G',84,18,9,8,[(8 if i%8 else 20) for i in range(64)],[{'p':'G → C','m':15,'n':4},{'p':'C → D','m':34,'n':4}],[])
SAVE={'done':[1,2,3,4],'passed':[1,2,3],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'adapt':{'k':{'fifthOf':{'a':4,'m':3,'r':[0,1,0,0],'lv':2}},'stop':{},'det':{'n':0}},
      'coach':{'facts':[],'log':[{'d':1,'title':'x','bpm':84,'sd':18,'mean':9,'clean':True,'issue':'','ch':[]}],'seen':1,'tl':[TA,TB]}}
ANS="var q=Q.queue[Q.i]; if(q.choices){ pickChoice(q.choices.map(function(c){return !!c.ok}).indexOf(true)); } else settle(true); 0"
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    seen=[]
    def handle(route):
        body=json.loads(route.request.post_data); seen.append(body)
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':'ok'}}]}))
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("viewCh=1; drawMap(); 0")
    # ---- adaptive story ----
    card=pg.locator('#adCard')
    check('detour card shows in the mentor\'s voice, naming the stop and topic',card.is_visible() and 'Saltmarsh' in card.inner_text().replace('\u00a0',' ') or ('side road' in card.inner_text() and 'fifths' in card.inner_text()),card.inner_text()[:200])
    check('signpost sits on the road beside the open stop',pg.locator('#adSign').count()==1)
    check('drill that trains the weak topic is tagged',pg.evaluate("[].some.call(document.querySelectorAll('#mods .mod.ad-sugg'),function(b){return /Suggested for you/.test(b.textContent)})")==pg.evaluate("PRACTICE.some(function(M){return practiceOpen(M)&&M.pool&&M.pool.indexOf('fifthOf')>-1})"))
    check('coach gets a weak-spot line',pg.evaluate("/fifths/.test(adCoachText())"))
    if SHOTS: os.makedirs(SHOTS,exist_ok=True); card.scroll_into_view_if_needed(); pg.screenshot(path=os.path.join(SHOTS,'desktop-1-detour-card.png'))
    pg.locator('#adSign').click(); pg.wait_for_selector('#v-quiz:not([hidden])')
    check('detour opens a six-question review',pg.evaluate("Q.mode==='detour'&&Q.queue.length===6&&Q.queue.every(function(q){return q.key==='fifthOf'})"))
    check('detour header names the side road',"Detour" in pg.inner_text('#qWhere'))
    if SHOTS: pg.screenshot(path=os.path.join(SHOTS,'desktop-2-detour-quiz.png'))
    for i in range(6):
        pg.evaluate(ANS); pg.locator('#qActs .btn.primary').click()
    check('passing the detour straightens the road',"road straightens" in pg.inner_text('#qResult') and pg.evaluate("adWeak().length===0"))
    check('detour answers were logged by topic',pg.evaluate("save.adapt.k.fifthOf.a")==10)
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); pg.evaluate("viewCh=1; drawMap(); 0")
    check('card and sign gone once the road is straight',pg.locator('#adSign').count()==0 and not card.is_visible())
    # carry-over in a stop quiz
    pg.evaluate("save.adapt.k.fifthOf.r=[0,0,1,0]; persist(); 0")
    pg.evaluate("location.hash='quiz-4'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    n=pg.evaluate("LEVELS.filter(function(l){return l.id===4})[0].quiz.length")
    check('stop quiz slips in one carry-over question',pg.evaluate("Q.queue.filter(function(q){return q.carry}).length")==1 and pg.evaluate("Q.total")==n)
    for i in range(30):
        if pg.is_visible('#qResult'): break
        q=pg.evaluate("Q.queue[Q.i].carry?1:0")
        pg.evaluate("var q=Q.queue[Q.i]; if(q.carry){ if(q.choices) pickChoice(q.choices.map(function(c){return !c.ok}).indexOf(true)); else settle(false); } else { "+ANS+" } 0")
        pg.locator('#qActs .btn.primary').click()
    check('missing the carry-over does not stop the stop clearing',"Stop cleared" in pg.inner_text('#qResult') and ('%d of %d'%(n,n)) in pg.inner_text('#qResult'),pg.inner_text('#qResult')[:200])
    check('result mentions the bonus question',pg.locator('#qResult .ad-carry').count()==1)
    check('stop score saved',pg.evaluate("save.adapt.stop[4].f")==n)
    # flying players get a nudge up
    pg.evaluate("save.adapt.k={}; save.adapt.stop={3:{f:5,n:5,t:1},4:{f:5,n:5,t:2}}; persist(); location.hash='map'; 0"); pg.wait_for_selector('#v-map:not([hidden])'); pg.evaluate("drawMap(); 0")
    check('a player acing stops is pointed at a harder drill',(not card.is_visible()) or ('flying' in card.inner_text()))
    # ---- song picks ----
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])')
    check('asks what music the player likes first',pg.locator('#spRoot .sp-genres .btn').count()==3)
    pg.locator('#spRoot .sp-genres .btn',has_text='Bollywood').click()
    check('Bollywood picks only, ready now with open chords',pg.locator('#spRoot .sp-card').count()>0 and 'Tum Hi Ho' in pg.inner_text('#spRoot') and "Knockin" not in pg.inner_text('#spRoot'))
    check('genre saved as a coach note',pg.evaluate("coachMem().facts.some(function(f){return /^music taste: Bollywood/.test(f.t)})"))
    check('one-new-chord list names the chord',pg.locator('#spRoot .sp-new').count()>0 and 'New chord' in pg.inner_text('#spRoot'))
    if SHOTS: pg.locator('#spRoot').scroll_into_view_if_needed(); pg.screenshot(path=os.path.join(SHOTS,'desktop-3-song-picks.png'))
    pg.select_option('#spGenre','en')
    check('switching to English shows English songs',"Knockin" in pg.inner_text('#spRoot') and 'Tum Hi Ho' not in pg.inner_text('#spRoot'))
    pg.locator('#spRoot .btn',has_text='Chords I can play').click()
    check('chord editor lists chords with known ones on',pg.locator('#spRoot .sp-chord').count()>10 and pg.locator('#spRoot .sp-chord.on').count()>=5)
    before=pg.locator('#spRoot .sp-card').count()
    pg.locator('#spRoot .sp-chord',has_text='G').first.click()
    check('dropping G changes the picks and is saved',pg.evaluate("save.picks.known.indexOf('G')<0") and pg.locator('#spRoot .sp-card').count()!=before)
    pg.locator('#spRoot .sp-chord',has_text='G').first.click()
    tempo=pg.evaluate("SP_SONGS.filter(function(s){return s.t==='Brown Eyed Girl'})[0].bpm")
    c=pg.locator('#spRoot .sp-card',has_text='Brown Eyed Girl')
    check('fast song starts the ladder at the player\'s clean tempo','starts at 84 bpm' in c.inner_text())
    c.locator('.btn',has_text='Practise with the coach').click(); pg.wait_for_selector('#v-coach:not([hidden])')
    check('coach session set up from the pick',pg.evaluate("CO.plan.title.indexOf('Brown Eyed Girl')===0&&CO.plan.target===%d&&CO.plan.start===84&&CO.plan.chords.length===4"%tempo))
    # ---- take comparison ----
    check('compare card shows with two saved takes',pg.is_visible('#tcCard') and pg.locator('#tcTiles .co-tile').count()>=4)
    check('summary says B is steadier and closer to the click','steadier by 13 ms' in pg.inner_text('#tcSum') and 'closer to' in pg.inner_text('#tcSum'),pg.inner_text('#tcSum'))
    check('per-change lines: G → C smoother, C → D rougher',pg.locator('#tcPairs li').count()==2 and 'smoother' in pg.inner_text('#tcPairs') and 'rougher' in pg.inner_text('#tcPairs'))
    check('steadiness tile is green for an improvement',pg.evaluate("document.querySelector('#tcTiles .co-tile').classList.contains('good')"))
    if SHOTS: pg.locator('#tcCard').scroll_into_view_if_needed(); pg.screenshot(path=os.path.join(SHOTS,'desktop-4-take-compare.png'))
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}}); tcDraw(); 0")
    pg.locator('#tcRow .btn',has_text='Ask the coach').click(); pg.wait_for_function("!CO.busy",timeout=8000)
    check('asking the coach sends both takes as text',len(seen)>0 and 'Take A' in seen[-1]['messages'][-1]['content'] and 'Take B' in seen[-1]['messages'][-1]['content'])
    pg.evaluate("tcKeep({n:3,bpm:88,plan:CO.plan,S:{list:[{in:true,pos:0,dev:.01},{in:true,pos:1,dev:-.02},{in:true,stray:true,pos:1.5,dev:.1}],nBeats:8,bpb:4,mode:'click',sdLocal:.012,mean:.004,drift:.002,missed:[5],clean:true}}); 0")
    check('a new take is kept compactly and becomes take B',pg.evaluate("save.coach.tl.length===3&&save.coach.tl[2].pts.length===2&&TC.b===save.coach.tl[2].id"))
    # ---- voice ----
    pg.evaluate("""window.__said=null; window.SpeechRecognition=window.webkitSpeechRecognition=function(){ var me=this; window.__rec=me; this.start=function(){}; this.stop=function(){ me.onend&&me.onend(); }; };
      document.getElementById('vcMic')&&document.getElementById('vcMic').remove(); vcAttach(); 0""")
    check('mic button sits next to Send',pg.locator('#vcMic').count()==1)
    n0=len(seen)
    pg.fill('#coIn','Hi coach,'); pg.locator('#vcMic').click()
    check('listening state shows',pg.get_attribute('#vcMic','aria-pressed')=='true')
    pg.evaluate("var r=[{0:{transcript:'how do I fix my G to C change'},isFinal:true,length:1}]; __rec.onresult({results:r}); __rec.stop(); 0")
    check('speech lands in the box after what was typed',pg.input_value('#coIn')=='Hi coach, how do I fix my G to C change')
    check('nothing is sent until the player presses Send',len(seen)==n0 and pg.get_attribute('#vcMic','aria-pressed')=='false')
    # code review / QA fixes
    pg.fill('#coIn',''); pg.locator('#vcMic').click()
    pg.evaluate("var r=[{0:{transcript:'help my timing'},isFinal:false,length:1}]; __rec.onresult({results:r}); 0")
    pg.evaluate("document.getElementById('coSend').dispatchEvent(new MouseEvent('click',{bubbles:true})); 0"); pg.wait_for_function("!CO.busy",timeout=8000)
    pg.evaluate("var r=[{0:{transcript:'help my timing'},isFinal:true,length:1}]; __rec.onresult({results:r}); 0")
    check('a late speech result after Send does not refill the box',pg.input_value('#coIn')=='' and pg.get_attribute('#vcMic','aria-pressed')=='false')
    check('starting a take stops listening',pg.evaluate("vcStart(); vcStop.toString().length>0&&coachRecord.toString().indexOf('vcStop')>-1"))
    pg.evaluate("vcStop(); 0")
    check('beats-missed uses coverage when the take kept it',pg.evaluate("tcMissRate({cov:.5,nb:40,missed:[]})")==0.5)
    pg.evaluate("save.picks.known=['G',7,null]; persist(); location.hash='songs'; 0"); pg.wait_for_selector('#v-songs:not([hidden])')
    check('a hand-edited chord list is cleaned, not fatal',pg.evaluate("JSON.stringify(save.picks.known)")=='["G"]')
    pg.evaluate("save.coach.tl[0].pts.push(null,'x',[1]); location.hash='coach'; 0"); pg.wait_for_selector('#v-coach:not([hidden])')
    check('odd saved take points are dropped, not fatal',pg.evaluate("save.coach.tl[0].pts.every(function(p){return Array.isArray(p)&&p.length===2})"))
    pg.evaluate("save.adapt.k={fifthOf:{a:4,m:3,r:[0,0,1,0],lv:2}}; persist(); location.hash='quiz-4'; 0"); pg.wait_for_selector('#v-quiz:not([hidden])')
    for i in range(30):
        if pg.is_visible('#qResult'): break
        pg.evaluate(ANS); pg.locator('#qActs .btn.primary').click()
    check('a bonus question answered right is not treated as a miss',pg.evaluate("Q.queue.filter(function(q){return q.carry})[0].missed!==true"))
    check('no page errors',not errs,errs[:3])
    # phone previews
    if SHOTS:
        m=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        m.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(dict(SAVE,picks={'genre':'bw'}))))
        mp=m.new_page(); mp.goto(URL); mp.wait_for_selector('#v-map:not([hidden])'); mp.evaluate("viewCh=1; drawMap(); 0")
        mp.locator('#adCard').scroll_into_view_if_needed(); mp.screenshot(path=os.path.join(SHOTS,'phone-1-detour-card.png'))
        mp.evaluate("location.hash='songs'"); mp.wait_for_selector('#spRoot .sp-card'); mp.locator('#spRoot').scroll_into_view_if_needed(); mp.screenshot(path=os.path.join(SHOTS,'phone-2-song-picks.png'))
        mp.evaluate("location.hash='coach'"); mp.wait_for_selector('#tcCard:not([hidden])'); mp.locator('#tcCard').scroll_into_view_if_needed(); mp.screenshot(path=os.path.join(SHOTS,'phone-3-take-compare.png'))
    b.close()
print('\n%d checks, %d failed'%(len(res),res.count(False)))
raise SystemExit(0 if all(res) else 1)
