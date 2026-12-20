"""Sandbox 'Chords in a key': the seven chords of a key, their numerals and spelling, one at a time on the neck."""
import os, json
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
from playwright.sync_api import sync_playwright
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
save={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1}
def names(pg,root,scale): return pg.evaluate("keyChords(%d,%s).chords.map(c=>c.roman+' '+c.name).join(', ')"%(root,json.dumps(scale)))
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1200,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={}; try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL+'#sandbox'); pg.wait_for_timeout(500)
    # theory
    n=names(pg,0,'Major'); check('C major: I C, ii Dm, iii Em, IV F, V G, vi Am, vii° B°',n=='I C, ii Dm, iii Em, IV F, V G, vi Am, vii° B°',n)
    n=names(pg,0,'Major pentatonic'); check('C major pentatonic borrows the C major chords',n=='I C, ii Dm, iii Em, IV F, V G, vi Am, vii° B°',n)
    n=names(pg,9,'Minor pentatonic'); check('A minor pentatonic borrows A natural minor',n=='i Am, ii° B°, ♭III C, iv Dm, v Em, ♭VI F, ♭VII G',n)
    n=names(pg,5,'Major'); check('F major spells B♭, not A♯',n.split(', ')[3]=='IV B♭',n)
    n=names(pg,7,'Mixolydian'); check('G mixolydian has its own chords (v minor, ♭VII)',n=='I G, ii Am, iii° B°, IV C, v Dm, vi Em, ♭VII F',n)
    miss=pg.evaluate("(()=>{var m=[];for(var r=0;r<12;r++)['Major','Natural minor','Dorian','Mixolydian'].forEach(s=>keyChords(r,s).chords.forEach(c=>{if(!chordShapeOptions(c.sym).length)m.push(c.sym)}));return m})()")
    check('every chord of every key has a shape on file',not miss,miss)
    # UI
    pg.select_option('#sKey','0'); pg.select_option('#sMode','keys'); pg.select_option('#sScale','Major pentatonic'); pg.wait_for_timeout(200)
    check('seven chord buttons',pg.locator('.kc-btn').count()==7)
    check('scale-only controls hidden',not pg.is_visible('#sTri') and not pg.is_visible('#sChordQ'))
    pg.locator('.kc-btn').nth(3).click(); pg.wait_for_timeout(150)
    check('IV is selected',pg.inner_text('.kc-btn.on').replace('\n','')=='IVF')
    check('heading names the chord',pg.inner_text('#sKeyOut .kc-now').startswith('IV'))
    roots=pg.locator('#boardS .orb.kc-root').count(); outside=pg.locator('#boardS .orb.ghost').count()
    check('F is outside C major pentatonic, so its roots are drawn as rings (%d)'%outside,roots>0 and outside==roots)
    check('the note explains the borrowed chords','parent key' in pg.inner_text('#sKeyOut'))
    pg.evaluate("document.querySelector('#boardS .hit[data-s=\"5\"][data-f=\"1\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg.wait_for_timeout(60)
    check('clicking a chord note outside the scale is not flagged as wrong',pg.locator('#boardS .orb.miss').count()==0)
    pg.locator('.kc-btn').nth(2).focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('keyboard focus stays on the chord button',pg.evaluate("document.activeElement.classList.contains('kc-btn')&&document.activeElement.classList.contains('on')"))
    pg.locator('.kc-btn').nth(3).click(); pg.wait_for_timeout(100)
    pg.click('#sKNext'); pg.wait_for_timeout(150); check('next goes to V',pg.inner_text('.kc-btn.on').startswith('V'))
    pg.select_option('#sKView','shape'); pg.wait_for_timeout(150)
    check('one shape view draws a playable G (%d notes)'%pg.locator('#boardS .orb').count(),3<=pg.locator('#boardS .orb').count()<=6 and pg.is_visible('#sShapeLbl'))
    pg.click('#sKPlay'); pg.wait_for_timeout(100); check('play through starts on I',pg.inner_text('.kc-btn.on').startswith('I\n') and pg.inner_text('#sKPlay')=='Stop')
    pg.wait_for_timeout(2150); check('then moves to ii',pg.inner_text('.kc-btn.on').startswith('ii'))
    pg.select_option('#sMode','scale'); pg.wait_for_timeout(150)
    check('leaving the mode stops play through and hides the chord row',pg.inner_text('#sKPlay')=='Play through' and not pg.is_visible('.kc-row') and not pg.is_visible('#sShapeLbl'))
    pg.select_option('#sMode','chord'); pg.wait_for_timeout(150)
    check('chord mode still offers shapes and hides the chord-tone box',pg.is_visible('#sShapeLbl') and not pg.is_visible('#sTri'))
    check('no errors',not errs,errs); b.close()
print('ui_keychords:',('ALL PASS' if all(res) else 'FAILURES'))
