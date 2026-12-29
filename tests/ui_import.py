"""Importing a chart from a real PDF, a picture and a scanned PDF, with the bundled readers (js/vendor/) and no network at all.
Then the same in a copy whose readers are missing once: the next try works."""
import os, re, sys, threading, functools, http.server, base64
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT=os.path.join(ROOT,'tests','out'); os.makedirs(OUT,exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
BASE='http://127.0.0.1:%d/'%srv.server_port; res=[]; errs=[]; away=[]
def check(n,c,x=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' '+str(x) if x!='' and not c else ''),flush=True)
SHEET="Invented Tune\n\n[Verse]\nG           Em\nWalking home along the river\nC           D\nCounting every light\n"
HTML='<body style="margin:0;background:#fff;color:#000"><pre style="font:28px monospace;padding:40px;margin:0">%s</pre></body>'
with sync_playwright() as p:
    b=p.chromium.launch(); mk=b.new_page(viewport={'width':900,'height':500},device_scale_factor=2)
    mk.set_content(HTML%SHEET); mk.pdf(path=OUT+'/sheet.pdf',print_background=True); png=mk.screenshot(path=OUT+'/sheet.png')
    mk.set_content('<body style="margin:0"><img style="width:700px" src="data:image/png;base64,%s"></body>'%base64.b64encode(png).decode()); mk.wait_for_timeout(300); mk.pdf(path=OUT+'/scan.pdf',print_background=True)
    ctx=b.new_context(viewport={'width':402,'height':874}); ctx.add_init_script("window.__FRETROAD_TEST={}; if(!localStorage.getItem('fretroad-v1')) localStorage.setItem('fretroad-v1',JSON.stringify({done:[],passed:[],best:{},intro:true,story:'jordan',chSeen:[0,1,2,3,4],tour:1}))")
    def gate(r):
        if r.request.url.startswith(BASE) or r.request.url.startswith(('blob:','data:')): r.continue_()
        else: away.append(r.request.url); r.abort()
    ctx.route('**/*',gate); g=ctx.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.goto(BASE+'index.html#songs'); g.wait_for_timeout(500)
    def imp(f):
        g.evaluate("openImport(null); $('#impText').value=''; $('#impHint').textContent=''"); g.set_input_files('#impFile',OUT+'/'+f)
        g.wait_for_function("/then save|before saving|could not/.test($('#impHint').textContent)",timeout=120000); return g.input_value('#impText'),g.inner_text('#impHint')
    chords=lambda t:g.evaluate("t=>parseChart(t).seq.map(x=>x.sym||x.name||x.chord||x)",t)
    t,h=imp('sheet.pdf'); check('PDF read',chords(t)==['G','Em','C','D'] and 'river' in t,(chords(t),t,h))
    t,h=imp('sheet.png'); check('picture read',chords(t)==['G','Em','C','D'] and 'river' in t,(chords(t),t,h))
    t,h=imp('scan.pdf'); check('scanned PDF read',chords(t)==['G','Em','C','D'] and 'pictures' in h,(chords(t),t,h))
    check('nothing asked of the network',not away,away)
    g.reload(); g.wait_for_timeout(400); ctx.route('**/pdf.min.js',lambda r:r.abort()); t,h=imp('sheet.pdf'); check('a reader that fails to load is said','could not read' in h,h)
    ctx.unroute('**/pdf.min.js'); t,h=imp('sheet.pdf'); check('and the next try loads it again','river' in t,h)
    check('no page errors',not errs,errs); b.close()
print('%d/%d'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
