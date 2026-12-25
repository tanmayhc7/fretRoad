#!/usr/bin/env python3
"""Checks the debug Android app on a connected phone or emulator, through the web view's DevTools socket.
Usage: python3 tests/android_app.py android/app/build/outputs/apk/debug/app-debug.apk [screenshot.png] [app-release.apk]
Needs adb on the PATH and: pip install websocket-client. It installs the app fresh, so it erases the app's saved progress."""
import json, re, subprocess, sys, time, urllib.request
import websocket
release = sys.argv[3] if len(sys.argv) > 3 else None
APP = 'io.github.tanmayhc7.fretroad'
apk, shot = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
fails = []
def adb(*a, check=True): return subprocess.run(['adb', *a], check=check, capture_output=True, text=True).stdout.strip()
def sh(cmd): return adb('shell', cmd, check=False)
def ok(name, good, got=''):
    print(('PASS ' if good else 'FAIL ') + name + ('' if good else ': ' + str(got)), flush=True)
    if not good: fails.append(name)
def until(fn, secs=60):
    end = time.time() + secs
    while True:
        try: v = fn()
        except Exception as e: v = None; err = e
        if v or time.time() > end: return v
        time.sleep(1)
class Page:
    """The app's page. Connects again when the app was restarted."""
    def __init__(self): self.ws = None; self.n = 0
    def connect(self):
        pid = until(lambda: sh('pidof ' + APP))
        adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid.split()[0])
        def find():
            pages = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=10))
            return next((p for p in pages if 'appassets' in p['url']), None)
        p = until(find, 120)
        self.ws = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=60, suppress_origin=True)
    def js(self, code, gesture=True):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True, 'userGesture': gesture}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n: break
        r = m['result']
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', r))
        return r['result'].get('value')
def front(): return ' '.join(re.findall(r'(?:mCurrentFocus|mFocusedApp|topResumedActivity)=.*', sh('dumpsys activity activities; dumpsys window')))
def ui(): sh('uiautomator dump /sdcard/ui.xml'); return sh('cat /sdcard/ui.xml')
def tap(text):
    """Taps the thing on screen with this text, in whichever app is open."""
    def go():
        m = re.search(r'(?:text|content-desc)="%s"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"' % text, ui(), re.I)
        if not m: return False
        x1, y1, x2, y2 = map(int, m.groups()); sh('input tap %d %d' % ((x1 + x2) / 2, (y1 + y2) / 2)); return True
    return until(go, 40)
def start(): sh('am start -W -n %s/.MainActivity' % APP)

adb('uninstall', APP, check=False); adb('install', apk); adb('logcat', '-c')
start(); P = Page(); P.connect()
print('NOTE ' + ' '.join(adb('logcat', '-d', '-s', 'ActivityTaskManager:I').split('Displayed ')[1:2])[:120])
until(lambda: P.js("document.readyState==='complete'"), 120)

def diag(tag):
    d=sh('dumpsys input_method')
    print('NOTE',tag,'| '.join(l.strip() for l in d.splitlines() if re.search(r'mInputShown|mCurId|mServedView|mShowRequested|mImeWindowVis|mCurFocusedWindow |mCurMethodId|mIsInputViewShown|mWindowVisible|mDecorViewVisible|inputType=|mShowInputRequested|isShowRequestedFor|mShowForced',l))[:900])
    print('NOTE',tag,'h',P.js('innerHeight+" vv "+visualViewport.height+" act "+document.activeElement.id+" hf "+document.hasFocus()'), 'insets', re.findall(r'type=ime[^\n]*',sh('dumpsys window'))[:2])
print('NOTE imes', sh('ime list -s'), 'default', sh('settings get secure default_input_method'))
P.js("document.querySelectorAll('.overlay').forEach(o=>o.hidden=true); if(TR.on) tourEnd(); location.hash='map'"); time.sleep(2)
sh('settings put secure show_ime_with_hard_keyboard 1')
P.js("window.__t=[]; addEventListener('pointerdown',e=>__t.push(e.target.id+'@'+Math.round(e.clientX)+','+Math.round(e.clientY)),true)")
P.js("fbOpen()"); time.sleep(3); diag('opened')
top = int(re.search(r'statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]', sh('dumpsys window')).group(1))
for n in range(3):
    x,y=map(float,P.js("(()=>{var r=document.querySelector('#fbTitle').getBoundingClientRect();return [(r.left+40)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio].join()})()").split(','))
    sh('input tap %d %d'%(x,y+top)); time.sleep(8); print('NOTE taps',P.js('__t.join(" ")'),'want',x,y,top); diag('tap%d'%n)
