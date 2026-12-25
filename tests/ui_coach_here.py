"""The coach outside its own screen: Ask the coach on Sandbox, Songs, the play-along and Daily (screen described as text, answer in
place, carried into the chat without a second request), Sandbox prompts (read on the device first, the model's ```sandbox block
otherwise) and the new Position picker, the routine check-in that adjusts only tomorrow, the coach quiz (answers worked out by
the app, bad specs dropped, misses kept), and the streak nudge on the map. Mocked model. Run: python3 tests/ui_coach_here.py"""
import os, json
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'warm':{'days':{},'track':'finger','level':'intermediate'},
      'songs':[{'id':'s1','title':'Campfire song','text':'[Verse]\nG   D   Em   C\n[Chorus]\nC   G   D   D'}],
      'coach':{'facts':[{'t':'struggles: notes on the B string','d':0}],'log':[],'seen':1}}
DAY={"focus":"G to C changes","minutes":15,"steps":["5 min: [[open:warmup|Daily warm-up]]","10 min: one-minute G to C changes at 60 bpm"]}
DAY2={"focus":"Strumming eighths","minutes":15,"steps":["5 min: [[open:warmup|Daily warm-up]]","10 min: D-DU-UDU at 70 bpm"]}
QUIZ={"title":"B string notes","focus":"notes on the B string","questions":[
  {"type":"note","string":"B","fret":3,"why":"Count up from the open B."},
  {"type":"note","string":"B","fret":99},
  {"type":"find","string":"G","note":"C#"},
  {"type":"chordtone","chord":"Am","tone":"third"},
  {"type":"interval","from":"C","to":"E"},
  {"type":"scale","key":"A","scale":"Minor pentatonic","note":"F"},
  {"type":"mc","prompt":"Which chord is the V in G major?","choices":["D","C","Em"],"answer":"D"},
  {"type":"mc","prompt":"Bad one","choices":["X","Y"],"answer":"Z"},
  {"type":"mc","prompt":"Second own","choices":["A","B"],"answer":"A"},
  {"type":"mc","prompt":"Third own (dropped)","choices":["A","B"],"answer":"A"}]}
