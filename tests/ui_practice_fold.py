#!/usr/bin/env python3
"""Practice on the map: the player's own stage stays open, the other stages show two drills and fold the rest; the options at the foot are ovals."""
import json, os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]; errs=[]
def check(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if not c else ''))
STATE="""()=>Object.fromEntries([...document.querySelectorAll('#mods .tier')].map(h=>{var g=h.nextElementSibling,b=g.nextElementSibling,m=[...g.children],v=m.filter(x=>x.getClientRects().length);
 return [h.textContent,{all:m.length,open:m.filter(x=>!x.disabled).length,seen:v.length,seenOpen:v.filter(x=>!x.disabled).length,btn:b&&b.classList.contains('mods-more')?b.textContent:''}]}))"""
with sync_playwright() as p:
    b=p.chromium.launch()
    def page(done=(),w=390,h=844,extra=None,**kw):
        s={'done':list(done),'passed':list(done),'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1}; s.update(extra or {})
        c=b.new_context(viewport={'width':w,'height':h},**kw); c.add_init_script("window.__FRETROAD_TEST={}; if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(s)))
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(URL); g.wait_for_selector('#v-map:not([hidden])'); return g
    btn=lambda g,t: g.locator('#mods .mods-more',has_text=t)

    g=page(); s=g.evaluate(STATE); B,I,A=s['Beginner'],s['Intermediate'],s['Advanced']
    check('new player: every open Beginner drill is in view, plus the next two',B['seenOpen']==B['open'] and B['seen']==B['open']+2,B)
    check('new player: Intermediate and Advanced show two drills each',I['seen']==2 and A['seen']==2,s)
    check('the two shown can be played now',I['seenOpen']==2 and A['seenOpen']==2,s)
    check('the buttons say how many are folded',I['btn']=='Show %d more Intermediate drills'%(I['all']-2) and 'unlock later' in B['btn'],s)
    btn(g,'Intermediate').click(); s=g.evaluate(STATE)
    check('a tap opens the whole stage and only that one',s['Intermediate']['seen']==I['all'] and s['Advanced']['seen']==2,s)
    check('the button says it is open',btn(g,'Intermediate').get_attribute('aria-expanded')=='true' and btn(g,'Intermediate').inner_text()=='Show fewer Intermediate drills')
    g.evaluate("location.hash='sandbox'"); g.wait_for_selector('#v-map',state='hidden'); g.evaluate("location.hash='map'"); g.wait_for_selector('#v-map:not([hidden])')
    check('an opened stage is still open after a visit to another screen',g.evaluate(STATE)['Intermediate']['seen']==I['all'])
    btn(g,'Intermediate').scroll_into_view_if_needed(); g.wait_for_timeout(700); y=btn(g,'Intermediate').bounding_box()['y']; btn(g,'Intermediate').click(); g.wait_for_timeout(500); y2=btn(g,'Intermediate').bounding_box()['y']
    check('folding keeps the button where it was',abs(y-y2)<3 and g.evaluate(STATE)['Intermediate']['seen']==2,(y,y2))
    btn(g,'Intermediate').focus(); g.keyboard.press('Enter')
    check('opened from the keyboard, focus goes to a drill it brought in',g.evaluate("document.activeElement.classList.contains('mod')&&!document.activeElement.disabled&&document.activeElement.closest('#modsIntermediate')!==null"))
    btn(g,'Advanced').click(); g.evaluate("window.confirm=()=>true"); g.locator('#reset').click(); g.locator('#reset').click(); g.wait_for_timeout(300); s=g.evaluate(STATE)
    check('Reset progress folds the stages again',s['Intermediate']['seen']==2 and s['Advanced']['seen']==2,s); g.context.close()

    g=page([1,2]); btn(g,'Beginner').click(); g.evaluate("save.passed=[1,2,3,4,5]; drawMap()"); s=g.evaluate(STATE)
    check('moving on to the next stage folds the one that was opened',s['Beginner']['seen']==2 and s['Intermediate']['seenOpen']==s['Intermediate']['open'],s); g.context.close()
    for name,done,mine in (('chapter 1',[1,2],'Beginner'),('chapter 2',range(1,7),'Intermediate'),('chapter 3',range(1,12),'Advanced'),('everything cleared',range(1,26),'Advanced')):
        g=page(done); s=g.evaluate(STATE)
        check(name+': the open stage is '+mine,s[mine]['seenOpen']==s[mine]['open'] and all(s[t]['seen']==2 for t in s if t!=mine),s)
        if name=='everything cleared': check('nothing left to fold in the own stage: no button',s[mine]['btn']=='',s)
        g.context.close()
    g=page([1,2,3,4,5,6]); g.evaluate("window.adSuggestDrill=function(M){ return M.id==='playcolor'||M.id==='playnote'||M.id==='chords'; }; drawMap()")
    check('a suggested drill is never folded out of the two shown',g.evaluate("PRACTICE.filter(M=>practiceOpen(M)&&adSuggestDrill(M)).every(M=>!document.querySelector('.mod[data-id='+M.id+']').hidden)")); g.context.close()

    for theme in ('dark','light'):
        for w in (320,390,1280):
            g=page([1,2],w=w,h=800); g.evaluate("t=>document.documentElement.classList.toggle('light',t==='light')",theme); g.wait_for_timeout(400)
            r=g.evaluate("[...document.querySelectorAll('.foot .btn,.fbfoot .btn')].filter(e=>e.getClientRects().length).map(e=>{var c=getComputedStyle(e),q=e.getBoundingClientRect();return {t:e.textContent,r:parseFloat(c.borderTopLeftRadius),bw:parseFloat(c.borderTopWidth),a:+(c.backgroundColor.split(',')[3]||'1').replace(')',''),h:q.height,f:c.backdropFilter||'',fit:q.left>=0&&q.right<=innerWidth}})")
            check('%s, %d wide: all %d options at the foot are ovals set off from the scenery, and fit'%(theme,w,len(r)),len(r)>=8 and all(x['r']>=x['h']/2 and x['bw']>=1 and (x['a']>.8 or 'blur' in x['f']) and x['h']>=44 and x['fit'] for x in r),r)
            check('%s, %d wide: the page does not scroll sideways'%(theme,w),g.evaluate("document.documentElement.scrollWidth<=innerWidth")); g.context.close()
    b.close()
check('no page errors',not errs,errs); print(sum(res),'of',len(res),'checks passed'); raise SystemExit(0 if all(res) else 1)
