/* Voice input for the coach: talk instead of typing. The browser's own speech recognition (Web Speech API) turns speech into
   text, and the text lands in the message box for the player to check and send. The model only ever gets that text, so a
   spoken message costs the same tokens as a typed one. Audio never goes to the player's model; depending on the browser,
   speech may be recognised on the device or by the browser maker's speech service.
   Shown only where the browser has it (Chrome, Edge, Safari, Samsung Internet; not Firefox). */
var VC={rec:null,on:false,base:'',btn:null};
function vcSupported(){ return !!(window.SpeechRecognition||window.webkitSpeechRecognition); }
function vcAttach(){
  if(!vcSupported()||!CO.built||$('#vcMic')) return;
  var send=$('#coSend'); if(!send) return;
  var b=document.createElement('button'); b.id='vcMic'; b.type='button'; b.className='btn vc-mic'; b.setAttribute('aria-pressed','false'); b.setAttribute('aria-label','Speak your message');
  b.title='Speak instead of typing. Your words appear in the box for you to check, then press Send. Costs the same as typing.';
  b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  b.addEventListener('click',function(){ VC.on?vcStop():vcStart(); });
  /* sending, or typing, ends listening so a late result can never refill the box or overwrite what was typed */
  send.addEventListener('click',function(){ if(VC.on){ VC.mute=true; vcStop(); } },true);
  var box=$('#coIn'); if(box) box.addEventListener('keydown',function(e){ if(VC.on&&!e.isComposing&&e.key!=='Shift'){ VC.mute=true; vcStop(); } },true);
  send.parentNode.insertBefore(b,send); VC.btn=b;
}
function vcStart(){
  if(VC.on) return; if(CO.rec||(typeof CR!=='undefined'&&CR.on)){ toast('Finish the take first: the mic is busy.'); return; }
  var R=window.SpeechRecognition||window.webkitSpeechRecognition,r; try{ r=new R(); }catch(e){ toast('Voice input is not available in this browser.'); return; }
  if(typeof cxHush==='function') cxHush();   /* the coach's own voice must not end up in the message */
  var box=$('#coIn'); VC.base=box.value.replace(/\s+$/,''); VC.rec=r; VC.on=true; VC.mute=false; vcUi();
  r.lang=(document.documentElement.lang&&document.documentElement.lang!=='en'?document.documentElement.lang:navigator.language)||'en-US';
  r.interimResults=true; r.continuous=true; r.maxAlternatives=1;
  r.onresult=function(ev){ if(VC.mute||VC.rec!==r) return; var fin='',tmp=''; for(var i=0;i<ev.results.length;i++){ var t=ev.results[i][0].transcript; if(ev.results[i].isFinal) fin+=t; else tmp+=t; }
    box.value=(VC.base?VC.base+' ':'')+(fin+tmp).replace(/^\s+/,''); box.dispatchEvent(new Event('input')); };
  r.onerror=function(ev){ var e=ev&&ev.error; if(e==='not-allowed'||e==='service-not-allowed') toast('Voice input needs microphone and speech permission.'); else if(e==='network') toast('Voice input needs a connection in this browser.'); else if(e&&e!=='no-speech'&&e!=='aborted') toast('Voice input stopped ('+e+').'); };
  r.onend=function(){ if(VC.rec!==r&&VC.rec) return; VC.on=false; VC.rec=null; vcUi(); var bx=$('#coIn'); if(bx) bx.focus(); };
  try{ r.start(); }catch(e){ VC.on=false; VC.rec=null; vcUi(); }
}
function vcStop(){ if(VC.rec){ try{ VC.rec.stop(); }catch(e){} } }
function vcUi(){ var b=$('#vcMic'); if(!b) return; b.classList.toggle('on',VC.on); b.setAttribute('aria-pressed',VC.on?'true':'false'); b.setAttribute('aria-label',VC.on?'Stop listening':'Speak your message'); }
/* leaving the coach screen stops listening */
addEventListener('hashchange',function(){ if(VC.on&&location.hash!=='#coach') vcStop(); });
