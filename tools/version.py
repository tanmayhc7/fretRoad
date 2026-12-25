#!/usr/bin/env python3
"""The app's version, kept the same everywhere it is written down.
  python3 tools/version.py                 show it
  python3 tools/version.py bump            next build number (do this once in every pull request that changes the game or the app)
  python3 tools/version.py bump 0.3.0      next build number and a new version name
  python3 tools/version.py check [REF]     fail if the places disagree, or if the build is not above the one at git REF
It lives in js/core.js (shown in Settings), the ?v= stamps in index.html and the Xcode project."""
import os, re, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE, PAGE, XCODE = 'js/core.js', 'index.html', 'ios/FretRoad.xcodeproj/project.pbxproj'
APP = r"var APP_VERSION='([^']*)', APP_BUILD=(\d+);"
def read(f): return open(os.path.join(root, f), encoding='utf-8', newline='').read()
def write(f, s): open(os.path.join(root, f), 'w', encoding='utf-8', newline='').write(s)
def app():
    m = re.search(APP, read(CORE))
    if not m: sys.exit('No APP_VERSION and APP_BUILD line in ' + CORE)
    return m.group(1), int(m.group(2))
def xcode(txt):
    return re.findall(r'MARKETING_VERSION = ([^;]+);', txt), [int(n) for n in re.findall(r'CURRENT_PROJECT_VERSION = (\d+);', txt)]
def swap(f, pattern, new):
    s, n = re.subn(pattern, new, read(f))
    if not n: sys.exit('Nothing to update in ' + f)
    write(f, s)
def bump(name=None):
    v, n = app(); old = v; v = name or v; n += 1
    if not re.fullmatch(r'\d+\.\d+\.\d+', v): sys.exit('A version looks like 0.3.0, not ' + v)
    if [int(x) for x in v.split('.')] < [int(x) for x in old.split('.')]: sys.exit('%s is older than %s' % (v, old))
    swap(CORE, APP, "var APP_VERSION='%s', APP_BUILD=%d;" % (v, n))
    swap(PAGE, r'((?:src|href)="(?:js|css)/[^"?]*)(?:\?v=[^"]*)?"', r'\g<1>?v=%d"' % n)
    swap(XCODE, r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = %s;' % v)
    swap(XCODE, r'CURRENT_PROJECT_VERSION = \d+;', 'CURRENT_PROJECT_VERSION = %d;' % n)
def check(ref=None):
    v, n = app(); names, builds = xcode(read(XCODE)); bad = []
    if set(names) != {v} or set(builds) != {n}: bad.append('the Xcode project says %s build %s' % ('/'.join(sorted(set(names))), '/'.join(map(str, sorted(set(builds))))))
    stamps = set(re.findall(r'(?:src|href)="(?:js|css)/[^"?]*(?:\?v=([^"]*))?"', read(PAGE)))
    if stamps != {str(n)}: bad.append('index.html has ?v= ' + ', '.join(sorted(s or '(none)' for s in stamps)))
    if ref:
        old = max(xcode(subprocess.check_output(['git', '-C', root, 'show', ref + ':' + XCODE], text=True))[1])
        if n <= old: bad.append('build %d is not above build %d, which is already on %s' % (n, old, ref))
    if bad: sys.exit('Version %s build %d, but %s.\nRun: python3 tools/version.py bump' % (v, n, '; '.join(bad)))
cmd = sys.argv[1] if len(sys.argv) > 1 else 'show'
arg = sys.argv[2] if len(sys.argv) > 2 else None
if cmd == 'bump': bump(arg)
elif cmd == 'check': check(arg)
elif cmd != 'show': sys.exit(__doc__)
print('Version %s, build %d' % app())
