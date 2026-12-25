"""Third whole-app bug hunt (2026-12-25): regression checks. Prints OK or BUG per line. Run: python3 tests/ui_whole_hunt3_qa.py"""
import functools, http.server, json, os, re, sys, threading
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/index.html'
ALL=list(range(1,26))
BASE={'done':ALL,'passed':ALL,'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[],'log':[],'seen':1,'tipOff':True}}
SONG={'id':'s1','title':'S','text':'C G Am F\nla la la la'}
# a fake microphone reading, fed straight to the note listener
FEED="""(o)=>{ var rows=o.rows,got=[]; Mic.on=true; Mic.gate=.006; clearInterval(NI.timer); NI.cb=n=>got.push(n.midi); var t=performance.now()+(o.at||0);
 rows.forEach(r=>{ for(var k=0;k<r[2];k++){ t+=40; niFeed({rms:r[1],note:r[0]===null?null:{midi:r[0],pc:r[0]%12,cents:0,name:'x',clarity:1}},t); } }); Mic.on=false; return got; }"""
# two tabs share a save over http; from file:// Chromium does not always pass it on
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
SRV=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=ROOT)); threading.Thread(target=SRV.serve_forever,daemon=True).start()
WEB='http://127.0.0.1:%d/index.html'%SRV.server_address[1]
bad=[]
def out(n,ok,x=''): bad.append(n) if not ok else None; print(('OK  ' if ok else 'BUG ')+n,'' if ok else x,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']); errs=[]
    def ctx(save=None,width=1280,height=900,extra='',**kw):
        c=b.new_context(viewport={'width':width,'height':height},**kw)
        c.add_init_script("window.__FRETROAD_TEST={};if(!localStorage.getItem('fretroad-v1'))localStorage.setItem('fretroad-v1',%s);%s"%(json.dumps(json.dumps(dict(BASE,**(save or {})))),extra)); return c
    def op(c,h='',q='',url=URL):
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); g.goto(url+q+h); g.wait_for_timeout(400); return g
    def page(save=None,h='',**kw): return op(ctx(save,**kw),h)

    # ---- two tabs, one player ----
    c=ctx({'passed':[1,2,3],'done':[1,2,3]}); a=op(c,url=WEB); z=op(c,url=WEB)
    z.evaluate("()=>{save.passed.push(4);save.done.push(4);save.neck={c:{'3,2':{b:1,d:1,t:1,a:1,m:0}}};persist()}"); 
    try: a.wait_for_function('save.passed.length===4',timeout=5000)
    except Exception: pass
    a.evaluate("()=>{save.lefty=false;persist()}")
    r=a.evaluate("()=>{var s=JSON.parse(localStorage.getItem('fretroad-v1'));return [s.passed.length,!!(s.neck&&s.neck.c['3,2'])]}"); out('two tabs: a save in the first keeps what the second saved',r==[4,True],r); c.close()
    # ---- tester build ----
    prof=json.dumps({'active':'p1','list':[{'id':'p1','name':'Ann','color':0},{'id':'p2','name':'Bob','color':1}]})
    c=ctx(extra="if(!localStorage.getItem('fretroad-profiles')){localStorage.setItem('fretroad-profiles',%s);localStorage.setItem('fretroad-v1-p2','{\"done\":[1]}')}"%json.dumps(prof)); g=op(c,q='?tester=1')
    g.evaluate("()=>{profileSwitch('p2');profileRemove('p2')}"); g.wait_for_timeout(300)
    r=g.evaluate("()=>[JSON.parse(localStorage.getItem('fretroad-profiles')).active,JSON.parse(localStorage.getItem('fretroad-profiles')).list.length,!!localStorage.getItem('fretroad-v1-p2')]"); out('tester build leaves the real players alone',r==['p1',2,True],r); c.close()

    g=page()
    # ---- the note listener ----
    g.evaluate("()=>{initAudio()}")
    r=g.evaluate(FEED.replace("var t=","niReset();NI.old=[];niMute(100,[64]);var t="),{'at':300,'rows':[[64,.05,10],[64,.03,10],[64,.02,10]]}); out('listener: the ring of a note the app played is not an answer',r==[],r)
    r=g.evaluate(FEED.replace("var t=","niReset();NI.old=[];niMute(100,[64]);var t="),{'at':300,'rows':[[64,.03,5],[64,.02,5],[64,.09,10]]}); out('listener: the same note plucked again is an answer',r==[64],r)
    r=g.evaluate(FEED.replace("var t=","niReset();NI.old=[];niMute(100,[64]);var t="),{'at':300,'rows':[[64,.02,5],[67,.05,10]]}); out('listener: another note over the ring is an answer',r==[67],r)
    # ---- charts ----
    r=g.evaluate("['Strum: D D D D\\nC G\\nhi there','Strumming pattern: D DU UDU\\nC G\\nhi there'].map(t=>parseChart(t,'').seq.join(' '))"); out('charts: a strum line is not chords',r==['C G','C G'],r)
    r=g.evaluate("['D C G G','F G Am C','C G Am F','F#m D A E','G D Em C','Am G F G'].map(t=>parseChart(t+'\\nla la la la','').keyGuess).join(' ')"); out('charts: guessed keys fit the chords',r=='G C C A G Am' or r=='G C C F#m G Am',r)
    # ---- step demos ----
    demo="t=>{var i=sdInfer(t);return i?i.demo+' # '+i.note:null}"
    for t,w in (('Slide from the 5th fret up to the 9th fret on the G string','G5 G9/'),('Slide from the 7th fret down to the 5th fret on the D string','D5 D7/'),('Pull off from the 8th fret with your pinky to the 5th fret on the high E string','e8 e5p'),
                ('Hammer-on from the 5th fret (index) to the 8th fret (ring) on the B string','B5 B8h'),('Change G to C, one strum per bar','G: (G)*4 | C: (C)*4'),('Two strums each on Am and Dm','Am: (Am)*2 (Am)*2 |')):
        r=g.evaluate(demo,t); out('demo: '+t,bool(r) and w in r,r)
    r=g.evaluate(demo,'Fingerpick C with the P-I-M-A pattern'); out('demo: P-I-M-A is not an A chord','A:' not in r,r)
    r=g.evaluate(demo,'String skipping from the E to the D string'); out('demo: "E to the D string" is not an E chord',not r or '(E)' not in r,r)
    r=g.evaluate(demo,'Slide into the 12th fret on the high E string'); out('demo: a guessed fret is said','e10 e12/' in r and 'fret 10' in r,r)
    r=g.evaluate("()=>{var f=()=>sdParse('60 bpm; (D)*4').phrases[0].ev[0].notes.map(n=>(OPEN[n.s]+n.f)%12).sort().join();var a=f();setTuning('dadgad');var z=f(),low=LOW_OPEN[0];setTuning('std');return [a,z,low]}"); out('demo: a D chord sounds as D with DADGAD chosen',r[0]==r[1] and r[2]==38,r)
    # ---- coach ----
    r=g.evaluate("()=>{var p=ctPlan({chords:['G'],bpm:80,strum:null,notes:null});return [p.strum,p.notes]}"); out('coach setup: an empty strum is empty',r==['',''],r)
    r=g.evaluate("()=>{var s=saveClean({done:[],coach:{facts:[],log:[],week:{goal:'x',days:[{focus:'y'},{focus:'z',steps:['5 min: a']}]}}});return s.coach.week?s.coach.week.days.every(d=>Array.isArray(d.steps)):true}"); out('coach plan: a day without steps loads',r,r)
    # ---- words that fit the place ----
    r=g.evaluate("[micBlocked()]")[0]; out('blocked microphone: no button that is not there','I played it' not in r,r)
    r=g.evaluate("()=>{IN_APP='ios';var t=micBlocked();IN_APP='';return t}"); out('blocked microphone: the iPhone app names its Settings page','Settings app' in r,r)
    g.context.close()

    # ---- narrow screens ----
    for lefty in (False,True):
        g=page({'lefty':lefty},'#practice-barre',width=390,height=844); g.locator('#qResult .btn.primary').click(); g.wait_for_timeout(200)
        r=g.evaluate("""()=>{Math.random=()=>.8;Q.queue[0]=QX.barre();renderQ();var h=document.querySelector('#boardQ').getBoundingClientRect();return [...document.querySelectorAll('#boardQ .orb.tone .core')].map(o=>o.getBoundingClientRect()).map(o=>o.left>=h.left&&o.right<=h.right)}"""); out('390 px%s: the shape a question asks about is in view'%(', left-handed' if lefty else ''),len(r)>0 and all(r),r); g.context.close()

    # ---- play along ----
    g=page({'songs':[SONG]},'#jam-s1'); g.wait_for_timeout(300)
    g.evaluate("()=>{window.SENT=[];castConnected=()=>true;castSend=m=>SENT.push(m);var c=$('#jCapo');c.value='2';c.dispatchEvent(new Event('change'))}"); g.click('#jGo'); g.wait_for_timeout(500)
    m=g.evaluate("SENT.filter(m=>m.t==='jam').pop()"); g.click('#jGo'); rec=open(ROOT+'/cast/receiver.js').read()
    out('TV: the picture is drawn for the named shape, not the sounding chord',bool(m) and m['shown'][0]!=m['seq'][0] and not re.search(r'chordDiagram\(m\.seq',rec) and 'chordDiagram(m.shown' in rec,m)
    r=g.evaluate("()=>{J.useFlats=true;SO.scale=null;return soName(10)}"); out('solo coach: flat songs name B flat',r=='B♭',r)
    g.evaluate("()=>{$('#jHeard').textContent='Count in... 2';jamStop()}"); r=g.inner_text('#jHeard'); out('play along: stopped in the count-in, the card is not stuck','Count in' not in r,r); g.context.close()

    # ---- a take ----
    g=page(None,'#coach',permissions=['microphone']); g.wait_for_selector('#coRec')
    g.evaluate("()=>{metroStart()}") if g.evaluate("typeof metroStart==='function'") else g.evaluate("()=>{MT.on=true}")
    g.click('#coRec'); g.wait_for_function("CO.rec",timeout=8000); r=g.evaluate("MT.on"); out('take: the metronome stops',not r,r)
    g.evaluate("()=>{Mic.stream.getTracks()[0].dispatchEvent(new Event('ended'))}"); g.wait_for_timeout(200)
    r=g.evaluate("[!!CO.rec,$('#coRec').textContent,$('#coCalMsg').textContent.slice(0,22),CO.takes.length]"); out('take: a lost microphone ends it and says so',r==[False,'Record a take','The microphone stopped',0],r)
    g.click('#coRec'); g.wait_for_function("CO.rec",timeout=8000)
    g.evaluate("()=>{window.requestAnimationFrame=()=>0;CO.rec.end=ac.currentTime+.5;if(typeof coachEndTimer==='function')coachEndTimer(CO.rec)}"); g.wait_for_timeout(2200)
    r=g.evaluate("[!!CO.rec,Mic.on]"); out('take: ends in a hidden tab, and lets the microphone go',r==[False,False],r); g.context.close()

    # ---- the iPhone app ----
    src=open(ROOT+'/ios/FretRoad/PageScript.swift').read(); js=re.search(r'static let source = """\n([\s\S]*?)\n\s*"""',src).group(1)
    g=b.new_page(); g.goto('about:blank')
    r=g.evaluate("""js=>{var at=[],ends=[];Object.defineProperty(navigator,'audioSession',{value:{type:'auto'},configurable:true});window.webkitSpeechRecognition=function(){};window.SpeechRecognition=undefined;
      webkitSpeechRecognition.prototype={start(){at.push(navigator.audioSession.type)},addEventListener(n,f){if(n==='end')ends.push(f)},removeEventListener(){}};
      var sent=0;window.webkit={messageHandlers:{awake:{postMessage(){sent++}}}};(0,eval)(js);new webkitSpeechRecognition().start();ends.forEach(f=>f());at.push(navigator.audioSession.type);document.dispatchEvent(new Event('pointerdown'));document.dispatchEvent(new Event('pointerdown'));return at.concat(sent)}""",js)
    out('iPhone app: speaking to the coach can record, a touch keeps the screen on',r==['play-and-record','playback',1],r); g.close()
    out('no page errors',not errs,errs); b.close()
print('ALL OK' if not bad else 'BUGS: '+str(len(bad))); sys.exit(1 if bad else 0)
