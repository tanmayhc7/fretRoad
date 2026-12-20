"""AI coach extras: explain a lesson step or quiz answer, the daily tip on the map, the mistake-review drill after a quiz,
the weekly practice plan (made, ticked off by the Daily warm-up, adjusted), song-to-chart drafts (saved to Songs, practised here),
the weekly recap from the take log, and read-aloud replies. Mocked model and mocked speech.
Run: python3 tests/ui_coach_extras.py"""
import os, json, time
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
DAY=86400000
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,
      'coach':{'facts':[{'t':'guitar: acoustic','d':0},{'t':'practice time: 15 minutes a day','d':0}],'log':[],'seen':1}}
TIP="Keep your strumming arm moving on the G to C change today. [[open:warmup|Daily warm-up]]\n[[choices: OK | Later]]"
LESSON="Every fret is one semitone, so twelve frets bring you back to the same note an octave up."
EXPLAIN="The right answer is right because the notes repeat every twelve frets."
DRILL="""All your misses were on the A string.

1. 2 min: say the notes on the A string out loud.
2. 3 min: play them with the click.

[[open:stop-1|Review the stop]]

```remember
struggles: notes on the A string
```"""
WEEK="""Here is your week: short daily sessions around the warm-up.

```week
{"new": true, "goal": "Change G to C in time at 90 bpm", "days": [
 {"focus": "G to C changes", "minutes": 15, "steps": ["5 min: [[open:warmup|Daily warm-up]]", "5 min: one-minute G to C changes at 60 bpm", "5 min: record a take"]},
 {"focus": "Strumming", "minutes": 15, "steps": ["5 min: [[open:warmup|Daily warm-up]]", "10 min: D-DU-UDU at 70 bpm"]},
 {"focus": "Light day", "minutes": 10, "steps": ["10 min: play a song you like"]},
 {"focus": "Take day", "minutes": 15, "steps": ["record two takes"]},
 {"focus": "Chord changes", "minutes": 15, "steps": ["G C D"]},
 {"focus": "Song", "minutes": 15, "steps": ["play along"]},
 {"focus": "Check", "minutes": 15, "steps": ["record at 90"]}]}
```"""
WEEK2="""Your changes are clean sooner than planned, so I moved the tempo up for the rest of the week.

```week
{"goal": "Change G to C in time at 96 bpm", "days": [
 {"focus": "G to C changes", "minutes": 15, "steps": ["5 min: [[open:warmup|Daily warm-up]]"]},
 {"focus": "Faster changes", "minutes": 15, "steps": ["G to C at 80"]},
 {"focus": "Light day", "minutes": 10, "steps": ["song"]},
 {"focus": "Take day", "minutes": 15, "steps": ["two takes at 88"]},
 {"focus": "Chord changes", "minutes": 15, "steps": ["G C D"]},
 {"focus": "Song", "minutes": 15, "steps": ["play along"]},
 {"focus": "Check", "minutes": 15, "steps": ["record at 96"]}]}
```"""
CHART="""Here is the usual version. I am fairly sure, but check it against the recording.

```chart
{"title": "Campfire Song", "artist": "The Testers", "key": "G", "capo": 2, "tempo": 96, "timeSig": "4/4", "beatsPerChord": 4, "strum": "D-DU-UDU",
 "sections": [{"name": "Verse", "chords": ["G", "D", "Em", "C"]}, {"name": "Chorus", "chords": ["C", "G", "D", "D", "Xyz"]}, {"name": "Breakdown", "chords": ["Em", "C"]}], "sure": "medium"}
```"""
SPEECH="""Nice work. Your spread was ±18 ms at 72 bpm.

```
e|--0--|
```
[[choices: Again | Slower]]"""
def reply(body):
    msgs=body['messages']; u=msgs[-1]['content']
    if "Today's tip" in u: return TIP
    if 'Explain this lesson step' in u: return LESSON
    if 'Explain this question' in u: return EXPLAIN
    if 'Make me a 5-minute drill' in u: return DRILL
    if 'practice plan for the next 7 days' in u: return WEEK
    if 'adjust the rest of my week plan' in u: return WEEK2
    if 'Draft the chord chart' in u: return CHART
    if 'read this to me' in u: return SPEECH
    return 'ok'
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900})
    today=time.strftime('%Y-%m-%d')
    SAVE['warm']={'days':{today:'x'},'start':today}
    ctx.add_init_script("window.__FRETROAD_TEST={}; window.__said=[]; window.__hush=0; try{ Object.defineProperty(window,'speechSynthesis',{value:{speaking:true,pending:false,speak:function(u){window.__said.push(u.text)},cancel:function(){window.__hush++}},configurable:true}); window.SpeechSynthesisUtterance=function(t){this.text=t}; }catch(e){}"
                        "try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    seen=[]
    def handle(route):
        body=json.loads(route.request.post_data); seen.append(body)
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':reply(body)}}]}))
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    check('no tip on the map without a model',pg.evaluate("document.getElementById('cxTip').hidden"))
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")
    pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    # 2. daily tip
    pg.wait_for_function("document.querySelector('#cxTip .cx-body')&&/strumming arm/.test(document.getElementById('cxTip').textContent)",timeout=10000)
    check('daily tip shows on the map',True)
    tipreq=[s for s in seen if "Today's tip" in s['messages'][-1]['content']]
    check('tip request carries the coach notes and the tip instructions',len(tipreq)==1 and 'practice time: 15 minutes a day' in tipreq[0]['messages'][0]['content'] and 'THIS REQUEST' in tipreq[0]['messages'][0]['content'])
    check('tip: links become buttons, answer buttons are dropped',pg.evaluate("!!document.querySelector('#cxTip .co-link')&&!document.querySelector('#cxTip .co-choice')&&!/choices/.test(document.getElementById('cxTip').textContent)"))

    n=len(seen); pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='map'"); pg.wait_for_selector('#cxTip .cx-body'); pg.wait_for_timeout(300)
    check('one tip a day: coming back to the map does not ask again',len(seen)==n and pg.evaluate("JSON.parse(localStorage.getItem('fretroad-v1')).coach.tip.day===ymd(new Date())"))
    pg.locator('#cxTip .btn',has_text='Hide tips').click()
    check('tips can be hidden',pg.evaluate("document.getElementById('cxTip').hidden&&coachMem().tipOff===true"))
    # 1. explain a lesson step
    pg.evaluate("location.hash='stop-1'"); pg.wait_for_selector('#v-level:not([hidden])')
    pg.evaluate("showLesson(0)")
    check('lesson has an Ask the coach button when a model is set up',pg.is_visible('#lAsk'))
    pg.click('#lAsk'); pg.wait_for_function("/twelve frets/.test(document.getElementById('lCoach').textContent)",timeout=10000)
    u=seen[-1]['messages'][-1]['content']
    check('lesson explain sends the step text',seen[-1]['messages'][-1]['role']=='user' and 'Explain this lesson step' in u and 'Step 1 of' in u,u[:200])
    pg.click('#lNext')
    check('moving on clears the explanation',pg.evaluate("document.getElementById('lCoach').hidden"))
    # 1+3. quiz: explain, then the mistake review
    pg.evaluate("location.hash='quiz-1'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    def answer_wrong():
        pg.evaluate("""(function(){ var q=Q.queue[Q.i]; if(q.choices&&q.choices.length){ var i=q.choices.findIndex(function(c){return !c.ok}); pickChoice(i<0?0:i); }
          else if(q.kind==='click'){ var s=q.click.s, f=0; while(pcOf(s,f)===q.click.pc) f++; onCellQ(s,f); }
          else if(q.kind==='clicks'){ var w=(q.seq[0]+1)%12, s=0,f=0; while(pcOf(s,f)!==w) f++; onCellQ(s,f); var k=0; while(!Q.answered&&k<20){ var want=q.seq[q.k]; var ss=0,ff=0; while(pcOf(ss,ff)!==want) ff++; onCellQ(ss,ff); k++; } }
          else settle(false); })()""")
    answer_wrong()
    check('after an answer: Ask the coach why',pg.locator('#qActs .btn',has_text='Ask the coach why').count()==1)
    pg.locator('#qActs .btn',has_text='Ask the coach why').click(); pg.wait_for_function("/notes repeat/.test(document.getElementById('qCoach').textContent)",timeout=10000)
    u=seen[-1]['messages'][-1]['content']
    check('quiz explain sends the question, the right answer and what was picked','Question:' in u and ('I answered:' in u or 'I got it wrong' in u),u[:300])
    pg.locator('#qActs .btn.primary').click()
    check('next question clears it',pg.evaluate("document.getElementById('qCoach').hidden"))
    for i in range(40):
        if pg.is_visible('#qResult'): break
        if not pg.evaluate('Q.answered'): answer_wrong()
        pg.locator('#qActs .btn.primary').click()
    check('quiz finished',pg.is_visible('#qResult'))
    rb=pg.locator('#qResult .cx-review .btn')
    check('result offers a 5-minute drill for the misses',rb.count()==1 and 'misses' in rb.inner_text(),rb.all_inner_texts())
    rb.click(); pg.wait_for_function("/A string/.test(document.querySelector('#qResult .cx-ans').textContent)",timeout=10000)
    u=seen[-1]['messages'][-1]['content']
    check('drill request lists the missed questions','missed these questions' in u and '1) ' in u)
    check('drill links to the stop and hides the notes block',pg.evaluate("!!document.querySelector('#qResult .cx-ans .co-link')&&!/remember|struggles/.test(document.querySelector('#qResult .cx-ans').textContent)"))
    check('a pattern from the drill is remembered',pg.evaluate("coachMem().facts.some(function(f){return f.t==='struggles: notes on the A string'})"))
    # 4, 5, 6, 7 on the coach screen
    pg.evaluate("location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])')
    idle="!CO.busy&&!document.querySelector('#coMsgs .wait')"
    check('read aloud toggle shown',pg.is_visible('#cxSpeak'))
    pg.click('#cxSpeak')
    check('read aloud on, saved for this player',pg.evaluate("coachMem().speak===true&&document.getElementById('cxSpeak').getAttribute('aria-pressed')==='true'"))
    check('tip option reflects hidden tips',not pg.is_checked('#cxTipOn'))
    pg.check('#cxTipOn')
    check('tips back on',pg.evaluate("coachMem().tipOff===false"))
    pg.locator('#cxWeek .btn',has_text='Make my week plan').click(); pg.wait_for_function(idle,timeout=10000)
    check('week plan saved',pg.evaluate("coachMem().week&&coachMem().week.days.length===7&&coachMem().week.start===ymd(new Date())"))
    last=pg.locator('#coMsgs .co-msg.coach').last
    check('week block hidden from the chat, with a note',not '```' in last.inner_text() and 'Plan saved as your daily routine' in last.inner_text() and '"days"' not in last.inner_text())
    check('week card lists 7 days, today with its steps and a warm-up link',pg.locator('#cxWeek .cx-days li').count()==7 and pg.locator('#cxWeek li.today .co-link').count()>=1)
    check('today is ticked off by the Daily warm-up',pg.evaluate("document.querySelector('#cxWeek li.today').classList.contains('done')&&document.querySelector('#cxWeek li.today .cx-tick').disabled"))
    said=pg.evaluate("window.__said.join(' ')")
    check('reply read aloud without the hidden block',('Here is your week' in said) and '```' not in said and '"days"' not in said,said[:200])
    pg.fill('#coIn','hello'); pg.click('#coSend'); pg.wait_for_function(idle,timeout=10000)
    check('the plan and its progress go to the model',"This week's plan (started" in seen[-1]['messages'][0]['content'] and 'done today' in seen[-1]['messages'][0]['content'])
    start=pg.evaluate("coachMem().week.start")
    pg.evaluate("coachMem().week.start=(function(){var d=new Date(); d.setDate(d.getDate()-1); return ymd(d);})(); persist(); cxCardDraw();")
    pg.locator('#cxWeek .btn',has_text='Adjust to my takes').click(); pg.wait_for_function(idle,timeout=10000)
    w=pg.evaluate("coachMem().week")
    check('an update keeps the week\'s start day and replaces the days',w['days'][1]['focus']=='Faster changes' and w['start']!=start and w['goal'].endswith('96 bpm'),w['start'])
    check('update noted under the reply','Plan updated. Your Daily routine follows it' in pg.locator('#coMsgs .co-msg.coach').last.inner_text())
    check('yesterday without practice shows as missed, with a tick button',pg.evaluate("var li=document.querySelector('#cxWeek .cx-days li'); li.classList.contains('missed')&&!li.querySelector('.cx-tick').disabled"))
    pg.locator('#cxWeek .cx-days li').first.locator('.cx-tick').click()
    check('a missed day can be ticked by hand',pg.evaluate("document.querySelector('#cxWeek .cx-days li').classList.contains('done')"))
    # 5. song-to-chart
    pg.fill('#cxSongIn','Campfire Song by The Testers'); pg.click('#cxDraft'); pg.wait_for_function(idle,timeout=10000)
    check('song name sent to the coach','Draft the chord chart for "Campfire Song by The Testers"' in seen[-1]['messages'][-1]['content'])
    card=pg.locator('#coMsgs .co-msg.coach').last.locator('.cx-chart')
    check('draft chart card shown, no plain setup card',card.count()==1 and pg.locator('#coMsgs .co-msg.coach').last.locator('.co-plan:not(.cx-chart)').count()==0)
    check('chart card shows capo, tempo, strum and sections, drops bad chords',all(x in card.inner_text() for x in ['capo 2','96 bpm','strum D-DU-UDU','Verse: G D Em C','Chorus: C G D D']) and 'Xyz' not in card.inner_text(),card.inner_text())
    card.locator('.btn',has_text='Save to my Songs').click()
    s=pg.evaluate("(function(){ var s=songsList()[0], ch=parseChart(s.text,s.title); return {title:s.title,seq:ch.seq,capo:ch.capo,an:s.an,strum:s.strum,secs:ch.sections.map(function(x){return x.name})}; })()")
    check('saved to Songs as a chart the importer reads',s['title']=='Campfire Song' and s['seq']==['G','D','Em','C','C','G','D','D','Em','C'] and s['capo']==2 and s['an']['bpm']==96 and s['strum']=='D-DU-UDU',s)
    check('unknown section names still read as sections',s['secs'][-3:]==['Verse','Chorus','Interlude, Breakdown'],s['secs'])
    check('button turns into Play along',card.locator('.btn.primary').inner_text()=='Play along')
    card.locator('.btn',has_text='Practise it here').click()
    pl=pg.evaluate("({title:CO.plan.title,capo:CO.plan.capo,target:CO.plan.target,strum:CO.plan.strum,chords:ctChordsText(CO.plan.chords,CO.plan.bpc)})")
    check('practise here fills the setup',pl['title']=='Campfire Song' and pl['capo']==2 and pl['target']==96 and pl['strum']=='D-DU-UDU' and pl['chords'].startswith('G D Em C'),pl)
    check('song list in the setup includes the new song',pg.evaluate("[].some.call(document.querySelectorAll('#coSong option'),function(o){return o.textContent==='Campfire Song'})"))
    # 6. recap
    pg.evaluate("""(function(){ var M=coachMem(), now=Date.now(), D=864e5;
      M.log=[{d:now-9*D,title:'G C D G',bpm:60,sd:34,mean:60,clean:false,issue:'',ch:[{p:'G → C',m:180,n:4}]},
             {d:now-8*D,title:'G C D G',bpm:66,sd:30,mean:50,clean:true,issue:'',ch:[{p:'G → C',m:170,n:4}]},
             {d:now-2*D,title:'G C D G',bpm:72,sd:20,mean:20,clean:true,issue:'',ch:[{p:'G → C',m:60,n:4}]},
             {d:now-1*D,title:'G C D G',bpm:78,sd:16,mean:10,clean:true,issue:'',ch:[{p:'G → C',m:20,n:4}]}]; persist(); cxCardDraw(); })()""")
    rec=pg.inner_text('#cxRecapBody') if pg.evaluate("document.getElementById('cxRecap').open=true") else pg.inner_text('#cxRecapBody')
    check('recap: G to C change trend in plain words','Your G to C change went from 175 ms late to 40 ms late.' in rec,rec)
    check('recap: steadiness and best clean tempo','±32 ms → ±18 ms' in rec and 'at 78 bpm (up from 66)' in rec,rec)
    pg.locator('#cxRecapBody .btn').click(); pg.wait_for_function(idle,timeout=10000)
    check('recap sent to the coach as text',seen[-1]['messages'][-1]['content'].startswith('My practice week in numbers'))
    # 7. read aloud cleanup
    pg.evaluate("window.__said=[]"); pg.fill('#coIn','read this to me'); pg.click('#coSend'); pg.wait_for_function(idle,timeout=10000)
    said=pg.evaluate("window.__said.join(' ')")
    check('speech: units spelled out, code skipped, choices read as options','18 milliseconds' in said and 'beats per minute' in said and 'e|--0--|' not in said and 'You can answer: Again, Slower.' in said,said)
    h=pg.evaluate("window.__hush"); pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    check('leaving the coach stops the voice',pg.evaluate("window.__hush")>h)
    pg.evaluate("coachMem().speak=false; persist()")
    pg.evaluate("window.__said=[]; location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])'); pg.fill('#coIn','read this to me'); pg.click('#coSend'); pg.wait_for_function(idle,timeout=10000)
    check('nothing is read when the toggle is off',pg.evaluate("window.__said.length===0"))
    # forget everything also drops the plan and the tip
    pg.evaluate("document.getElementById('coMem').open=true"); pg.click('#coMemClear'); pg.click('#coMemClear')
    check('forget everything clears the week plan and tip',pg.evaluate("!coachMem().week&&!coachMem().tip"))
    pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(200)
    check('fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=392"))
    check('no audio ever sent: requests are text only',all(isinstance(m['content'],str) for s in seen for m in s['messages']))
    check('no page errors',not errs,errs)
    b.close()
print('ui_coach_extras: '+('ALL PASS' if all(res) else str(res.count(False))+' FAILED'))
