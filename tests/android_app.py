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
    def __init__(self): self.ws = None; self.n = 0; self.lost = 0
    def connect(self):
        pid = until(lambda: sh('pidof ' + APP))
        adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid.split()[0])
        def find():
            pages = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=10))
            return next((p for p in pages if 'appassets' in p['url']), None)
        p = until(find, 120)
        self.ws = websocket.create_connection(p['webSocketDebuggerUrl'], timeout=60, suppress_origin=True)
    def js(self, code, gesture=True):
        try: return self.run(code, gesture)
        except (websocket.WebSocketException, OSError) as e:
            # Say why: the app or its page may have died, which is a bug, or the emulator dropped the connection, which is not
            log = [l for l in adb('logcat', '-d', '-b', 'all', check=False).splitlines() if re.search(r'FATAL|Fatal signal|enderer process|am_proc_died|am_kill|am_anr|lowmemorykiller|ANR in|has died', l)]
            print('NOTE lost the page (%s), app %s\n  ' % (e, sh('pidof ' + APP) or 'NOT RUNNING') + '\n  '.join(log[-25:]), flush=True)
            self.lost += 1; adb('reconnect', check=False); adb('wait-for-device'); self.connect(); return self.run(code, gesture)
    def run(self, code, gesture):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True, 'userGesture': gesture}}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n: break
        r = m['result']
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', r))
        return r['result'].get('value')
def front(): return ' '.join(re.findall(r'(?:mCurrentFocus|mFocusedApp|topResumedActivity)=.*', sh('dumpsys activity activities; dumpsys window')))
def focus(): return ' '.join(re.findall(r'mCurrentFocus=.*', sh('dumpsys window')))
def back():
    if not until(lambda: APP in focus(), 30): print('NOTE before Back: ' + focus())
    sh('input keyevent 4')
def ui(): sh('uiautomator dump /sdcard/ui.xml'); return sh('cat /sdcard/ui.xml')
def app_ready():
    """Waits until the player could touch the page: the app has the window focus and the page knows it is on screen."""
    return until(lambda: APP in focus() and P.js("document.visibilityState==='visible'&&document.hasFocus()"), 40)
def tap(text):
    """Taps the thing on screen with this text, in whichever app is open."""
    def go():
        m = re.search(r'(?:text|content-desc)="%s"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"' % text, ui(), re.I)
        if not m: return False
        x1, y1, x2, y2 = map(int, m.groups()); sh('input tap %d %d' % ((x1 + x2) / 2, (y1 + y2) / 2)); return True
    return until(go, 40)
def start(): sh('am start -W -n %s/.MainActivity' % APP)

sh('settings put global hide_error_dialogs 1')  # a slow emulator likes to say that System UI is not responding
adb('uninstall', APP, check=False); adb('install', apk); adb('logcat', '-c')
start(); P = Page(); P.connect()
print('NOTE ' + ' '.join(adb('logcat', '-d', '-s', 'ActivityTaskManager:I').split('Displayed ')[1:2])[:120])
until(lambda: P.js("document.readyState==='complete'"), 120)
ok('game loads', P.js("typeof route==='function'&&LEVELS.length>20&&!!document.querySelector('.shell')"))
ok('no broken files', P.js("""Promise.all([...document.querySelectorAll('script[src],link[href]')].map(e=>fetch(e.src||e.href).then(r=>r.ok?'':e.src||e.href))).then(a=>a.filter(Boolean).join())""") == '')
ok('fonts load', P.js("Promise.all([document.fonts.load('700 20px \"Bricolage Grotesque\"'),document.fonts.load('16px \"Albert Sans\"')]).then(a=>a.every(x=>x.length>0))") )
ok('missing file is a 404', P.js("fetch('/js/nope.js').then(r=>r.status)") == 404)
version = P.js("APP_VERSION+' '+APP_BUILD")
pkg = sh('dumpsys package ' + APP)
ok('app version matches Settings', re.search(r'versionName=(\S+)', pkg).group(1) + ' ' + re.search(r'versionCode=(\d+)', pkg).group(1) == version, version)
ok('voice button hidden', P.js("!vcSupported()"))
ok('page has the focus', P.js("document.hasFocus()"))
ok('page sits below the status bar', P.js("innerHeight<screen.height"), P.js("innerHeight+' of '+screen.height"))
if shot: open(shot, 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)


adb('root', check=False); time.sleep(4); adb('wait-for-device'); P.connect()
P.js("document.querySelectorAll('.overlay').forEach(o=>o.hidden=true); save.story='road'; save.intro=true; save.tour=true; persist(); applyStory(); if(TR.on) tourEnd(); location.hash='map'"); time.sleep(5)
def stack(txt, who):
    m = re.search(r'\n"%s"[^\n]*\n(?:.+\n)*' % who, txt); return m.group(0)[:3500] if m else who + ' not found'
def anrs(): return re.findall(r'am_anr[^\n]*fretroad[^\n]*', adb('logcat', '-d', '-b', 'all', check=False))
def traces():
    n = sh('ls -t /data/anr | head -1'); return sh('cat /data/anr/' + n) if n else ''
