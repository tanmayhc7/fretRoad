/* Optional account: a player can link a Google (or Apple) account, and their progress then follows them between devices.
   Without one the game works exactly as before and never contacts Firebase.
   - Each player links their own account. Signed-in state is kept per player (a Firebase app named after the player id).
   - The whole `save` is stored as one JSON string in Firestore, at saves/<user id>, readable only by that user. Model keys, player
     names and song recordings are not part of `save`, so they stay on the device.
   - localStorage 'fretroad-cloud-<player id>' = {uid, email, via, t, h}: t is the server time of the copy last seen here and h a hash
     of the save at that moment. Hash differs = something changed here. Time differs = something changed on another device.
   - Changed here: upload. Changed there: take it. Changed in both: combine (cloudMerge), so nothing earned is lost.
   Uploads carry the time they expect to replace, so a device that is behind can never overwrite a newer copy. */
var CLD={sdk:'../vendor/firebase-13.5.1/',schema:1,max:900000,wait:30000,state:'idle',note:'',mod:null,auth:null,ready:null,running:null,timer:null,last:0,pick:null,meta:null,gen:0,hold:false};
function cloudCfg(){ return window.__FRETROAD_CLOUD||CLOUD_CONFIG; }
function cloudNative(){ var w=window.webkit; return !!((location.protocol==='fretroad:'||cloudCfg().fakeApp)&&w&&w.messageHandlers&&w.messageHandlers.signIn); }
/* not in the Android app yet: it needs its own way out of the web view for Google's sign-in, as the iPhone app has */
function cloudOn(){ var c=cloudCfg(); return !!(c.projectId&&c.apiKey)&&!TESTER&&!window.FretRoadAndroid&&(/^https?:$/.test(location.protocol)||(cloudNative()&&!!c.iosClientId)); }
function cloudKey(id){ return 'fretroad-cloud-'+(id||PROFILES.active); }
function cloudStored(id){ try{ var m=JSON.parse(localStorage.getItem(cloudKey(id))); return m&&typeof m.uid==='string'?m:null; }catch(e){ return null; } }
/* for the player on screen, t and h describe the save in this tab: another tab may have moved the stored ones ahead, and using those
   would let this tab upload its older save over the newer one */
function cloudMeta(id){
  var s=cloudStored(id); if(id&&id!==PROFILES.active) return s; if(!s||!CLD.meta||CLD.meta.uid!==s.uid) CLD.meta=s; return CLD.meta?Object.assign({},CLD.meta):null; }
/* this tab took over the save another tab stored (saveAdopt in core.js), so that tab's t and h now fit here too */
function cloudAdopted(){ CLD.meta=cloudStored(); }
addEventListener('storage',function(e){ if(e.key!==cloudKey()) return; try{ if(localStorage.getItem(KEY)===JSON.stringify(save)) cloudAdopted(); }catch(x){} });
function cloudSetMeta(m){ CLD.meta=m?Object.assign({},m):null; try{ if(m) localStorage.setItem(cloudKey(),JSON.stringify(m)); else localStorage.removeItem(cloudKey()); }catch(e){} }
function cloudHash(s){ var a=0xdeadbeef,b=0x41c6ce57; for(var i=0;i<s.length;i++){ var c=s.charCodeAt(i); a=Math.imul(a^c,2654435761); b=Math.imul(b^c,1597334677); } return (a>>>0).toString(36)+(b>>>0).toString(36)+s.length.toString(36); }
function cloudState(s,note){ if(CLD.state===s&&CLD.note===(note||'')&&s!=='choose') return; CLD.state=s; CLD.note=note||''; if(typeof cloudRender==='function') cloudRender(); }
function cloudErr(code,msg){ var e=new Error(msg||code); e.code=code; return e; }
function cloudDirty(){ var m=cloudMeta(); return !!m&&cloudHash(JSON.stringify(save))!==m.h; }

/* ---------- combining two saves ---------- */
function cloudBlank(s){ var c=s.coach||{},n=function(o){ return o&&typeof o==='object'?Object.keys(o).length:0; };
  return !((s.done||[]).length||(s.passed||[]).length||(s.songs||[]).length||n(s.best)||n(s.pathRuns)||n(s.tempo)||n(s.warm&&s.warm.days)||n(s.neck&&s.neck.c)||n(s.daily&&s.daily.d)||(c.facts||[]).length||(c.chat||[]).length||(c.log||[]).length); }