def reply(body):
    sysm=body['messages'][0]['content']; u=body['messages'][-1]['content']
    req=sysm.split('THIS REQUEST')[-1] if 'THIS REQUEST' in sysm else ''
    if '```sandbox' in req: return 'Here is D dorian, position 3.\n```sandbox\n{"mode":"scale","key":"D","scale":"Dorian","position":3}\n```'
    if 'On screen' in u: return 'Because it is the vii chord: B D F all sit in C major.\n```remember\nhidden: yes\n```'
    if '```day' in req:
        return 'Tomorrow is a step up: strumming at 70 bpm.\n```day\n'+json.dumps(DAY2)+'\n```'
    if '```quiz' in req: return 'A quiz on the B string.\n```quiz\n'+json.dumps(QUIZ)+'\n```'
    if 'streak' in req.lower(): return 'Six days strong: five minutes of G to C keeps it going.'
    if 'tip' in req.lower(): return 'Tip.'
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

    # ---------- sandbox prompts without a model ----------
    pg.evaluate("location.hash='sandbox'"); pg.wait_for_selector('#v-sand:not([hidden])')
    def sp(t):
        pg.fill('#spIn',t); pg.click('#spGo'); pg.wait_for_timeout(150)
        return pg.evaluate("[document.getElementById('sMode').value,+document.getElementById('sKey').value,document.getElementById('sScale').value,document.getElementById('sPos').value,document.getElementById('sChordQ').value,document.getElementById('sShow').value]")
    st=sp('show me the Am pentatonic box 2')
    check('"Am pentatonic box 2" sets A minor pentatonic, box 2',st[:4]==['scale',9,'Minor pentatonic','2'],st)
    check('box 2 shows only its 12 notes',pg.evaluate("boardS&&document.querySelectorAll('#boardS .orb').length")==12,pg.evaluate("document.querySelectorAll('#boardS .orb').length"))
    check('position note names the frets','frets 7 to 10' in pg.inner_text('#sPosNote'),pg.inner_text('#sPosNote'))
    st=sp('C major pentatonic')
    check('"C major pentatonic" (no box) goes back to the whole neck? keeps box choice only when asked',st[:3]==['scale',0,'Major pentatonic'],st)
    st=sp('G7 chord'); check('"G7 chord" sets chord mode, G, 7',st[0]=='chord' and st[1]==7 and st[4]=='7',st)
    st=sp('how do I play F sharp minor'); check('"F sharp minor" chord',st[0]=='chord' and st[1]==6 and st[4]=='m',st)
    st=sp('chords in the key of D'); check('"chords in the key of D" sets keys mode, D major',st[:3]==['keys',2,'Major'],st)
    st=sp('E blues scale with intervals, first box'); check('"E blues with intervals, first box"',st[:4]==['scale',4,'Blues','1'] and st[5]=='ints',st)
    st=sp('a minor scale'); check('"a minor scale" reads the article as the key A',st[:3]==['scale',9,'Natural minor'],st)
    pg.fill('#spIn','something odd about tone woods'); pg.click('#spGo'); pg.wait_for_timeout(150)
    check('unreadable request without a model explains what works','minor pentatonic box 2' in pg.inner_text('#spOut') and not seen,pg.inner_text('#spOut'))
    # the ask box without a model points to AI settings
    pg.click('#v-sand .ch-open'); check('ask box without a model offers AI settings','AI settings' in pg.inner_text('#v-sand .ch-panel'))
    pg.click('#v-sand .ch-open')

    # ---------- with a model ----------
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")
    pg.fill('#spIn','the modal thing in D that sounds jazzy, third spot'); pg.click('#spGo'); pg.wait_for_function("!document.getElementById('spGo').disabled",timeout=8000)
    st=pg.evaluate("[document.getElementById('sMode').value,+document.getElementById('sKey').value,document.getElementById('sScale').value,document.getElementById('sPos').value]")
    check('the model\'s sandbox block sets the Sandbox up',st==['scale',2,'Dorian','3'],st)
    check('its sentence shows, without the block','D dorian' in pg.inner_text('#spOut') and '```' not in pg.inner_text('#spOut'),pg.inner_text('#spOut'))
    check('a request the device can read spends no tokens',sum(1 for x in seen if 'Set the Sandbox up for' in x['messages'][-1]['content'])==1)
    # ask the coach on the sandbox, keys mode
    sp('chords in C'); pg.evaluate("kcIndex=6; fillShapes(); drawScale();")
    pg.click('#v-sand .ch-open'); panel=pg.locator('#v-sand .ch-panel')
    check('suggested questions come from the screen','Why is Bdim in this key?' in panel.inner_text(),panel.inner_text()[:300])
    n0=len(seen); panel.locator('.ch-sugg .btn',has_text='Why is Bdim').click(); pg.wait_for_selector('#v-sand .ch-ans .row .btn',timeout=8000)
    u=seen[-1]['messages'][-1]['content']
    check('the screen goes with the question as text','chords in C major' in u and 'vii' in u and 'Why is Bdim' in u,u[:300])
    check('answer shows in place, notes block hidden','vii chord' in panel.inner_text() and 'hidden: yes' not in panel.inner_text())
    check('one request per question',len(seen)==n0+1)
    panel.locator('.btn',has_text='Continue in the coach chat').click(); pg.wait_for_selector('#v-coach:not([hidden])'); pg.wait_for_timeout(400)
    msgs=pg.evaluate("CO.msgs.map(function(m){return m.role+': '+m.content.slice(0,40)})")
    check('carried into the coach chat without asking again',len(seen)==n0+1 and any('Why is Bdim' in m for m in msgs) and any('vii chord' in m for m in msgs),msgs)
    # songs, jam and daily have the box
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])')
    pg.click('#v-songs .ch-open'); check('Songs: ask box with a question about my song','Campfire song' in pg.inner_text('#v-songs .ch-panel'))
    pg.evaluate("location.hash='jam-s1'"); pg.wait_for_selector('#v-jam:not([hidden])')
    check('play-along has the box once',pg.locator('#jamRoot .ch-box').count()==1)
    pg.click('#jamRoot .ch-open'); pg.locator('#jamRoot .ch-panel input').fill('what strum?'); pg.locator('#jamRoot .ch-panel .ch-in .btn').click(); pg.wait_for_selector('#jamRoot .ch-ans .row .btn',timeout=8000)
    check('play-along sends the song\'s chords','Campfire song' in seen[-1]['messages'][-1]['content'] and 'bpm' in seen[-1]['messages'][-1]['content'])
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='jam-s1'"); pg.wait_for_selector('#v-jam:not([hidden])')
    check('still one box after reopening',pg.locator('#jamRoot .ch-box').count()==1)

    # ---------- routine check-in ----------
    pg.evaluate("coachMem().week={start:ymd(new Date()),goal:'g',days:[%s,%s,%s,%s,%s,%s,%s],made:Date.now(),done:{}}; persist();"%((json.dumps(DAY),)*7))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden]) #drCard')
    check('Daily has the ask box',pg.locator('#warmRoot .ch-box').count()==1)
    check('no check-in before the routine is done',pg.locator('#drCard .rc-box').count()==0)
    pg.locator('#drCard .dr-step').nth(0).locator('.dr-tick').click(); pg.wait_for_timeout(100); pg.locator('#drCard .dr-step').nth(1).locator('.dr-tick').click(); pg.wait_for_timeout(200)
    check('done: "How did today feel?" with three answers',pg.locator('#drCard .rc-box').count()==1 and pg.locator('#drCard .rc-row .btn').count()==3)
    pg.locator('#drCard .rc-row .btn',has_text='Too easy').click(); pg.wait_for_function("!RC.busy",timeout=8000); pg.wait_for_timeout(200)
    w=pg.evaluate("coachMem().week")
    check('check-in kept for today',w['checks'][pg.evaluate("ymd(new Date())")]=='easy')
    check('only tomorrow changed',w['days'][1]['focus']=='Strumming eighths' and w['days'][0]['focus']=='G to C changes' and all(d['focus']=='G to C changes' for d in w['days'][2:]),[d['focus'] for d in w['days']])
    check('card says what changed for tomorrow','step up' in pg.inner_text('#drCard .rc-note') and 'Strumming eighths' in pg.inner_text('#drCard .rc-note'),pg.inner_text('#drCard .rc-note'))
    check('the model was told how it felt','too easy' in seen[-1]['messages'][-1]['content'])
    check('the coach sees the check-in in its context','too easy' in pg.evaluate("cxWeekText()"))
    n1=len(seen); pg.locator('#drCard .rc-row .btn',has_text='Too easy').click(); pg.wait_for_timeout(300)
    check('same answer again does not ask again',len(seen)==n1)

    # ---------- coach quiz ----------
    z=pg.evaluate("cqParse(%s)"%json.dumps('x\n```quiz\n'+json.dumps(QUIZ)+'\n```'))
    check('bad specs dropped, at most two own questions',len(z['specs'])==7 and sum(1 for s in z['specs'] if s['type']=='mc')==2,[s['type'] for s in z['specs']])
    q=pg.evaluate("(function(){var q=cqBuild({type:'note',string:'B',fret:3}); return [q.prompt,q.choices.filter(function(c){return c.ok}).map(function(c){return c.label})]})()")
    check('note question: the app works out the answer (D on B string fret 3)',q[1]==['D'],q)
    q=pg.evaluate("(function(){var q=cqBuild({type:'chordtone',chord:'Am',tone:'third'}); return q.choices.filter(function(c){return c.ok}).map(function(c){return c.label})})()")
    check('chord tone: third of Am is C',q==['C'],q)
    q=pg.evaluate("(function(){var q=cqBuild({type:'interval',from:'C',to:'E'}); return q.choices.filter(function(c){return c.ok}).map(function(c){return c.label})})()")
    check('interval: C to E is a major third',q==['Major third'],q)
    q=pg.evaluate("(function(){var q=cqBuild({type:'scale',key:'A',scale:'Minor pentatonic',note:'F'}); return q.choices.filter(function(c){return c.ok}).map(function(c){return c.label})})()")
    check('scale: F is not in A minor pentatonic',q==['No'],q)
    pg.evaluate("location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden]) #cqRow .btn')
    pg.locator('#cqRow .btn',has_text='Make me a quiz').click(); pg.wait_for_selector('#v-quiz:not([hidden])',timeout=8000)
    check('quiz opens at #coachquiz with the coach\'s title',pg.evaluate("location.hash")=='#coachquiz' and 'B string notes' in pg.inner_text('#qTitle'))
    check('the coach was told the notes (system) and asked for a quiz','struggles: notes on the B string' in seen[-1]['messages'][0]['content'] and '```quiz' in seen[-1]['messages'][0]['content'])
    # answer everything wrong where possible
    for i in range(pg.evaluate("Q.queue.length")):
        kind=pg.evaluate("Q.queue[Q.i].kind||''")
        if kind=='click': pg.evaluate("onCellQ(0,0)")
        else: pg.evaluate("(function(){var c=Q.queue[Q.i].choices; for(var k=0;k<c.length;k++) if(!c[k].ok){ pickChoice(k); return; } pickChoice(0);})()")
        pg.locator('#qActs .btn.primary').click(); pg.wait_for_timeout(50)
    check('result offers another quiz, no best score saved',pg.locator('#qResult .btn',has_text='Make another quiz').count()==1 and 'coachquiz' not in pg.evaluate("JSON.stringify(save.best)"))
    check('misses kept for the next quiz',pg.evaluate("coachMem().quizMiss.length")>=5)
    check('mistake drill offered without a bad link id',pg.locator('#qResult .cx-review').count()==1)
    pg.locator('#qResult .btn',has_text='Make another quiz').click(); pg.wait_for_timeout(600)
    check('next quiz request lists the misses','Questions I missed lately' in seen[-1]['messages'][-1]['content'])

    # ---------- streak nudge ----------
    pg.evaluate("save.warm.days={}; (function(){var d=new Date(); for(var i=1;i<=6;i++){ var x=new Date(d); x.setDate(d.getDate()-i); save.warm.days[ymd(x)]=''; }})(); persist(); CX_NUDGE_HOUR=0;")
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); pg.wait_for_timeout(600)
    check('nudge on the map when today is not practised yet',pg.is_visible('#cxNudge') and 'streak' in pg.inner_text('#cxNudge').lower(),pg.inner_text('#cxNudge'))
    check('the coach wrote today\'s line','Six days strong' in pg.inner_text('#cxNudge'),pg.inner_text('#cxNudge'))
    pg.locator('#cxNudge .btn',has_text='Not today').click()
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    check('"Not today" hides it for today',not pg.is_visible('#cxNudge'))
    pg.evaluate("coachMem().nudge=null; save.warm.days[ymd(new Date())]=''; persist(); cxNudgeDraw();")
    check('no nudge once today is practised',not pg.is_visible('#cxNudge'))
    pg.evaluate("delete save.warm.days[ymd(new Date())]; CX_NUDGE_HOUR=24; persist(); cxNudgeDraw();")
    check('no nudge before the afternoon',not pg.is_visible('#cxNudge'))
    pg.evaluate("CX_NUDGE_HOUR=0; aiSaveCfg({provider:'openai',vals:{openai:{base:'',model:'',key:''}}}); coachMem().nudge=null; persist(); cxNudgeDraw();")
    check('built-in line without a model',pg.is_visible('#cxNudge') and '6' in pg.inner_text('#cxNudge'),pg.inner_text('#cxNudge'))

    # phone
    pg.set_viewport_size({'width':390,'height':844}); pg.evaluate("location.hash='sandbox'"); pg.wait_for_selector('#v-sand:not([hidden])'); pg.wait_for_timeout(200)
    check('sandbox fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"))
    check('no page errors',not errs,errs)
    b.close()
print('ui_coach_here: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
