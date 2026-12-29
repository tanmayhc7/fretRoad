"""Second whole-app bug hunt (2026-12-25): regression checks. Prints OK or BUG per line. Run: python3 tests/ui_whole_hunt2_qa.py"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
URL='file://'+os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/index.html'
ALL=list(range(1,26))
BASE={'done':ALL,'passed':ALL,'best':{},'intro':True,'story':'jordan','chSeen':[1,2,3,4],'tour':1,'coach':{'facts':[],'log':[],'seen':1,'tipOff':True}}
bad=[]
def out(n,ok,x=''): bad.append(n) if not ok else None; print(('OK  ' if ok else 'BUG ')+n,'' if ok else x,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']); errs=[]
    def page(save=None,h='',width=1280,height=900,**kw):
        c=b.new_context(viewport={'width':width,'height':height},**kw)
        c.add_init_script("window.__FRETROAD_TEST={};if(!localStorage.getItem('fretroad-v1'))localStorage.setItem('fretroad-v1',%s)"%json.dumps(json.dumps(dict(BASE,**(save or {})))))
        g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:200])); g.goto(URL+h); g.wait_for_timeout(400); return g

    # ---- songs: charts ----
    g=page(); seq=lambda t: g.evaluate("t=>parseChart(t,'T').seq.join(' ')",t)
    r=seq('Riff\ne|-------0-|\nB|---------|\nG|---------|\nD|---------|\nA|---------|\nE|-0-3-----|\n\nEm C\nla la'); out('charts: empty tab strings are not chords',r=='Em C',r)
    for t,w in (('C6/9 A7sus','C6/9 A7sus'),('D2 G','D2 G'),('C(add9) G9sus4','Cadd9 G9sus4'),('E7+ Am','E7+ Am'),('Cadd9* G','Cadd9 G'),('[G D Em C]','G D Em C'),('G-D-Em-C','G D Em C'),('[G]la [D]la','G D')): r=seq(t+'\nhello there my friend'); out('charts: reads '+t,r==w,r)
    r=seq('A dog and a cat\nBe good to me\nHey-Ho'); out('charts: lyrics stay lyrics',r=='',r)
    r=g.evaluate("(()=>{var c=parseChart('{title: X}\\n{c: Verse 1}\\n{sot}\\n[G]la\\n{eot}\\n{define: G 320003}\\n[Guitar Solo]\\nC\\n[Break]\\nD','');return c.title+'|'+c.sections.map(s=>s.name+':'+s.lines.filter(l=>!l.chords.length&&!l.blank).map(l=>l.text).join('/')).join('|')})()"); out('charts: ChordPro notes are headings, orders to the printer are skipped',r=='X|Verse 1:|Guitar Solo:|Break:',r)
    r=g.evaluate("['Key: G\\nC G\\nhi','{key: Am}\\nC G\\nhi','Key: Bb major\\nC\\nhi','Key: F# minor\\nC\\nhi','C G\\nhi'].map(t=>parseChart(t,'').keyGuess).join(' ')"); out('charts: the key written in the chart counts',r=='G Am Bb F#m C',r)
    r=g.evaluate("(()=>{var s={title:'x',mk:2,marks:[1,2,3,4],text:'A|-----|\\nE|-0-3-|\\nG D C\\nla la la'};var t={title:'x',mk:2,marks:[1,3],text:'G D C6/9 A9sus4 D2\\nla\\nG C\\nla'};var c=parseChart(s.text,''),d=parseChart(t.text,'');recMigrate(s,c);recMigrate(t,d);return [c.seq.join(' '),s.marks,d.seq.join(' '),t.marks,s.mk]})()"); out('recordings: marks made before stay on their chords',r[1]==[2,3,4] and len(r[3])==7 and r[3][0]==1 and r[3][-1]==3,r)
    # chords
    pcs="(s=>{var c=parseChord(s),h=chordShape(s);return h.frets.map((f,i)=>f<0?-1:(LOW_OPEN[i]+f)%12).filter(x=>x>=0)})"
    r=g.evaluate("['E7#9','C7b9','C13','G11','A7b13'].map(s=>{var c=parseChord(s),n="+pcs+"(s);return n.includes((c.root+10)%12)})"); out('chords: E7#9, C13 and friends keep their 7th',all(r),r)
    r=g.evaluate("['F/G','Ab/C','A7/C#','C6/9'].map(s=>{var n="+pcs+"(s),c=parseChord(s);return c.bass===null||n[0]===c.bass})"); out('chords: F/G, Ab/C and A7/C# have their bass note',all(r),r)
    r=g.evaluate("[transposeChord('C6/9',2),transposeChord('E7#9',1),transposeChord('C/E',2)]"); out('chords: 6/9 survives a key change',r==['D6/9','F7#9','D/F#'],r)
    r=g.evaluate("['D','A','Dmaj7','F','Fm','F7','Bm','G#'].map(s=>easyHardness(chordShape(s).frets).hard)"); out('chords: open D and A are not barre chords, F is',r==[False,False,False,True,True,True,True,True],r)
    r=g.evaluate("(()=>{setTuning('dadgad');var miss=[];SHARP_NAMES.forEach(n=>['add9','9','m9'].forEach(q=>{var s=n+q,c=parseChord(s),h=chordShape(s);if(!h||!"+pcs+"(s).includes((c.root+2)%12))miss.push(s)}));setTuning('std');return miss})()"); out('DADGAD: 9th chords contain the 9th',not r,r)
    r=g.evaluate("(()=>{save.lefty=true;var d=chordDiagram('G#');save.lefty=false;var x=+/x=\"([\\d.]+)\"[^>]*class=\"cd-base\"/.exec(d)[1],m=[...d.matchAll(/<rect x=\"([\\d.]+)\"[^>]*width=\"([\\d.]+)\"/g)].map(a=>+a[1]+ +a[2]);return [x,Math.max(...m)]})()"); out('left-handed: the fret number is clear of the barre',r[0]-7>r[1],r)
    # sandbox prompts
    for t,w in (('C 6 chord','C6'),('C 7 chord','C7'),('G sus chord','Gsus4'),('C minor 7','Cm7'),('C major 7 chord','Cmaj7'),('G seventh chord','G7'),('C sixth','C6'),('E add 9 chord','Eadd9'),('show me a G chord','G'),('A minor chord','Am'),('show me a D7','D7'),('A dominant 7 chord','A7'),('F#m chord','F#m')):
        r=g.evaluate("t=>{var o=spParse(t);return o&&o.chord}",t); out('Sandbox prompt: '+t,r==w,r)
    for t in ('C 9 chord','C major 9 chord','D minor 7 flat 5 chord','E minor add9 chord','C minor major 7 chord','C minor 6 chord','C dominant 9 chord'):
        r=g.evaluate("t=>{var o=spParse(t);return o&&!/^(C9|Cmaj9|Dm7b5|Cm6)$/.test(o.chord)?o.chord:null}",t); out('Sandbox prompt: "'+t+'" is not shown as another chord',not r,r)
    r=g.evaluate("[spParse('Am in box 3').key,spParse('C major pentatonic box 2').position,spParse('I am learning the G chord').chord,(spParse('A minor pentatonic seventh position')||{}).scale]"); out('Sandbox prompt: Am in box 3 is A minor',r==[9,2,'G','Minor pentatonic'],r)
    # play along
    g.evaluate("save.songs=[{id:'s1',title:'S',text:'C G Am F\\nla la la la'}];persist();location.hash='jam-s1'; 0"); g.wait_for_timeout(400)
    r=g.evaluate("(()=>{jamTranspose(1);jamTranspose(1);var a=$('#jStats').textContent;jamTranspose(1);return [a,J.sym.join(' '),$('#jSub').textContent]})()"); out('play along: the change list follows the key',('D → A' in r[0]) and 'C → G' not in r[0],r[0]); out('play along: C up 3 is written E flat',r[1]=='Eb Bb Cm Ab' and 'Key of Eb' in r[2],r)
    r=g.evaluate("(()=>{jamListen=function(){};jamDrill('Eb','Bb');jamTranspose(-1);var p=J.drill.pair.join(' ');REC.audio={paused:true,pause(){},play(){},removeAttribute(){},currentTime:0,playbackRate:1};REC.songId='s1';recBeginTap();var d=!!J.drill;recEndTap(false);return [p,d,J.seq.length]})()"); out('play along: a drill follows the key and ends when marking starts',r==['D A',False,4],r)
    r=g.evaluate("""(()=>{REC.chartCapo=0;var sh=5;anMatch=function(an,s,e){return {marks:[0,1,2,3],shift:sh,meanSim:.7,bpc:4,agreeOf:0,agree:0,agreeN:0,diffs:[]}};REC.an={bpm:90,bpb:4};jamTranspose(2);recAutoMatch();var a=[J.tr,J.capo];sh=0;recAutoMatch();a.push(J.capo);return a})()"""); out('recordings: a match starts from the chart as written, and can take a capo off again',r==[0,5,0],r)
    r=g.evaluate("(()=>{var s=songsList()[0];s.an={bpm:90,bpb:4,bpc:4,capo:0,cc:0};s.text='Capo 3\\n'+s.text;showJam('s1');return J.capo})()"); out('play along: a new capo in the chart counts after a match',r==3,r)
    r=g.evaluate("(()=>{J.capo=2;J.cur={sym:'D',shown:'C',run:0,idx:0};clSample=function(){return {ok:false,heard:'A'}};jamHear();return $('#jHeard').textContent})()"); out('play along: with a capo the heard chord is named by its shape',r.startswith('Hearing G'),r)
    r=g.evaluate("(()=>{showSongs();openImport(songsList()[0]);$('#impTitle').value='';impPreview();openImport();return $('#impTitle').placeholder})()"); out('songs: a new song does not show the last title',r=='Song title',r); g.context.close()

    # ---- layout ----
    for w in (390,320):
        g=page(width=w,height=780); g.evaluate("document.querySelector('#metroBtn').click(); 0"); g.wait_for_timeout(300)
        r=g.evaluate("(()=>{var e=$('#metro').getBoundingClientRect(),t=document.elementFromPoint(e.left+e.width/2,e.top+e.height/2);return [e.left,e.right,e.top,innerWidth,!!t&&$('#metro').contains(t)]})()"); out('phone %d: Metronome opens a panel you can see'%w,r[4] and r[0]>=0 and r[1]<=r[3] and r[2]>=0,r)
        g.evaluate("$('#metro').hidden=true;metroStop();$('#prefBtn').click(); 0"); g.wait_for_timeout(300); r=g.evaluate("(()=>{var o=$('#prefOverlay'),b=o.firstElementChild.getBoundingClientRect();return [b.top,b.bottom,innerHeight,o.scrollTop,o.firstElementChild.scrollTop]})()"); out('phone %d: Settings starts at its top'%w,r[0]>=0 and r[3]==0 and r[4]==0,r)
        g.keyboard.press('Escape'); out('Escape closes Settings',g.evaluate("$('#prefOverlay').hidden")); g.context.close()

    # ---- lessons ----
    g=page(); r=g.evaluate("(()=>{var o=[];['findNote','fifthFret'].forEach(k=>{var q=QB[k]();o.push(!!q.after)});return triadFrets([3,2,1],3,'major',0)===null||Math.max(...triadFrets([3,2,1],3,'major',0))<=12})()"); out('triads stay on the 12-fret neck',r)
    r=g.evaluate("[].concat(...Object.keys(FINGER_EX).map(k=>[].concat(...['strum','finger'].map(t=>warmPool(k,t))))).filter(x=>/^(b-spider|i-skip)$/.test(x.id)).map(x=>x.tab.map(l=>l.length).join()+':'+x.tab.length)"); out('finger exercises: tab lines are the same length',len(r)>=2 and all(len(set(x.split(':')[0].split(',')))==1 for x in r) and '6' in [x.split(':')[1] for x in r],r); g.context.close()

    # ---- drills and the metronome ----
    g=page(save={'metro':{'bpm':-5,'num':0,'den':4,'subdiv':9}}); r=g.evaluate("[MT.bpm,MT.num,MT.den,MT.subdiv]"); out('metronome: odd saved settings are put right',r==[30,4,4,1] or (r[0]>=30 and r[1:]==[4,4,1]),r)
    g.evaluate("initAudio();window.RS=0;var rr=ac.resume.bind(ac);ac.resume=()=>{RS++;return rr()};Object.defineProperty(ac,'state',{get:()=>'interrupted'});pluck(60); 0"); out('sound wakes up after a phone call',g.evaluate("RS")>0); g.context.close()
    g=page(h='#practice-pathspiderlow'); g.evaluate("metroSet('bpm',150);faPlay(); 0"); g.wait_for_timeout(1300); g.click('#dmClick'); g.evaluate("__FRETROAD_TEST.ticks.length=0; 0"); g.wait_for_timeout(700); r=g.evaluate("[FA.playing,__FRETROAD_TEST.ticks.length]"); out('drills: unticking the click stops it',r==[True,0],r); g.context.close()
    g=page(save={'warm':{'level':'beginner','track':'finger','days':{}}}); g.evaluate("warmPickId('b-lift');location.hash='warmup'; 0"); g.wait_for_timeout(300); g.evaluate("W.go.click(); 0"); g.wait_for_timeout(700); r=g.evaluate("[MT.on,FA_ENG.playing||W.timer>0]"); out('Daily: an exercise without a click is silent',r[0] is False and r[1],r); g.context.close()

    # ---- Daily, the coach's plan, players' own models ----
    g=page(); r=g.evaluate("['**5 min:** x','5-10 min: x','About 5 min: x','5 min - x'].map(s=>{var o=drStep(s);return o.mins+o.text})"); out('Daily: minutes are read however the model writes them',r==['5x']*4,r)
    r=g.evaluate("['C scale from 60 up to 80 bpm','C scale, start at 60 and build up to 100 bpm','C scale 60-80 bpm','C scale at 70 bpm'].map(t=>tpStep({text:t},0).bpm)"); out('Daily: a tempo range starts at its low end',r==[60,60,60,70],r)
    r=g.evaluate("['Play the open strings E A D G B e','C major scale in open position','Switch Em and G every 2 beats'].map(t=>sdInfer(t).demo)"); out('Daily: demos for open strings, open position and 2 beats',r[0].endswith('E0 A0 D0 G0 B0 e0') and 'A3*.5 D0*.5' in r[1] and r[2].count('(Em)')==2,r); out('Daily: a triad on three strings is not shown as a full chord',g.evaluate("sdInfer('G major triad on strings 1, 2 and 3')===null"))
    r=g.evaluate("[cqBuild({type:'chordtone',chord:'A minor',tone:'third'}).explain,cqBuild({type:'chordtone',chord:'C7b5',tone:'fifth'})]"); out('coach quiz: chord names are read right or refused','A C E' in r[0] and r[1] is None,r)
    r=g.evaluate("(()=>{var o=saveClean({done:[],warm:5,songs:[null,{id:'a'}],coach:{week:{start:'2026-01-01',days:[null,{focus:'x',steps:'abc'}]}}});return [o.warm===undefined,o.songs.length,o.coach.week.days.map(d=>typeof d.focus+Array.isArray(d.steps||[]))]})()"); out('a damaged progress file is cleaned',r==[True,1,['stringtrue','stringtrue']],r)
    r=g.evaluate("(()=>{aiSaveCfg({provider:'openai',vals:{openai:{base:'https://x.test/v1'},mine:{apiKey:'SECRET'}}});return JSON.stringify(bkAiOut())})()"); out('Download progress never holds the key of an unknown provider','SECRET' not in r,r)
    r=g.evaluate("(()=>{localStorage.removeItem('fretroad-ai');bkAiIn({provider:'openai',vals:{openai:{base:'https://models.example.test/v1',model:'m'}}});var a=aiConfigured();localStorage.removeItem('fretroad-ai');bkAiIn({provider:'openai',vals:{openai:{base:'http://localhost:11434/v1',model:'m'}}});return [a,aiConfigured()]})()"); out('an imported model on the internet asks for its key, one on this computer does not',r==[False,True],r)
    r=g.evaluate("(()=>{var o=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw new Error('full')};var a=[persist(),aiSaveCfg({}),profileAdd('Zed'),PROFILES.list.length];Storage.prototype.setItem=o;return a})()"); g.wait_for_timeout(700); out('full storage is reported',r==[False,False,None,1] and 'could not be saved' in g.inner_text('#toastHost'),r); g.context.close()
    g=page(); g.evaluate("localStorage.setItem('fretroad-profiles',JSON.stringify({active:'p2',list:[{id:'p1',name:'A',color:0},{id:'p2',name:'B',color:1}]})); 0"); g.evaluate("PROFILES.active='p2';PROFILES.list=[{id:'p1',name:'A',color:0},{id:'p2',name:'B',color:1}];aiSaveCfg({provider:'openai',vals:{openai:{base:'https://x.test/v1',key:'OLD'}}});aiOpenDialog();window.AN=0;aiAsk=function(){return new Promise(r=>{AN=r})};[...document.querySelectorAll('#aiSettingsHost .btn')].find(b=>b.textContent==='Test').click();[...document.querySelectorAll('#aiSettingsHost .btn')].find(b=>b.textContent==='Forget my settings').click();AN('ready'); 0"); g.wait_for_timeout(200)
    out('AI settings: a late Test answer does not bring back a forgotten key',g.evaluate("localStorage.getItem('fretroad-ai-p2')") is None); g.context.close()

    # ---- AI coach ----
    g=page(h='#coach'); g.wait_for_timeout(200)
    g.evaluate("""window.mk=function(pos,o){o=o||{};var p=JSON.parse(JSON.stringify(CO.plan)),spb=60/p.bpm,a=pos.map(function(x,i){return {pos:x,dev:(i%2?1:-1)*.004,t:x*spb,amp:1,v:1,b:x}}),S=ctStats(a,{spb:spb,sub:o.sub||1,bpb:p.bpb,nBeats:32,plan:p,mode:'click',t0:0,setBpm:p.bpm,prefSub:0,calibrated:true});
      if(o.played) S.played=o.played;S.findings=ctFindings(S);S.clean=ctClean(S);if(!o.dry) coachTakeDone(S,{plan:p,sid:CO.sid},{x:new Float32Array(100),sr:44100});return S};
      window.rng=function(n){return Array.from({length:n},(_,i)=>i)}; 0""")
    r=g.evaluate("(()=>{var a=[];for(var b=0;b<8;b++)[0,1,1.5,2.5,3,3.5].forEach(q=>a.push(b*4+q));var S=mk(a,{sub:2,dry:1});return [S.clean,S.missed.length,S.restBeats]})()"); out('coach: D-DU-UDU is clean without typing the pattern',r==[True,0,[2]],r)
    r=g.evaluate("(()=>{var S=mk(rng(32),{dry:1,played:.2});return [S.clean,S.findings.some(f=>f.kind==='early')]})()"); out('coach: a take stopped early does not move the tempo up',r==[False,True],r)
    r=g.evaluate("(()=>{mk([]);return [$('#coTiles').textContent,$('#coTakes').textContent,CO.takes[0].summary]})()"); out('coach: a silent take is not shown as perfectly steady','±0' not in ''.join(r) and 'not measured' in r[0],r)
    r=g.evaluate("(()=>{CO.plan=ctPlan({title:'A',chords:'G C',bpm:90,practice:90,timeSig:'6/8',capo:3,strum:'D-DU'},{});mk(rng(32));coachFormFromPlan();var s=$('#coSong');s.value=[...s.options].find(o=>/^Jam/.test(o.textContent)).value;s.dispatchEvent(new Event('change'));return [CO.plan.timeSig,CO.plan.capo,CO.plan.strum,document.querySelectorAll('.co-rung.done').length]})()"); out('coach: another song starts with a clean setup and ladder',r==['4/4',0,'',0],r)
    r=g.evaluate("(()=>{save.songs=[{id:'q',title:'Six',text:'G C\\nla la',timeSig:'6/8',strum:'D-UD-U',an:{bpb:2,bpc:2}}];var s=coachSeedFromSong('q');showCoach();return [s.timeSig,s.strum,[...$('#coSong').options].some(o=>o.textContent==='Six')]})()"); out('coach: a 6/8 song stays 6/8, and new songs are in the list',r==['6/8','D-UD-U',True],r)
    r=g.evaluate("[ctPlansFromText('x\\n```json\\n{\"chords\":\"G D\",\"bpm\":100,}\\n```').length,ctPlansFromText('x\\n```json\\n{\"chords\":[{\"chord\":\"G\",\"beats\":8}]}').length,ctPlansFromText('```json\\n{\"bpm\":80}\\n```\\n```json\\n{\"bpm\":90}\\n```').length,ctStripPlan('x\\n```json\\n{\"bpm\":80}')]"); out('coach: a slightly broken setup still works',r==[1,1,2,'x'],r)
    r=g.evaluate("(()=>{var t=CO.plan.target;$('#coTarget').value='';$('#coBpc').value='';coachPlanFromForm();return [CO.plan.target===t,CO.plan.bpc]})()"); out('coach: an emptied number box keeps its value',r==[True,4],r)
    r=g.evaluate("(()=>{var d=document.createElement('div');coachRender(d,'[[open:constructor]] [[choices: Pick hand | Other hand | Other]]',true);return [...d.querySelectorAll('.co-choice')].map(b=>b.textContent)})()"); out('coach: "Other hand" is a choice',r==['Pick hand','Other hand','Other...'],r)
    r=g.evaluate("(()=>{var n=0;window.VC.on=true;var o=speechSynthesis.speak;speechSynthesis.speak=function(){n++};coachMem().speak=true;cxSay('Hello there.');VC.on=false;speechSynthesis.speak=o;return n})()"); out('coach: replies are not read into an open mic',r==0,r); g.context.close()

    print('page errors:',errs or 'none'); b.close()
print('%d problem(s)'%len(bad)); sys.exit(1 if bad or errs else 0)
