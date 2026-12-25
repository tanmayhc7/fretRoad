"""Regression checks from the bug hunt on per-player AI models."""
import os, json, sys
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
URL='file://'+ROOT+'/index.html'; res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
S={'done':[1],'passed':[1],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1}
def M(k): return json.dumps({'provider':'openai','vals':{'openai':{'base':'https://%s.example.test/v1'%k,'model':k,'key':'sk-'+k}}})
def PL(a): return json.dumps({'active':a,'list':[{'id':'p1','name':'Tee','color':0},{'id':'p2','name':'Ana','color':1}]})
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def page(a,extra={},h='#map',vp=(1200,900)):
        st={'fretroad-profiles':PL(a),'fretroad-v1':json.dumps(S),'fretroad-v1-p2':json.dumps(S),'fretroad-ai':M('main')}; st.update(extra)
        c=b.new_context(viewport={'width':vp[0],'height':vp[1]}); c.add_init_script("window.__FRETROAD_TEST={}; if(!localStorage.getItem('fretroad-v1')){var s=%s;for(var k in s)localStorage.setItem(k,s[k])}"%json.dumps(st))
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL+h); g.wait_for_timeout(500); return g
    share=lambda r:{'fretroad-ai-share':json.dumps({'p2':r})}
    ev="k=>window.dispatchEvent(new StorageEvent('storage',{key:k}))"
    # 1 request made in another tab while the main player is playing
    g=page('p1'); g.evaluate("localStorage.setItem('fretroad-ai-share',JSON.stringify({p2:{state:'asked'}}))"); g.evaluate(ev,'fretroad-ai-share'); g.wait_for_timeout(1200)
    check('1 main player already playing sees a new request',g.evaluate("!!document.querySelector('#aiAskOverlay:not([hidden])')")); g.context.close()
    # 2 re-sharing must not move a player off their own model
    g=page('p1',{**share({'state':'off','use':'own','told':1}),'fretroad-ai-p2':M('ana')}); g.evaluate("aiOpenDialog()"); g.locator('#aiShareList .btn:has-text("Share my model")').click()
    check('2 sharing again leaves a player on the model they chose',g.evaluate("aiStatus('p2')")=='own',g.evaluate("aiStatus('p2')")); g.context.close()
    # 3 a model answering in another tab must not redraw Daily
    g=page('p1',h='#warmup'); g.evaluate("window.__n=0; var o=showWarm; showWarm=function(){window.__n++;return o.apply(this,arguments)}; 0"); g.evaluate(ev,'fretroad-ai-ok')
    check('3 an answer in another tab does not redraw Daily',g.evaluate("window.__n")==0)
    g.evaluate("localStorage.setItem('fretroad-ai-share',JSON.stringify({p2:{state:'asked'}}))"); g.evaluate(ev,'fretroad-ai-share'); g.evaluate("aiShareDecide('p2','no');aiChanged()")
    check('4 answering a request does not redraw the main player\'s Daily',g.evaluate("window.__n")==0,g.evaluate("window.__n")); g.context.close()
    # approving after the player connected their own, and with a Daily timer running
    g=page('p1',{**share({'state':'asked','use':'own'}),'fretroad-ai-p2':M('ana')}); g.evaluate("aiShareDecide('p2','ok')")
    check('4b approving leaves a player on the own model they saved meanwhile',g.evaluate("aiStatus('p2')")=='own'); g.context.close()
    # tester build
    g=page('p1',{**share({'state':'asked'}),'fretroad-ai-p2':M('ana')}); g.goto(URL+'?tester=1'); g.wait_for_timeout(400); g.evaluate("openPrefs()")
    check('4c tester has no Review button',g.locator('#prefPlayers .btn:has-text("Review")').count()==0); g.evaluate("profileRemove('p2')")
    check('4d the tester cannot remove a real player or their key',g.evaluate("localStorage.getItem('fretroad-ai-p2')") is not None and g.evaluate("PROFILES.list.some(p=>p.id==='p2')")); g.context.close()
    # 5 Escape
    g=page('p2'); g.keyboard.press('Escape'); check('5 Escape closes the new player\'s question',g.evaluate("document.querySelector('#aiAskOverlay').hidden")); g.context.close()
    # 6 brand new player: question first, story picker still there afterwards
    g=page('p2',{'fretroad-v1-p2':''}); check('6 question sits above the story picker',g.evaluate("(()=>{var r=document.querySelector('#aiAskOverlay .btn').getBoundingClientRect();return !!document.elementFromPoint(r.x+5,r.y+5).closest('#aiAskOverlay')})()"))
    g.locator('#aiAskOverlay .btn:has-text("Not now")').click(); check('6b story picker is there afterwards',g.evaluate("!document.getElementById('storyOverlay').hidden")); g.context.close()
    # 7 damaged share data
    for bad in ('[]','null','"x"','{"p2":5}','{bad'):
        g=page('p2',{'fretroad-ai-share':bad}); check('7 damaged share data '+bad,g.evaluate("aiStatus('p2')")=='none' and not g.evaluate("aiConfigured()")); g.context.close()
    # 8 main forgets the model while sharing
    g=page('p2',{**share({'state':'ok','use':'main','told':1}),'fretroad-ai':'{}'},'#coach'); check('8 shared model gone is explained','not connected right now' in g.inner_text('#coNoAI')); g.context.close()
    # 9 phone width
    for who in ('p1','p2'):
        g=page(who,share({'state':'asked'}),vp=(375,740)); g.wait_for_timeout(600); g.evaluate("(document.querySelector('#aiAskOverlay')||{}).hidden=true; aiOpenDialog()"); check('9 no sideways scroll on a phone, '+who,g.evaluate("(()=>{var b=document.querySelector('#aiOverlay .storybox');return b.scrollWidth<=b.clientWidth+1})()")); g.context.close()
    check('no page errors',not errs,errs); b.close()
sys.exit(0 if all(res) else 1)
