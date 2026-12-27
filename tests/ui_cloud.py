"""Accounts: sign-in, sync between two devices, combining, deleting, and the access rules, against the Firebase emulators.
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
BRIDGE="window.WHO=localStorage.getItem('who')||'ana'; Object.defineProperty(window,'webkit',{value:{messageHandlers:{signIn:{postMessage:function(m){ window.ASKED=m; if(window.WHO==='cancel') return Promise.resolve({cancelled:true}); return Promise.resolve({idToken:JSON.stringify({sub:window.WHO,email:window.WHO+'@example.com',email_verified:true}),nonce:m.provider==='apple'?'n':undefined,code:m.provider==='apple'?'c':undefined}); }}}}});"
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
    # off until set up
    off=b.new_page(); off.add_init_script('window.__FRETROAD_TEST={}'); seen=[]; off.on('request',lambda r:seen.append(r.url)); off.goto(URL); off.wait_for_timeout(1500)
    if not off.evaluate("CLOUD_CONFIG.projectId"):
        off.evaluate("openPrefs()"); check('no Firebase project: Account is hidden',not off.is_visible('#prefAccountRow')); 
    check('signed out: nothing is loaded from or sent to Firebase before Settings opens',not [u for u in seen if 'vendor' in u or 'googleapis' in u],seen); off.close()
    N=device(b,cfg=CFG+'window.FretRoadAndroid={};'); settings(N); check('Android app: Account is hidden, sign-in cannot work there yet',not N.is_visible('#prefAccountRow')); N.context.close()
    # first sign-in uploads
    A=device(b,sv(done=[1,2,3],passed=[1,2],best={'open':5},songs=[{'id':'s1','title':'One'}]))
    enter(A,'cancel','idle'); check('closing the sign-in window changes nothing',A.evaluate("CLD.note===''&&!cloudMeta()"))
    check('sign in',enter(A)); check('shows who is signed in','ana@example.com' in A.inner_text('#prefAccount'))
    d=docs(); check('progress is uploaded',len(d)==1 and d[0][1]['done']==[1,2,3],d)
    # an empty new device takes it
    B=device(b); check('new device signs in without a question',enter(B)); check('and gets the progress',B.evaluate("save.done.length===3&&save.songs[0].title==='One'"))
    # one-sided changes travel
    B.evaluate("save.done.push(4); persist()"); check('a change is noticed',B.evaluate("cloudDirty()&&!!CLD.timer")); sync(B); sync(A); check('a stop cleared on B reaches A',A.evaluate("save.done.indexOf(4)>=0"))
    check('A is not left thinking it changed something',not A.evaluate("cloudDirty()"))
    t=A.evaluate("cloudMeta().t"); sync(A); check('nothing changed: nothing is written',A.evaluate("cloudMeta().t")==t)
    # both changed: combine, whichever way the upload starts
    A.evaluate("save.done.push(5); save.best.open=3; persist()"); B.evaluate("save.done.push(6); save.best.open=9; save.songs.push({id:'s2',title:'Two'}); persist()")
    sync(B); A.evaluate("cloudSync()"); A.wait_for_function("!CLD.running"); sync(B)
    for n,x in (('A',A),('B',B)): check('both changed, %s has everything'%n,x.evaluate("[4,5,6].every(i=>save.done.indexOf(i)>=0)&&save.best.open===9&&save.songs.length===2"),x.evaluate("JSON.stringify(save)"))
    check('both changed: neck memory keeps the latest answer for each note',A.evaluate("(function(){ var m=cloudMerge({done:[],neck:{c:{'0,1':{b:3,t:5},'0,2':{b:1,t:9}}}},{done:[],neck:{c:{'0,1':{b:0,t:8},'0,2':{b:4,t:2},'1,1':{b:2,t:1}}}}).neck.c; return m['0,1'].b===0&&m['0,2'].b===1&&m['1,1'].b===2; })()"))
    check('both changed: the last ten solos come from both',A.evaluate("cloudMerge({done:[],solo:[{d:1},{d:4}]},{done:[],solo:[{d:4},{d:3}]}).solo.map(x=>x.d).join()")=='1,3,4')
    # offline
    B.context.set_offline(True); B.evaluate("save.done.push(7); persist(); 0"); B.evaluate("cloudSync(true)"); check('offline: says it will sync later',state(B,'waiting') and 'Offline' in B.evaluate("CLD.note")); 
    B.context.set_offline(False); check('back online: syncs by itself',state(B,'synced')); sync(A); check('and the change arrives',A.evaluate("save.done.indexOf(7)>=0"))
    # reload keeps the session, and starts with a sync
    A.wait_for_timeout(600); A.reload(); A.wait_for_function("typeof CLD!=='undefined'"); check('still signed in after a reload',state(A,'synced') and A.evaluate("cloudMeta().email")=='ana@example.com')
    # reset stays reset
    A.evaluate("save.done=[]; save.passed=[]; save.best={}; persist()"); sync(A); sync(B); check('a reset is not undone by the other device',B.evaluate("save.done.length")==0)
    A.evaluate("save.done=[1,2]; persist()"); sync(A); sync(B)
    # choice when both sides hold progress
    C=device(b,sv(done=[9],passed=[9])); check('existing progress on both sides: asks',enter(C,'ana','choose')); check('nothing is linked before the answer',not C.evaluate("cloudMeta()"))
    C.click('#clCancel'); state(C,'idle'); check('cancel leaves this device alone',C.evaluate("JSON.stringify(save.done)")=='[9]' and not C.evaluate("!!CLD.auth.currentUser"))
    enter(C,'ana','choose'); C.click('#clBoth'); state(C,'synced'); check('combine keeps both',sorted(C.evaluate("save.done"))==[1,2,9]); check('and uploads it',sorted(docs()[0][1]['done'])==[1,2,9])
    D=device(b,sv(done=[11])); enter(D,'ana','choose'); D.click('#clAccount'); state(D,'synced'); check('use the account\'s',sorted(D.evaluate("save.done"))==[1,2,9])
    E_=device(b,sv(done=[12])); enter(E_,'ana','choose'); E_.click('#clDevice'); state(E_,'synced'); check('use this device\'s',docs()[0][1]['done']==[12]); E_.context.close(); D.context.close()
    # players: each has their own account
    A.evaluate("sync=cloudSync(true)"); A.wait_for_function("!CLD.running"); A.evaluate("localStorage.setItem('fretroad-profiles',JSON.stringify({active:'p2',list:[{id:'p1',name:'Ana',color:0},{id:'p2',name:'Ben',color:1}]}))"); A.reload(); A.wait_for_function("typeof CLD!=='undefined'"); A.wait_for_timeout(400)
    check('a second player is not signed in',not A.evaluate("cloudMeta()")); enter(A,'ana','idle'); check('one account cannot be used by two players here','already belongs to Ana' in A.inner_text('#prefAccount'),A.inner_text('#prefAccount'))
    enter(A,'ben','synced'); check('second player links another account',len(docs())==2)
    A.evaluate("PROFILES.active='p1'; profilesStore(); location.reload()"); A.wait_for_timeout(700); check('first player is still signed in',state(A,'synced') and A.evaluate("cloudMeta().email")=='ana@example.com')
    A.evaluate("profileRemove('p2')"); A.wait_for_function("!localStorage.getItem('fretroad-cloud-out')"); check('removing a player signs their account out here',not A.evaluate("localStorage.getItem('fretroad-cloud-p2')"))
    # rules
    def tok(sub): return http_('POST',AUTH+'/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=fake',{'postBody':'providerId=google.com&id_token='+json.dumps({'sub':sub,'email':sub+'@example.com','email_verified':True}),'requestUri':'http://localhost','returnSecureToken':True})[1]
    ana,ben=tok('ana'),tok('ben'); me=DOCS+'saves/'+ana['localId']; ok={'fields':{'data':{'stringValue':'{"done":[]}'},'v':{'integerValue':'1'}}}
    check('rules: others cannot read',http_('GET',me,tok=ben['idToken'])[0]==403); check('rules: others cannot write',http_('PATCH',me,ok,ben['idToken'])[0]==403); check('rules: others cannot delete',http_('DELETE',me,tok=ben['idToken'])[0]==403)
    check('rules: signed out cannot read',http_('GET',me)[0] in (401,403)); check('rules: nobody can list',http_('GET',DOCS+'saves',tok=ana['idToken'])[0]==403)
    check('rules: no other fields',http_('PATCH',me,{'fields':{**ok['fields'],'x':{'stringValue':'1'}}},ana['idToken'])[0]==403); check('rules: no other places',http_('PATCH',DOCS+'other/'+ana['localId'],ok,ana['idToken'])[0]==403)
    # damaged or newer copies are never taken or overwritten
    http_('PATCH',me,{'fields':{'data':{'stringValue':'oops'},'v':{'integerValue':'1'}}},'owner'); n=A.evaluate("save.done.length"); A.evaluate("save.done.push(3); persist(); cloudSync(true)"); check('a damaged copy is reported, progress here stays',state(A,'error') and A.evaluate("save.done.length")==n+1)
    http_('PATCH',me,{'fields':{**ok['fields'],'v':{'integerValue':'2'}}},'owner'); A.evaluate("cloudSync(true)"); A.wait_for_function("!CLD.running"); check('a newer version\'s copy is left alone','newer version' in A.evaluate("CLD.note"),A.evaluate("CLD.note"))
    http_('PATCH',me,ok,'owner'); sync(A); state(A,'synced')
    # sign out, then delete
    settings(C); sync(C); C.click('#clOut'); state(C,'idle'); check('sign out keeps progress on the device',C.evaluate("save.done.length>0&&!cloudMeta()&&!CLD.auth.currentUser")); 
    settings(A); had=A.evaluate("save.done.length"); A.evaluate("window.WHO='ben'"); A.click('#clDel'); A.click('#clDel'); check('delete with another account is refused',state(A,'error') and len(docs())==2,A.evaluate("CLD.note"))
    A.evaluate("window.WHO='ana'"); A.click('#clDel'); A.click('#clDel'); check('delete works',state(A,'idle'),A.evaluate("CLD.note")); left=docs(); check('the stored copy is gone',len(left)==1 and left[0][0]!=ana['localId'])
    check('the account is gone',not [u for u in http_('POST',AUTH+'/identitytoolkit.googleapis.com/v1/projects/'+P+'/accounts:query',{},'owner')[1].get('userInfo',[]) if u.get('email')=='ana@example.com']); check('progress on this device stays',A.evaluate("save.done.length")==had and had>0)
    B.evaluate("save.done.push(8); persist(); cloudSync(true)"); B.wait_for_function("!CLD.running"); check('another device does not upload it again',len(docs())==1); check('and keeps its own progress',B.evaluate("save.done.indexOf(8)>=0"),B.evaluate("CLD.state+CLD.note"))
    # Apple: its own button, and deleting goes through even when Apple does not take the permission back
    D=device(b,cfg=CFG.replace("appId:'1'","appId:'1',apple:true")); asked=[]; D.context.route('https://identitytoolkit.googleapis.com/**',lambda r:(asked.append(r.request.post_data),r.fulfill(status=400,json={'error':{'message':'no'}})))
    before=len(docs()); settings(D); D.evaluate("save.done.push(1); persist(); window.WHO='cat'"); D.wait_for_selector('#cl-apple:not([disabled])'); D.click('#cl-apple'); check('Apple sign-in works',state(D,'synced') and D.evaluate("cloudMeta().via")=='apple' and len(docs())==before+1,D.evaluate("CLD.note"))
    D.click('#clDel'); D.click('#clDel'); check('an Apple account is deleted even if Apple refuses the hand-back',state(D,'idle') and len(docs())==before,D.evaluate("CLD.note")); check('and Apple was asked',len(asked)==1 and json.loads(asked[0])['providerId']=='apple.com',asked)
    # Apple on the website: Apple's own window signs in, and deleting still uses Firebase's window
    W=device(b,cfg=CFG.replace("appId:'1'","appId:'1',apple:true,appleWeb:{clientId:'t.web',redirectURI:'%s'}"%URL.replace('index.html',''))+"window.AppleID={auth:{init:function(o){window.SEEN=o},signIn:function(){return Promise.resolve({authorization:{id_token:JSON.stringify({sub:'dee',email:'dee@example.com',email_verified:true,nonce:SEEN.nonce}),state:SEEN.state}})}}};")
    before=len(docs()); W.evaluate("cloudNative=function(){return false}"); settings(W); W.evaluate("save.done.push(1); persist()"); W.wait_for_selector('#cl-apple:not([disabled])'); W.wait_for_function("!!CLD.nonce"); W.click('#cl-apple')
    check('Apple\'s own window signs in on the website',state(W,'synced') and W.evaluate("cloudMeta().via")=='apple' and W.evaluate("cloudMeta().email")=='dee@example.com' and len(docs())==before+1,W.evaluate("CLD.note"))
    W.evaluate("window.POP=0; CLD.mod=Object.assign({},CLD.mod,{reauthenticateWithPopup:function(){ window.POP++; return Promise.reject({code:'auth/popup-closed-by-user'}); }})"); W.click('#clDel'); W.click('#clDel'); W.wait_for_function("CLD.state==='synced'&&window.POP===1"); check('deleting from the website asks in Firebase\'s window, and closing it keeps the account',len(docs())==before+1)
    check('model keys never leave the device',all('sk-' not in json.dumps(x) for x in docs())); check('no page errors',not errs,errs); b.close()
print('ui_cloud:','ALL PASS' if all(res) else 'FAILURES')
