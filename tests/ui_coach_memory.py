"""AI coach memory and answer buttons: notes the coach keeps on the player between sessions (added, replaced, forgotten, cleared),
the chat and setup surviving a reload, the take log, and tappable answers (one, several, multi-question, Other). Mocked model.
Run: python3 tests/ui_coach_memory.py"""
import os, json
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1}
R1="""Welcome! Let's start with where you are.

How long have you been playing?
[[choices: Never played | Under 6 months | Over a year | Other | <img src=x onerror="window.__pwned=1">]]

```remember
guitar: acoustic, steel strings
goal: strum along to songs with friends
```"""
R2="""Two quick ones:

Which hand strums?
[[choices: Right | Left]]

Which styles do you like?
[[choices+: Pop | Rock | Folk | Blues]]

```remember
experience: under 6 months
forget: guitar
```"""
R3="""Great. Try the G to C change at 60 bpm today.

```remember
experience: about 1 year
working on: G to C change at 60 bpm
```"""
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={}; try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    seen=[]; q=[R1,R2,R3,'ok']
    def handle(route):
        seen.append(json.loads(route.request.post_data))
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':q.pop(0) if q else 'ok'}}]}))
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")
    pg.goto(URL+'#coach'); pg.wait_for_selector('#v-coach:not([hidden])')
    idle="!CO.busy&&!document.querySelector('#coMsgs .wait')"
    check('first visit: plain welcome, nothing remembered yet',pg.evaluate("/Hi, I am your guitar coach/.test(document.getElementById('coMsgs').textContent)&&/\\(0\\)/.test(document.getElementById('coMemSum').textContent)"))
    pg.fill('#coIn','Hi coach'); pg.click('#coSend'); pg.wait_for_function(idle,timeout=10000)
    sysm=seen[-1]['messages'][0]['content']
    check('instructions explain answer buttons and notes','ANSWER BUTTONS' in sysm and 'WHAT YOU REMEMBER' in sysm and 'Nothing yet' in sysm)
    last=pg.locator('#coMsgs .co-msg.coach').last
    labels=last.locator('.co-choice').all_inner_texts()
    check('choices become buttons, with Other added (the model\'s own "Other" dropped)',labels[:3]==['Never played','Under 6 months','Over a year'] and labels[-1]=='Other...' and labels.count('Other')==0,labels)
    check('model text in a choice stays text',pg.evaluate("!window.__pwned&&!document.querySelector('#coMsgs img')"))
    check('remember block is hidden from the chat',pg.evaluate("!/```|steel strings/.test(document.querySelector('#coMsgs .co-msg.coach:last-child').textContent.replace(/Noted:[^]*/,''))"))
    check('what was noted is shown under the reply','Noted: guitar: acoustic' in last.inner_text())
    facts=pg.evaluate("JSON.parse(localStorage.getItem('fretroad-v1')).coach.facts.map(function(f){return f.t})")
    check('notes saved in the player\'s progress on this device',facts==['guitar: acoustic, steel strings','goal: strum along to songs with friends'],facts)
    check('notes listed for the player to see',pg.locator('#coMemList li').count()==2 and '(2)' in pg.inner_text('#coMemSum'))
    last.locator('.co-other').click()
    check('Other puts the cursor in the box to type an answer',pg.evaluate("document.activeElement.id==='coIn'&&/own answer/.test(document.getElementById('coIn').placeholder)"))
    last.locator('.co-choice',has_text='Under 6 months').click(); pg.wait_for_function(idle,timeout=10000)
    check('tapping an answer sends it',seen[-1]['messages'][-1]=={'role':'user','content':'Under 6 months'},seen[-1]['messages'][-1])
    check('the notes go with the next message','- guitar: acoustic, steel strings' in seen[-1]['messages'][0]['content'])
    check('older answer buttons stop working',pg.evaluate("document.querySelectorAll('#coMsgs .co-msg.used').length===1"))
    facts=pg.evaluate("coachMem().facts.map(function(f){return f.t})")
    check('a note can be forgotten by topic',not any(f.startswith('guitar:') for f in facts) and 'experience: under 6 months' in facts,facts)
    # two questions, the second pick-several
    m2=pg.locator('#coMsgs .co-msg.coach').last
    check('two questions: answers are collected with a Send button',m2.locator('.co-choices').count()==2 and m2.locator('.co-chsend .btn').is_disabled())
    m2.locator('.co-choice',has_text='Left').click(); m2.locator('.co-choice',has_text='Pop').click(); m2.locator('.co-choice',has_text='Folk').click(); m2.locator('.co-choice',has_text='Right').click()
    m2.locator('.co-choices').nth(1).locator('.co-other').click(); pg.fill('#coIn','Jazz')
    m2.locator('.co-chsend .btn').click(); pg.wait_for_function(idle,timeout=10000)
    check('collected answers sent numbered, one per question, several where allowed, Other text included',seen[-1]['messages'][-1]['content']=='1) Right\n2) Pop, Folk, Jazz' and pg.input_value('#coIn')=='',[m['content'] for m in seen[-1]['messages'] if m['role']=='user'])
    facts=pg.evaluate("coachMem().facts.map(function(f){return f.t})")
    check('a note on the same topic replaces the old one',facts.count('experience: about 1 year')==1 and not any('under 6 months' in f for f in facts),facts)
    # take log reaches the model
    pg.evaluate("coachLogTake({S:{findings:[{sev:2,text:'Chord changes land 40 ms late'}],sdLocal:.019,mode:'click',mean:.006,clean:true},plan:{title:'First loop',chords:[],bpc:4},bpm:80})")
    # reload: chat, setup and notes come back
    pg.evaluate("coachSetBpm(72)")
    pg.reload(); pg.wait_for_selector('#v-coach:not([hidden])'); pg.wait_for_timeout(300)
    check('after a reload the chat is still there',pg.locator('#coMsgs .co-msg').count()==len([m for m in seen[-1]['messages'] if m['role']!='system'])+1,pg.locator('#coMsgs .co-msg').count())
    check('after a reload the setup is still there',pg.evaluate("CO.plan.bpm")==72)
    check('replayed chat: only the latest buttons work',pg.evaluate("[].every.call(document.querySelectorAll('#coMsgs .co-msg'),function(m,i,a){ return !m.querySelector('.co-choices')||m.classList.contains('used')||i===a.length-1; })"))
    pg.fill('#coIn','How am I doing?'); pg.click('#coSend'); pg.wait_for_function(idle,timeout=10000)
    sysm=seen[-1]['messages'][0]['content']
    check('recent takes and last-talked go to the model','Recent takes' in sysm and 'Chord changes land 40 ms late' in sysm and 'Last time you talked: earlier today' in sysm,sysm[-600:])
    check('history sent after a reload includes the earlier chat',seen[-1]['messages'][1]['content']=='Hi coach')
    # new session keeps the notes
    pg.click('#coNew')
    check('new session clears the chat but keeps the notes',pg.evaluate("CO.msgs.length===0&&coachMem().facts.length>=3&&JSON.parse(localStorage.getItem('fretroad-v1')).coach.chat.length===0"))
    check('returning player gets a welcome back with answer buttons',pg.evaluate("/Welcome back/.test(document.getElementById('coMsgs').textContent)&&document.querySelectorAll('#coMsgs .co-choice').length===5"))
    n=pg.locator('#coMemList li').count(); pg.locator('#coMem summary').click(); pg.locator('#coMemList li .co-x').first.click()
    check('one note can be removed by hand',pg.locator('#coMemList li').count()==n-1 and pg.evaluate("JSON.parse(localStorage.getItem('fretroad-v1')).coach.facts.length")==n-1)
    pg.click('#coMemClear'); check('forget everything asks twice',pg.evaluate("coachMem().facts.length")==n-1); pg.click('#coMemClear')
    check('forget everything clears notes and take log',pg.evaluate("coachMem().facts.length===0&&coachMem().log.length===0"))
    # robustness found in the QA pass
    r=pg.evaluate("(function(){ coachMem().facts=['goal: blues',{d:1},{t:'guitar: nylon',d:1}]; try{ coachRemember(['hands: left-handed']); }catch(e){ return String(e); } return coachMem().facts.map(function(f){return f.t}).join('|'); })()")
    check('notes in an older or hand-edited shape are tidied, not a crash',r=='goal: blues|guitar: nylon|hands: left-handed',r)
    d=pg.evaluate("(function(){ var h=document.createElement('div'); coachRender(h,'Q?\\n[[choices: A | Other (type it) | Something else...]]',true); return [].map.call(h.querySelectorAll('.co-choice'),function(b){return b.textContent}); })()")
    check('the model\'s own "Other ..." options are dropped for the app\'s one',d==['A','Other...'],d)
    pg.evaluate("coachMem().facts=[{t:'experience: 2 years',d:1}]; for(var i=0;i<62;i++) coachRemember(['song '+i+': x'])")
    check('past 60 notes the core ones stay',pg.evaluate("coachMem().facts.length===60&&coachMem().facts.some(function(f){return /^experience/.test(f.t)})"))
    pg.set_viewport_size({'width':390,'height':800}); pg.wait_for_timeout(200)
    check('fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=392"),pg.evaluate("document.documentElement.scrollWidth"))
    check('no page errors',not errs,errs)
    b.close()
print('ui_coach_memory:',('ALL PASS' if all(res) else 'FAILURES'))