/* a = the save on this device, b = the other copy. Progress adds up and the better score wins; settings follow this device. */
function cloudMerge(a,b){
  var O=function(x){ return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; }, copy=function(x){ return JSON.parse(JSON.stringify(x)); },has=Object.prototype.hasOwnProperty;
  var o=copy(b); Object.keys(a).forEach(function(k){ o[k]=copy(a[k]); });
  /* per key: only one side has it, or pick(x,y) decides */
  function each(k,pick){ if(!a[k]&&!b[k]) return; var x=O(a[k]),y=O(b[k]),r={}; Object.keys(y).concat(Object.keys(x)).forEach(function(i){ if(i==='__proto__') return; r[i]=copy(!has.call(x,i)?y[i]:!has.call(y,i)?x[i]:pick(x[i],y[i])); }); o[k]=r; }
  var max=function(x,y){ return Math.max(x,y); },min=function(x,y){ return Math.min(x,y); };
  ['done','passed','chSeen'].forEach(function(k){ if(a[k]||b[k]) o[k]=(a[k]||[]).concat(b[k]||[]).filter(function(x,i,l){ return l.indexOf(x)===i; }); });
  each('best',max); each('pathRuns',max); each('bestTime',min);
  if(typeof a.evenBest==='number'&&typeof b.evenBest==='number') o.evenBest=min(a.evenBest,b.evenBest);
  o.intro=!!(a.intro||b.intro);
  each('chg',function(x,y){ return (O(y).n||0)>(O(x).n||0)?y:x; });
  each('tempo',function(x,y){ var d={}; [O(y).log,O(x).log].forEach(function(l){ (Array.isArray(l)?l:[]).forEach(function(e){ if(e&&e.d&&(!d[e.d]||(e.t||0)>=(d[e.d].t||0))) d[e.d]=e; }); });
    return {n:O(x).n||O(y).n||'',log:Object.keys(d).sort().map(function(k){ return d[k]; }).slice(-30)}; });
  if(a.warm||b.warm){ var wa=O(a.warm),wb=O(b.warm),w=copy(wb); Object.keys(wa).forEach(function(k){ w[k]=copy(wa[k]); }); w.days=Object.assign({},O(wb.days),O(wa.days)); if(wa.start&&wb.start) w.start=wa.start<wb.start?wa.start:wb.start; o.warm=w; }
  if(Array.isArray(a.songs)||Array.isArray(b.songs)){ var sa=Array.isArray(a.songs)?a.songs:[],ids=sa.map(function(s){ return s&&s.id; }); o.songs=copy(sa.concat((Array.isArray(b.songs)?b.songs:[]).filter(function(s){ return s&&ids.indexOf(s.id)<0; }))); }
  if(a.adapt&&b.adapt){ var ad=copy(O(a.adapt)); ['k','stop'].forEach(function(p){ var x=O(ad[p]),y=O(O(b.adapt)[p]); Object.keys(y).forEach(function(i){ if(i!=='__proto__'&&(!has.call(x,i)||(O(y[i]).t||0)>(O(x[i]).t||0))) x[i]=copy(y[i]); }); ad[p]=x; }); o.adapt=ad; }
  /* neck memory: for each place on the neck, the answer given last */
  if(a.neck&&b.neck){ var nx=O(O(a.neck).c),ny=O(O(b.neck).c),nc=copy(nx); Object.keys(ny).forEach(function(i){ if(i!=='__proto__'&&(!has.call(nx,i)||(O(ny[i]).t||0)>(O(nx[i]).t||0))) nc[i]=copy(ny[i]); }); o.neck=Object.assign(copy(O(b.neck)),copy(O(a.neck)),{c:nc}); }
  /* daily puzzles: for each date and game, the finished one, else the one that got further */
  if(a.daily&&b.daily){ var da=O(O(a.daily).d),db=O(O(b.daily).d),dd={},far=function(r){ r=O(r); return (r.w===0||r.w===1?100:0)+(Array.isArray(r.g)?r.g.length:0)+(Array.isArray(r.t)?r.t.length:0); };
    Object.keys(da).concat(Object.keys(db)).forEach(function(i){ if(i==='__proto__') return; var x=O(da[i]),y=O(db[i]),z={}; ['f','c'].forEach(function(g){ if(x[g]||y[g]) z[g]=copy(far(y[g])>far(x[g])?y[g]:x[g]); }); dd[i]=z; }); o.daily={d:dd}; }
  if(Array.isArray(a.solo)&&Array.isArray(b.solo)){ var sd={}; b.solo.concat(a.solo).forEach(function(x){ if(x&&typeof x==='object') sd[x.d]=x; }); o.solo=copy(Object.keys(sd).map(function(k){ return sd[k]; }).sort(function(x,y){ return x.d-y.d; }).slice(-10)); }
  /* the coach's chat and plan belong together: keep the ones used last, with every take and note from both */
  if(a.coach&&b.coach){ var ca=O(a.coach),cb=O(b.coach),nb=(cb.seen||0)>(ca.seen||0),c=copy(nb?cb:ca),z=nb?ca:cb,key=function(t){ var m=/^([^:\n]{1,32}):\s*\S/.exec(t); return m?m[1].trim().toLowerCase():String(t).toLowerCase(); };
    var facts=Array.isArray(c.facts)?c.facts:[],fk=facts.map(function(f){ return key(f&&f.t); }); (Array.isArray(z.facts)?z.facts:[]).forEach(function(f){ if(f&&fk.indexOf(key(f.t))<0) facts.push(copy(f)); }); c.facts=facts.slice(0,60);
    var log=(Array.isArray(z.log)?z.log:[]).concat(Array.isArray(c.log)?c.log:[]),seen={}; c.log=copy(log.filter(function(x){ var k=JSON.stringify(x); return seen[k]?false:(seen[k]=true); }).sort(function(x,y){ return (O(x).d||0)-(O(y).d||0); }).slice(-40));
    o.coach=c; }
  return o;
}

