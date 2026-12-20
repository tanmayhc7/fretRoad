"""Sandbox chord shapes: an easier version for barre chords and wide stretches (capo trick, top strings, a few swaps)."""
import os, json
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
from playwright.sync_api import sync_playwright
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
SHOTS=os.environ.get('FR_SHOTS')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
save={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1}
def opts(pg): return pg.evaluate("[...document.querySelectorAll('#sEasy option')].map(o=>o.textContent)")
def chord(pg,key,q):
    pg.select_option('#sKey',str(key)); pg.select_option('#sChordQ',q); pg.wait_for_timeout(150)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900},device_scale_factor=2 if SHOTS else 1)
    ctx.add_init_script("window.__FRETROAD_TEST={}; try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL+'#sandbox'); pg.wait_for_timeout(500)
    if SHOTS: pg.add_style_tag(content='#toastHost{display:none!important}')
    pg.select_option('#sMode','chord'); pg.wait_for_timeout(200)
    check('easier-version picker shows in chord mode',pg.locator('#sEasy').is_visible())
    # unit checks on the voicing logic
    v=pg.evaluate("easyVersions('F',[1,3,3,2,1,1]).map(x=>[x.name,x.frets.join(','),x.capo,x.kept])")
    check('F offers the capo trick first',v and v[0][2]==1 and v[0][1]=='1,3,3,2,1,1',v)
    check('F offers the mini F on the top four strings',any(x[1]=='-1,-1,3,2,1,1' for x in v),v)
    check('every F version keeps 70 to 95% of the sound',all(70<=x[3]<=95 for x in v),v)
    v=pg.evaluate("easyVersions('Bm',[-1,2,4,4,3,2]).map(x=>x.frets.join(','))")
    check('Bm offers the four-string Bm',' -1,-1,4,4,3,2'.strip() in v,v)
    check('Bm offers Bm7 with open strings','-1,2,0,2,0,2' in v,v)
    check('open C needs no easy version',pg.evaluate("easyVersions('C',[-1,3,2,0,1,0]).length")==0)
    check('E-shape sus2 barre counts as a stretch',pg.evaluate("easyHardness([5,7,9,9,5,5]).stretch"))
    check('every easy version still holds the root and third',pg.evaluate("""['F','Bm','F#m','C#m','Bb','Gm','Cm','G#','Fm','Bbm'].every(s=>{var c=parseChord(s),sh=chordShape(s);
        return easyVersions(s,sh.frets).every(v=>{var p=easyPcs(v.frets); return p.indexOf(c.root)>-1&&p.indexOf(c.tones[1])>-1})})"""))
    check('every easy version is itself easy',pg.evaluate("""['F','Bm','F#m','C#m','Bb','Gm','Cm','G#','Fm','Bbm','D#','F7','Bm7','C#m7'].every(s=>{var sh=chordShape(s);
        return easyVersions(s,sh.frets).every(v=>{var h=easyHardness(v.capo?v.frets.map(f=>f<0?-1:f-v.capo):v.frets); return !h.stretch&&h.fingers<=4&&h.barreLen<=3})})"""))
    # UI: C major open is easy, the picker says so
    chord(pg,0,'')
    check('open C: picker disabled, says not needed',pg.locator('#sEasy').is_disabled() and 'Not needed' in opts(pg)[0],opts(pg))
    # F major
    chord(pg,5,'')
    check('F: picker offers versions',len(opts(pg))>=3 and not pg.locator('#sEasy').is_disabled(),opts(pg))
    check('F: note explains the barre','barre' in pg.inner_text('#sEasyNote'))
    if SHOTS: pg.locator('#v-sand').screenshot(path=SHOTS+'/1-F-full.png')
    i=[k for k,o in enumerate(opts(pg)) if 'Top four' in o][0]
    pg.select_option('#sEasy',index=i); pg.wait_for_timeout(300)
    check('mini F drawn: low strings muted',pg.locator('#boardS .orb.muted').count()==2)
    check('mini F note shows how much sound it keeps','Keeps about 80%' in pg.inner_text('#sEasyNote'),pg.inner_text('#sEasyNote'))
    if SHOTS: pg.locator('#v-sand').screenshot(path=SHOTS+'/2-F-mini.png')
    pg.select_option('#sEasy',index=1); pg.wait_for_timeout(300)
    check('capo version draws a capo bar',pg.locator('#boardS .links .link').count()==1)
    if SHOTS: pg.locator('#v-sand').screenshot(path=SHOTS+'/3-F-capo.png')
    pg.click('#sStrum'); pg.wait_for_timeout(100)
    # B minor, then four-string
    chord(pg,11,'m'); i=[k for k,o in enumerate(opts(pg)) if 'Top four' in o]
    check('Bm: four-string version offered',bool(i),opts(pg))
    if i:
        pg.select_option('#sEasy',index=i[0]); pg.wait_for_timeout(300)
        if SHOTS: pg.locator('#v-sand').screenshot(path=SHOTS+'/4-Bm-four.png')
    chord(pg,1,'m'); pg.select_option('#sEasy',index=1); pg.wait_for_timeout(300)
    if SHOTS: pg.locator('#v-sand').screenshot(path=SHOTS+'/5-Csm-capo.png')
    pg.select_option('#sMode','scale'); pg.wait_for_timeout(200)
    check('scale mode clears the capo bar and the note',pg.locator('#boardS .links .link').count()==0 and not pg.locator('#sEasyNote').is_visible())
    pg.select_option('#sMode','chord'); pg.select_option('#sKey','5'); pg.select_option('#sEasy',index=2); pg.wait_for_timeout(100)
    picked=pg.evaluate("easyCurrent().name"); pg.select_option('#sKey','10'); pg.wait_for_timeout(100)
    now=pg.evaluate("easyCurrent()&&easyCurrent().name")
    check('changing the key keeps the same kind of version, or turns it off',now in (picked,None),[picked,now])
    pg.select_option('#sKey','5'); pg.evaluate("setTuning('dadgad'); drawScale()"); pg.wait_for_timeout(200)
    check('DADGAD: picker turns off right after a tuning change',pg.locator('#sEasy').is_disabled() and 'standard tuning' in pg.inner_text('#sEasy'),pg.inner_text('#sEasy'))
    pg.evaluate("setTuning('std'); drawScale()"); pg.wait_for_timeout(200)
    check('back to standard: F offers versions again',not pg.locator('#sEasy').is_disabled())
    pg.set_viewport_size({'width':390,'height':900}); pg.select_option('#sKey','1'); pg.select_option('#sChordQ','m'); pg.select_option('#sEasy',index=1); pg.wait_for_timeout(200)
    check('phone width: picker label fits',pg.evaluate("(()=>{var s=document.querySelector('#sEasy'),c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(s).font;return c.measureText(s.options[s.selectedIndex].text).width<s.clientWidth-30})()"))
    check('no page errors',not errs,errs)
    b.close()
print('%d/%d passed'%(sum(res),len(res)))
if not all(res): raise SystemExit(1)
