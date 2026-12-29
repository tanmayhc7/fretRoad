"""The daily reminder in the iPhone app (js/ios-app.js), in Chromium with a made-up iOS that answers like ios/FretRoad/Reminder.swift.
Usage: python3 tests/ui_ios_reminder.py [folder for pictures]"""
import os, sys, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=sys.argv[1] if len(sys.argv)>1 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_port; res=[]; errs=[]
def check(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if x!='' and not c else ''),flush=True)
def core(r):
    s=open(ROOT+'/js/core.js',encoding='utf-8').read(); t=s.replace("location.protocol==='fretroad:'?'ios'","true?'ios'"); assert s!=t; r.fulfill(body=t,content_type='text/javascript')
IOS="""window.__FRETROAD_TEST={}; delete window.Notification; window.SENT=[]; window.MAY=localStorage.getItem('may')||'unasked'; window.SAYS='allowed';
Object.defineProperty(window,'webkit',{value:{messageHandlers:{reminder:{postMessage:function(m){ SENT.push(m); if(m.settings) return Promise.resolve('opened'); if(window.BROKEN) return Promise.reject(new Error('x'));
 if(m.ask&&MAY==='unasked'){ MAY=SAYS; localStorage.setItem('may',MAY); } return Promise.resolve(MAY); }}}}});"""
SAVE=json.dumps({'done':[],'passed':[],'best':{},'intro':True,'story':'jordan','chSeen':[0,1,2,3,4],'tour':1})
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(ios=True):
        ctx=b.new_context(viewport={'width':402,'height':874},device_scale_factor=2,locale='en-US'); ctx.route('**/js/core.js*',core) if ios else None
        ctx.add_init_script((IOS if ios else "window.__FRETROAD_TEST={}; delete window.Notification;")+"if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)"%json.dumps(SAVE))
        g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL); ready(g); return g
    def ready(g): g.wait_for_function("typeof openPrefs==='function'&&typeof route==='function'&&typeof ymd==='function'"); g.wait_for_timeout(200)
    def settings(g): g.evaluate("openPrefs()"); g.wait_for_timeout(150)
    note=lambda g:g.inner_text('#remNote'); last=lambda g:g.evaluate("SENT[SENT.length-1]"); on=lambda g:g.is_checked('#remOn')
    def shot(g,n):
        if OUT: g.locator('#remNote').scroll_into_view_if_needed(); g.screenshot(path=OUT+'/'+n+'.png')
    g=page(); settings(g); check('no word about a browser','browser' not in note(g) and 'even' not in note(g) and not on(g),note(g)); check('opening Settings does not ask for permission',all(not m.get('ask') for m in g.evaluate("SENT")))
    g.click('#remOn'); g.wait_for_timeout(100); check('ticking asks iOS and switches it on',on(g) and last(g)['ask'] and last(g)['on'] and 'every day at 6:00' in note(g),(last(g),note(g))); shot(g,'on')
    g.fill('#remTime','07:15'); g.dispatch_event('#remTime','change'); g.wait_for_timeout(100); check('a new time is sent, without asking again',last(g)['time']=='07:15' and not last(g)['ask'] and '7:15' in note(g),last(g))
    check('it is not in the save, so an account cannot carry it',g.evaluate("save.remind===undefined"))
    g.reload(); ready(g); settings(g); check('it stays on after a restart',on(g) and g.input_value('#remTime')=='07:15')
    n=g.evaluate("SENT.length"); g.evaluate("remindDue();remindDue()"); check('nothing changed: iOS is left alone',g.evaluate("SENT.length")==n)
    g.evaluate("warmData().days[dayKey()]='x'; persist(); remindDue()"); check("practising cancels today's",last(g)['done'] is True and g.evaluate("SENT.length")==n+1)
    g.evaluate("localStorage.setItem('fretroad-v1-p2',JSON.stringify({done:[]})); var r=iosRemind(); r.by='p2'; localStorage.setItem(IOS_REMIND_KEY,JSON.stringify(r)); remindDue()"); check("another player's practice does not cancel it",last(g)['done'] is False)
    g.evaluate("MAY='denied'; document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(100); check('turned off in iPhone settings: the box and note say so',not on(g) and 'Allow Notifications' in note(g) and g.is_visible('#remOpen'),note(g)); shot(g,'denied')
    g.click('#remOpen'); check('the button opens iPhone settings',last(g)=={'settings':True})
    g.evaluate("MAY='allowed'; document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(100); check('allowed again: back on by itself',on(g) and not g.is_visible('#remOpen'))
    g.click('#remOn'); g.wait_for_timeout(100); check('unticking switches it off',last(g)['on'] is False and not on(g)); g.reload(); ready(g); settings(g); check('and it stays off',not on(g))
    settings(g); g.evaluate("iosRemindTapped()"); g.wait_for_timeout(300); check('tapping the reminder shows the practice, not Settings',g.is_visible('#v-warm') and not g.is_visible('#prefOverlay'))
    g.evaluate("Object.assign(warmData(),{track:'strum',level:'beginner'}); route()"); g.evaluate("document.body.style.minHeight='4000px'; window.scrollTo(0,900); W.go=null; window.KEEP=document.querySelector('#warmRoot').firstChild"); g.evaluate("iosRemindTapped()"); g.wait_for_timeout(200); check('tapped again on the practice: back to the top, and it goes on',g.evaluate("scrollY===0&&KEEP.isConnected"),g.evaluate("scrollY"))
    g.evaluate("W.day='2020-01-01'; iosRemindTapped()"); g.wait_for_timeout(200); check("left open since another day: today's practice",g.evaluate("W.day===dayKey()&&!KEEP.isConnected"))
    g=page(); g.evaluate("SAYS='denied'"); settings(g); g.click('#remOn'); g.wait_for_timeout(100); check('saying no to iOS explains the way back',not on(g) and g.is_visible('#remOpen'))
    g=page(); g.evaluate("BROKEN=true"); settings(g); g.click('#remOn'); g.wait_for_timeout(100); check('a failure is said, not hidden',not on(g) and 'could not be set' in note(g),note(g))
    g=page(); g.evaluate("localStorage.setItem(IOS_REMIND_KEY,'{\"on\":\"x\",\"time\":\"99:99\"}')"); settings(g); check('a damaged setting is off at 18:00',not on(g) and g.input_value('#remTime')=='18:00')
    g=page(False); settings(g); check('website: unchanged','This browser cannot show notifications' in note(g) and not g.is_visible('#remOpen'))
    check('no page errors',not errs,errs); b.close()
print('%d/%d'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
