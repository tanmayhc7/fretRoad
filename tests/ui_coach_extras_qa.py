"""Regression checks for the QA findings on the coach extras (PR 39): strum and capo in saved charts, speech after leaving the
coach, bare links in speech, retry after a failed explain, and the daily tip after fixing AI settings. Mocked model and speech.
Run: python3 tests/ui_coach_extras_qa.py"""
import os, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/index.html'
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[{'t':'guitar: acoustic','d':0}],'log':[],'seen':1}}
res=[]
def check(n,ok,x=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ')+n+('' if ok else '  '+str(x)))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context()
    ctx.add_init_script("window.__said=[]; Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,speak:function(u){window.__said.push(u.text)},cancel:function(){}},configurable:true}); window.SpeechSynthesisUtterance=function(t){this.text=t};"
                        "if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(SAVE)))
    delay={'ms':0}
    def handle(route):
        import time; time.sleep(delay['ms']/1000)
        try: route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':'Here is a long answer you should not hear on the map.'}}]}))
        except Exception: pass
    ctx.route('https://models.example.test/**',handle)
    pg=ctx.new_page(); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'k'}}})")

    # B1: an all-down strum pattern ("D D D D") in a drafted chart turns into four extra D chords in the saved song
    seq=pg.evaluate("""(function(){ var c=cxChartParse('```chart\\n'+JSON.stringify({title:'T',capo:0,tempo:80,strum:'D D D D',sections:[{name:'Verse',chords:['G','C']}]})+'\\n```');
       return parseChart(cxChartText(c),'T').seq; })()""")
    check('B1 saved chart keeps only the song chords when the strum is "D D D D"',seq==['G','C'],seq)

    # B2: a song title containing "capo N" overrides the chart's real capo when the play-along parses it
    cap=pg.evaluate("""(function(){ var c=cxChartParse('```chart\\n'+JSON.stringify({title:'Capo 5 Blues',capo:0,sections:[{name:'Verse',chords:['A','D']}]})+'\\n```');
       return parseChart(cxChartText(c),c.title).capo; })()""")
    check('B2 title "Capo 5 Blues" with no capo parses as capo 0',cap==0,cap)

    # B3: a coach reply that arrives after the player left the coach screen is still read aloud
    pg.evaluate("location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])')
    pg.evaluate("coachMem().speak=true; persist(); window.__said=[]")
    pg.evaluate("window.__ask=aiAsk; aiAsk=function(r){ return new Promise(function(res){ setTimeout(res,1500); }).then(function(){ return window.__ask(r); }); }; 0")
    pg.fill('#coIn','hello'); pg.click('#coSend'); pg.wait_for_timeout(200)
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    pg.wait_for_function("!CO.busy",timeout=15000); pg.wait_for_timeout(200)
    said=pg.evaluate("window.__said")
    check('B3 nothing is spoken once the player has left the coach screen',said==[],said)
    pg.evaluate("aiAsk=window.__ask; 0")

    # B4: a link with no label ([[open:songs]]) is dropped from the spoken text
    t=pg.evaluate("cxSpeechText('Import it on [[open:songs]] first.')")
    check('B4 a bare link is spoken by its name','Songs' in t,t)

    # B5: after a failed "Ask the coach why" the button stays disabled, so the player cannot try again
    pg.evaluate("location.hash='quiz-1'"); pg.wait_for_selector('#v-quiz:not([hidden])')
    pg.evaluate("window.__ask=aiAsk; aiAsk=function(){ return Promise.reject(new Error('offline')); }; 0")
    pg.evaluate("""(function(){ var q=Q.queue[Q.i]; if(q.choices&&q.choices.length) pickChoice(0); else settle(false); })()""")
    pg.locator('#qActs .btn',has_text='Ask the coach why').click(); pg.wait_for_function("/did not answer/.test(document.getElementById('qCoach').textContent)")
    dis=pg.evaluate("[].filter.call(document.querySelectorAll('#qActs .btn'),function(b){return /coach why/.test(b.textContent)})[0].disabled")
    check('B5 Ask the coach why can be pressed again after the model failed',not dis,'disabled=%s'%dis)
    pg.evaluate("aiAsk=window.__ask; 0")

    # B6: a daily tip that failed once (say, a wrong key) is not tried again that day, even after the settings are fixed
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    pg.evaluate("delete coachMem().tip; coachMem().tipOff=false; CX.tipFail=''; window.__ask=aiAsk; aiAsk=function(){ return Promise.reject(new Error('401')); }; cxTipDraw()")
    pg.wait_for_function("!CX.tipBusy")
    pg.evaluate("aiAsk=window.__ask; aiSaveCfg({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m',key:'fixed-key'}}}); 0"); pg.evaluate("location.hash='songs'"); pg.wait_for_selector('#v-songs:not([hidden])'); pg.evaluate("location.hash='map'"); pg.wait_for_timeout(1500)
    check('B6 tip is retried on the next map visit once the AI settings are fixed',pg.evaluate("!!coachMem().tip"),pg.evaluate("[CX.tipFail,document.getElementById('cxTip').hidden]"))
    b.close()
print('ui_coach_extras_qa: '+('ALL PASS' if all(res) and len(res)==6 else str(res.count(False))+' FAILED'))
