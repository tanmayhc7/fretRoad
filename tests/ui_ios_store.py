"""What the iPhone app does differently for the App Store (js/ios-app.js), in Chromium with the page told it is that app."""
import os, sys, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_port; res=[]; errs=[]
def check(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if x!='' and not c else ''),flush=True)
def core(r):
    s=open(ROOT+'/js/core.js',encoding='utf-8').read(); t=s.replace("location.protocol==='fretroad:'?'ios'","true?'ios'"); assert s!=t; r.fulfill(body=t,content_type='text/javascript')
SAVE=json.dumps({'done':[],'passed':[],'best':{},'intro':True,'story':'jordan','chSeen':[0,1,2,3,4],'tour':1})
CFG=json.dumps({'provider':'anthropic','vals':{'anthropic':{'base':'https://api.anthropic.com','key':'k'}}})
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(ios):
        ctx=b.new_context(viewport={'width':1100,'height':900})
        if ios: ctx.route('**/js/core.js*',core)
        sent=[]; ctx.route('https://api.anthropic.com/**',lambda r:(sent.append(r.request.url),r.fulfill(json={'content':[{'type':'text','text':'hi'}],'stop_reason':'end_turn','data':[{'id':'claude-sonnet-5-5'}]})))
        ctx.add_init_script("window.__FRETROAD_TEST={}; if(!localStorage.getItem('fretroad-v1')){localStorage.setItem('fretroad-v1',%s);localStorage.setItem('fretroad-ai',%s)}"%(json.dumps(SAVE),json.dumps(CFG)))
        pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_function("typeof aiAsk==='function'&&typeof route==='function'"); pg.wait_for_timeout(300); return pg,sent
    ASK="()=>aiAsk({user:'hi'}).then(t=>'ok:'+t,e=>'no:'+e.message)"
    g,sent=page(True); words=[]
    names=g.evaluate("JSON.stringify(STORIES)+JSON.stringify(TOUR_STEPS)+document.body.textContent.replace(/<script[\\s\\S]*/,'')")
    check('app: no film names or film',not any(w in names for w in('Jordan','Heer','Rockstar')),[w for w in('Jordan','Heer','Rockstar') if w in names])
    check('app: new names are used','Dev' in names and 'Noor' in names); check('app: the narrator is Dev',g.evaluate("mentorName()")=='Dev')
    g.evaluate("location.hash='coach'"); g.wait_for_timeout(500)
    check('app: no beta label shows',g.evaluate("[...document.querySelectorAll('.beta')].every(e=>!e.offsetParent)"))
    ans=['dismiss']; g.on('dialog',lambda d:(words.append(d.message),getattr(d,ans[0])()))
    r=g.evaluate(ASK); check('app: no means nothing is sent',r.startswith('no:Nothing was sent') and not sent,(r,sent))
    check('app: it says who gets it and what',words[0].startswith('Share with Anthropic?') and ' will be sent to api.anthropic.com so ' in words[0] and 'Audio is never sent' in words[0],words)
    ans[0]='accept'; r=g.evaluate(ASK); check('app: yes sends it',r=='ok:hi' and sent,r)
    n=len(words); g.evaluate(ASK); g.reload(); g.wait_for_timeout(500); g.evaluate(ASK); check('app: a yes is remembered',len(words)==n,len(words))
    g.evaluate("iosAiForget()"); g.evaluate(ASK); check('app: forgetting the settings takes the yes back',len(words)==n+1)
    g.evaluate("()=>{var c=aiOwnCfg();c.vals.anthropic.base='https://api.anthropic.com:8443';aiSaveCfg(c)}"); g.evaluate(ASK); check('app: another address asks again',len(words)==n+2)
    g,sent=page(False); w=[]; g.on('dialog',lambda d:(w.append(d.message),d.dismiss()))
    r=g.evaluate(ASK); check('website: never asks',r=='ok:hi' and not w,r)
    t=g.evaluate("JSON.stringify(STORIES)+document.querySelector('#faqStories').textContent"); check('website: keeps its names and tribute','Jordan' in t and 'Rockstar' in t and 'Noor' not in t)
    check('no page errors',not errs,errs); b.close()
print('%d/%d'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
