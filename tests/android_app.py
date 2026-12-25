#!/usr/bin/env python3
"""Checks the debug Android app on a connected phone or emulator, through the web view's DevTools socket.
Usage: python3 tests/android_app.py android/app/build/outputs/apk/debug/app-debug.apk [screenshot.png]
Needs adb on the PATH and: pip install websocket-client. It installs the app fresh, so it erases the app's saved progress."""
import json, re, subprocess, sys, time, urllib.request
import websocket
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
def start(): sh('am start -W -n %s/.MainActivity' % APP)

adb('uninstall', APP, check=False); adb('install', apk); adb('logcat', '-c')
start(); P = Page(); P.connect()
until(lambda: P.js("document.readyState==='complete'"), 120)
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
sh('input keyevent 4')
ok('Back on the map leaves the app', until(lambda: APP not in front(), 30), front())
ok('app stays ready', bool(sh('pidof ' + APP)))
start(); until(lambda: APP in front(), 30)

# Saving a file and opening links hand over to other apps
P.js("exportProgress()")
ok('Save progress asks where to put it', until(lambda: 'documentsui' in front(), 40), front())
sh('input keyevent 4'); until(lambda: APP in front(), 30)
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
crash = adb('logcat', '-d', '-b', 'crash')
ok('no crash', APP not in crash, crash[-1500:])
print('%d failed' % len(fails) if fails else 'all passed'); sys.exit(bool(fails))
