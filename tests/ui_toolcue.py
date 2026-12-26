"""Phone toolbar arrow: shown while buttons wait off the right edge. Prints OK or BUG per line. Run: python3 tests/ui_toolcue.py [SHOTS_DIR]"""
import json, os, sys
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); URL='file://'+ROOT+'/index.html'
SHOTS=sys.argv[1] if len(sys.argv)>1 else None
ALL=list(range(1,26)); BASE={'done':ALL,'passed':ALL,'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[],'log':[],'seen':1,'tipOff':True}}
bad=[]
def out(n,ok,x=''): bad.append(n) if not ok else None; print(('OK  ' if ok else 'BUG ')+n,'' if ok else x,flush=True)
HID="document.getElementById('toolCue').hidden"
# a button's left and right edge, and where the arrow (or the screen's edge) starts
BRIGHT='.toolcue svg{animation:none!important}'   # screenshots: hold the flash at its bright end
SEE="id=>{var r=document.getElementById(id).getBoundingClientRect(),c=document.getElementById('toolCue');var edge=c.hidden?innerWidth:c.getBoundingClientRect().left;return [r.left,r.right,edge]}"
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def page(w,h=800,save=None,**kw):
        c=b.new_context(viewport={'width':w,'height':h},**kw); c.add_init_script("localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(dict(BASE,**(save or {})))))
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); g.goto(URL); g.wait_for_timeout(500); return g
    for w in (320,360,390,430):
        g=page(w,has_touch=True,is_mobile=True,device_scale_factor=2)
        out('%d: arrow shows at the start'%w,not g.evaluate(HID))
        r=g.evaluate("()=>{var c=document.getElementById('toolCue').getBoundingClientRect(),m=document.getElementById('metroBtn').getBoundingClientRect();return [c.right<=innerWidth,Math.abs((c.top+c.bottom)/2-(m.top+m.bottom)/2)<4,document.documentElement.scrollWidth<=innerWidth]}"); out('%d: in line with the buttons, page not widened'%w,r==[True]*3,r)
        if SHOTS and w==390: g.add_style_tag(content=BRIGHT); g.screenshot(path=SHOTS+'/phone-1-start.png',clip={'x':0,'y':0,'width':w,'height':420})
        n=0
        while not g.evaluate(HID) and n<6: g.tap('#toolCue'); g.wait_for_timeout(700); n+=1
        out('%d: taps reach the end, then it goes'%w,g.evaluate(HID) and n<6,n)
        r=g.evaluate(SEE,'snd'); out('%d: Sound button fully in view at the end'%w,r[1]<=w,r)
        if SHOTS and w==390: g.screenshot(path=SHOTS+'/phone-2-end.png',clip={'x':0,'y':0,'width':w,'height':420})
        g.evaluate("document.querySelector('.tools').scrollTo({left:0,behavior:'instant'})"); g.wait_for_timeout(150); out('%d: scrolling back brings it back'%w,not g.evaluate(HID))
        for i in ('songsBtn','goSandbox'):
            g.evaluate("document.querySelector('.tools').scrollTo({left:0,behavior:'instant'})"); g.wait_for_timeout(100); g.evaluate("id=>document.getElementById(id).focus()",i); g.wait_for_timeout(500); r=g.evaluate(SEE,i); out('%d: focused %s is clear of the arrow'%(w,i),r[1]<=r[2]+1,r)
        g.evaluate("location.hash='sandbox'"); g.wait_for_timeout(500); g.evaluate("document.querySelector('.tools').scrollTo({left:0,behavior:'instant'})"); g.wait_for_timeout(150); out('%d: also on other screens'%w,not g.evaluate(HID)); g.context.close()
    g=page(390,save={'theme':'light'},device_scale_factor=2); out('light theme: shows',g.is_visible('#toolCue'))
    if SHOTS: g.add_style_tag(content=BRIGHT); g.screenshot(path=SHOTS+'/phone-3-light.png',clip={'x':0,'y':0,'width':390,'height':420})
    g.evaluate("document.querySelectorAll('style').forEach(e=>{if(e.textContent.includes('.toolcue'))e.remove()})")
    a=g.evaluate("getComputedStyle(document.querySelector('#toolCue svg')).animationName"); out('it flashes',a=='cueflash',a)
    g.set_viewport_size({'width':1280,'height':800}); g.wait_for_timeout(300); out('desktop: hidden after widening',not g.is_visible('#toolCue') and not g.evaluate("document.querySelector('.tools').classList.contains('more')"))
    g.set_viewport_size({'width':390,'height':800}); g.wait_for_timeout(300); out('and back when narrow again',g.is_visible('#toolCue')); g.context.close()
    g=page(390); g.focus('#toolCue')
    for _ in range(6):
        if g.evaluate(HID): break
        g.keyboard.press('Enter'); g.wait_for_timeout(700)
    a=g.evaluate("document.activeElement.id"); out('keyboard: focus moves to the last button when the arrow goes',a=='snd',a); g.context.close()
    # a double tap on a button must not zoom the page (iPhone); a swipe that starts on a button must still scroll the toolbar
    g=page(390,has_touch=True,is_mobile=True); r=g.evaluate("[...document.querySelectorAll('button')].filter(b=>getComputedStyle(b).touchAction!=='manipulation').map(b=>b.id||b.className)"); out('no button lets a double tap zoom',r==[],r)
    c=g.context.new_cdp_session(g); y=g.evaluate("(()=>{var r=document.getElementById('metroBtn').getBoundingClientRect();return r.top+r.height/2})()")
    d=lambda t,x:c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':x,'y':y}] if x else []}); d('touchStart',200)
    for k in range(1,16): d('touchMove',200-8*k); g.wait_for_timeout(16)
    d('touchEnd',0); g.wait_for_timeout(400); r=g.evaluate("document.querySelector('.tools').scrollLeft"); out('a swipe on a button still scrolls the toolbar',r>60,r); g.context.close()
    # iPhones let a scripted scroll run past the end and leave a gap there, so every distance asked for must stop at the end
    for w in (320,390,430):
        g=page(w); r=g.evaluate('''async()=>{var t=document.querySelector('.tools'),b=document.getElementById('toolCue'),max=t.scrollWidth-t.clientWidth,asked=[];
          var to=t.scrollTo.bind(t); t.scrollTo=o=>{asked.push(o.left);to({left:o.left,behavior:'instant'})}; t.scrollBy=o=>{asked.push(t.scrollLeft+o.left);to({left:t.scrollLeft+o.left,behavior:'instant'})};
          for(var i=0;i<8&&!b.hidden&&!b.classList.contains('gone');i++){ b.click(); await new Promise(f=>setTimeout(f,120)); } await new Promise(f=>setTimeout(f,800)); return {max:max,asked:asked,end:b.hidden}; }''')
        out('%d: a tap never asks to scroll past the end'%w,r['end'] and len(r['asked'])>0 and max(r['asked'])<=r['max'],r); g.context.close()
    # a quick extra tap as the arrow goes must not land on the Sound button that slides in under it
    for w in (320,390,430):
        for gap in (60,100,150):
            g=page(w,has_touch=True,is_mobile=True); x=g.evaluate("(()=>{var r=document.getElementById('toolCue').getBoundingClientRect();return [r.left+8,r.top+19]})()")
            g.evaluate("window.__s=0;document.getElementById('snd').addEventListener('click',()=>{window.__s++})"); n=0
            while not g.evaluate(HID+"||document.getElementById('toolCue').classList.contains('gone')") and n<20: g.touchscreen.tap(*x); n+=1; g.wait_for_timeout(gap)
            for _ in range(2): g.touchscreen.tap(*x); g.wait_for_timeout(gap)
            r=g.evaluate('window.__s'); g.wait_for_timeout(800); out('%d: extra taps every %d ms leave Sound alone, and the arrow still goes'%(w,gap),r==0 and g.evaluate(HID),r); g.context.close()
    g=page(844,390); out('sideways phone: hidden when everything fits',not g.is_visible('#toolCue') and g.evaluate("(()=>{var t=document.querySelector('.tools');return t.scrollWidth-t.clientWidth<25})()")); g.context.close()
    g=page(390,reduced_motion='reduce'); a=g.evaluate("getComputedStyle(document.querySelector('#toolCue svg')).animationName"); out('reduced motion: still, but there',a=='none' and g.is_visible('#toolCue'),a); g.context.close()
    out('no page errors',not errs,errs); b.close()
print('%d problem(s)'%len(bad)); sys.exit(1 if bad else 0)
