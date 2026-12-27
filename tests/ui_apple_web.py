"""Sign in with Apple on the website opens Apple's own page, not Firebase's (cloudAppleReady in js/cloud/cloud.js). Apple's script and answers are made up here."""
import os, sys, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
BASE='http://127.0.0.1:%d/'%srv.server_port; res=[]; errs=[]
def check(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if x!='' and not c else ''),flush=True)
APPLE="window.AppleID={auth:{init:function(o){window.SEEN=o},signIn:function(){return window.ANSWER(window.SEEN)}}};"
SAY="a=>{window.ANSWER=new Function('o','return '+a)}"
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(here,script=True):
        ctx=b.new_context(); asked=[]
        ctx.route('https://appleid.cdn-apple.com/**',lambda r:(asked.append(r.request.url),r.fulfill(body=APPLE,content_type='text/javascript') if script else r.abort()))
        ctx.add_init_script("window.__FRETROAD_TEST={}"); pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(BASE+'index.html')
        pg.wait_for_function("typeof cloudAppleReady==='function'&&typeof route==='function'")
        if here: pg.evaluate("u=>{CLOUD_CONFIG.appleWeb.redirectURI=u}",BASE)
        pg.evaluate("()=>{CLD.hold=true; return cloudAuth().then(cloudAppleReady)}"); return pg,asked
    g,asked=page(False); check('another address: Apple\'s script is not loaded and Firebase\'s window is used',not asked and g.evaluate("CLD.nonce===null"),asked)
    g,asked=page(True,False); check('script blocked: Firebase\'s window is used',asked and g.evaluate("CLD.nonce===null"),asked)
    g,asked=page(True); check('ready before the tap',g.evaluate("!!CLD.nonce&&/^[0-9a-f]{64}$/.test(CLD.nonce.hash)"))
    g.evaluate(SAY,"Promise.resolve({authorization:{id_token:'a.b.c',code:'x',state:o.state}})")
    r=g.evaluate("""async()=>{var n=CLD.nonce,c=await cloudAppleWeb(),h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n.raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');
      await cloudAppleReady(); return {sent:SEEN.nonce===h,kept:c.toJSON().nonce===n.raw,token:c.idToken,popup:SEEN.usePopup,id:SEEN.clientId,fresh:CLD.nonce.raw!==n.raw}}""")
    check('Apple gets the hashed nonce, Firebase the original',r['sent'] and r['kept'] and r['token']=='a.b.c',r); check('it opens as a window for the Services ID',r['popup'] is True and r['id'].endswith('.web'),r); check('every try gets a new nonce',r['fresh'])
    def tap(a): g.evaluate("cloudAppleReady()"); g.evaluate(SAY,a); g.evaluate("cloudSignIn('apple')"); return g.evaluate("[CLD.state,CLD.note]")
    r=tap("Promise.reject({error:'popup_closed_by_user'})"); check('closing the window says nothing',r==['idle',''],r)
    r=tap("Promise.reject({error:'popup_blocked_by_browser'})"); check('a blocked window is explained',r[0]=='idle' and 'blocked' in r[1],r)
    r=tap("Promise.resolve({authorization:{id_token:'a.b.c',state:'wrong'}})"); check('an answer to another request is refused',r[0]=='idle' and 'did not work' in r[1],r)
    check('no page errors',not errs,errs); b.close()
print('%d/%d'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
