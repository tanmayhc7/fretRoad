"""Live beat-by-beat feedback (live.js) and what a take sounds like (tone.js): strum direction, strings that did not ring, fret
buzz, all on synthetic strums with known answers; the live detector fed the same audio in chunks against a known click grid (on
time, 30 ms early, 30 ms late); the live strip on the coach screen; the take report carrying the estimates.
Run: python3 tests/ui_live_tone.py"""
import os, sys, json, base64
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE); sys.path.insert(0,HERE)
from synth_strums import take
from playwright.sync_api import sync_playwright
URL='file://'+os.environ.get('FR_PAGE',ROOT+'/index.html')
res=[]
def check(n,c,x=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if (x and not c) else ''))
def load(pg,x): pg.evaluate("window.__x=new Float32Array(Uint8Array.from(atob(%s),function(c){return c.charCodeAt(0)}).buffer);0"%json.dumps(base64.b64encode(x.tobytes()).decode()))
def tone(pg,kw,strum=''):
    x,lead,spb=take(**kw); load(pg,x)
    return pg.evaluate("""(function(){var plan=ctPlan({chords:%s,timeSig:'4/4',beatsPerChord:4,target:%d,practice:%d,strum:%s});
      return ctAnalyze({x:__x,sr:44100},{mode:'click',spb:%f,beatT0:%f,nBeats:%d,lat:0,calibrated:true,plan:plan,setBpm:%d}).then(function(S){
        return {kinds:(S.tone?S.tone.findings:[]).map(function(f){return f.kind+':'+f.sev}),texts:S.findings.map(function(f){return f.text}).join(' | '),pat:S.tone&&S.tone.pattern,offUp:S.tone&&S.tone.offUp,ring:S.tone&&S.tone.ring,buzz:S.tone&&S.tone.buzz,
          summary:ctSummaryText(S,plan,1,null,null)}; }); })()"""%(json.dumps(' '.join(kw['chords'])),kw['bpm'],kw['bpm'],json.dumps(strum),spb,lead,kw['bars']*4,kw['bpm']))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__FRETROAD_TEST={};localStorage.setItem('fretroad-v1',JSON.stringify({intro:true,story:'jordan',tour:1,chSeen:[1,2,3,4],done:[1],passed:[1]}))")
    pg.goto(URL); pg.wait_for_selector('#v-map:not([hidden])')
    # ---- tone ----
    r=tone(pg,dict(chords=['C','G'],bpm=80,pattern='D-DU-UDU',bars=8),'D-DU-UDU')
    check('pattern D-DU-UDU played as written is recognised',r['pat'] and r['pat']['match']>=.75 and 'dir:0' in r['kinds'],r['pat'])
    check('no false muted strings or buzz on a clean take',not r['ring'] and not r['buzz'],(r['ring'],r['buzz']))
    check('take report carries the direction estimate','Strum direction' in r['summary'])
    r=tone(pg,dict(chords=['C','G'],bpm=80,pattern='DDDDDDDD',bars=8),'D-DU-UDU')
    check('all down-strums against D-DU-UDU: pattern finding',r['pat'] and r['pat']['match']<.75 and 'dir:2' in r['kinds'],r['pat'])
    r=tone(pg,dict(chords=['C','G'],bpm=80,pattern='DDDDDDDD',bars=8))
    check('no pattern set: down-strums on the "and"s are pointed out',r['offUp'] is not None and r['offUp']<.4 and 'dir:1' in r['kinds'],r['offUp'])
    r=tone(pg,dict(chords=['C','G','Am','F'],bpm=80,pattern='D-D-D-D-',bars=8,mute={'C':2}))
    check('muted G string in C found',any(x['chord']=='C' and x['string']=='G' for x in (r['ring'] or [])),r['ring'])
    check('only that string',len(r['ring'] or [])==1,r['ring'])
    r=tone(pg,dict(chords=['C','F','G','Am'],bpm=80,pattern='D-D-D-D-',bars=8,buzz={'F':0.5}))
    check('buzz on F found, and only F',[x['chord'] for x in (r['buzz'] or [])]==['F'],r['buzz'])
    r=tone(pg,dict(chords=['C','F','G','Am'],bpm=80,pattern='D-D-D-D-',bars=8))
    check('clean four-chord take: no buzz, no muted strings',not r['buzz'] and not r['ring'],(r['buzz'],r['ring']))
    r=tone(pg,dict(chords=['G','C','D','G'],bpm=80,pattern='D-DU-UDU',bars=8),'D-DU-UDU')
    check('4-string D next to 6-string chords: no false buzz',not r['buzz'],r['buzz'])
    r=tone(pg,dict(chords=['C','D','G','Am'],bpm=80,pattern='D-D-D-D-',bars=8,buzz={'G':0.3}))
    check('lighter buzz on G found among mixed voicings',[x['chord'] for x in (r['buzz'] or [])]==['G'],r['buzz'])
    sub=pg.evaluate("""(function(){ var on=[]; for(var k=0;k<32;k++){ if(k%8===2||k%8===4) continue; on.push({t:1+k*.375-.075,v:1}); } return ctPickSub(on,1,.75,0); })()""")
    check('eighths played 75 ms early stay eighths, not a shuffle',sub==2,sub)
    import synth_strums
    synth_strums.SHAPES['F']=[53,57,60,65]   # the easy F (xx3211)
    r=tone(pg,dict(chords=['C','F','G','Am'],bpm=80,pattern='D-D-D-D-',bars=8))
    synth_strums.SHAPES['F']=[41,48,53,57,60,65]
    check('easy F: strings it leaves out on purpose are not called muted',not any(x['chord']=='F' for x in (r['ring'] or [])),r['ring'])
    t=pg.evaluate("ctToneText({dirN:6,dirKnown:4,onDown:null,offUp:.75})")
    check('direction line reads cleanly with no on-beat strums',': ,' not in t and '75% of off-beat' in t,t)
    # ---- live detector ----
    x,lead,spb=take(chords=['C','G','Am','F'],bpm=90,pattern='D-DU-UDU',bars=6); load(pg,x)
    for off,cue in [(0,'Locked in|Steady'),(0.03,'Dragging'),(-0.03,'Rushing')]:
        r=pg.evaluate("""(function(){ lvStart({beatT0:%f,spb:%f,bpb:4,nBeats:24,mode:'click',lat:0,calibrated:true,t0:0},44100);
          for(var i=0;i<__x.length;i+=4096) lvFeed(__x.subarray(i,i+4096),i); lvStop();
          var on=LV.strums.filter(function(s){return s.on}); return {n:LV.strums.length,on:on.length,mean:ctMean(on.map(function(s){return s.dev}))*1000,cue:lvCue().text}; })()"""%(lead-off,spb))
        import re
        check('live: player %+d ms -> "%s"'%(off*1000,r['cue']),re.search(cue,r['cue']) and abs(r['mean']-off*1000)<15 and 30<=r['n']<=42,r)
    x,lead,spb=take(chords=['G','C','D','G'],bpm=80,pattern='D-DU-UDU',bars=8,mute={'C':2}); load(pg,x)
    r=pg.evaluate("""(function(){ lvStart({beatT0:%f,spb:%f,bpb:4,nBeats:32,mode:'click',lat:0,calibrated:true,t0:0},44100);
      for(var i=0;i<__x.length;i+=128) lvFeed(__x.subarray(i,i+128),i); lvStop();
      return {n:LV.strums.length,strays:LV.strums.filter(function(s){return s.stray}).map(function(s){return s.pos+':'+Math.round(s.dev*1000)})}; })()"""%(lead,spb))
    check('live: G C D G in D-DU-UDU (128-sample chunks like the worklet) has no strays',not r['strays'] and r['n']==48,r)
    import numpy as np
    def clicks(n,spb,lead,amp):
        sr=44100; y=np.random.default_rng(3).standard_normal(int(sr*(lead+n*spb+1)))*0.002; t=np.arange(int(sr*.04))/sr
        for k in range(n):
            f=5200 if k%4==0 else 4400; env=np.minimum(1,t/.003)*np.exp(-t/.007); a=int((lead+k*spb)*sr); y[a:a+len(t)]+=amp*np.sin(2*np.pi*f*t)*env
        return y.astype(np.float32)
    load(pg,clicks(16,.75,1.0,0.9))
    r=pg.evaluate("""(function(){ lvStart({beatT0:1,spb:.75,bpb:4,nBeats:16,mode:'click',lat:0,calibrated:true,t0:0},44100);
      for(var i=0;i<__x.length;i+=128) lvFeed(__x.subarray(i,i+128),i); lvStop(); return LV.strums.length; })()""")
    check('live: a loud click through the speakers alone is not heard as strums',r==0,r)
    x,lead,spb=take(chords=['C','G','Am','F'],bpm=80,pattern='D-D-D-D-',bars=4); c=clicks(16,spb,lead-0.03,0.3); n=min(len(x),len(c)); x=x[:n]+c[:n]; load(pg,x)
    r=pg.evaluate("""(function(){ lvStart({beatT0:%f,spb:%f,bpb:4,nBeats:16,mode:'click',lat:0,calibrated:true,t0:0},44100);
      for(var i=0;i<__x.length;i+=128) lvFeed(__x.subarray(i,i+128),i); lvStop(); var on=LV.strums.filter(function(s){return s.on});
      return {n:LV.strums.length,on:on.length,mean:ctMean(on.map(function(s){return s.dev}))*1000,odd:LV.strums.filter(function(s){return !s.on}).map(function(s){return s.pos+':'+Math.round(s.dev*1000)})}; })()"""%(lead-0.03,spb))
    check('live: strums 30 ms late with the click audible read as late, not as the click',r['n']==16 and r['on']==16 and 18<r['mean']<42,r)
    pg.evaluate("lvStart({beatT0:0,spb:.5,bpb:4,nBeats:16,mode:'countin',lat:0,calibrated:true,t0:0},44100); lvFeed(new Float32Array(4096),0); 0")
    check('live: count-in only feeds nothing',pg.evaluate("LV.strums.length")==0)
    # ---- live strip on the coach screen ----
    pg.evaluate("location.hash='coach'"); pg.wait_for_selector('#v-coach:not([hidden])')
    pg.evaluate("document.getElementById('coLive').hidden=false; lvStart({beatT0:0,spb:.5,bpb:4,nBeats:32,mode:'click',lat:0,calibrated:false,t0:0},44100); [0,.5,1.02,1.5,2.04,2.5,3,3.47].forEach(function(t){ lvHit(t*44100); }); lvDraw(8.2); 0")
    check('strip: 16 beat cells, coloured',pg.locator('#clStrip .cl-cell').count()==16 and pg.locator('#clStrip .cl-cell.good').count()>=5 and pg.locator('#clStrip .cl-cell.ok').count()>=1)
    pg.set_viewport_size({'width':390,'height':844}); pg.evaluate("LV.drawn=-1; lvDraw(5.2); 0")
    check('phone: two bars, the current one last, earlier strums still shown',pg.locator('#clStrip .cl-cell').count()==8 and pg.locator('#clStrip .cl-cell.good').count()>=5 and pg.locator('#clStrip .cl-cell').nth(5).get_attribute('class').find('now')>=0)
    pg.set_viewport_size({'width':1280,'height':900}); pg.evaluate("LV.drawn=-1; lvDraw(8.2); 0")
    pg.evaluate("lvStart({beatT0:0,spb:.5,bpb:4,nBeats:32,mode:'click',lat:0,calibrated:true,t0:0,strum:'D-DU-UDU'},44100); [0,.5,.75,1.25,1.5,1.75].forEach(function(t){ lvHit(t*44100); }); lvDraw(4.2); 0")
    cls=pg.locator('#clStrip .cl-cell').nth(2).get_attribute('class')
    check('pattern rest on beat 3 shows as a rest, not a miss','rest' in cls and 'miss' not in cls,cls)
    check('readout and cue show',pg.inner_text('#clDev')!='' and pg.inner_text('#clCue')!='')
    check('says it is approximate and not calibrated','not calibrated' in pg.inner_text('#clLive'))
    pg.screenshot(path='/tmp/live_strip.png') if os.environ.get('SHOT') else None
    pg.evaluate("lvStart({beatT0:0,spb:.5,bpb:4,nBeats:32,mode:'countin',lat:0,t0:0},44100); lvDraw(3); 0")
    check('count-in only: live timing explains it is off','Count-in only' in pg.inner_text('#clLive'))
    pg.evaluate("lvStart({beatT0:0,spb:.5,bpb:4,nBeats:32,mode:'free',lat:0,t0:0},44100); lvDraw(3); 0")
    check('no click: live timing explains it is off','live timing is off' in pg.inner_text('#clLive'))
    pg.evaluate("lvStop()")
    check('no page errors',not errs,errs)
    b.close()
print('ui_live_tone: '+('all passed' if all(res) else str(res.count(False))+' FAILED'))
