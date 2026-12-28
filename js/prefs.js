/* Display preferences: theme (auto / light / dark) and left-handed mode. Stored in save.theme and save.lefty. */
function applyPrefs(){
  var t=save.theme||'dark', light=t==='light'||(t==='auto'&&window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.classList.toggle('light',!!light);
  document.documentElement.classList.toggle('lefty',!!save.lefty);
  var m=save.motion||'auto', reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var calm=m==='calm'||reduced||(m==='auto'&&!!window.__calmAuto);
  document.documentElement.classList.toggle('motion-calm',calm);
  if(typeof WORLD_RT!=='undefined') WORLD_RT.still=calm;
}
/* If the scenery cannot keep up on this device, switch to calm mode by itself (unless the player chose Full). */
function motionProbe(){
  if(window.__probed||(save.motion&&save.motion!=='auto')) return; window.__probed=true;
  setTimeout(function(){
    var n=0,t0=0,last=0,ds=[]; function f(t){ if(document.hidden||(typeof WORLD_RT!=='undefined'&&WORLD_RT.paused)){ requestAnimationFrame(f); last=0; return; }
      if(last){ ds.push(t-last); } last=t; n++; if(n<22){ requestAnimationFrame(f); return; }
      ds.sort(function(a,b){return a-b}); var med=ds[Math.floor(ds.length/2)]||16;
      if(med>30){ window.__calmAuto=true; applyPrefs(); toast('Scenery set to calm so everything stays smooth. You can change this in Settings.'); } }
    requestAnimationFrame(f);
  },1200);
}
function prefsBuild(){
  if($('#prefOverlay')) return;
  var o=document.createElement('div'); o.className='overlay'; o.id='prefOverlay'; o.hidden=true; o.setAttribute('role','dialog'); o.setAttribute('aria-label','Settings');
  o.innerHTML='<div class="storybox"><h2>Settings</h2><p class="sub" id="appVersion">Version '+APP_VERSION+', build '+APP_BUILD+'</p>'+
    '<div class="prefrow"><b>Players</b><div id="prefPlayers"></div></div>'+
    '<div class="prefrow" id="prefAccountRow" hidden><b>Account</b><div class="remind" id="prefAccount"></div></div>'+
    '<div class="prefrow"><b>Backup</b><div class="remind"><p class="jsub">Download this player\'s progress to a file and import it on another browser or device. It includes chapters, practice and songs, and everything your AI coach knows: its notes about you, your takes, the chat, the practice plan and the week plan, so you do not spend tokens building it again. Your model keys are never put in the file. Song recordings stay on this device.</p><div class="row" id="prefBackup"></div></div></div>'+
    '<div class="prefrow"><b>TV</b><div class="remind"><p class="jsub">Show a group jam or the daily exercise on a Chromecast, with everyone\'s progress. Paste your Cast Application ID (see docs/CHROMECAST.md), then use the TV button.</p><label>Application ID <input type="text" id="castId" maxlength="16" placeholder="e.g. 1A2B3C4D" autocomplete="off"></label></div></div>'+
    '<div class="prefrow"><b>Theme</b><div class="seg3" id="prefTheme" role="group" aria-label="Theme"></div></div>'+
    '<div class="prefrow"><b>Left-handed</b><label class="chk"><input type="checkbox" id="prefLefty"> Mirror the fretboard and chord diagrams</label></div>'+
    '<div class="prefrow"><b>Scenery motion</b><select id="prefMotion" aria-label="Scenery motion"><option value="auto">Automatic</option><option value="full">Full</option><option value="calm">Calm (still scenery)</option></select></div>'+
    '<div class="prefrow"><b>Daily reminder</b><div class="remind"><label class="chk"><input type="checkbox" id="remOn"> Remind me to practise</label><label>at <input type="time" id="remTime" value="18:00"></label>'+
      '<p class="jsub" id="remNote" role="status"></p><button class="btn" id="remOpen" hidden>Open iPhone settings</button><button class="btn" id="remIcs">Add a repeating event to my calendar</button></div></div>'+
    '<div class="row"><button class="btn quiet" id="prefClose">Close</button></div></div>';
  document.body.appendChild(o);
  if(typeof backupInto==='function') backupInto($('#prefBackup'),{exp:'prefExp',imp:'prefImp'});
  [['dark','Dark'],['light','Light'],['auto','Match device']].forEach(function(x){
    var b=document.createElement('button'); b.className='btn'; b.dataset.v=x[0]; b.textContent=x[1];
    b.addEventListener('click',function(){save.theme=x[0]; persist(); applyPrefs(); prefsSync()}); $('#prefTheme').appendChild(b);
  });
  $('#prefMotion').addEventListener('change',function(){ save.motion=this.value; window.__calmAuto=false; window.__probed=(this.value!=='auto')?true:false; persist(); applyPrefs(); if(this.value==='auto') motionProbe(); });
  $('#castId').addEventListener('change',function(){ var v=this.value.trim().replace(/[^A-Za-z0-9]/g,''); try{ localStorage.setItem('fretroad-cast-appid',v); }catch(e){} toast(v?'Saved. Reload this page to connect to the TV app.':'Cast ID cleared.'); });
  $('#remOn').addEventListener('change',function(){ remindSet(this.checked); });
  $('#remTime').addEventListener('change',function(){ if(iosRemindOn()) return iosRemindSet({time:this.value||'18:00'}); var r=save.remind||(save.remind={on:false,time:'18:00'}); r.time=this.value||'18:00'; persist(); });
  $('#remIcs').addEventListener('click',remindIcs); $('#remOpen').addEventListener('click',iosRemindOpen);
  $('#prefClose').addEventListener('click',function(){o.hidden=true});
  o.addEventListener('click',function(e){if(e.target===o) o.hidden=true});
}
function prefsSync(){ if(typeof profilesRender==='function') profilesRender(); try{ $('#castId').value=localStorage.getItem('fretroad-cast-appid')||''; }catch(e){} $('#prefMotion').value=save.motion||'auto'; var r=save.remind||{on:false,time:'18:00'}; $('#remOn').checked=!!r.on; $('#remTime').value=r.time||'18:00'; if(iosRemindOn()){ iosRemindDraw(); iosRemindSync(true); } else remindNote(); var t=save.theme||'dark'; document.querySelectorAll('#prefTheme .btn').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.v===t); b.classList.toggle('primary',b.dataset.v===t)}); $('#prefLefty').checked=!!save.lefty; }
function openPrefs(){ prefsBuild(); prefsSync(); if(typeof cloudOpen==='function') cloudOpen(); $('#prefOverlay').hidden=false; $('#prefOverlay .storybox').scrollTop=0; }
applyPrefs();
if(window.matchMedia) try{ matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyPrefs) }catch(e){}

