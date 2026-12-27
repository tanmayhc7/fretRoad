/* The Account part of Settings (see cloud.js). Hidden while no Firebase project is set up. */
var CLOUD_PRIVACY='https://tanmayhc7.github.io/fretRoad/privacy.html';
var CLOUD_G='<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
var CLOUD_A='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M17.05 12.54c-.03-2.85 2.33-4.22 2.43-4.29-1.32-1.94-3.38-2.2-4.12-2.23-1.75-.18-3.42 1.03-4.31 1.03-.89 0-2.26-1-3.71-.98-1.91.03-3.67 1.11-4.65 2.82-1.98 3.44-.51 8.53 1.42 11.32.95 1.37 2.07 2.9 3.55 2.85 1.42-.06 1.96-.92 3.68-.92s2.2.92 3.71.89c1.53-.03 2.5-1.39 3.44-2.77 1.08-1.59 1.53-3.13 1.55-3.21-.03-.01-2.97-1.14-3-4.51zM14.22 4.18c.78-.95 1.31-2.27 1.17-3.58-1.13.05-2.5.75-3.31 1.7-.73.84-1.36 2.18-1.19 3.47 1.26.1 2.55-.64 3.33-1.59z"/></svg>';
function cloudRender(){
  var row=document.getElementById('prefAccountRow'),box=document.getElementById('prefAccount'); if(!row) return; row.hidden=!cloudOn(); if(row.hidden) return;
  var me=typeof profileActive==='function'&&profileActive()||{name:'this player'},m=cloudMeta(),busy=CLD.state==='busy',c=cloudCfg(); box.innerHTML='';
  function p(t,id,cls){ var e=document.createElement('p'); e.className=cls||'jsub'; if(id) e.id=id; e.textContent=t; box.appendChild(e); return e; }
  function row2(){ var d=document.createElement('div'); d.className='row'; box.appendChild(d); return d; }
  function btn(h,t,fn,cls,id){ var b=document.createElement('button'); b.type='button'; b.className='btn '+(cls||''); b.id=id||''; b.textContent=t; b.disabled=busy; b.addEventListener('click',function(){ fn(b); }); h.appendChild(b); return b; }
  function enter(h){ [['google','Continue with Google',CLOUD_G]].concat(c.apple?[['apple','Continue with Apple',CLOUD_A]]:[]).forEach(function(x){
    var b=btn(h,x[1],function(){ cloudSignIn(x[0]); },'cl-'+x[0],'cl-'+x[0]); b.insertAdjacentHTML('afterbegin',x[2]); if(!CLD.auth) b.disabled=true; }); }
  if(CLD.state==='choose'&&CLD.pick){
    var r=CLD.pick.remote; p('Your account already has progress',null,'cl-head');
    p('It has '+cloudStops(r)+'. '+me.name+' on this device has '+cloudStops(save)+'. What should '+me.name+' keep?');
    var h=row2(); btn(h,'Combine both',function(){ cloudChoose('both'); },'primary','clBoth'); btn(h,'Use the account\'s',function(){ cloudChoose('account'); },'','clAccount'); btn(h,'Use this device\'s',function(){ cloudChoose('device'); },'','clDevice'); btn(h,'Cancel',function(){ cloudChoose(null); },'quiet','clCancel');
    p('Combining keeps every stop, song and best score from both. The other two replace one copy with the other.'); return;
  }
  if(!m){
    p('Optional. Sign in and '+me.name+'\'s progress, songs and coach notes follow you between the website and the iPhone app. Model keys and song recordings stay on this device.');
    enter(row2());
  } else {
    p('Signed in as '+(m.email||'your '+(m.via==='apple'?'Apple':'Google')+' account'),'clWho','cl-head');
    var s=row2();
    if(CLD.state==='signedout') enter(s); else btn(s,'Sync now',function(){ cloudSync(true); },'','clSync');
    btn(s,'Sign out',cloudSignOut,'quiet','clOut');
    if(CLD.state!=='signedout') btn(s,'Delete account',function(b){ if(b.dataset.sure){ cloudDelete(); return; } b.dataset.sure='1'; b.textContent='Really delete it?'; setTimeout(function(){ if(b.isConnected){ delete b.dataset.sure; b.textContent='Delete account'; } },5000); },'quiet','clDel');
  }
  var n=p(CLD.note||(m&&CLD.state==='synced'?'Progress is up to date.':''),'clNote'); n.setAttribute('role','status'); n.hidden=!n.textContent;
  var a=document.createElement('a'); a.href=CLOUD_PRIVACY; a.target='_blank'; a.rel='noopener'; a.className='jsub'; a.textContent='What is stored, and how to delete it'; box.appendChild(a);
}
function cloudStops(s){ var n=(s.done||[]).length,g=(s.songs||[]).length; return n+' stop'+(n===1?'':'s')+' cleared'+(g?' and '+g+' song'+(g===1?'':'s'):''); }
/* Settings opened: get the sign-in code ready now, because the sign-in window has to open straight from the tap */
function cloudOpen(){
  if(!cloudOn()) return; cloudRender(); cloudAppleReady();
  cloudAuth().then(function(a){ if(a.currentUser&&!cloudMeta()&&CLD.state==='idle'&&!CLD.note) return cloudLink(a.currentUser).catch(function(e){ cloudState('idle',cloudErrText(e)); }); cloudRender(); },
    function(){ if(CLD.state!=='busy') cloudState(CLD.state,'Sign-in could not load. Check your connection, then open Settings again.'); });
}
if(cloudOn()&&document.getElementById('faqAccount')) document.getElementById('faqAccount').hidden=false;