/* ---------- Firebase sign-in ---------- */
function cloudAuth(){
  if(CLD.ready) return CLD.ready;
  CLD.ready=Promise.all([import(CLD.sdk+'firebase-app.js'),import(CLD.sdk+'firebase-auth.js')]).then(function(m){
    CLD.mod=m[1]; CLD.appMod=m[0]; CLD.auth=cloudAuthFor(PROFILES.active); return CLD.auth.authStateReady(); }).then(function(){ return CLD.auth; });
  CLD.ready.catch(function(){ CLD.ready=null; }); return CLD.ready;
}
function cloudAuthFor(id){
  var c=cloudCfg(),F=CLD.mod,o={persistence:[F.indexedDBLocalPersistence,F.browserLocalPersistence]}; if(!cloudNative()) o.popupRedirectResolver=F.browserPopupRedirectResolver;
  var a=F.initializeAuth(CLD.appMod.initializeApp({apiKey:c.apiKey,authDomain:c.authDomain,projectId:c.projectId,appId:c.appId},id),o);
  if(c.emulator) F.connectAuthEmulator(a,c.emulator.auth,{disableWarnings:true}); return a;
}
function cloudProvider(via){ var F=CLD.mod,p; if(via==='apple'){ p=new F.OAuthProvider('apple.com'); p.addScope('email'); } else { p=new F.GoogleAuthProvider(); p.setCustomParameters({prompt:'select_account'}); } return p; }
/* the iPhone app signs in outside the page, because Google refuses to run its sign-in inside an app's web view */
function cloudNativeCred(via){
  return window.webkit.messageHandlers.signIn.postMessage({provider:via,clientId:cloudCfg().iosClientId||''}).then(function(r){
    if(!r||r.cancelled) throw cloudErr('cancelled'); CLD.appleCode=r.code||null;
    return via==='apple'?new CLD.mod.OAuthProvider('apple.com').credential({idToken:r.idToken,rawNonce:r.nonce}):CLD.mod.GoogleAuthProvider.credential(r.idToken,r.accessToken||null); });
}
/* On the website Apple's window opens straight on Apple's page: Firebase's window shows a blank white page first. It needs Apple's script
   and a fresh nonce before the tap, or the browser blocks the window. Without them (or at another address) Firebase's window is used */