sh('input keyevent 4'); sh('am start -W -a android.settings.SETTINGS'); time.sleep(5); tap('Search[^"]*'); time.sleep(8); diag2=sh('dumpsys input_method'); print('NOTE settings app', re.findall(r'mInputShown=\S+|mImeWindowVis=\S+',diag2), front()[:200])
sys.exit(1)
ok('game loads', P.js("typeof route==='function'&&LEVELS.length>20&&!!document.querySelector('.shell')"))
ok('no broken files', P.js("""Promise.all([...document.querySelectorAll('script[src],link[href]')].map(e=>fetch(e.src||e.href).then(r=>r.ok?'':e.src||e.href))).then(a=>a.filter(Boolean).join())""") == '')
ok('fonts load', P.js("Promise.all([document.fonts.load('700 20px \"Bricolage Grotesque\"'),document.fonts.load('16px \"Albert Sans\"')]).then(a=>a.every(x=>x.length>0))") )
ok('missing file is a 404', P.js("fetch('/js/nope.js').then(r=>r.status)") == 404)
version = P.js("APP_VERSION+' '+APP_BUILD")
pkg = sh('dumpsys package ' + APP)
ok('app version matches Settings', re.search(r'versionName=(\S+)', pkg).group(1) + ' ' + re.search(r'versionCode=(\d+)', pkg).group(1) == version, version)
ok('voice button hidden', P.js("!vcSupported()"))
ok('page sits below the status bar', P.js("innerHeight<screen.height"), P.js("innerHeight+' of '+screen.height"))
if shot: open(shot, 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)

# Back: closes a panel, then a page, then leaves the app without ending it
P.js("document.querySelectorAll('.overlay').forEach(o=>o.hidden=true); if(TR.on) tourEnd(); location.hash='map'"); time.sleep(1)
P.js("location.hash='songs'"); time.sleep(1); P.js("openPrefs()"); time.sleep(1)
sh('input keyevent 4')
ok('Back closes Settings', until(lambda: P.js("document.querySelector('#prefOverlay').hidden&&location.hash==='#songs'"), 20))
sh('input keyevent 4')
ok('Back returns to the map', until(lambda: P.js("location.hash!=='#songs'&&!views.map.hidden"), 20), P.js('location.hash'))
P.js("aiShareDialog('Title','Text',[['Yes','primary',function(){}],['Not now','quiet',function(){window.__no=1}]])")
sh('input keyevent 4')
ok('Back answers a question with the button that changes nothing', until(lambda: P.js("window.__no===1&&document.querySelector('#aiAskOverlay').hidden"), 10))
start(); until(lambda: APP in front(), 30)
P.js("initAudio(); ac.resume()"); until(lambda: P.js("ac.state") == 'running', 20)
sh('input keyevent 4')
ok('Back on the map leaves the app', until(lambda: APP not in front(), 30), front())
ok('app stays ready', bool(sh('pidof ' + APP)))
ok('sound stops when the app is left', until(lambda: P.js("ac.state") != 'running', 30), P.js("ac.state"))
start(); until(lambda: APP in front(), 30)
ok('sound comes back with the app', until(lambda: P.js("ac.state") == 'running', 20), P.js("ac.state"))

# Turning the phone keeps the page
P.js("window.__kept=1"); sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1')
ok('turning the phone keeps the page', until(lambda: P.js("innerWidth>innerHeight&&window.__kept===1"), 30))
sh('settings put system user_rotation 0'); until(lambda: P.js("innerWidth<innerHeight"), 30)