for mode in ('auto', 'off'):
    P.js("save.motion='%s'; applyPrefs(); 1" % mode); sh('rm -f /data/anr/*'); adb('logcat', '-b', 'all', '-c', check=False); slow = []
    for n in range(8):
        app_ready(); pid = sh('pidof ' + APP); t = time.time()
        P.js("exportProgress()"); time.sleep(2.5); sh('kill -3 %s' % pid)
        until(lambda: 'documentsui' in focus(), 30); slow.append(round(time.time() - t, 1)); time.sleep(1)
        if n == 0: print('NOTE sample during switch', mode, stack(traces(), 'main'), stack(traces(), 'RenderThread'))
        sh('input keyevent 4'); time.sleep(2)
        if anrs(): break
    print('NOTE motion', mode, 'switch times', slow, 'ANRs', anrs(), 'uptime', sh('uptime'))
    if anrs():
        fs = sh('ls -t /data/anr').split(); print('NOTE files', fs)
        for f in fs:
            if f.startswith('anr'): x = sh('cat /data/anr/' + f); print('NOTE ANR', stack(x, 'main'), stack(x, 'RenderThread')); break
    start(); time.sleep(3); P.connect()
    P.js("document.querySelectorAll('.overlay').forEach(o=>o.hidden=true)")
sys.exit(1)
# Back: closes a panel, then a page, then leaves the app without ending it
P.js("document.querySelectorAll('.overlay').forEach(o=>o.hidden=true); if(TR.on) tourEnd(); location.hash='map'"); time.sleep(1)
P.js("window.__backs=[]; var real=fretroadBack; window.fretroadBack=function(){ var r=real(); __backs.push(r+' '+location.hash); return r; }; location.hash='songs'"); time.sleep(1); P.js("openPrefs()"); time.sleep(1)
back()
ok('Back closes Settings', until(lambda: P.js("document.querySelector('#prefOverlay').hidden&&location.hash==='#songs'"), 20), P.js("__backs.join()") + ' | ' + focus())
back()
ok('Back returns to the map', until(lambda: P.js("location.hash!=='#songs'&&!views.map.hidden"), 20), P.js("location.hash+' after '+__backs.join()") + ' | ' + focus())
P.js("aiShareDialog('Title','Text',[['Yes','primary',function(){}],['Not now','quiet',function(){window.__no=1}]])")
back()
ok('Back answers a question with the button that changes nothing', until(lambda: P.js("window.__no===1&&document.querySelector('#aiAskOverlay').hidden"), 10))
start(); app_ready()
P.js("initAudio(); ac.resume()"); until(lambda: P.js("ac.state") == 'running', 20)
back()
ok('Back on the map leaves the app', until(lambda: APP not in front(), 30), front())
ok('app stays ready', bool(sh('pidof ' + APP)))
ok('sound stops when the app is left', until(lambda: P.js("ac.state") != 'running', 30), P.js("ac.state"))
start(); app_ready()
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
t0 = time.time(); shown = until(lambda: 'mInputShown=true' in sh('dumpsys input_method'), 60)
ok('one tap on a text box brings the keyboard', shown); print('NOTE keyboard after %d s' % (time.time() - t0))
ok('the page makes room for the keyboard', until(lambda: P.js("innerHeight<window.__h*.8"), 30), P.js("innerHeight+' was '+window.__h"))
P.js("document.querySelector('#fbOverlay').hidden=true; document.activeElement.blur()"); time.sleep(2)

# Saving a file and opening links hand over to other apps
P.js("save.done=[1,2,3]; persist(); exportProgress()")
ok('Save progress asks where to put it', until(lambda: 'documentsui' in front(), 40), front())
sh('rm -f /sdcard/Download/fretroad-progress*'); tap('SAVE')
ok('back in the app after saving', app_ready(), focus())
saved = until(lambda: sh('cat /sdcard/Download/fretroad-progress*.json'), 20) or ''
ok('the saved file holds the progress', '"app": "fretroad"' in saved, saved[:200])
P.js("save.done=[]; persist(); document.querySelector('#bkFile').click()")
ok('Load progress opens the file picker', until(lambda: 'documentsui' in front(), 40),
   P.js("document.visibilityState+' focus '+document.hasFocus()") + ' | ' + ' '.join(adb('logcat', '-d', '-s', 'ActivityTaskManager:I', 'chromium:*').splitlines()[-6:]))
tap(r'fretroad-progress[^"]*\.json')
ok('the saved file loads back', until(lambda: P.js("save.done.join()") == '1,2,3', 30), P.js("save.done.join()"))
if APP not in front(): sh('input keyevent 4')
app_ready()
P.js("window.open('https://github.com/tanmayhc7/FretRoad','_blank','noopener')")
time.sleep(3)
ok('links open outside the app', 'act=android.intent.action.VIEW' in adb('logcat', '-d', '-s', 'ActivityTaskManager:I') and P.js("location.host") == 'appassets.androidplatform.net')
start(); app_ready()

# Microphone: Android's own question first, then sound arrives
P.js("window.__mic='wait'; navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{__mic='on'; s.getTracks().forEach(t=>t.stop())},e=>{__mic=e.name})&&0")
ok('microphone asks for permission', until(lambda: 'GrantPermissions' in front(), 40), front())
sh('pm grant %s android.permission.RECORD_AUDIO' % APP); sh('input keyevent 4')
app_ready()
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
