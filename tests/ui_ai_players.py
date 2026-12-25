"""Each player's own AI model: first choice for a new player, asking for the main player's, approve, decline, stop, own key, backup, removal."""
import os, json
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
from playwright.sync_api import sync_playwright
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
S={'done':[1,2,3],'passed':[1,2,3],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1}
MAIN={'provider':'openai','vals':{'openai':{'base':'https://main.example.test/v1','model':'m-main','key':'sk-main-1'}}}
PL={'active':'p1','list':[{'id':'p1','name':'Tee','color':0},{'id':'p2','name':'Ana <b>x</b>','color':1},{'id':'p3','name':'Ben','color':2}]}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; seen=[]
    def open_as(who,store):
        """a fresh context per visit: file:// storage can be lost on reload in the cloud, so the store is carried by hand"""
        st=dict(store); pl=json.loads(st['fretroad-profiles']); pl['active']=who; st['fretroad-profiles']=json.dumps(pl)
        c=b.new_context(viewport={'width':1200,'height':900})
        c.add_init_script("window.__FRETROAD_TEST={}; if(!localStorage.getItem('fretroad-v1')){ var s=%s; for(var k in s) localStorage.setItem(k,s[k]); }"%json.dumps(st))
        def handle(r):
            seen.append((r.request.url,r.request.headers.get('authorization'),r.request.post_data))
            r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'},body=json.dumps({'choices':[{'message':{'content':'Hello there'}}]}))
        c.route('https://*.example.test/**',handle)
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL+'#coach'); g.wait_for_timeout(500); return g
    def dump(g):
        d=g.evaluate("Object.assign({},localStorage)"); g.context.close(); return d
    vis=lambda g,s:g.evaluate("s=>{var e=document.querySelector(s);return !!e&&!e.hidden&&e.offsetParent!==null||!!(e&&!e.hidden&&getComputedStyle(e).position==='fixed')}",s)
    ask=lambda g:g.evaluate("aiAsk({user:'hi'}).then(t=>t,e=>'ERR '+e.message)")
    st={'fretroad-profiles':json.dumps(PL),'fretroad-ai':json.dumps(MAIN)}
    for k in ('fretroad-v1','fretroad-v1-p2','fretroad-v1-p3'): st[k]=json.dumps(S)
    g=open_as('p1',st)
    check('main player keeps the connected model',g.evaluate("aiConfigured()&&aiCfg().vals.openai.key")=='sk-main-1')
    check('main player gets no offer or request',not vis(g,'#aiAskOverlay')); st=dump(g)
    g=open_as('p2',st)
    check('another player no longer gets it by default',not g.evaluate("aiConfigured()"))
    check('new player is offered a choice',vis(g,'#aiAskOverlay') and 'Connect my own' in g.inner_text('#aiAskOverlay') and 'Tee' in g.inner_text('#aiAskOverlay'))
    check('player names are text, not HTML','Ana <b>x</b>' in g.inner_text('#aiAskOverlay'))
    g.locator('#aiAskOverlay .btn:has-text("Ask to use")').click(); g.wait_for_timeout(100)
    check('request is waiting, not granted',g.evaluate("aiStatus('p2')")=='asked' and not g.evaluate("aiConfigured()"))
    check('asking cannot approve itself',g.evaluate("aiShareDecide('p2','ok')")==False and not g.evaluate("aiConfigured()"))
    n=len(seen); check('no request leaves before approval',ask(g).startswith('ERR') and len(seen)==n)
    check('coach says it is waiting','Waiting for Tee' in g.inner_text('#coNoAI')); st=dump(g)
    g=open_as('p2',st); check('the choice is offered once',not vis(g,'#aiAskOverlay')); st=dump(g)
    g=open_as('p1',st); g.wait_for_timeout(600)
    check('main player is told about the request',vis(g,'#aiAskOverlay') and 'asks to use your AI model' in g.inner_text('#aiAskOverlay'))
    g.locator('#aiAskOverlay .btn:has-text("Decide later")').click(); check('later leaves it waiting',g.evaluate("aiStatus('p2')")=='asked')
    g.evaluate("openPrefs()"); check('Settings shows the request and the main player','Asks to use' in g.inner_text('#prefPlayers') and 'Main player' in g.inner_text('#prefPlayers'))
    check('main player has no Remove button',g.locator('#prefPlayers .plrow').first.locator('.btn:has-text("Remove")').count()==0 and g.evaluate("profileRemove('p1')")==False)
    g.locator('#prefPlayers .btn:has-text("Review request")').click(); g.locator('#aiShareList .btn:has-text("Approve")').click()
    check('approved',g.evaluate("aiStatus('p2')")=='shared' and g.evaluate("aiStatus('p3')")=='none'); st=dump(g)
    g=open_as('p2',st); g.wait_for_timeout(500)
    check('approved player is told','Tee approved' in g.inner_text('#toastHost'))
    check('approved player uses the main model',ask(g)=='Hello there' and 'main.example' in seen[-1][0] and seen[-1][1]=='Bearer sk-main-1')
    check('and it counts as connected',g.evaluate("aiConnected()"))
    g.evaluate("aiOpenDialog()"); check('the main key is never shown to them','sk-main-1' not in g.evaluate("document.body.innerHTML+[].map.call(document.querySelectorAll('input'),i=>i.value).join()") and 'main.example' not in g.evaluate("[].map.call(document.querySelectorAll('input'),i=>i.value).join()"))
    check('their backup leaves out the main model',g.evaluate("bkAiOut()") is None)
    g.evaluate("bkAiIn({provider:'openai',vals:{openai:{base:'https://file.example.test/v1',model:'f'}}})")
    check('their import cannot change the main model',json.loads(g.evaluate("localStorage.getItem('fretroad-ai')"))==MAIN)
    g.evaluate("localStorage.removeItem('fretroad-ai-p2'); aiOpenDialog(); document.getElementById('aiOwn').open=true")
    g.select_option('#aiProv','anthropic'); g.click('#aiOwn .btn:has-text("Save")')
    check('an unfinished own model does not replace the shared one',g.evaluate("aiStatus('p2')")=='shared' and 'missing' in g.inner_text('#aiNote'))
    g.select_option('#aiProv','openai'); g.fill('#aiFields input[data-k=base]','https://ana.example.test/v1'); g.fill('#aiFields input[data-k=model]','m-ana'); g.fill('#aiFields input[data-k=key]','sk-ana-1'); g.click('#aiOwn .btn:has-text("Save")')
    check('own model takes over',g.evaluate("aiStatus('p2')")=='own' and ask(g)=='Hello there' and 'ana.example' in seen[-1][0] and seen[-1][1]=='Bearer sk-ana-1')
    check('main model untouched',json.loads(g.evaluate("localStorage.getItem('fretroad-ai')"))==MAIN)
    g.locator('#aiShare .btn:has-text("Use Tee")').click(); check('can go back to the approved one',g.evaluate("aiStatus('p2')")=='shared'); 
    g.evaluate("aiOpenDialog(); document.getElementById('aiOwn').open=true"); g.fill('#aiFields input[data-k=base]','https://nowhere.invalid/v1'); g.click('#aiOwn .btn:has-text("Test")'); g.wait_for_function("!/Asking/.test(document.getElementById('aiNote').textContent)")
    check('a failed Test changes nothing',g.evaluate("aiStatus('p2')")=='shared' and 'ana.example' in g.evaluate("localStorage.getItem('fretroad-ai-p2')"))
    g.fill('#aiFields input[data-k=base]','https://ana.example.test/v1'); g.click('#aiOwn .btn:has-text("Test")'); g.wait_for_function("/answered/.test(document.getElementById('aiNote').textContent)")
    check('a Test that answers switches to it',g.evaluate("aiStatus('p2')")=='own' and g.evaluate("aiConnected()") and 'your own AI model' in g.inner_text('#aiShare'))
    g.select_option('#aiProv','anthropic'); g.click('#aiOwn .btn:has-text("Save")'); check('a refused Save keeps the working model',g.evaluate("aiConfigured()&&aiCfg().provider")=='openai'); st=dump(g)
    g=open_as('p1',st); g.evaluate("aiOpenDialog()"); g.locator('#aiShareList .btn:has-text("Stop sharing")').click()
    check('stop sharing falls back to their own',g.evaluate("aiStatus('p2')")=='own'); st=dump(g)
    g=open_as('p3',st); g.locator('#aiAskOverlay .btn:has-text("Ask to use")').click(); st=dump(g)
    g=open_as('p1',st); g.wait_for_timeout(600); g.locator('#aiAskOverlay .btn:has-text("Decline")').click(); check('declined',g.evaluate("aiStatus('p3')")=='no'); st=dump(g)
    g=open_as('p3',st); check('declined player still has no model',not g.evaluate("aiConfigured()")); g.evaluate("aiOpenDialog()")
    check('and can ask again',g.locator('#aiShare .btn:has-text("Ask again")').count()==1); st=dump(g)
    g=open_as('p1',st); g.evaluate("profileRemove('p2')")
    check('removing a player removes their key and request',g.evaluate("Object.keys(localStorage).filter(k=>/p2/.test(k)).length")==0 and 'sk-ana' not in g.evaluate("JSON.stringify(localStorage)") and not g.evaluate("!!aiShareRec('p2')"))
    g.context.close()
    check('no errors',not errs,errs); b.close()
print('ui_ai_players:',('ALL PASS' if all(res) else 'FAILURES')); raise SystemExit(0 if all(res) else 1)
