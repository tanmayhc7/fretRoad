"""AI coach: timing analysis of synthetic takes (strums placed to the millisecond against a click), the coach screen, the tempo
ladder, a recorded take with a fake microphone, and the chat with a mocked model. Run: python3 tests/ui_coach.py"""
import os, json, wave
import numpy as np
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE); D=HERE+'/out/'; os.makedirs(D,exist_ok=True)
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
# a fake microphone: C chord strums every half second for 40 s
SR=44100; x=np.zeros(SR*40); t=np.arange(int(SR*.45))/SR
for k in range(80):
    for j,m in enumerate([48,52,55,60,64]):
        f=440*2**((m-69)/12); s=sum(a*np.sin(2*np.pi*f*h*t) for h,a in ((1,1),(2,.5),(3,.3),(4,.2),(6,.1)))*np.exp(-t*5)*(1-np.exp(-t*800))*.1
        o=int((k*.5+j*.008)*SR); x[o:o+len(s)]+=s[:len(x)-o]
w=wave.open(D+'coach_strums.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767).astype('<i2').tobytes()); w.close()
SYNTH="""window.__synth=function(o){
  var sr=32000,spb=60/o.bpm,T0=1,lat=.05,n=o.beats,x=new Float32Array(Math.round(sr*(T0+n*spb+1.5))),seed=7;
  function rnd(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
  var CH={G:[43,47,50,55,59,67],C:[48,52,55,60,64],D:[50,57,62,66],Em:[40,47,52,55,59,64]};
  function strum(t,ms,amp){ ms.forEach(function(m,j){ var f=440*Math.pow(2,(m-69)/12),o=Math.round((t+j*.008)*sr),L=Math.round(sr*.6),P=[];
    for(var h=1;h<=24;h++){ var fh=f*h*Math.sqrt(1+.00006*h*h); if(fh>4500) break; P.push([2*Math.PI*fh/sr,1/h,1.2+.25*h,rnd()*6.28]); }
    for(var i=0;i<L&&o+i<x.length;i++){ var tt=i/sr,v=0; for(var q=0;q<P.length;q++) v+=P[q][1]*Math.sin(P[q][0]*i+P[q][3])*Math.exp(-P[q][2]*tt); if(i<sr*.003) v+=(rnd()-.5)*1.2*(1-i/(sr*.003)); x[o+i]+=v*amp*.12*Math.min(1,tt/.001); } }); }
  function tick(t){ var o=Math.round(t*sr); for(var i=0;i<sr*.03&&o+i<x.length;i++){ var tt=i/sr; x[o+i]+=Math.sin(2*Math.PI*4400*tt)*.3*Math.min(1,tt/.003)*Math.exp(-tt/.008); } }
  var plan=ctPlan({chords:'G C D Em',bpm:o.bpm,practice:o.bpm});
  for(var k=0;k<n;k++){ tick(T0+k*spb+lat); var d=o.dev(k); if(d===null) continue; strum(T0+k*spb+lat+d,CH[ctChordAt(plan,k).sym],1); }
  for(var i=0;i<x.length;i++) x[i]+=(rnd()-.5)*.002;
  return ctAnalyze({x:x,sr:sr},{mode:o.mode||'click',spb:spb,beatT0:T0,nBeats:n,lat:lat,calibrated:true,plan:plan,setBpm:o.bpm}).then(function(S){
    return {n:S.n,sub:S.sub,mean:S.mean*1000,sd:S.sdLocal*1000,drift:S.drift*1000,bpm:S.playedBpm,missed:S.missed,clean:S.clean,kinds:S.findings.filter(function(f){return f.sev>0}).map(function(f){return f.kind}),
      change:S.change?(S.change.mean-S.change.others)*1000:0,summary:ctSummaryText(S,plan,1,null,ctLadderNext(plan,S))}; });
};"""
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'songs':[{'id':'s1','title':'Invented Tune','text':"Invented Tune\n\n[Verse]\nAm\nla la la la\nG\nla la\n"}]}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+D+'coach_strums.wav'])
    ctx=b.new_context(viewport={'width':1280,'height':900},permissions=['microphone'])
    ctx.add_init_script("window.__FRETROAD_TEST={}; try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(SAVE)))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    seen=[]; reply={'text':'Hi! Try [[open:songs|the Songs screen]] and [[open:evil|bad link]]. <img src=x onerror="window.__pwned=1">\n\n```json\n{"title":"Test Song","chords":["G:4","D:4","Em:8"],"target":140,"timeSig":"3/4"}\n```'}
    def handle(route):
        seen.append(json.loads(route.request.post_data))
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':reply['text']}}]}))
    ctx.route('https://models.example.test/**',handle)
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])'); pg.evaluate("(function(){"+SYNTH+"})()")
    # ---- the measuring engine ----
    run=lambda js: pg.evaluate("window.__synth("+js+")")
    a=run("{bpm:90,beats:32,dev:function(){return 0}}")
    check('perfect take: every strum found',a['n']>=31,a['n'])
    check('perfect take: steady within 12 ms',a['sd']<12,a['sd'])
    check('perfect take: about on the click',abs(a['mean'])<12,a['mean'])
    check('perfect take counts as clean',a['clean'])
    l=run("{bpm:90,beats:32,dev:function(){return 0.025}}")
    check('25 ms late is measured within 5 ms',abs((l['mean']-a['mean'])-25)<5,(l['mean'],a['mean']))
    check('late take is reported as behind the click','offset' in l['kinds'],l['kinds'])
    d=run("{bpm:90,beats:32,dev:function(k){return -k*0.0025}}")
    check('speeding up shows as drift ahead',d['drift']<-45 and 'drift' in d['kinds'],(d['drift'],d['kinds']))
    c=run("{bpm:90,beats:32,dev:function(k){return k%4===0?0.04:0}}")
    check('late chord changes are found',c['change']>25 and 'change' in c['kinds'],(c['change'],c['kinds']))
    m=run("{bpm:90,beats:32,dev:function(k){return (k===9||k===21)?null:0}}")
    check('missed beats are listed',m['missed']==[9,21],m['missed'])
    f=run("{bpm:90,beats:32,mode:'free',dev:function(k){return -k*(60/90)*0.06}}")
    check('no click: the faster tempo is found',abs(f['bpm']-95.7)<1.5 and 'tempo' in f['kinds'],(f['bpm'],f['kinds']))
    check('summary for the model is text with the numbers','Against the click' in a['summary'] and 'Take 1' in a['summary'] and len(a['summary'])<4000)
    # ---- plan and ladder ----
    lad=pg.evaluate("(function(){var p=ctPlan({bpm:140}); var up=ctLadderNext(p,{clean:true,n:40,sdLocal:.01}); var stay=ctLadderNext(p,{clean:false,n:40,sdLocal:.032}); var down=ctLadderNext(ctPlan({practice:80},p),{clean:false,n:40,sdLocal:.06}); return [p.start,p.step,p.bpm,up.bpm,stay.bpm,down.bpm]})()")
    check('fast song: ladder starts at 60 and climbs after a clean take',lad[:4]==[60,10,60,70],lad)
    check('ladder stays after a close take and steps down after a rough one',lad[4]==60 and lad[5]==70,lad)
    pj=pg.evaluate("ctPlanFromText('ok\\n```json\\n{\"practice\":72}\\n```')")
    check('model can change only the next tempo',pj=={'practice':72},pj)
    check('tab in a code fence stays in the reply, the setup block does not',pg.evaluate("ctStripPlan('Lick:\\n```\\ne|--5--|\\n```\\nok\\n```json\\n{\\\"practice\\\":72}\\n```')")=='Lick:\n```\ne|--5--|\n```\nok')
    check('chords with beats parse',pg.evaluate("JSON.stringify(ctParseChords('G:8 D Em7 Xyz',4))")=='[{"sym":"G","beats":8},{"sym":"D","beats":4},{"sym":"Em7","beats":4}]')
    # ---- coach screen ----
    pg.click('#aiBtn'); pg.wait_for_selector('#v-coach:not([hidden])')
    check('coach screen opens from the header',pg.evaluate("location.hash")=='#coach')
    check('welcome and starter buttons',pg.locator('#coMsgs .co-msg').count()==1 and pg.locator('#coStarts .btn').count()==5)
    check('without a model the chat explains how to plug one in',pg.evaluate("!document.getElementById('coNoAI').hidden"))
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}}); coachRefreshAI()")
    pg.fill('#coIn','I have never played before. Make me a plan.'); pg.click('#coSend')
    pg.wait_for_function("document.querySelectorAll('#coMsgs .co-msg.coach').length>=2&&!document.querySelector('#coMsgs .wait')",timeout=10000)
    body=seen[-1]; sysm=body['messages'][0]['content']
    check('instructions are sent as the system prompt','expert guitarist' in sysm and 'Never held a guitar' in sysm and 'FRETROAD RIGHT NOW' in sysm,sysm[:200])
    check('drills are offered as link targets','practice-playstrum' in sysm)
    check('the user message is sent',body['messages'][-1]=={'role':'user','content':'I have never played before. Make me a plan.'},body['messages'][-1])
    check('model text shown as text, never markup',pg.evaluate("!window.__pwned&&!document.querySelector('#coMsgs img')"))
    md=pg.evaluate("(function(){var d=document.createElement('div'); coachRender(d,'# Plan\\n\\n**Week 1** <b>x</b>\\n- one'); return [d.querySelectorAll('b').length,d.querySelector('b').textContent,d.textContent]})()")
    check('light markdown: bold and headings as bold text, bullets, no markup from the model',md[0]==2 and md[1]=='Plan' and '<b>x</b>' in md[2] and '• one' in md[2],md)
    check('known link becomes a button, unknown one does not',pg.locator('#coMsgs .co-link').count()==1 and pg.locator('#coMsgs .co-link').inner_text()=='the Songs screen')
    check('JSON block is hidden from the text',pg.evaluate("!/\\\"chords\\\"/.test(document.getElementById('coMsgs').textContent.replace(/Suggested setup[^]*/,''))"))
    pg.click('#coMsgs .co-plan .btn')
    check('setup applied from the coach',pg.evaluate("[CO.plan.title,CO.plan.timeSig,CO.plan.target,CO.plan.start,CO.plan.bpm,document.getElementById('coChords').value].join('|')")=='Test Song|3/4|140|60|60|G D Em:8',pg.evaluate("JSON.stringify(CO.plan)"))
    check('ladder rungs drawn from 60 to 140',pg.evaluate("[].map.call(document.querySelectorAll('.co-rung'),function(b){return +b.textContent})")==[60,70,80,90,100,110,120,130,140])
    pg.evaluate("window.__realAsk=aiAsk; aiAsk=function(){ return Promise.reject(new Error('offline')); }; CO.takes.push({n:9,bpm:60,summary:'Take 9 report',sent:false}); coachSendTake(CO.takes[CO.takes.length-1])"); pg.wait_for_timeout(100)
    check('a take report that failed to send can be sent again',pg.evaluate("var t=CO.takes.pop(), r=!t.sent&&!document.getElementById('coAsk').hidden&&!/Take 9 report/.test(document.getElementById('coMsgs').textContent); aiAsk=window.__realAsk; document.getElementById('coAsk').hidden=true; r"))
    pg.click('#coFaster'); check('tempo steps up by the ladder step',pg.evaluate("CO.plan.bpm")==70); pg.click('#coSlower')
    pg.click('#coStarts .btn >> nth=2'); pg.wait_for_function("!document.querySelector('#coMsgs .wait')&&!CO.busy",timeout=10000)
    check('conversation history goes with the next message',len(seen[-1]['messages'])==4 and seen[-1]['messages'][2]['role']=='assistant',[m['role'] for m in seen[-1]['messages']])
    # ---- a recorded take with the fake microphone ----
    reply['text']='Nice take. Keep the arm moving.'
    pg.evaluate("CO.plan=ctPlan({chords:'C',timeSig:'4/4',beatsPerChord:4,target:120,practice:120,takeSeconds:15,guide:'free'}); coachFormFromPlan()")
    pg.click('#coRec'); pg.wait_for_selector('#coLive:not([hidden])',timeout=8000)
    check('live view shows the chord and the count',pg.evaluate("/Count-in|Get ready|Bar/.test(document.getElementById('coCount').textContent)"))
    pg.wait_for_selector('#coRes:not([hidden])',timeout=40000)
    tk=pg.evaluate("(function(){var t=CO.takes[0]; return t&&{n:t.S.n,beats:t.S.nBeats,sub:t.S.sub,bpm:t.S.playedBpm,tiles:document.querySelectorAll('#coTiles .co-tile').length,find:document.querySelectorAll('#coFind li').length,audio:!!document.getElementById('coAudio').src}})()")
    check('take measured from the microphone (no click: the player keeps time)',tk and tk['n']>=20,tk)
    check('strums every half second heard as quarter notes at 120 bpm',tk and tk['sub']==1 and abs(tk['bpm']-120)<1.5,tk)
    check('report shows tiles, findings and a recording to play back',tk and tk['tiles']>=4 and tk['find']>=1 and tk['audio'],tk)
    pg.wait_for_function("!CO.busy&&!document.querySelector('#coMsgs .wait')",timeout=10000)
    check('take report sent to the coach as text',seen[-1]['messages'][-1]['content'].startswith('Take 1') and 'audio' not in json.dumps(seen[-1]).lower().replace('never audio','').replace('audio delay',''),seen[-1]['messages'][-1]['content'][:80])
    check('coach answer to the take shown',pg.evaluate("/Keep the arm moving/.test(document.getElementById('coMsgs').textContent)"))
    check('tempo ladder decision shown',len(pg.inner_text('#coLadNext'))>10)
    check('take listed in the session',pg.locator('#coTakes .co-take').count()==1)
    # ---- calibration without speakers to hear ----
    pg.click('#coCal'); pg.wait_for_function("!document.getElementById('coCal').disabled",timeout=15000)
    check('calibration explains when it cannot hear the clicks',pg.evaluate("/could not hear|unevenly|Calibrated|delay/.test(document.getElementById('coCalMsg').textContent)"))
    # ---- new session wipes everything ----
    pg.click('#coNew')
    check('new session clears chat, takes and setup',pg.evaluate("CO.takes.length===0&&CO.msgs.length===0&&document.querySelectorAll('#coMsgs .co-msg').length===1&&CO.plan.title===''&&document.getElementById('coRes').hidden"))
    # ---- from a song ----
    pg.goto(URL+'#jam-s1'); pg.wait_for_timeout(400); pg.click('#jCoach'); pg.wait_for_selector('#v-coach:not([hidden])')
    check('coach me on this song starts a session with that song',pg.evaluate("CO.plan.title==='Invented Tune'&&document.getElementById('coChords').value==='Am G'"),pg.evaluate("JSON.stringify(CO.plan)"))
    pg.goto(URL+'#songs'); pg.wait_for_timeout(300); pg.click('#coachStartBtn'); pg.wait_for_selector('#v-coach:not([hidden])')
    check('songs screen starts a fresh coach session',pg.evaluate("CO.plan.title===''&&CO.msgs.length===0"))
    pg.set_viewport_size({'width':390,'height':800}); pg.wait_for_timeout(200)
    check('fits a phone screen',pg.evaluate("document.documentElement.scrollWidth<=392"),pg.evaluate("document.documentElement.scrollWidth"))
    pg.screenshot(path=D+'coach_phone.png',full_page=True); pg.set_viewport_size({'width':1280,'height':900})
    check('no page errors',not errs,errs)
    b.close()
print('ui_coach:',('ALL PASS' if all(res) else 'FAILURES'))