function cloudAppleReady(){
  var w=cloudCfg().appleWeb; CLD.nonce=null; if(!w||cloudNative()||!cloudCfg().apple||location.href.split(/[?#]/)[0].replace(/index\.html$/,'')!==w.redirectURI||!window.crypto||!crypto.subtle) return Promise.resolve();
  CLD.appleJs=CLD.appleJs||new Promise(function(ok,no){ if(window.AppleID) return ok(); var s=document.createElement('script'); s.src='https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js'; s.onload=ok; s.onerror=function(){ s.remove(); no(); }; document.head.appendChild(s); });
  var hex=function(a){ return Array.from(new Uint8Array(a)).map(function(x){ return ('0'+x.toString(16)).slice(-2); }).join(''); },raw=hex(crypto.getRandomValues(new Uint8Array(32)));
  return Promise.all([CLD.appleJs,crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))]).then(function(r){ CLD.nonce={raw:raw,hash:hex(r[1])}; },function(){ CLD.appleJs=null; });
}
function cloudAppleWeb(){
  var n=CLD.nonce,w=cloudCfg().appleWeb,state=n.raw.slice(0,16); CLD.nonce=null;
  AppleID.auth.init({clientId:w.clientId,scope:'email',redirectURI:w.redirectURI,state:state,nonce:n.hash,usePopup:true});
  return AppleID.auth.signIn().then(function(r){ var a=r&&r.authorization||{}; if(!a.id_token||a.state!==state) throw cloudErr('apple'); return new CLD.mod.OAuthProvider('apple.com').credential({idToken:a.id_token,rawNonce:n.raw}); },
    function(e){ var c=String(e&&e.error||''); throw cloudErr(/closed|cancel|new_signin/.test(c)?'cancelled':/blocked/.test(c)?'popup-blocked':'apple'); })
    .then(function(c){ cloudAppleReady(); return c; },function(e){ cloudAppleReady(); throw e; });
}
function cloudEnter(via,again){
  var F=CLD.mod,a=CLD.auth; if(!a) return Promise.reject(cloudErr('auth/network-request-failed'));
  if(cloudNative()) return cloudNativeCred(via).then(function(c){ return again?F.reauthenticateWithCredential(a.currentUser,c):F.signInWithCredential(a,c); });
  /* called straight from the click, or the browser blocks the window. Deleting keeps Firebase's window: its answer is what lets Apple's permission be handed back */
  if(via==='apple'&&!again&&CLD.nonce) return cloudAppleWeb().then(function(c){ return F.signInWithCredential(a,c); });
  return again?F.reauthenticateWithPopup(a.currentUser,cloudProvider(via)):F.signInWithPopup(a,cloudProvider(via));
}
function cloudErrText(e){
  var c=String(e&&e.code||'');
  if(/cancelled|popup-closed|cancelled-popup/.test(c)) return '';
  if(/popup-blocked/.test(c)) return 'Your browser blocked the sign-in window. Allow pop-ups for this page and try again.';
  if(/unauthorized-domain|operation-not-allowed|invalid-api-key|configuration-not-found/.test(c)) return 'Sign-in is not set up for this address yet.';
  if(/user-mismatch/.test(c)) return 'That is a different account. Choose the one you are signed in with.';
  if(/taken/.test(c)) return e.message;
  if(/too-many|quota/.test(c)) return 'Too many tries for now. Your progress is safe on this device; try again later.';
  if(/network|offline/.test(c)) return 'Could not reach the internet. Your progress is safe on this device.';
  return 'That did not work. Your progress is safe on this device; please try again.';
}
function cloudSignIn(via){
  if(CLD.state==='busy') return Promise.resolve(); cloudState('busy','Signing in...');
  return cloudEnter(via).then(function(r){ return cloudLink(r.user,via); }).catch(function(e){ cloudState(cloudMeta()?'signedout':'idle',cloudErrText(e)); });
}
/* the first time an account meets this player */
function cloudLink(user,via){
  var other=PROFILES.list.filter(function(p){ var m=p.id!==PROFILES.active&&cloudMeta(p.id); return m&&m.uid===user.uid; })[0];
  if(other) return CLD.mod.signOut(CLD.auth).then(function(){ throw cloudErr('taken','That account already belongs to '+other.name+' on this device. Switch to that player, or use another account.'); });
  var old=cloudMeta(); via=via||(user.providerData.some(function(p){ return p.providerId==='apple.com'; })?'apple':'google');
  if(old&&old.uid===user.uid){ cloudState('idle'); return cloudSync(true); }
  cloudState('busy','Looking for your progress...'); var g=++CLD.gen;
  return cloudGet().then(function(doc){
    if(g!==CLD.gen) return; var M={uid:user.uid,email:user.email||'',via:via,t:null,h:null},cur=JSON.stringify(save);
    if(!doc){ cloudSetMeta(M); return cloudSync(true); }
    var s=cloudParse(doc); M.t=doc.t;
    if(doc.data===cur){ M.h=cloudHash(cur); cloudSetMeta(M); cloudDone(); return; }
    if(cloudBlank(save)){ cloudSetMeta(M); cloudTake(s,doc.t); return; }
    if(cloudBlank(s)){ cloudSetMeta(M); return cloudSync(true); }
    CLD.pick={meta:M,remote:s}; cloudState('choose');
  });
}
/* both this device and the account hold progress: how = 'both', 'account' or 'device' */
function cloudChoose(how){
  var p=CLD.pick; if(!p) return Promise.resolve(); CLD.pick=null;
  if(!how){ CLD.gen++; return CLD.mod.signOut(CLD.auth).then(function(){ cloudMeta()?cloudState('signedout','Sign in again to keep syncing. Your progress is safe on this device.'):cloudState('idle'); }); }
  cloudSetMeta(p.meta);
  if(how==='account'){ cloudTake(p.remote,p.meta.t); return Promise.resolve(); }
  if(how==='both') applySave(cloudMerge(save,p.remote));
  cloudState('idle'); return cloudSync(true);
}
function cloudSignOut(){
  cloudState('busy','Signing out...'); var up=Promise.resolve(CLD.running).then(function(){ return cloudDirty()&&CLD.auth&&CLD.auth.currentUser?cloudPush():null; }).catch(function(){});
  return up.then(function(){ CLD.gen++; clearTimeout(CLD.timer); CLD.timer=null; cloudSetMeta(null); return cloudAuth(); }).then(function(a){ return CLD.mod.signOut(a); })
    .then(function(){ cloudState('idle','Signed out. Your progress is still on this device.'); },function(){ cloudState('idle','Signed out on this device.'); });
}
/* removes the stored copy and the account itself; progress on this device stays */
function cloudDelete(){
  var m=cloudMeta(); if(!m||!CLD.auth||!CLD.auth.currentUser) return Promise.resolve(); var F=CLD.mod;
  CLD.hold=true; cloudState('busy','Confirm it is you to delete the account...');
  return cloudEnter(m.via,true).then(function(r){
    var c=m.via==='apple'&&!cloudNative()&&F.OAuthProvider.credentialFromResult(r);
    /* Apple asks apps to hand the permission back when an account is deleted. Deleting goes on if Apple does not answer:
       the player can also remove it in their Apple Account settings */
    var give=m.via!=='apple'?Promise.resolve():(c&&c.accessToken?F.revokeAccessToken(CLD.auth,c.accessToken):cloudAppleCode()); return Promise.race([Promise.resolve(give).catch(function(){}),new Promise(function(ok){ setTimeout(ok,10000); })]); })
    .then(function(){ cloudState('busy','Deleting...'); return CLD.running; }).then(function(){ CLD.gen++; return cloudFetch('DELETE',''); })
    .then(function(){ return F.deleteUser(CLD.auth.currentUser); })
    .then(function(){ cloudSetMeta(null); cloudState('idle','Account deleted. Your progress is still on this device.'); },function(e){ var t=cloudErrText(e); if(t) cloudState('error','The account was not deleted. '+t); else cloudState('synced'); })
    .then(function(){ CLD.hold=false; });
}
function cloudAppleCode(){
  if(!CLD.appleCode) return Promise.reject(cloudErr('apple')); var c=cloudCfg();
  return CLD.auth.currentUser.getIdToken().then(function(t){ return fetch('https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key='+encodeURIComponent(c.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({providerId:'apple.com',tokenType:'CODE',token:CLD.appleCode,idToken:t})}); })
    .then(function(r){ if(!r.ok) throw cloudErr('apple'); });
}

/* ---------- the stored copy (Firestore over plain HTTPS) ---------- */
function cloudDocs(){ return 'projects/'+cloudCfg().projectId+'/databases/(default)/documents'; }
function cloudFetch(method,path,body,keep){
  var c=cloudCfg(),u=CLD.auth&&CLD.auth.currentUser; if(!u) return Promise.reject(cloudErr('signedout'));
  var url=(c.emulator?c.emulator.firestore:'https://firestore.googleapis.com')+'/v1/'+cloudDocs()+(path||'/saves/'+encodeURIComponent(u.uid));
  return u.getIdToken().catch(function(e){ throw /network/.test(e&&e.code)?cloudErr('offline'):cloudErr('signedout'); }).then(function(t){
    var o={method:method,cache:'no-store',headers:{Authorization:'Bearer '+t}}; if(body){ o.headers['Content-Type']='application/json'; o.body=body; } if(keep) o.keepalive=true;
    return fetch(url,o).catch(function(){ throw cloudErr('offline'); }); })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){
      if(r.ok) return j; var s=j.error&&j.error.status||'';
      if(method==='GET'&&r.status===404) return null;
      if(r.status===404||r.status===409||s==='FAILED_PRECONDITION'||s==='ALREADY_EXISTS'||s==='ABORTED') throw cloudErr('behind');
      throw cloudErr(r.status===401?'signedout':r.status===429?'quota':r.status>=500?'offline':'refused','HTTP '+r.status); }); });
}
function cloudGet(){ return cloudFetch('GET','').then(function(j){ if(!j) return null; var f=j.fields||{}; return {t:j.updateTime,v:+(f.v&&f.v.integerValue)||0,data:f.data&&f.data.stringValue||''}; }); }
function cloudParse(doc){
  if(doc.v>CLD.schema) throw cloudErr('newer'); var s=null; try{ s=JSON.parse(doc.data); }catch(e){}
  if(!s||typeof s!=='object'||Array.isArray(s)||!Array.isArray(s.done)) throw cloudErr('unreadable'); return saveClean(s);
}
function cloudPush(keep){
  var m=cloudMeta(),g=CLD.gen,cur=JSON.stringify(save); if(!m) return Promise.resolve();
  if(new Blob([cur]).size>CLD.max) return Promise.reject(cloudErr('full'));
  /* a commit, because it can say which version it expects to replace */
  var body=JSON.stringify({writes:[{update:{name:cloudDocs()+'/saves/'+m.uid,fields:{data:{stringValue:cur},v:{integerValue:String(CLD.schema)}}},currentDocument:m.t?{updateTime:m.t}:{exists:false}}]});
  return cloudFetch('POST',':commit',body,keep&&new Blob([body]).size<60000)
    .then(function(j){ if(g!==CLD.gen) return; m=cloudMeta(); if(!m) return; m.t=j.writeResults[0].updateTime; m.h=cloudHash(cur); cloudSetMeta(m); });
}
/* put a copy from the account into the page */
function cloudTake(s,t){ applySave(s); var m=cloudMeta(); m.t=t; m.h=cloudHash(JSON.stringify(save)); cloudSetMeta(m); cloudDone(); toast('Progress updated from your account.'); }
function cloudDone(){ CLD.last=Date.now(); cloudState('synced'); }
/* the open lesson, song or coach chat holds on to parts of the save, so it is only swapped on the map, and not while a practice timer runs */
function cloudInUse(){ var v=$('#v-map'); return !!(v&&v.hidden)||typeof CO!=='undefined'&&!!(CO.rec||CO.busy)||typeof DR!=='undefined'&&DR.idx>=0||typeof W!=='undefined'&&!!W.timer; }
function cloudPull(){
  var g=CLD.gen; return cloudGet().then(function(doc){
    var m=cloudMeta(); if(g!==CLD.gen||!m) return; var cur=JSON.stringify(save),dirty=cloudHash(cur)!==m.h;
    if(!doc){ if(!m.t) return cloudPush(); throw cloudErr('gone'); }
    if(doc.t===m.t) return dirty?cloudPush():null;
    if(doc.data===cur){ m.t=doc.t; m.h=cloudHash(cur); cloudSetMeta(m); return; }
    var s=cloudParse(doc); if(cloudInUse()) throw cloudErr('inuse');
    if(!dirty){ cloudTake(s,doc.t); return; }
    applySave(cloudMerge(save,s)); m.t=doc.t; m.h=null; cloudSetMeta(m); return cloudPush();
  });
}
/* full = also look for changes made elsewhere; otherwise only upload */
function cloudSync(full){
  if(!cloudOn()||!cloudMeta()||CLD.hold||CLD.pick) return Promise.resolve();
  if(CLD.running) return CLD.running.then(function(){ return full||cloudDirty()?cloudSync(full):null; });
  var m=cloudMeta(),g=CLD.gen; clearTimeout(CLD.timer); CLD.timer=null; if(full) cloudState('busy','Syncing...');
  var run=cloudAuth().then(function(a){
    if(!a.currentUser||a.currentUser.uid!==m.uid) throw cloudErr('signedout');
    if(full||!m.t) return cloudPull(); return cloudDirty()?cloudPush().catch(function(e){ if(e.code!=='behind') throw e; return cloudPull(); }):null;
  }).then(function(){ if(g===CLD.gen&&cloudMeta()) cloudDone(); },function(e){ if(g!==CLD.gen) return; cloudFail(e); });
  CLD.running=run; return run.then(function(){ CLD.running=null; });
}
function cloudFail(e){
  var c=e&&e.code||'';
  if(c==='gone'){ /* deleted from another device: stop here rather than upload it again */
    CLD.gen++; cloudSetMeta(null); if(CLD.auth) CLD.mod.signOut(CLD.auth).catch(function(){}); return cloudState('idle','This account\'s stored progress was deleted, so this player was signed out. Your progress is still on this device.'); }
  if(c==='signedout') return cloudState('signedout','Sign in again to keep syncing. Your progress is safe on this device.');
  if(c==='full') return cloudState('error','This player\'s progress is too big to sync. Deleting songs you no longer play will help.');
  if(c==='newer') return cloudState('error','Your account was used with a newer version of fretRoad. Update this one to sync.');
  if(c==='unreadable'||c==='refused') return cloudState('error','Your account could not be read just now. Your progress is safe on this device.');
  cloudLater(120000); cloudState('waiting',c==='inuse'?'There is newer progress in your account. It will load when you are back on the map and no practice timer is running.':c==='quota'?'Syncing is busy right now. It will try again later.':'Offline. It will sync when you are connected.');
}
function cloudLater(ms){ if(CLD.timer) return; CLD.timer=setTimeout(function(){ CLD.timer=null; cloudSync(CLD.state==='waiting'); },ms); }
/* persist() calls this after every save; many saves in a row become one upload */
function cloudTouched(){ if(!cloudOn()||CLD.hold||CLD.state==='signedout'||!cloudMeta()) return; cloudLater(CLD.wait); }