# The keyboard makes the page shorter instead of covering it
sh('settings put secure show_ime_with_hard_keyboard 1'); P.js("window.__h=innerHeight; fbOpen()"); time.sleep(2)
P.js("var t=document.querySelector('#fbTitle'),r=t.getBoundingClientRect(); window.__xy=[(r.left+40)*devicePixelRatio,(r.top+r.height/2)*devicePixelRatio].join()")
top = int(re.search(r'statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]', sh('dumpsys window')).group(1))
x, y = map(float, P.js('__xy').split(',')); sh('input tap %d %d' % (x, y + top))
shown = until(lambda: 'mInputShown=true' in sh('dumpsys input_method'), 30)
print('NOTE keyboard shown: %s, tapped %d,%d, focus on %s' % (shown, x, y + top, P.js("document.activeElement.id")))
ok('the page makes room for the keyboard', until(lambda: P.js("innerHeight<window.__h*.8"), 30), P.js("innerHeight+' was '+window.__h"))
P.js("document.querySelector('#fbOverlay').hidden=true; document.activeElement.blur()"); time.sleep(2)

# Saving a file and opening links hand over to other apps
P.js("save.done=[1,2,3]; persist(); exportProgress()")
ok('Save progress asks where to put it', until(lambda: 'documentsui' in front(), 40), front())
sh('rm -f /sdcard/Download/fretroad-progress*'); tap('SAVE'); until(lambda: APP in front(), 30)
saved = until(lambda: sh('cat /sdcard/Download/fretroad-progress*.json'), 20) or ''
ok('the saved file holds the progress', '"app": "fretroad"' in saved, saved[:200])
P.js("save.done=[]; persist(); document.querySelector('#bkFile').click()")
ok('Load progress opens the file picker', until(lambda: 'documentsui' in front(), 40), front())
tap(r'fretroad-progress[^"]*\.json')
ok('the saved file loads back', until(lambda: P.js("save.done.join()") == '1,2,3', 30), P.js("save.done.join()"))
if APP not in front(): sh('input keyevent 4'); until(lambda: APP in front(), 30)
P.js("window.open('https://github.com/tanmayhc7/FretRoad','_blank','noopener')")
time.sleep(3)
ok('links open outside the app', 'act=android.intent.action.VIEW' in adb('logcat', '-d', '-s', 'ActivityTaskManager:I') and P.js("location.host") == 'appassets.androidplatform.net')
start(); until(lambda: APP in front(), 30)

# Microphone: Android's own question first, then sound arrives
P.js("window.__mic='wait'; navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{__mic='on'; s.getTracks().forEach(t=>t.stop())},e=>{__mic=e.name})&&0")
ok('microphone asks for permission', until(lambda: 'GrantPermissions' in front(), 40), front())
sh('pm grant %s android.permission.RECORD_AUDIO' % APP); sh('input keyevent 4')
until(lambda: APP in front() and 'GrantPermissions' not in front(), 30)
P.js("window.__mic='wait'; navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{__mic='on'; s.getTracks().forEach(t=>t.stop())},e=>{__mic=e.name})&&0")
ok('microphone works once allowed', until(lambda: P.js('__mic') == 'on', 30), P.js('__mic'))

# Progress survives closing the app
P.js("save.done=[1,2]; persist()"); time.sleep(3)
sh('am force-stop ' + APP); start(); P.connect()
until(lambda: P.js("document.readyState==='complete'"), 120)
ok('progress survives a restart', P.js("save.done.join()") == '1,2', P.js("save.done.join()"))

# Android ends the page's process now and then: the app has to come back by itself
crash = adb('logcat', '-d', '-b', 'crash')
P.ws.send(json.dumps({'id': 9999, 'method': 'Page.crash'})); time.sleep(5)
ok('app survives the page process ending', bool(sh('pidof ' + APP)) and APP in front(), front())
P.connect()
ok('the game loads again after that', until(lambda: P.js("typeof save==='object'&&save.done.join()==='1,2'"), 60))
crash += adb('logcat', '-d', '-b', 'crash')
ok('no crash', 'FATAL EXCEPTION' not in crash and APP not in crash, crash[-1500:])
if release:
    adb('uninstall', APP); adb('install', release); adb('logcat', '-b', 'all', '-c', check=False); start()
    # No DevTools in a release build, so tell the drawn game from the plain launch screen by the size of the picture
    pic = lambda: len(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout) // 1024
    ok('release build shows the game', until(lambda: APP in front() and pic() > 200, 60), '%d KB screenshot' % pic())
    print('NOTE release screenshot %d KB' % pic())
    ok('release build does not crash', APP not in adb('logcat', '-d', '-b', 'crash'))
print('%d failed' % len(fails) if fails else 'all passed'); sys.exit(bool(fails))
