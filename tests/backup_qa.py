"""Progress backup: regression checks for the PR 44 QA findings (late coach reply after import, __proto__ in a file, stale Settings)."""
import json,os,tempfile
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
OLD=json.dumps({'done':[1],'passed':[1],'best':{},'intro':True,'story':'road','chSeen':[1,2,3,4],'tour':True,'coach':{'facts':[{'t':'level: beginner','d':1}],'log':[]}})
AIC=json.dumps({'provider':'anthropic','vals':{'anthropic':{'key':'sk-x','model':'m','base':'https://api.anthropic.com'}}})
d=tempfile.mkdtemp()
NEWF=os.path.join(d,'new.json'); open(NEWF,'w').write(json.dumps({'app':'fretroad','version':2,'progress':{'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'theme':'light',
  'coach':{'facts':[{'t':'guitar: Strat','d':1}],'log':[],'chat':[{'role':'assistant','content':'IMPORTED CHAT'}]}}}))
PROTO=os.path.join(d,'proto.json'); open(PROTO,'w').write('{"app":"fretroad","progress":{"done":[1]},"ai":{"provider":"x","vals":{"__proto__":{"polluted":"yes"}}}}')
res=[]
def rep(name,bug): res.append(bug); print(('FAIL ' if bug else 'ok   ')+name)
def page(b):
    c=b.new_context(); c.add_init_script("window.__FRETROAD_TEST={}; localStorage.getItem('fretroad-v1')||localStorage.setItem('fretroad-v1',%s); localStorage.getItem('fretroad-ai')||localStorage.setItem('fretroad-ai',%s);"%(json.dumps(OLD),json.dumps(AIC)))
    p=c.new_page(); p.set_default_timeout(10000); p.goto(PAGE); p.wait_for_selector('#v-map:not([hidden])'); return p
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # B1: a coach reply still on its way when progress is imported is written into the imported save
    p=page(b); p.on('dialog',lambda d:(print('DIALOG',d.message),d.dismiss()))
    p.evaluate("window.__res=null; window.aiAsk=function(){ return new Promise(function(r){ window.__res=r; }); }; 0")
    p.evaluate("location.hash='coach'"); p.wait_for_selector('#coIn',state='attached'); p.wait_for_timeout(300)
    p.fill('#coIn','OLD QUESTION'); p.click('#coSend'); p.wait_for_function("!!window.__res",timeout=8000)
    p.evaluate("location.hash='map'"); p.wait_for_selector('#v-map:not([hidden])')
    p.set_input_files('#bkFile',NEWF); p.wait_for_timeout(400)
    p.evaluate("window.__res('OLD ANSWER\\n```remember\\nlevel: beginner again\\n```')"); p.wait_for_timeout(400)
    st=json.loads(p.evaluate("localStorage.getItem('fretroad-v1')"))
    chat=json.dumps(st['coach'].get('chat')); facts=[f['t'] for f in st['coach']['facts']]
    print('  after import + late reply: chat=',chat[:160],' facts=',facts)
    rep('B1 late coach reply overwrites imported chat/notes','OLD ANSWER' in chat or 'IMPORTED CHAT' not in chat or any('again' in f for f in facts))
    # B2: prototype pollution through ai.vals.__proto__
    p=page(b); p.set_input_files('#bkFile',PROTO); p.wait_for_timeout(400)
    rep('B2 ai.vals.__proto__ in a file pollutes Object.prototype',p.evaluate("({}).polluted")=='yes')
    # B3: importing from the open Settings dialog leaves it showing the old player summary and theme
    p=page(b); p.click('#prefBtn'); p.wait_for_selector('#prefImp')
    before=p.text_content('#prefPlayers'); p.set_input_files('#bkFile',NEWF); p.wait_for_timeout(400)
    after=p.text_content('#prefPlayers'); light=p.get_attribute('#prefTheme .btn[data-v="light"]','aria-pressed')
    print('  players before:',before.strip()[:60],'| after:',after.strip()[:60],'| light pressed:',light)
    rep('B3 Settings stale after import (stop count / theme)', '5 of' not in after or light!='true')
    b.close()
print('PASS' if not any(res) else 'FAIL'); raise SystemExit(1 if any(res) else 0)