/* ---------- when a player is removed ---------- */
function cloudForget(id){ if(!cloudMeta(id)) return; try{ localStorage.removeItem(cloudKey(id)); var l=JSON.parse(localStorage.getItem('fretroad-cloud-out')||'[]'); l.push(id); localStorage.setItem('fretroad-cloud-out',JSON.stringify(l)); }catch(e){} cloudSweep(); }
function cloudSweep(){
  var l=[]; try{ l=JSON.parse(localStorage.getItem('fretroad-cloud-out')||'[]'); }catch(e){} if(!Array.isArray(l)||!l.length||!cloudOn()) return;
  cloudAuth().then(function(){ return Promise.all(l.map(function(id){ if(id===PROFILES.active) return null; var a=cloudAuthFor(id); return a.authStateReady().then(function(){ return CLD.mod.signOut(a); }); })); }).then(function(){ localStorage.removeItem('fretroad-cloud-out'); }).catch(function(){});
}

addEventListener('online',function(){ if(cloudMeta()&&CLD.state==='waiting') cloudSync(true); });
addEventListener('hashchange',function(){ setTimeout(function(){ if(CLD.state==='waiting'&&!cloudInUse()) cloudSync(true); },0); });
document.addEventListener('visibilitychange',function(){
  if(!cloudOn()||!cloudMeta()||CLD.hold||CLD.state==='signedout'||CLD.state==='choose') return;
  if(!document.hidden){ if(Date.now()-CLD.last>60000) cloudSync(true); return; }
  if(!CLD.running&&CLD.auth&&CLD.auth.currentUser&&cloudDirty()){ var run=cloudPush(true).then(cloudDone,cloudFailQuiet); CLD.running=run; run.then(function(){ CLD.running=null; }); }
});
function cloudFailQuiet(){ cloudLater(CLD.wait); }
cloudMeta();   /* note now which copy the save on this page came from */
/* start after the page has drawn */
if(cloudOn()) setTimeout(function(){ if(cloudMeta()) cloudSync(true); cloudSweep(); },window.__FRETROAD_CLOUD?0:800);
