"""Download progress to a file in one browser context, import it in a fresh one.
Checks that the AI coach's notes, chat, plans and model setup travel with it, and that keys never go in the file."""
import json,os,tempfile
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
COACH={'facts':[{'t':'level: intermediate','d':1},{'t':'goal: solo over blues','d':2}],'log':[{'bpm':80,'ok':True}],
       'chat':[{'role':'user','content':'Make me a plan'},{'role':'assistant','content':'Here is your plan.'}],
       'plan':{'title':'Blues in A','chords':'A D E','bpm':70,'target':110},'week':{'days':[{'d':'Mon','t':'Shuffle','steps':['5 min: shuffle']}]},'tip':{'day':'2026-12-20','t':'Mute with the palm'},
       'routine':{'items':['warm up','shuffle']}}
S=json.dumps({'done':[1,2,3],'passed':[1,2,3],'best':{'1':4},'intro':True,'story':'heer','chSeen':[1],'coach':COACH})
AIC=json.dumps({'provider':'anthropic','vals':{'anthropic':{'base':'https://api.anthropic.com','model':'claude-sonnet-5-5','key':'sk-SECRET-123'}}})
def ctx(b,save,ai=None,**kw):
    c=b.new_context(**kw); js="window.__FRETROAD_TEST={}; localStorage.getItem('fretroad-v1')||localStorage.setItem('fretroad-v1',%s);"%json.dumps(save)
    if ai: js+="localStorage.getItem('fretroad-ai')||localStorage.setItem('fretroad-ai',%s);"%json.dumps(ai)
    c.add_init_script(js); return c
def check(name,cond):
    print(('ok   ' if cond else 'FAIL ')+name); return bool(cond)
with sync_playwright() as p:
    b=p.chromium.launch(); ok=True
    a=ctx(b,S,AIC,accept_downloads=True).new_page(); a.goto(PAGE); a.wait_for_selector('#v-map:not([hidden])')
    ok&=check('map footer has Download progress',a.inner_text('#expBtn')=='Download progress' and a.inner_text('#impBtn')=='Import progress')
    with a.expect_download() as d: a.click('#expBtn')
    path=os.path.join(tempfile.mkdtemp(),'prog.json'); d.value.save_as(path)
    raw=open(path).read(); data=json.loads(raw)
    ok&=check('file name has a date',d.value.suggested_filename.startswith('fretroad-progress') and d.value.suggested_filename.endswith('.json'))
    ok&=check('progress in file',data['app']=='fretroad' and data['version']==2 and data['progress']['done']==[1,2,3])
    ok&=check('coach notes, chat, plan, week, tip and routine in file',data['progress']['coach']['facts']==COACH['facts'] and data['progress']['coach']['chat'][1]['content']=='Here is your plan.'
              and data['progress']['coach']['plan']['title']=='Blues in A' and data['progress']['coach']['week']==COACH['week'] and data['progress']['coach']['tip']==COACH['tip'] and data['progress']['coach']['routine']==COACH['routine'])
    ok&=check('model setup in file without the key',data['ai']['vals']['anthropic']['model']=='claude-sonnet-5-5' and 'sk-SECRET' not in raw)
    # Settings and the coach screen carry the same buttons
    a.click('#prefBtn'); a.wait_for_selector('#prefExp')
    with a.expect_download() as d2: a.click('#prefExp')
    ok&=check('Settings has Download progress',json.loads(open(d2.value.path()).read())['progress']['coach']['facts']==COACH['facts'] and a.is_visible('#prefImp'))
    a.click('#prefClose'); a.evaluate("location.hash='coach'"); a.wait_for_selector('#coExp',state='attached')
    ok&=check('coach screen has Download progress',a.locator('#coImp').count()==1)
    # a fresh browser with nothing in it
    n=ctx(b,json.dumps({'done':[],'passed':[],'best':{},'intro':True,'story':'road','chSeen':[1,2,3,4]})).new_page(); n.goto(PAGE); n.wait_for_selector('#v-map:not([hidden])')
    n.set_input_files('#bkFile',path); n.wait_for_timeout(400)
    st=json.loads(n.evaluate("localStorage.getItem('fretroad-v1')"))
    ok&=check('progress loaded',st['done']==[1,2,3] and st['story']=='heer' and n.evaluate("document.body.dataset.story")=='heer')
    ok&=check('coach data loaded',st['coach']['facts']==COACH['facts'] and st['coach']['plan']['title']=='Blues in A' and st['coach']['routine']==COACH['routine'])
    ai=json.loads(n.evaluate("localStorage.getItem('fretroad-ai')") or '{}')
    ok&=check('model setup loaded, no key',ai.get('provider')=='anthropic' and ai['vals']['anthropic']['model']=='claude-sonnet-5-5' and not ai['vals']['anthropic'].get('key'))
    n.evaluate("location.hash='coach'"); n.wait_for_selector('#coMemList li',state='attached')
    ok&=check('coach screen shows imported notes and chat','solo over blues' in n.text_content('#coMemList') and 'Here is your plan.' in n.text_content('#coMsgs'))
    # importing while the coach screen is open swaps it to the new save
    other=os.path.join(os.path.dirname(path),'other.json'); data2=json.loads(raw); data2['progress']['coach']['facts']=[{'t':'guitar: Strat','d':3}]; data2['progress']['coach']['chat']=[]
    open(other,'w').write(json.dumps(data2)); n.set_input_files('#bkFile',other); n.wait_for_timeout(400)
    ok&=check('open coach screen refreshed after import','Strat' in n.text_content('#coMemList') and 'solo over blues' not in n.text_content('#coMemList'))
    # a key already typed in on the new device is kept
    k=ctx(b,json.dumps({'done':[],'passed':[],'best':{},'intro':True,'story':'road','chSeen':[1]}),json.dumps({'provider':'anthropic','vals':{'anthropic':{'key':'sk-LOCAL'}}})).new_page()
    k.goto(PAGE); k.wait_for_selector('#v-map:not([hidden])'); k.set_input_files('#bkFile',path); k.wait_for_timeout(400)
    ai=json.loads(k.evaluate("localStorage.getItem('fretroad-ai')"))
    ok&=check('existing key kept on import',ai['vals']['anthropic']['key']=='sk-LOCAL' and ai['vals']['anthropic']['model']=='claude-sonnet-5-5')
    # an old version 1 file still loads
    v1=os.path.join(os.path.dirname(path),'v1.json'); open(v1,'w').write(json.dumps({'app':'fretroad','version':1,'progress':{'done':[7],'passed':[7],'best':{},'intro':True}}))
    k.set_input_files('#bkFile',v1); k.wait_for_timeout(300)
    ok&=check('version 1 file loads',json.loads(k.evaluate("localStorage.getItem('fretroad-v1')"))['done']==[7])
    bad=os.path.join(os.path.dirname(path),'bad.json'); open(bad,'w').write('{"x":1}')
    k.set_input_files('#bkFile',bad); k.wait_for_timeout(300)
    ok&=check('bad file ignored',json.loads(k.evaluate("localStorage.getItem('fretroad-v1')"))['done']==[7])
    print('PASS' if ok else 'FAIL'); b.close(); raise SystemExit(0 if ok else 1)
