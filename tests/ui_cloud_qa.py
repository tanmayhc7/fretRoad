"""Accounts: regression checks for the QA findings on the account pull request (two tabs, screens left open, cancelled re-linking).
Start them first (needs Node and Java):  cd firebase && npx firebase-tools emulators:start --project demo-fretroad
The Google window itself cannot run here, so the page is given the iPhone app's bridge with a made-up Google answer."""
import os, json, threading, functools, http.server, urllib.request, urllib.error, sys
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
from playwright.sync_api import sync_playwright
AUTH='http://127.0.0.1:9099'; FS='http://127.0.0.1:8085'; P='demo-fretroad'; DOCS=FS+'/v1/projects/'+P+'/databases/(default)/documents/'
def http_(m,u,body=None,tok=None):
    r=urllib.request.Request(u,method=m,data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json',**({'Authorization':'Bearer '+tok} if tok else {})})
    try:
        with urllib.request.urlopen(r,timeout=10) as x: return x.status,json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b'{}')
try: [urllib.request.urlopen(u+'/',timeout=5).close() for u in (AUTH,FS)]
except Exception: print('ui_cloud: SKIPPED, the Firebase emulators are not running (see the top of this file)'); sys.exit(0)
http_('DELETE',AUTH+'/emulator/v1/projects/'+P+'/accounts',tok='owner'); http_('DELETE',FS+'/emulator/v1/projects/'+P+'/databases/(default)/documents')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_port
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''),flush=True)
CFG="window.__FRETROAD_TEST={}; window.__FRETROAD_CLOUD={apiKey:'fake',authDomain:'x',projectId:'%s',appId:'1',iosClientId:'t.apps.googleusercontent.com',fakeApp:true,emulator:{auth:'%s',firestore:'%s'}};"%(P,AUTH,FS)
BRIDGE="window.WHO=localStorage.getItem('who')||'ana'; Object.defineProperty(window,'webkit',{value:{messageHandlers:{signIn:{postMessage:function(m){ window.ASKED=m; if(window.WHO==='cancel') return Promise.resolve({cancelled:true}); return Promise.resolve({idToken:JSON.stringify({sub:window.WHO,email:window.WHO+'@example.com',email_verified:true})}); }}}}});"
def sv(**k): return {'done':[],'passed':[],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1,**k}
errs=[]
def device(b,save=None,cfg=CFG,**k):
    ctx=b.new_context(viewport={'width':1100,'height':900},**k); ctx.add_init_script(cfg+BRIDGE+("if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s);"%json.dumps(json.dumps(save)) if save else ''))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_function("typeof cloudOn==='function'&&typeof route==='function'"); pg.wait_for_timeout(300); return pg
def settings(pg): pg.evaluate("['storyOverlay','talkOverlay','tourOverlay'].forEach(i=>{var e=document.getElementById(i);e&&(e.hidden=true)}); openPrefs()")
def state(pg,s,t=8000):
    try: pg.wait_for_function("s=>CLD.state===s",arg=s,timeout=t); return True
    except Exception: print('   state is',pg.evaluate("CLD.state+' | '+CLD.note")); return False
def enter(pg,who='ana',want='synced'):
    settings(pg); pg.evaluate("w=>{window.WHO=w}",who); pg.wait_for_selector('#cl-google:not([disabled])'); pg.click('#cl-google'); return state(pg,want)
def sync(pg): pg.evaluate("cloudSync(true)"); pg.wait_for_function("!CLD.running")
def docs(): return [ (d['name'].split('/')[-1],json.loads(d['fields']['data']['stringValue'])) for d in http_('GET',DOCS+'saves',tok='owner')[1].get('documents',[])]
with sync_playwright() as p:
    b=p.chromium.launch()
    A=device(b,sv(done=[1,2])); enter(A); T=A.context.new_page(); T.on('pageerror',lambda e:errs.append(str(e))); T.goto(URL); T.wait_for_function("typeof CLD!=='undefined'"); state(T,'synced')
    A.evaluate("save.done.push(3); persist()"); sync(A); T.evaluate("cloudSync(true)"); T.wait_for_function("!CLD.running")
    check('a second tab does not upload its older progress',docs()[0][1]['done']==[1,2,3],docs()); check('it takes the newer one instead',T.evaluate("save.done.length")==3); 
    A.evaluate("save.songs=[{id:'x',title:'X'},{id:'y',title:'Y'}]; persist()"); sync(A); A.evaluate("save.songs=save.songs.slice(1); persist()"); A.wait_for_timeout(300); T.evaluate("cloudSync(true)"); T.wait_for_function("!CLD.running")
    check('a song deleted in one tab does not come back from the other',T.evaluate("save.songs.length")==1 and len(docs()[0][1]['songs'])==1,docs()); sync(A); check('nor in the first tab',A.evaluate("save.songs.length")==1); T.close()
    # another device changes something while a song or lesson is open here
    B=device(b); enter(B); A.evaluate("location.hash='songs'"); A.wait_for_timeout(300); A.evaluate("window.S0=save; 0"); B.evaluate("save.done.push(4); persist()"); sync(B); sync(A)
    check('the save is not swapped under an open screen',A.evaluate("save===S0"),A.evaluate("CLD.state")); check('says it is waiting','map' in A.evaluate("CLD.note"),A.evaluate("CLD.note"))
    A.evaluate("save.done.push(5); persist(); location.hash='map'"); state(A,'synced'); check('back on the map both changes are there',A.evaluate("[4,5].every(i=>save.done.indexOf(i)>=0)"))
    A.evaluate("DR.idx=0; window.S0=save; 0"); B.evaluate("cloudSync(true)"); B.wait_for_function("!CLD.running"); B.evaluate("save.done.push(6); persist()"); sync(B); sync(A); check('a running practice timer is not cut off',A.evaluate("save===S0&&DR.idx===0")); A.evaluate("DR.idx=-1; cloudSync(true)"); state(A,'synced'); check('and the change arrives after it',A.evaluate("save.done.indexOf(6)>=0"))
    # signed out elsewhere, then another account is chosen and cancelled
    A.evaluate("CLD.mod.signOut(CLD.auth)"); A.wait_for_timeout(200); A.evaluate("cloudSync(true)"); check('a lost session asks to sign in again',state(A,'signedout'))
    C=device(b,sv(done=[7])); enter(C,'ben'); enter(A,'ben','choose'); A.evaluate("cloudSync(true)"); A.wait_for_timeout(300); check('a sync cannot close the question',A.evaluate("CLD.state")=='choose',A.evaluate("CLD.state")); A.evaluate("cloudState('choose')")
    if A.is_visible('#clCancel'): A.click('#clCancel'); A.wait_for_timeout(300)
    check('cancel goes back to asking for the first account',A.evaluate("CLD.state")=='signedout',A.evaluate("CLD.state"))
    check('and that works',enter(A,'ana')); A.click('#clDel'); A.evaluate("window.WHO='cancel'"); A.click('#clDel'); A.wait_for_timeout(400); check('backing out of deleting leaves no error',A.evaluate("CLD.state")=='synced',A.evaluate("CLD.state"))
    # the website uses a pop-up window: the sign-in code loads there too
    W=device(b,cfg=CFG.replace('fakeApp:true','fakeApp:false')); settings(W); 
    try: W.wait_for_selector('#cl-google:not([disabled])',timeout=8000); ok=True
    except Exception: ok=False
    check('website: sign-in is ready',ok,W.inner_text('#prefAccount')); check('no page errors',not errs,errs); b.close()
print('ui_cloud_qa:','ALL PASS' if all(res) else 'FAILURES')
