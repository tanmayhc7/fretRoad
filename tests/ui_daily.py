"""The daily puzzles (js/daily/): Chord Fusion and Deep Cuts, new every day, one go a day, streak, sharing, save.
Run: python3 tests/ui_daily.py   (SHOTS=dir saves previews)"""
import os, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
# over http: Chromium does not keep localStorage reliably across a reload on file://
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_port; SHOTS=os.environ.get('SHOTS')
if SHOTS: os.makedirs(SHOTS,exist_ok=True)
res=[]; errs=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x!='' and not c) else ''))
SAVE={'done':[1,2,3,4,5],'passed':[1,2,3,4,5],'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1}
def page(b,save=SAVE,w=1280,h=900,**k):
    ctx=b.new_context(viewport={'width':w,'height':h},**k)
    ctx.add_init_script("window.__FRETROAD_TEST={};try{ if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)}catch(e){}"%json.dumps(json.dumps(save)))
    pg=ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])'); return pg
def shot(pg,n):
    if SHOTS: pg.wait_for_timeout(400); pg.screenshot(path=SHOTS+'/'+n+'.png')
def guess(pg,code):
    r=code.rstrip('m'); pg.click('#dgBot .dg-roots [data-r="%s"]'%r); pg.click('#dgBot [data-q="%s"]'%('m' if code.endswith('m') else '')); pg.click('#fuGo')