/* One setter for every left-handed switch on the page (settings, sandbox, songs, play-along). */
function setLefty(v){ save.lefty=!!v; persist(); applyPrefs(); syncLefty(); if(typeof J!=='undefined'&&J.built&&!$('#v-jam').hidden) jamShow(J.idx); }
function syncLefty(){ document.querySelectorAll('.lefty-toggle').forEach(function(c){c.checked=!!save.lefty}); var p=$('#prefLefty'); if(p) p.checked=!!save.lefty; }
document.addEventListener('change',function(e){ var t=e.target; if(t&&(t.classList.contains('lefty-toggle')||t.id==='prefLefty')) setLefty(t.checked); });
syncLefty();

/* Daily reminder. A static page has no server, so this only fires while fretRoad is open in a tab;
   the calendar event (.ics) is the reliable way to get a nudge when it is closed. */
function remindNote(){
  var n=$('#remNote'); if(!n) return; var r=save.remind||{};
  if(IN_APP==='android') n.textContent='The Android app cannot show notifications yet. Use the calendar event instead.';
  else if(!('Notification' in window)) n.textContent='This browser cannot show notifications. Use the calendar event instead.';
  else if(Notification.permission==='denied') n.textContent='Notifications are blocked for this page in your browser settings. The calendar event still works.';
  else n.textContent=r.on?'You will get a notification at that time while fretRoad is open in a tab. For a nudge when it is closed, add the calendar event.':'Notifications only appear while fretRoad is open in a tab. For other times, add the calendar event.';
}
function remindSet(on){
  if(iosRemindOn()) return iosRemindSet({on:on},on);
  var r=save.remind||(save.remind={on:false,time:'18:00'});
  if(!on){ r.on=false; persist(); remindNote(); return; }
  if(!('Notification' in window)){ r.on=false; $('#remOn').checked=false; remindNote(); return; }
  var done=function(p){ r.on=(p==='granted'); $('#remOn').checked=r.on; persist(); remindNote(); if(r.on) toast('Reminder on. Keep a fretRoad tab open to receive it.'); };
  if(Notification.permission==='granted') done('granted'); else Notification.requestPermission().then(done,function(){done('denied')});
}
function remindDue(){
  saveAdopt(); if(iosRemindOn()) return iosRemindSync(); var r=save.remind; if(!r||!r.on||!('Notification' in window)||Notification.permission!=='granted') return;
  var n=new Date(), hm=('0'+n.getHours()).slice(-2)+':'+('0'+n.getMinutes()).slice(-2), tk=ymd(n);
  if(hm<(r.time||'18:00')||r.last===tk) return;
  if(save.warm&&save.warm.days&&save.warm.days.hasOwnProperty(tk)) { r.last=tk; persist(); return; }
  r.last=tk; persist();
  try{ var no=new Notification('fretRoad',{body:"Today's 5-minute practice is ready.",tag:'fretroad-daily'}); no.onclick=function(){window.focus(); location.hash='warmup'; no.close();}; }catch(e){}
}
function remindIcs(){
  var r=save.remind||{time:'18:00'}, t=(r.time||'18:00').split(':'), d=new Date(), p=function(x){return ('0'+x).slice(-2)};
  var stamp=d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'T'+p(t[0])+p(t[1])+'00';
  var url=/^https?:/.test(location.href)&&!window.FretRoadAndroid?location.href.split('#')[0]+'#warmup':'';
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FretRoad//Daily practice//EN','BEGIN:VEVENT','UID:fretroad-daily@fretroad','DTSTAMP:'+stamp,'DTSTART:'+stamp,'DURATION:PT5M','RRULE:FREQ=DAILY','SUMMARY:fretRoad: 5-minute practice','DESCRIPTION:One short exercise. Open fretRoad and tap Daily.'+(url?' '+url:'')]
    .concat(url?['URL:'+url]:[]).concat(['BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:fretRoad practice','TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR']).join('\r\n');
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'})); a.download='fretroad-daily-practice.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){URL.revokeObjectURL(a.href)},2000);
  toast(IN_APP?'Save the calendar event, then open it to add it.':'Calendar event downloaded. Open it to add it.');
}
setInterval(remindDue,30000); setTimeout(remindDue,3000);
