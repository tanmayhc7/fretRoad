"""Whole-app bug hunt: regression checks for the main findings. Prints OK or BUG per line. Run: python3 tests/ui_whole_hunt_qa.py"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
URL='file://'+os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/index.html'
R=list(range(1,16)); FS=[20,21,22,23,24,25]
BASE={'done':[1,2,3],'passed':[1,2,3],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[],'log':[],'seen':1,'tipOff':True}}
AIC={'provider':'openai','vals':{'openai':{'base':'https://models.example.test/v1','model':'m','key':'TYPED-KEY'}}}
bad=[]
def out(n,ok,x=''): bad.append(n) if not ok else None; print(('OK  ' if ok else 'BUG ')+n,'' if ok else x,flush=True)
WRONG="var q=Q.queue[Q.i]; pickChoice(q.choices.findIndex(function(c){return !c.ok})); 0"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); errs=[]
    def page(save=None,h='',width=1280,reply='ok',status=200,raw=None,tz=None,now=None):
        c=b.new_context(viewport={'width':width,'height':900},**({'timezone_id':tz} if tz else {})); s=raw if raw is not None else json.dumps(dict(BASE,**(save or {})))
        c.add_init_script("window.__FRETROAD_TEST={};if(!localStorage.getItem('fretroad-v1')){localStorage.setItem('fretroad-v1',%s);localStorage.setItem('fretroad-ai',%s)}"%(json.dumps(s),json.dumps(json.dumps(AIC))))
        seen=[]
        def model(r):
            H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
            if r.request.method=='OPTIONS': return r.fulfill(status=204,headers=H)
            seen.append((r.request.url,dict(r.request.headers),r.request.post_data)); r.fulfill(status=status,content_type='application/json',headers=H,body=json.dumps({'choices':[{'message':{'content':reply}}]}))
        c.route('https://*.test/**',model); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)))
        if now: g.clock.set_fixed_time(now)
        g.goto(URL+h); g.wait_for_function("typeof cqMake==='function'"); g.wait_for_timeout(200); g.seen=seen; return g
    def imp(g,o): g.evaluate("s=>{importProgress(new File([s],'x.json'));return 0}",json.dumps(o)); g.wait_for_timeout(500)
    # ---- backup and AI setup
    g=page(); evil='<img src=x onerror="window.PWN=1">'; ids=g.evaluate("PRACTICE.map(m=>m.id)")
    imp(g,{'app':'fretroad','progress':dict(BASE,best={i:evil for i in ids},bestTime={ids[0]:evil},pathRuns={i:evil for i in ids},evenBest=evil)}); g.evaluate("location.hash='map';0"); g.wait_for_timeout(200)
    out('import: scores in a file cannot run script',not g.evaluate("window.PWN||0") and g.evaluate("Object.keys(save.best).length")==0)
    imp(g,{'app':'fretroad','progress':BASE,'ai':{'provider':'openai','vals':{'openai':{'base':'https://other.test/v1','model':'m'}}}}); g.evaluate("aiAsk({user:'hi'}).catch(()=>0)")
    out('import: a typed key is not sent to an address from a file',not any('other' in u and 'TYPED-KEY' in str(h) for u,h,_ in g.seen),g.seen[-1:])
    out('export: keys inside an address are left out',g.evaluate("[bkUrlClean('https://me:pw@fn.test/api?code=abc&v=2'),bkUrlClean('http://localhost:11434/v1'),bkUrlClean('gpt')]")==['https://fn.test/api?v=2','http://localhost:11434/v1','gpt'])
    out('openai: no custom temperature for reasoning models',g.evaluate("['gpt-5','gpt-5-mini','o3','openai/gpt-5.1','gpt-4o','llama3'].map(aiTempOk)")==[False]*4+[True]*2)
    r=g.evaluate("""async()=>{AI.timeout=200;var of=fetch;window.fetch=(u,o)=>Promise.resolve(new Response(new ReadableStream({start(k){o.signal.addEventListener('abort',()=>k.error(new DOMException('x','AbortError')))}}),{status:200}));var r=await Promise.race([aiAsk({user:'x'}).then(()=>1,()=>2),new Promise(r=>setTimeout(()=>r(0),2000))]);window.fetch=of;return r}""")
    out('model: an answer that stalls half way times out',r==2,r); g.context.close()
    # ---- coach
    WK={'new':True,'goal':'g','days':[{'focus':'F%d'%i,'minutes':10,'steps':['5 min: x']} for i in range(7)]}; W=json.dumps(WK)
    for n,blk,saved in (('without its closing fence','```week\n'+W,True),('with a comma too many','```week\n'+W[:-1]+',}\n```',True),('cut off','```week\n'+W[:200],False)):
        g=page(reply='Set up.\n'+blk,h='#coach'); g.evaluate("coachSend('yes');0"); g.wait_for_function("!CO.busy"); t=g.locator('#coMsgs .co-msg').last.inner_text()
        out('coach plan '+n+(' is saved' if saved else ': the player is told'),g.evaluate("!!coachMem().week")==saved and (saved or 'could not be saved' in t),t); g.context.close()
    g=page(status=500,h='#coach'); g.evaluate("coachSend('first question');$('#coIn').value='draft two';0"); g.wait_for_function("!CO.busy"); v=g.input_value('#coIn'); out('coach: a failed message and a new draft are both kept','first question' in v and 'draft two' in v,v)
    out('coach: an unknown tempo is not 30 bpm',g.evaluate("[ctNum(null,30,260,0),ctPlan({bpm:null},{target:120}).target]")==[0,120])
    out('coach: bold headings show no asterisks','*' not in g.evaluate("(()=>{var d=document.createElement('div');coachRender(d,'## **Warm-up**\\nPlay');return d.textContent})()")); g.context.close()
    g=page(tz='America/Los_Angeles',now='2026-12-24T04:30:00Z'); out('coach: take dates are the local day','2026-12-23 T' in g.evaluate("coachContext({log:[{d:Date.now()-60000,title:'T',bpm:80,sd:20,mean:null}]})")); g.context.close()
    g=page(h='#sandbox'); r=g.evaluate("['a G chord please','A harmonic minor scale','E minor pentatonic box 2','show me a blues scale in E'].map(s=>{var o=spParse(s);return o?spApply(o):null})")
    out('sandbox prompts: right thing or an honest no','the G chord' in r[0] and r[1] is None and 'E minor pentatonic, box 2' in r[2] and 'E blues' in r[3],r); g.context.close()
    # ---- chords and charts
    g=page()
    r=g.evaluate("""['A9','Am9','C9','Dm9','F/C','G7','Bdim'].map(s=>{var c=parseChord(s),sh=chordShapeOptions(s)[0],n={};sh.frets.forEach((f,i)=>{if(f>=0)n[(LOW_OPEN[i]+f)%12]=1});return [s,sh.frets.join(),Object.keys(n).map(k=>NAMES[k]).join(' ')]})"""); d={x[0]:x[2] for x in r}
    out('chord shapes: 9ths have their 9th and third',('B' in d['A9'].split() and 'C♯' in d['A9'].split()) and ('B' in d['Am9'].split() and 'C' in d['Am9'].split()) and 'E' in d['C9'].split() and 'D' in d['C9'].split(),r)
    r=g.evaluate("t=>parseChart(t,'').seq.map(x=>x.sym||x).join(' ')","T\n| C | % | G | % |\nla la"); out('charts: % repeats the bar',r.split()[:4]==['C','C','G','G'] or r.count('C')>=2,r)
    r=g.evaluate("['Capo: 2','Capo = 2','Capo on 3rd fret'].map(t=>parseChart(t+'\\nG D\\nhi','').capo)"); out('charts: every way to write a capo',r==[2,2,3],r); g.context.close()
    # ---- takes
    g=page()
    r=g.evaluate("""(()=>{function S(o,strum,ts,nB,skip){var m=CT_METERS[ts||'4/4'],a=[];for(var i=0;i<nB;i++) if(!skip(i)) a.push({pos:i,dev:0,t:i*.75,amp:1,v:1,b:i});return ctStats(a,{spb:.75,sub:m.sub||2,bpb:m.bpb,nBeats:nB,plan:{strum:strum,chords:[]},mode:'click',t0:0,prefSub:m.sub})}
      var early=S(0,'','4/4',48,i=>i>=16),sparse=S(0,'','4/4',48,i=>i%4),rest=S(0,'D-DU-UD---DU','12/8',16,i=>i%4===3);return [ctClean(early),ctClean(sparse),rest.missed.length]})()""")
    out('takes: stopping after a third is not clean, one strum a bar can be, 12/8 rests are rests',r==[False,True,0],r)
    out('metronome: stopping takes back the queued clicks',g.evaluate("""(()=>{initAudio();var cut=0,P=OscillatorNode.prototype,e=P.stop;P.stop=function(t){if(t===undefined)cut++;return e.apply(this,arguments)};metroSet('bpm',40);metroSet('subdiv',4);metroStart();metroStop();P.stop=e;return cut})()""")>=3)
    g.evaluate("micStart=micStart;0"); r=g.evaluate("new Promise(r=>{Mic.waiters=[(ok,m)=>r([ok,!!m])];Mic.pending=true;micStop();setTimeout(()=>r('never'),500)})"); out('mic: turned off while starting, the waiter hears about it',r==[False,True],r); g.context.close()
    # ---- map, quizzes, detours
    g=page({'done':R+[16],'passed':R},h='#quiz-16'); g.evaluate("(function(){var i=Q.queue.findIndex(function(q){return q.key==='bSame'}); Q.i=i; Q.queue[i].lesson=[17,1]; renderQ();})()"); g.evaluate(WRONG); g.get_by_role('button',name='Review this in the lesson').click(); g.wait_for_timeout(300)
    out('quiz: a review never points at a locked stop',g.evaluate("!$('#v-level').hidden"),g.evaluate("location.hash"))
    g.evaluate("location.hash='quiz-16';0"); g.wait_for_timeout(200); g.evaluate("document.querySelector('.skip').click();0"); g.wait_for_timeout(200); out('skip link keeps the open screen',g.evaluate("!$('#v-quiz').hidden")); g.context.close()
    A=lambda k,lv:{'k':{k:{'a':2,'m':2,'r':[0,0],'lv':lv,'t':1}},'stop':{},'det':{'n':0}}
    g=page({'done':[1,2],'passed':[1,2],'adapt':A('semisFifth',2)},h='#detour'); r=g.evaluate("[Q.queue.length,new Set(Q.queue.map(q=>JSON.stringify([q.prompt,q.audio,q.board,q.click]))).size]"); out('detour: six different questions',r==[6,6],r); g.context.close()
    g=page({'done':FS,'passed':FS,'adapt':A('bNoSharp',22)}); g.evaluate("adNote('bNoSharp',1,false);0"); out('detour: a practice drill does not move a topic to another stop',g.evaluate("save.adapt.k.bNoSharp.lv")==22 and g.evaluate("adWeak().length")==1)
    r=g.evaluate("['bFretPlace','bBoxMark','bNatClick','timeSig'].map(adTopic)"); out('detour: topics have the right names',r==['frets and fingers','reading chord boxes and tab','note names on the neck','time signatures'],r)
    miss=g.evaluate("Object.keys(QB).filter(k=>!adTopic(k))"); out('detour: every quiz topic has a name',not miss,miss); g.context.close()
    for raw in ('{"done":{}}','{"done":true}','{"done":[1],"passed":{}}','{"done":[1],"passed":[1],"intro":true,"best":5,"chSeen":5}','[]'):
        errs.clear(); g=page(raw=raw); out('a damaged save still opens the map: '+raw[:34],not errs and g.locator('#stoplist .stop').count()>0,errs[:1]); g.context.close()
    # ---- drills
    g=page(h='#practice-strumeighths'); g.wait_for_timeout(200)
    g.evaluate("metroSet('bpm',150);window.PS=[];var o=pkStep;pkStep=function(i,at){PS.push([i,at]);return o(i,at)};__FRETROAD_TEST.ticks.length=0;pkPlay();0"); g.wait_for_function("PS.length>=4",timeout=15000)
    g.evaluate("window.PN=PS.length;metroSet('bpm',151);metroSet('bpm',156);0"); g.wait_for_timeout(1800)
    r=g.evaluate("(()=>{var T=__FRETROAD_TEST.ticks.map(x=>x.t);return PS.slice(PN).filter(x=>x[0]%2===0).map(x=>Math.round(1000*Math.min(...T.map(t=>Math.abs(t-x[1])))))})()"); out('drills: a tempo change keeps the pattern on the clicks',len(r)>1 and max(r[:-1])<=5,r); g.evaluate("pkPause();0")
    g.evaluate("location.hash='practice-electricpickups';0"); g.wait_for_selector('#elLever',state='attached'); g.evaluate("elChoose(0);elHearAll();0"); g.wait_for_timeout(1700); g.evaluate("location.hash='map';0"); g.wait_for_timeout(200); out('pickups: leaving the tour puts your switch position back',g.evaluate("EL.pos[EL.gt]")==0); g.context.close()
    for h in ('#warmup','#coach','#songs'):
        g=page(h=h,width=320); r=g.evaluate("document.documentElement.scrollWidth"); out('phone width 320: '+h+' does not run off the side',r<=320,r); g.context.close()
    for w in (320,402,720):
        g=page(width=w); r=g.evaluate("[$('.tools').getBoundingClientRect().left,$('#home').getBoundingClientRect().right]"); out('phone width %d: the top menu does not scroll under the logo'%w,r[0]>=r[1]-.5,r); g.context.close()
    # ---- findings from the review of the fixes
    g=page(h='#sandbox')
    r=g.evaluate("['A pentatonic box 2 over a D chord','A blues over an E7 chord','the key of A with E and D chords','show me a G chord'].map(s=>spParse(s).key)"); out('sandbox prompts: A as a key, a as an article',r==[9,9,9,7],r)
    r=g.evaluate("[sdInfer('12-bar blues in A: A7 D7 E7'),sdInfer('strum pattern DDUUDU in 6/8 on G')].map(JSON.stringify)"); out('steps: a blues progression plays its chords, 6/8 keeps six strokes','(A7)' in r[0] and 'box 1' not in r[0] and r[1].count('*0.5')==6,r)
    r=g.evaluate("(()=>{var ch=parseChart('Intro: G D\\n\\nVerse\\n| Am | % | F |','x'),s={marks:[10,14]};recMigrate(s,ch);recMigrate(s,ch);return [ch.seq.join(' '),s.marks]})()"); out('recordings: old marks stay on their own chords',r==['G D Am Am F',[6,8,10,12,14]],r)
    r=g.evaluate("parseChart('Pre-Chorus\\nD\\nVerse 1 - Am\\nG C\\nBridge over troubled water','x').sections.map(s=>s.name).join('|')"); out('charts: "Verse 1 - Am" is a heading, a lyric is not',r=='Pre-Chorus|Verse 1 - Am',r)
    r=g.evaluate("cttStrings('G/B',0).map(o=>o.name)"); out('tone: a slash chord is judged by the shape shown','low E' not in r,r)
    r=g.evaluate("(()=>{var a=[],p=ctPlan({chords:'G:8 C:8',bpm:90});for(var i=0;i<88;i+=8)a.push({pos:i,dev:0,t:i*.6667,amp:1,v:1,b:i});return ctClean(ctStats(a,{spb:.6667,sub:2,bpb:4,nBeats:88,plan:p,mode:'click',t0:0}))})()"); out('takes: one strum per two-bar chord can be clean',r is True,r); g.context.close()
    b.close(); out('no page errors',not errs,errs[:3])
print('ALL OK' if not bad else 'BUGS: '+', '.join(bad)); sys.exit(1 if bad else 0)