with sync_playwright() as p:
    b=p.chromium.launch(); pg=page(b); ev=pg.evaluate
    # ---- every day is new ----
    r=ev("""()=>{ var L=fuPairs().length,day=dayIndex(new Date()),o={L:L,bad:[],seen:{}}; for(var n=day;n<day+3*L;n++){ var P=fuPuzzle(n),k=P.pair.map(fuCode).sort().join('+'); 
        var c={}; P.cells.forEach(x=>c[x.pc]=1); if(Object.keys(c).length!==P.all.length||!P.both.length||P.cells.some(x=>x.f<0||x.f>12)) o.bad.push(n);
        if(o.seen[k]&&n-o.seen[k]<2) o.bad.push('next day '+n); o.seen[k]=n; } o.kinds=Object.keys(o.seen).length; delete o.seen; return o; }""")
    check('fusion: every pair shows all its notes on the neck and none repeats the next day',not r['bad'],r); check('fusion: every fair pair is used',r['kinds']==r['L'] and r['L']>=140,r)
    check('fusion: no repeat inside one round of pairs',ev("()=>{var L=fuPairs().length,c=Math.ceil(dayIndex(new Date())/L)*L,s={}; for(var i=0;i<L;i++) s[fuPuzzle(c+i).pair.map(fuCode).sort().join()]=1; return Object.keys(s).length===L}"))
    check('fusion: no other two major or minor chords make the same mix',ev("""()=>{ var C=[]; for(var i=0;i<24;i++) C.push({r:i%12,q:i<12?'':'m'}); return fuPairs().every(p=>{ var k=fuKey(fuPcs(p[0]).concat(fuPcs(p[1]))),n=0; C.forEach((a,i)=>C.slice(i+1).forEach(b=>{ if(fuKey(fuPcs(a).concat(fuPcs(b)))===k) n++; })); return n===1; }); }"""))
    r=ev("""()=>{ var day=dayIndex(new Date()),seen={},o={dup:0,bad:[],same:0}; for(var n=day;n<day+1500;n++){ var L=dcSet(n),k=L.map(p=>p.text).join('|'); if(seen[k]) o.dup++; seen[k]=1; if(new Set(L.map(p=>p.text)).size<7) o.same++;
        if(n<day+400) L.forEach(function(p,i){ var a=dcAll(p); if(!a.some(x=>x.lv===3)||!a.some(x=>x.lv===0)) o.bad.push([n-day,p.text,a.map(x=>x.lv).join('')]); }); } o.n=o.bad.length; o.bad=o.bad.slice(0,6); return o; }""")
    check('deep cuts: 1500 days, no two the same',r['dup']==0,r); check('deep cuts: seven different questions every day',r['same']==0,r); check('deep cuts: every question has an easy answer and a deep cut',r['n']==0,r)
    r=ev("()=>{var d=dayIndex(new Date()),o=[]; for(var i=-20;i<1500;i++){var a=dcSet(d+i).map(p=>p.text),b=dcSet(d+i+1).map(p=>p.text); b.filter(x=>a.indexOf(x)>-1).forEach(x=>o.push(i+' '+x))} return [o.length,o.slice(0,4),JSON.stringify(Object.keys(dcPools()).map(k=>dcPools()[k].length))]}"); check('deep cuts: no question from one day comes back the next (1500 days)',r[0]==0,r)
    check('the same date gives the same puzzle',ev("JSON.stringify(dcSet(20815))===JSON.stringify(dcSet(20815))&&JSON.stringify(fuPuzzle(20815))===JSON.stringify(fuPuzzle(20815))"))
    # ---- reading answers ----
    for t,w in {'Am':'9 m','am':'9 m','a minor':'9 m','Eb':'3 ','eb':'3 ','e flat major 7':'3 maj7','E♭maj7':'3 maj7','F#m7':'6 m7','f sharp minor 7':'6 m7','Bb':'10 ','bb':'10 ','b':'11 ','Bdim':'11 dim','C major':'0 ','CM7':'0 maj7','Cm7b5':'0 m7b5','c half diminished':'0 m7b5','B°7':'11 dim7','Dsus4':'2 sus4','d sus':'2 sus4','G dominant 7':'7 7','E5':'4 5','A power chord':'9 5','Cadd9':'0 add9','C minor 7 flat 5':'0 m7b5','C aug':'0 aug','G7sus4':'7 7sus4','Abm':'8 m','C-7':'0 m7','A minor chord':'9 m','Cmaj9':'0 maj9','E7#9':'4 7#9','E7♯9':'4 7#9','C13':'0 13','Am11':'9 m11','CmMaj7':'0 mmaj7','CmM7':'0 mmaj7','C minor major 7':'0 mmaj7','C6/9':'0 69','Cma7':'0 maj7','Cmi':'0 m','C△7':'0 maj7','G7b9':'7 7b9','F #m':'6 m','C.':'0 ','CM9':'0 maj9','C major chord':'0 '}.items():
        g=ev("t=>{var c=dcChord(t); return c&&c.r+' '+c.q}",t); check('reads the chord '+t,g==w,g)
    check('does not guess at nonsense',ev("['H','','hello','C/G','E7#5#9','Cxyz','12','dad','bad','constructor','C constructor'].every(t=>dcChord(t)===null)&&dcScale('C constructor')===null"),ev("['H','','hello','C/G','E7#5#9','Cxyz','12','dad','bad','constructor'].map(t=>JSON.stringify(dcChord(t)))"))
    for t,w in {'A minor':'9 natural minor','Am':'9 natural minor','C':'0 major','A minor pentatonic':'9 minor pentatonic','am pentatonic':'9 minor pentatonic','B blues':'11 blues','Bb blues':'10 blues','A blues scale':'9 blues','D dorian':'2 dorian','E phrygian dominant':'4 phrygian dominant','f# lydian mode':'6 lydian','C whole tone':'0 whole tone','G half-whole diminished':'7 diminished (half-whole)','A flat major':'8 major'}.items():
        g=ev("t=>{var c=dcScale(t); return c&&c.r+' '+c.k}",t); check('reads the scale '+t,g==w,g)
    check('C is a radio hit for G, E flat maj7 a deep cut',ev("(()=>{var p={kind:'chord',pcs:[7]};return [dcJudge(p,'C').lv,dcJudge(p,'Ebmaj7').lv,dcJudge(p,'G').lv,dcJudge(p,'D').ok].join()})()")=='0,3,0,false')
    check('a wrong try and a repeated kind each cost a level',ev("(()=>{var p={kind:'chord',pcs:[7]};return [dcJudge(p,'Ebmaj7',[],1).lv,dcJudge(p,'Ebmaj7',['#0 maj7']).lv,dcJudge(p,'Ebmaj7',['#0 maj7'],5).lv].join()})()")=='2,2,0')
    check('names are spelled by the chord',ev("[dgSpell(3,[0,3,7]).join(' '),dgSpell(4,[0,4,7]).join(' '),dgSpell(3,[0,4,7,11]).join(' '),dgSpell(11,[0,3,6,9]).join(' '),dgSpell(0,[0,3,7]).join(' ')].join('|')")=='E♭ G♭ B♭|E G♯ B|E♭ G B♭ D|B D F A♭|C E♭ G',ev("[dgSpell(3,[0,3,7]).join(' '),dgSpell(11,[0,3,6,9]).join(' ')]"))
    check('no chord is spelled with a double sharp or worse',ev("(()=>{var o=[];for(var r=0;r<12;r++) ['','m'].forEach(q=>{var s=dgSpell(r,CHORD_Q[q]).join(' '); if(/♯♯|♭♭/.test(s)) o.push(s)}); return o.join('|')})()")=='')
    # ---- the card and Chord Fusion ----
    check('the map card offers both','Chord Fusion' in pg.inner_text('#dgCard') and 'Deep Cuts' in pg.inner_text('#dgCard'))
    if SHOTS: pg.locator('#dgCard').scroll_into_view_if_needed()
    shot(pg,'desktop-1-map-card')
    pg.locator('.dg-game').nth(0).click(); pg.wait_for_selector('#v-daily:not([hidden])')
    pair=ev("FU.P.pair.map(fuCode)"); allc=[str(i) for i in range(12)]+[str(i)+'m' for i in range(12)]; bad=[c for c in allc if c not in pair]
    check('no note is named before it is tapped',ev("[...document.querySelectorAll('#boardG .orb text')].every(t=>!t.textContent)")); check('Guess waits for a root',pg.is_disabled('#fuGo'))
    ev("()=>{var c=FU.P.cells[0]; document.querySelector('#boardG .hit[data-s=\"'+c.s+'\"][data-f=\"'+c.f+'\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))}"); check('tapping a note names it',ev("[...document.querySelectorAll('#boardG .orb text')].filter(t=>t.textContent===NAMES[FU.P.cells[0].pc]).length")>=1)
    guess(pg,bad[0]); check('a miss says why and unlocks the shared notes','share' in pg.inner_text('.dg-hints') and len(pg.inner_text('.dg-say'))>20 and '4 wrong guesses left' in pg.inner_text('.dg-left'),pg.inner_text('#dgBot'))
    check('a note named by tapping stays named after a guess',ev("[...document.querySelectorAll('#boardG .orb text')].filter(t=>t.textContent).length")>=1)
    guess(pg,bad[0]); check('the same guess twice is free','already tried' in pg.inner_text('.dg-say') and ev("fuState().miss.length")==1)
    guess(pg,bad[1]); guess(pg,bad[2]); check('three hints after three misses',pg.locator('.dg-hints li').count()==3)
    guess(pg,pair[0]); check('one found: it is named and its notes light up',pg.locator('.dg-slot.on').count()==1 and pg.locator('#boardG .orb.found, #boardG .orb.root').count()>0)
    shot(pg,'desktop-2-chord-fusion')
    pg.reload(); pg.wait_for_selector('#v-daily:not([hidden])'); check('a reload keeps the guesses',ev("fuState().g.length")==4)
    guess(pg,pair[1]); check('solved','Solved with 3 misses'==pg.inner_text('#dgBot h3'),pg.inner_text('#dgBot h3')); check('finished: no more guesses',pg.locator('#fuGo').count()==0 and ev("save.daily.d[dayKey()].f.w")==1)
    t=ev("fuShareText(fuState())"); check('the shared text spoils nothing',t.count('🟥')==3 and t.count('🟩')==2 and 'https://tanmayhc7.github.io/fretRoad/#fusion' in t and not any(ev("fuName(fuOf('%s'))"%c) in t for c in pair),t)
    shot(pg,'desktop-3-fusion-solved'); check('puzzle streak is 1, Daily practice is untouched',ev("dgStreak()===1&&!(save.warm&&save.warm.days&&save.warm.days[dayKey()])"))
    # ---- Deep Cuts ----
    pg.locator('#dgBot .btn',has_text='Play Deep Cuts').click(); pg.wait_for_selector('.dg-levels'); check('it starts only when asked',ev("DC.on")==False); shot(pg,'desktop-4-deep-cuts-start')
    pg.locator('#dgTop .btn.primary').click()
    TAP="([s,f])=>document.querySelector('#boardG .hit[data-s=\"'+s+'\"][data-f=\"'+f+'\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"
    for i in range(7):
        check('question %d'%(i+1),'Question %d of 7'%(i+1) in pg.inner_text('#dgTop')); kind=ev("DC.L[DC.i].kind")
        if i==1:
            pg.fill('#dcIn','qqq'); pg.keyboard.press('Enter'); check('an answer it cannot read costs nothing','do not know' in pg.inner_text('.dg-say') and ev("DC.wrong")==0)
            w=ev("['C','D','E','F','G','A','B'].find(x=>!dcJudge(DC.L[1],x).ok)"); pg.fill('#dcIn',w); pg.keyboard.press('Enter'); check('a wrong answer says why','Try another' in pg.inner_text('.dg-say') and ev("DC.wrong")==1); shot(pg,'desktop-5-deep-cuts-question')
        if i==3: ev("DC.left=50"); pg.wait_for_function("!DC.on"); check('time up scores nothing and shows answers','Time is up' in pg.inner_text('.dg-say') and 'A deep cut' in pg.inner_text('.dg-tip') and ev("save.daily.d[dayKey()].c.t[3]")==-1)
        elif i==4: pg.locator('#dgTop .btn',has_text='Skip').click(); check('skipped','Skipped' in pg.inner_text('.dg-say'))
        else:
            a=ev("dcAll(DC.L[DC.i]).filter(o=>o.lv===3)[0].x")
            if kind=='neck': ev(TAP,[a['s'],a['f']])
            else: pg.fill('#dcIn',a); pg.keyboard.press('Enter')
            check('answer taken',ev("save.daily.d[dayKey()].c.t.length")==i+1 and ev("DC.on")==False)
            if i==2: shot(pg,'desktop-6-deep-cuts-answer')
        if i==1: pg.evaluate("location.hash='map'"); pg.wait_for_selector('#v-map:not([hidden])'); check('leaving stops the clock, and the card says carry on',ev("DC.t===0") and 'Carry on' in pg.inner_text('#dgCard')); pg.evaluate("location.hash='deepcuts'"); pg.locator('#dgTop .btn.primary',has_text='Carry on from question 3').click(); continue
        pg.locator('#dgTop .btn.primary').click()
    s=ev("dcScore(save.daily.d[dayKey()].c.t)"); check('the score is the sum','%d of 700'%s==pg.inner_text('#dgBot h3') and s>100,s); check('seven lines in the result',pg.locator('.dg-res li').count()==7 and pg.locator('.dg-res .a').nth(0).inner_text()!='')
    shot(pg,'desktop-7-deep-cuts-result'); t=ev("dcShareText(dgRec(dayKey(),'c'))"); check('shared text has seven marks',t.split('\n')[1].count('✖️')==2 and '#deepcuts' in t,t)
    pg.reload(); pg.wait_for_selector('.dg-res'); check('one go a day',pg.locator('#dgTop .btn').count()==0)
    # ---- sharing ----
    ev("()=>{ window.got=''; Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:t=>{got=t; return Promise.resolve()}}}); }"); pg.locator('#dgBot .btn',has_text='Share').click(); pg.wait_for_timeout(100); check('share copies the result','Deep Cuts' in ev('got'))
    ev("()=>{ Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}); document.execCommand=()=>false; }"); pg.locator('#dgBot .btn',has_text='Share').click(); check('with no clipboard the text is shown to copy','Deep Cuts' in pg.input_value('.dg-copy'))
    # ---- streak, damage, reset, combining ----
    check('streak: gap breaks it, today open does not',ev("""()=>{ var k=n=>{var d=new Date(); d.setDate(d.getDate()-n); return ymd(d)}; save.daily={d:{}}; [1,2,3,5].forEach(n=>save.daily.d[k(n)]={f:{w:0}}); var a=dgStreak(); save.daily.d[k(0)]={c:{t:[],a:[],w:1}}; return a+','+dgStreak(); }""")=='3,4')
    check('old days shrink but keep the streak',ev("""()=>{ save.daily={d:{'2020-01-01':{f:{g:['0'],w:1}},'2020-01-02':{f:{g:['0']}}}}; dgTrim(); return JSON.stringify(save.daily.d); }""")=='{"2020-01-01":{"f":{"w":1}}}')
    for bad_ in ["'x'","{d:[]}","{d:{[dayKey()]:'x'}}","{d:{[dayKey()]:{f:'x',c:7}}}","{d:{[dayKey()]:{f:{g:'x',w:1},c:{t:{},a:[1],w:1}}}}","{d:{[dayKey()]:{f:{g:['99','x',3]},c:{t:[9,3,'a'],a:null}}}}"]:
        ev("()=>{ save.daily=%s; location.hash='map'; dgMapDraw(); dgOpen('fusion'); dgOpen('deepcuts'); showMap(); }"%bad_)
    check('damaged saves open anyway',not errs,errs)
    check('combining two devices keeps the finished puzzle',ev("""()=>{ var m=cloudMerge({done:[],daily:{d:{a:{f:{g:['1','2']}},b:{c:{t:[1],a:['']}}}}},{done:[],daily:{d:{a:{f:{g:['3'],w:1}},c:{f:{g:[],w:0}}}}}).daily.d; return m.a.f.w===1&&m.b.c.t.length===1&&m.c.f.w===0&&!cloudBlank({daily:{d:{a:1}}}); }"""))
    # ---- losing ----
    q=page(b); q.evaluate("location.hash='fusion'"); q.wait_for_selector('#fuGo'); [guess(q,c) for c in [c for c in allc if c not in q.evaluate("FU.P.pair.map(fuCode)")][:5]]
    check('five misses end it and name both',q.inner_text('#dgBot h3')=='Not this time' and '?' not in q.inner_text('.dg-slots') and q.evaluate("save.daily.d[dayKey()].f.w")==0)
    # a new day brings new puzzles
    q.evaluate("location.hash='map'"); q.evaluate("()=>{ var O=Date,add=864e5; window.Date=class extends O{ constructor(...a){ if(a.length) super(...a); else super(O.now()+add); } static now(){ return O.now()+add; } }; location.hash='fusion'; }"); q.wait_for_selector('#fuGo'); check('tomorrow there is a new one to play',q.evaluate("fuState().g.length")==0)
    # the same question answered in two tabs counts once
    cx=b.new_context(); cx.add_init_script("if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(SAVE))); A=cx.new_page(); B=cx.new_page()
    for t in (A,B): t.goto(URL+'#deepcuts'); t.locator('#dgTop .btn.primary').click()
    B.locator('#dgTop .btn',has_text='Skip').click(); A.wait_for_function("dgRec(DG.day,'c').t.length===1"); A.locator('#dgTop .btn',has_text='Skip').click()
    check('two tabs: the first question is counted once',A.evaluate("dgRec(DG.day,'c').t.length")==1 and 'Question 2 of 7' in A.inner_text('#dgTop'))
    # the second bug hunt
    A.evaluate("location.hash='map'"); A.evaluate("()=>{save.daily={}; location.hash='deepcuts'}"); A.locator('#dgTop .btn.primary',has_text='Start').click(); A.locator('#dgTop .btn',has_text='Skip').click(); A.locator('#dgTop .btn.primary').click()
    A.fill('#dcIn',A.evaluate("dcAll(DC.L[1])[0].x")); [A.keyboard.down('Enter') for _ in range(4)]; A.keyboard.up('Enter'); check('holding Enter does not skip the explanation',A.is_visible('text=Next question') and A.evaluate("DC.i")==1)
    A.keyboard.press('Enter'); check('a fresh Enter goes on',A.evaluate("DC.i")==2); A.evaluate("openPrefs()"); A.wait_for_timeout(200); l=A.evaluate("DC.left"); A.wait_for_timeout(500); check('the clock waits behind Settings',A.evaluate("DC.left")==l); A.click('#prefClose'); A.wait_for_timeout(400); check('and goes on after',A.evaluate("DC.left")<l)
    check('every name shown can be typed back, one letter per note',A.evaluate("()=>{for(var r=0;r<12;r++) for(var q in DC_CQ){var c=dcChord(dgChord(r,q)),s=dgSpell(r,DG_Q[q]); if(!c||c.r!==r||c.q!==q||new Set(s).size!==s.length||s.some(x=>!/^[A-G](♯♯?|♭)?$/.test(x))) return dgChord(r,q)+' '+s} return true}")==True,A.evaluate("()=>{var o=[];for(var r=0;r<12;r++) for(var q in DC_CQ){var c=dcChord(dgChord(r,q)),s=dgSpell(r,DG_Q[q]); if(!c||c.r!==r||c.q!==q||new Set(s).size!==s.length||s.some(x=>!/^[A-G](♯♯?|♭)?$/.test(x))) o.push(dgChord(r,q)+' '+s)} return o.slice(0,12)}"))
    A.evaluate("()=>{save.daily={}; location.hash='fusion'}"); A.wait_for_selector('#fuGo'); A.evaluate("()=>{var c=FU.P.cells[0]; fuTap(c.s,c.f)}"); check('a tapped note is also said, and the marked places are labelled','That is ' in A.inner_text('.dg-say') and A.evaluate("document.querySelectorAll('#boardG .hit[aria-label$=\"in the mix\"]').length===FU.P.cells.length"))
    # found on the iPhone simulator
    check('an A, an E, an F; a B, a C, a D, a G',A.evaluate("dcPools().neck.every(p=>/^Tap an [AEF]|^Tap a [BCDG]/.test(p.text))"))
    for lf in (False,True):
        f=page(b,{**SAVE,'lefty':lf,'warm':{'days':{}}},w=402,h=874,has_touch=True); f.evaluate("location.hash='fusion'"); f.wait_for_selector('#fuGo'); f.evaluate("document.querySelector('#boardG').scrollLeft=%d"%(-400 if lf else 400))
        gap=f.evaluate("document.querySelector('.dg-go').getBoundingClientRect().top-document.querySelector('.dg-roots').getBoundingClientRect().bottom"); check('room between the note buttons and Major / Minor',gap>=12,gap)
        f.evaluate("location.hash='deepcuts'"); f.locator('#dgTop .btn.primary').click(); check('Deep Cuts opens the neck at the nut'+(' (left-handed)' if lf else ''),f.evaluate("document.querySelector('#boardG').scrollLeft")==0 and f.evaluate("document.querySelector('#boardG').scrollWidth>document.querySelector('#boardG').clientWidth"))
        f.locator('#dgTop .btn',has_text='Skip').click(); f.locator('#dgTop .btn.primary').click(); w=f.evaluate("['C','D','E','F','G','A','B'].find(x=>!dcJudge(DC.L[1],x).ok)"); f.fill('#dcIn',w); f.keyboard.press('Enter')
        low=f.evaluate("""()=>{var P=dcPools(),m=[0]; Object.keys(P).forEach(k=>P[k].forEach(p=>{ if(p.kind==='neck') return; DC.L[1]=p; dcStop(); dcAsk(); ['C','B','F#m7b5','Ebmaj7','F# phrygian dominant'].forEach(x=>{ var j=dcJudge(p,x,[],0); if(j&&!j.ok) dcTry(x); 
            var y=Math.round(Math.max(...[...document.querySelectorAll('.dg-form .btn')].map(b=>b.getBoundingClientRect().bottom))+scrollY); if(!/Skip/.test(document.querySelector('.dg-form').textContent)) y=9999; if(y>m[0]) m=[y,p.text,document.querySelector('.dg-say').textContent]; }); })); return m}""")
        check('the answer row, with Skip in it, stays above the keyboard for every question and reply',0<low[0]<=433,low)   # 433: where it ended in build 16, which fitted on the iPhone
        f.fill('#dcIn',''); w=f.evaluate("['C','D','E','F','G','A','B'].find(x=>{var j=dcJudge(DC.L[1],x);return j&&!j.ok})"); f.fill('#dcIn',w); f.keyboard.press('Enter')
        check('"Try another" is above the answer box',f.evaluate("document.querySelector('.dg-say').getBoundingClientRect().bottom<=document.querySelector('#dcIn').getBoundingClientRect().top") and 'Try another' in f.inner_text('.dg-say')); check('the story button is out of the way while typing',not f.is_visible('#storyBtn'))
        if not lf: shot(f,'phone-wrong-answer')
        f.evaluate("location.hash='map'"); f.wait_for_selector('#v-map:not([hidden])'); check('and back afterwards',f.is_visible('#storyBtn'))
        f.evaluate("()=>{var d=new Date(); d.setDate(d.getDate()-1); window.CX_NUDGE_HOUR=0; save.warm={days:{}}; save.warm.days[ymd(d)]='x'; drawMap(); cxNudgeDraw(); window.scrollTo(0,0)}")
        r=f.evaluate("()=>{var n=document.querySelector('#cxNudge').getBoundingClientRect(),c=document.querySelector('.hero-cta').getBoundingClientRect(); return [n.height,c.top-n.bottom,n.top-c.bottom]}"); check('the streak card does not touch the start button',r[0]>0 and max(r[1],r[2])>=12,r)
        if not lf: shot(f,'phone-streak-card')
    # ---- new player, phone, light, left-handed ----
    n=page(b,{**SAVE,'done':[],'passed':[]}); check('no card before the first stop is cleared',not n.is_visible('#dgCard'))
    for tag,extra in (('phone',{}),('phone-light',{'theme':'light'}),('phone-left',{'lefty':True})):
        ph=page(b,{**SAVE,**extra},w=390,h=844,has_touch=True,device_scale_factor=2)
        if tag=='phone': ph.locator('#dgCard').scroll_into_view_if_needed(); shot(ph,'phone-1-map-card')
        for g in ('fusion','deepcuts'):
            ph.evaluate("h=>{location.hash=h}",g); ph.wait_for_selector('#v-daily:not([hidden])'); ph.wait_for_timeout(200)
            if g=='deepcuts': ph.locator('#dgTop .btn.primary').click(); ph.locator('#dgTop .btn',has_text='Skip').click(); ph.locator('#dgTop .btn.primary').click(); ph.fill('#dcIn','Eb')
            shot(ph,tag+'-'+g); check(tag+' '+g+': nothing wider than the screen',ph.evaluate("document.documentElement.scrollWidth")<=390)
    b.close()
check('no page errors',not errs,errs); print(sum(res),'of',len(res)); raise SystemExit(0 if all(res) else 1)
