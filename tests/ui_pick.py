"""Strum Lab and Fingerstyle Lab: two blocks, three levels each, animated pattern, shared drill-only metronome box."""
import os, json
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
from playwright.sync_api import sync_playwright
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
save={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'road','chSeen':[1],'tour':1}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); ctx=b.new_context(viewport={'width':1200,'height':900})
    ctx.add_init_script("window.__FRETROAD_TEST={}; try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL+'#map'); pg.wait_for_selector('#mods .mod',state='attached')
    pg.evaluate("document.querySelectorAll('.overlay').forEach(function(o){o.hidden=true})")
    check('no separate Strum Lab / Fingerstyle Lab blocks',pg.locator('.lab').count()==0)
    per=pg.evaluate("(()=>{var o={};['Beginner','Intermediate','Advanced'].forEach(t=>{var g=[...document.querySelectorAll('#mods .tier')].filter(h=>h.textContent===t)[0].nextElementSibling; o[t]={strum:[...g.querySelectorAll('.mod .tag')].filter(x=>x.textContent.startsWith('Strumming')).length,finger:[...g.querySelectorAll('.mod .tag')].filter(x=>x.textContent.startsWith('Fingerpicking')).length,other:[...g.querySelectorAll('.mod .tag')].filter(x=>!/^(Strumming|Fingerpicking)/.test(x.textContent)).length}}); return o})()")
    check('each level list has 3 strumming and 3 fingerpicking drills among the other drills',all(v['strum']==3 and v['finger']==3 and v['other']>0 for v in per.values()),per)
    check('picking drills are tagged and need no mic',pg.locator('.mod[data-id="strumfolk"] .tag').inner_text().startswith('Strumming') and 'no mic' in pg.locator('.mod[data-id="fingertravis"] .tag').inner_text())
    # pattern parsing
    r=pg.evaluate("(()=>{var o={}; __FRETROAD_TEST.PICK_DRILLS.forEach(function(m){ try{ var n=pkParse(m.mode,m.pattern).length; o[m.id]=n%(m.per)==0||m.per==3?n:-n }catch(e){ o[m.id]='ERR '+e.message } }); return o})()")
    check('every pattern parses and fills whole beats',all(isinstance(v,int) and v>0 for v in r.values()),r)
    check('every chord exists',pg.evaluate("__FRETROAD_TEST.PICK_DRILLS.every(function(m){return m.chords.every(function(c){return !!PK_CHORDS[c]})})"))
    # open a strum drill
    more=pg.locator('#modsBeginner + .mods-more')
    if more.count() and not pg.locator('.mod[data-id="strumfolk"]').is_visible(): more.click()   # a stage the player has left behind is folded
    pg.locator('.mod[data-id="strumfolk"]').click(); pg.wait_for_selector('#v-path:not([hidden]) #pkGrid .pk-cell')
    check('header metronome hidden, box at the top right',not pg.locator('#metroBtn').is_visible() and pg.evaluate("(()=>{var r=document.querySelector('#drMetro').getBoundingClientRect(); return r.left>innerWidth/2&&r.top<260})()"))
    check('chord shape is lit on the board (G: 5 sounding strings + muted none)',pg.locator('#boardK .orb').count()==6,pg.locator('#boardK .orb').count())
    check('the fretboard is actually drawn (not collapsed)',pg.evaluate("document.querySelector('#boardK').getBoundingClientRect().height")>100)
    check('skipped slots stay visible in the grid',pg.evaluate("[...document.querySelectorAll('#pkGrid .pk-cell')].every(c=>c.getBoundingClientRect().height>10)"))
    check('pattern grid shows 8 slots',pg.locator('#pkGrid .pk-cell').count()==8)
    pg.fill('#dmBpmN','200'); pg.locator('#dmBpmN').dispatch_event('change')
    pg.locator('#pkPlay').click()
    pg.wait_for_function("window.__FRETROAD_TEST.PK.i>=5",timeout=9000)
    check('Play steps through the slots and highlights one',pg.locator('#pkGrid .pk-cell.cur').count()==1 and pg.evaluate("__FRETROAD_TEST.MT.on"))
    check('caption names the stroke',any(w in pg.locator('#pkNow').inner_text() for w in ('strum','Skip','chuck')),pg.locator('#pkNow').inner_text())
    pg.locator('#pkPlay').click()
    check('Pause stops notes and the click it started',not pg.evaluate("__FRETROAD_TEST.PK.playing") and not pg.evaluate("__FRETROAD_TEST.MT.on"))
    # fingerstyle drill
    pg.evaluate("location.hash='practice-fingertravis'"); pg.wait_for_selector('#pkGrid .pk-cell')
    check('fingerstyle grid shows finger letters',pg.locator('#pkGrid .pk-cell b').first.inner_text()=='p')
    pg.fill('#dmBpmN','180'); pg.locator('#dmBpmN').dispatch_event('change')
    pg.locator('#pkPlay').click(); pg.wait_for_function("window.__FRETROAD_TEST.PK.i>=3",timeout=9000)
    check('caption names a finger and a string',('finger' in pg.locator('#pkNow').inner_text() or 'thumb' in pg.locator('#pkNow').inner_text()),pg.locator('#pkNow').inner_text())
    pg.locator('#pkPlay').click()
    # switching to a path drill still works, shared box moves over
    pg.evaluate("location.hash='practice-pathfull'"); pg.wait_for_selector('#boardD .orb.ghost')
    check('path drill after a pick drill: box and board mounted',pg.locator('#drMetro').is_visible() and pg.locator('#pkBlock').is_visible()==False)
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    check('header metronome is back on the map',pg.locator('#metroBtn').is_visible() and not pg.locator('#drMetro').is_visible())
    # Daily: two tracks (strumming with a pick, fingerpicking), three levels each, picking patterns mixed with the fretting exercises
    for tr in ('strum','finger'):
        for lv in ('beginner','intermediate','advanced'):
            check('Daily %s / %s pool has 3 patterns plus the 10 fretting exercises'%(tr,lv),pg.evaluate("(()=>{var p=warmPool('%s','%s'); return p.filter(x=>x.pick&&x.pick.kind==='%s').length==3&&p.length==13})()"%(lv,tr,tr)))
    pg.evaluate("location.hash='warmup'"); pg.wait_for_selector('#v-warm:not([hidden]) .trackpick')
    check('Daily opens with two options',pg.locator('.trackbtn').count()==2)
    pg.locator('.trackbtn[data-track="strum"]').click(); pg.wait_for_selector('#v-warm .lvlpick:not(.trackpick)')
    pg.locator('.lvlbtn').first.click(); pg.wait_for_selector('#v-warm .wcard')
    check('the track switcher is always visible with strumming selected',pg.locator('.trackseg').count()==2 and 'Strumming' in pg.locator('.trackseg.on').inner_text())
    ok=pg.evaluate("(()=>{for(var i=0;i<14;i++){ if(W.ex.pick) return true; W.bump++; warmRender(); } return false})()")
    check('a strumming pattern comes up in Daily within the cycle',ok and pg.evaluate("W.ex.pick.kind")=='strum')
    check('Daily pattern: grid, board and top-right metronome are shown',pg.locator('.wcard #pkGrid .pk-cell').count()>=4 and pg.locator('.wcard #boardK').is_visible() and pg.locator('#drMetro').is_visible() and not pg.locator('#pkPlay').is_visible())
    pg.locator('.wcard .row .btn:has-text("Start the timer")').click(); pg.wait_for_function("window.__FRETROAD_TEST.PK.i>=2",timeout=12000)
    check('the timer starts the pattern and the click',pg.evaluate("__FRETROAD_TEST.PK.playing && __FRETROAD_TEST.MT.on"))
    pg.locator('.wcard .row .btn:has-text("Pause")').click()
    pg.locator('.trackseg:has-text("Fingerpicking")').click(); pg.wait_for_selector('#v-warm .wcard')
    check('switching track keeps the level and swaps the pool',pg.evaluate("save.warm.track")=='finger' and pg.evaluate("warmPool(warmLevel()).filter(x=>x.pick)[0].pick.kind")=='finger')
    pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])')
    check('header metronome back after Daily',pg.locator('#metroBtn').is_visible())
    check('no errors',not errs,errs); b.close()
print('ui_pick:',('ALL PASS' if all(res) else 'FAILURES'))
