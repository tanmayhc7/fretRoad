/* Chapters: which stops belong together, which are unlocked, and the chapter tabs on the map */
var CHAPTERS=[
  {id:0,levels:[20,21,22,23,24,25],optional:true},   /* First Steps: the very basics. Optional, so it never locks chapter 1. */
  {id:1,levels:[1,2,3,4,5]},
  {id:2,levels:[6,7,8,9,10]},
  {id:3,levels:[11,12,13,14,15]},
  {id:4,levels:[16,17,18,19]}
];
var viewCh=-1;
var T_CH1=[.11,.36,.6,.78,.9];
function stopT(ch,i){ if(ch.id===1) return T_CH1[i]; var n=ch.levels.length; return .13+.77*i/(n-1); }
/* the stop that follows this one in play order: next in its chapter, else the first stop of the next required chapter */
function nextStopId(id){var ci=chapterIxOf(id),ls=CHAPTERS[ci].levels,i=ls.indexOf(id); if(i>-1&&i<ls.length-1) return ls[i+1]; return (ci>0&&CHAPTERS[ci+1])?CHAPTERS[ci+1].levels[0]:null;}  /* First Steps (chapter 0) ends at the sandbox, and so does the last chapter */
function chapterIxOf(id){for(var i=0;i<CHAPTERS.length;i++){ if(CHAPTERS[i].levels.indexOf(id)>-1) return i; } return 0;}
function chapterDone(ix){return CHAPTERS[ix].levels.every(isPassed)}
/* an optional chapter is always open and never gates the next one; every other chapter opens when the previous required one is cleared */
function chapterOpen(ix){
  if(CHAPTERS[ix].optional) return true;
  for(var j=ix-1;j>=0;j--){ if(!CHAPTERS[j].optional) return chapterDone(j); }
  return true;
}
function coreStarted(){return CHAPTERS.some(function(c){return !c.optional&&c.levels.some(isPassed)})}
/* a new player starts in First Steps; anyone who has already cleared a stop in chapter 1 or later skips it */
function currentChapterIx(){
  for(var i=0;i<CHAPTERS.length;i++){
    if(chapterDone(i)||(CHAPTERS[i].optional&&coreStarted())) continue;
    return i;
  }
  return CHAPTERS.length-1;
}
function chapterTag(c){return c.id===0?'First steps':'Chapter '+c.id}
var unlocked=function(id){var ix=chapterIxOf(id),ch=CHAPTERS[ix],i=ch.levels.indexOf(id); return chapterOpen(ix)&&(i===0||isPassed(ch.levels[i-1]));};
var dest=function(id){return (isDone(id)&&!isPassed(id))?'quiz-'+id:'stop-'+id};
var currentId=function(){
  var ix=(typeof viewCh==='number'&&viewCh>=0&&viewCh<CHAPTERS.length)?viewCh:currentChapterIx(), order=[ix];
  for(var k=0;k<CHAPTERS.length;k++) if(k!==ix&&!CHAPTERS[k].optional) order.push(k);
  for(var a=0;a<order.length;a++){ var ls=CHAPTERS[order[a]].levels; for(var i=0;i<ls.length;i++){ if(!isPassed(ls[i])&&unlocked(ls[i])) return ls[i]; } }
  return null;
};
function drawChapterHead(){
  var ch=CHAPTERS[viewCh], t=chapterText(ch.id);
  $('#chH').textContent=t.h; $('#chSub').textContent=t.sub; $('#chEye').textContent=chapterTag(ch)+' \u00b7 '+S().name; var hh=document.querySelector('.hero'); if(hh) hh.dataset.n=ch.id||'';
  var tabs=$('#chTabs'); tabs.innerHTML='';
  CHAPTERS.forEach(function(c,i){
    var open=chapterOpen(i),b=document.createElement('button'); b.className='chtab'+(i===viewCh?' on':'')+(chapterDone(i)?' done':''); b.disabled=!open;
    b.innerHTML=(chapterDone(i)?'✓ ':'')+(c.id===0?'Basics':'<span class="w">Chapter </span>'+c.id); b.setAttribute('aria-label',chapterTag(c)+(open?'':', locked')+(chapterDone(i)?', cleared':'')); b.title=chapterText(c.id).h;
    b.addEventListener('click',function(){viewCh=i; drawMap(); showChapterIntroOnce();});
    tabs.appendChild(b);
  });
}
function showChapterIntroOnce(){
  var c=CHAPTERS[viewCh];
  if(c.id>1&&chapterOpen(viewCh)&&(save.chSeen||[]).indexOf(c.id)<0&&S().chIntro[c.id]){
    save.chSeen=(save.chSeen||[]).concat([c.id]); persist(); startTalk(S().chIntro[c.id]);
  }
}

/* scroll cue: shown only on the map, near the top of the page; jumps to the road */
(function(){
  var b=document.getElementById('scrollCue'), v=document.getElementById('v-map'); if(!b||!v) return;
  function sync(){ b.hidden=v.hidden; b.classList.toggle('gone',window.scrollY>60); }
  b.addEventListener('click',function(){ var m=document.querySelector('.map-frame'); if(m) m.scrollIntoView({behavior:'smooth',block:'start'}); });
  window.addEventListener('scroll',sync,{passive:true});
  new MutationObserver(sync).observe(v,{attributes:true,attributeFilter:['hidden']}); sync();
})();

/* phone toolbar cue: a wavy arrow shown while the toolbar still has buttons off its right edge; a tap brings them in */
(function(){
  var b=document.getElementById('toolCue'), t=document.querySelector('.tools'), tapped=-1e4, later=0; if(!b||!t) return;
  function sync(){ var more=t.scrollWidth-t.clientWidth-t.scrollLeft>24; t.classList.toggle('more',more);
    if(!more&&document.activeElement===b){ var l=[].filter.call(t.querySelectorAll('.btn'),function(e){ return !e.hidden; }).pop(); if(l) l.focus({preventScroll:true}); }   /* a keyboard player keeps their place when the arrow goes */
    /* after a tap it fades first and still catches taps for a moment, so a quick extra one does not press Sound, which has just slid in under it */
    var left=600-(performance.now()-tapped), hold=!more&&!b.hidden&&left>0; clearTimeout(later); if(hold) later=setTimeout(sync,left+1);
    b.classList.toggle('gone',hold); b.hidden=!more&&!hold; }
  b.addEventListener('click',function(){ tapped=performance.now(); t.scrollTo({left:Math.min(t.scrollWidth-t.clientWidth,t.scrollLeft+t.clientWidth*.7),behavior:RM?'auto':'smooth'});   /* stop at the end: iPhones scroll past it and leave a gap */ });
  t.addEventListener('scroll',sync,{passive:true}); window.addEventListener('resize',sync);
  if(window.ResizeObserver){ var ro=new ResizeObserver(sync); ro.observe(t); [].forEach.call(t.children,function(c){ ro.observe(c); }); }  /* the TV button appears later, Sound on and off differ in width */
  sync();
})();
