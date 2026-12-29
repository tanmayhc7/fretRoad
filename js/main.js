/* Header controls and the router */
/* chrome */
$('#snd').addEventListener('click',function(){soundOn=!soundOn; this.setAttribute('aria-pressed',soundOn); this.textContent=soundOn?'Sound on':'Sound off'; if(soundOn){initAudio();}});
$('#home').addEventListener('click',function(){ if(location.hash==='#map') route(); else location.hash='map'; });
$('#back').addEventListener('click',function(){location.hash='map'});
$('#nkBack').addEventListener('click',function(){location.hash='map'});
$('#dgBack').addEventListener('click',function(){location.hash='map'});
$('#back2').addEventListener('click',function(){location.hash='map'});
$('#warmBtn').addEventListener('click',function(){location.hash='warmup'});
$('#prefBtn').addEventListener('click',openPrefs);
$('#tourBtn').addEventListener('click',function(){tourStart()});
$('#goSandbox').addEventListener('click',function(){location.hash='sandbox'});
$('#replay').addEventListener('click',function(){startTalk(storyIntro(),null,S().startBtn)});
$('#storyBtn').addEventListener('click',function(){showStoryPicker(false)});
$('#storyClose').addEventListener('click',function(){$('#storyOverlay').hidden=true});
/* Escape closes these like their Close button does (the first story choice has none: it has to be made) */
document.addEventListener('keydown',function(e){
  if(e.key!=='Escape'||e.defaultPrevented) return;
  [['#prefOverlay','#prefClose'],['#fbOverlay','#fbClose'],['#storyOverlay','#storyClose']].some(function(x){ var o=$(x[0]),b=$(x[1]); if(!o||o.hidden||!b||b.hidden) return false; b.click(); return true; });
});
var resetArm=null;
$('#reset').addEventListener('click',function(){
  var b=this;
  if(!resetArm){b.textContent='Press again to erase progress'; resetArm=setTimeout(function(){resetArm=null; b.textContent='Reset progress'},3000); return;}
  clearTimeout(resetArm); resetArm=null; b.textContent='Reset progress'; save.done=[]; save.passed=[]; save.best={}; save.chSeen=[]; save.intro=true; ['pathRuns','evenBest','bestTime','elecDone','adapt','neck','echo','bend','solo','daily'].forEach(function(k){delete save[k]}); viewCh=-1; modsOpen={}; persist(); drawMap(); updateStat(); toast('Progress reset.');
});
document.addEventListener('pointerdown',function(){initAudio()},{once:true});
function route(){
  var h=location.hash.slice(1);
  if(!document.body.hasAttribute('data-story')&&window.applyStory) applyStory(); /* deep links (#songs, #stop-3) still get the story's world */
  if(h==='sandbox') return showSandbox();
  if(h==='songs') return showSongs();
  if(h==='warmup') return showWarm();
  var mj=/^jam-(.+)$/.exec(h); if(mj) return showJam(mj[1]);
  if(h==='coach') return showCoach();
  if(h==='detour'&&typeof adShowDetour==='function') return adShowDetour();
  if(h==='fusion'||h==='deepcuts') return dgOpen(h);
  if(h==='neck') return nkShow();
  if(h==='neckreview') return nkReview();
  if(h==='neckextra') return nkReview(true);
  if(h==='coachquiz'&&typeof cqShow==='function') return cqShow();
  var mc=/^coach-(.+)$/.exec(h); if(mc) return showCoach(mc[1]);
  var m=/^stop-(\d+)$/.exec(h);
  if(m&&unlocked(+m[1])&&LEVELS.some(function(l){return l.id===+m[1]})) return showLevel(+m[1]);
  var mq=/^quiz-(\d+)$/.exec(h);
  if(mq){var qid=+mq[1]; if(LEVELS.some(function(l){return l.id===qid})&&unlocked(qid)){ if(isDone(qid)) return showQuiz(qid); location.replace('#stop-'+qid); return; }}
  var mp=/^practice-([a-z]+)$/.exec(h);
  if(mp&&PRACTICE.some(function(M){return M.id===mp[1]})) return showPractice(mp[1]);
  showMap();
}
addEventListener('hashchange',route);
/* the skip link moves focus inside the open screen; followed as a link it would count as a route and throw the player back to the map */
document.querySelector('.skip').addEventListener('click',function(e){
  e.preventDefault(); var t=views.map.hidden?Object.keys(views).map(function(k){ return views[k]; }).filter(function(v){ return !v.hidden; })[0]:$('#stoplist'); if(!t) return;
  t.setAttribute('tabindex','-1'); t.focus(); if(t.scrollIntoView) t.scrollIntoView({block:'start'});
});
route();
aiShareStart();
