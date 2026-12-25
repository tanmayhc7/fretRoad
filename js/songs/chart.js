/* Chord chart parsing. Understands chords over lyrics, ChordPro ([C]lyrics), bar lines (| C | G |) and [Verse]/Chorus: headings. */
var SECTION_WORDS='(?:intro|verse|chorus|pre-?chorus|bridge|outro|solo|interlude|instrumental|refrain|tag|coda|hook|riff)';
/* a heading is bracketed, ends in a colon, or is the word on its own with a number or a short label: "Bridge over troubled water" is a lyric */
var SECTION_BR='(?:'+SECTION_WORDS+'|break(?:down)?|ending|(?:guitar|piano|drum|sax|harmonica|instrumental)\\s+(?:solo|break|riff))';   /* in brackets there is no doubt */
var SECTION_RE=new RegExp('^\\s*(?:[\\[(]\\s*'+SECTION_BR+'\\b[^\\]):]*[\\])]\\s*:?|'+SECTION_WORDS+'\\b[^\\]):]*:|'+SECTION_WORDS+'(?:[\\s\\-\u2013/&]+(?:\\d+x?|x\\d+|[a-d]|[ivx]+|one|two|three|four|part|repeat|again|final|last|guitar|acoustic|break|'+SECTION_WORDS+'|\\([^)]*\\))(?=[\\s\\-\u2013/&]|$))*|'+SECTION_WORDS+'(?:\\s*\\d+|\\s+x\\d+|\\s+[\\-\u2013])\\s.{1,30})\\s*$','i');
/* "Intro: G D" or "[Intro] G D": the heading and its chords on one line */
var SECTION_LEAD=new RegExp('^(\\s*(?:[\\[(]\\s*('+SECTION_BR+'\\b[^\\]):]*)[\\])]\\s*:?|('+SECTION_WORDS+'\\b[^\\]):|]*):))(\\s*\\S.*)$','i');
/* header lines only, not lyrics that start with these words */
var INFO_RE=/^\s*(?:difficulty|artist|album|author|written by|tabbed by|transcribed by|strum(?:ming)?(?: pattern)?)\s*[:=]/i, HEADER_RE=/^\s*(capo|tuning|key|tempo|bpm)\b(\s*[:=]|\s+(on\s+)?(fret\s+)?\d+(st|nd|rd|th)?\b(\s*fret\b)?[^a-z]*$|\s+(of\s+)?[A-G][#b♯♭]?m?\s*$)/i, TUNING_RE=/^\s*(?:[\w-]+\s+){0,2}tuning\b\s*[:=(\-]?\s*(?:[A-G][#b♯♭]?[\s\-]*){4,8}\)?\s*$/i;
var REST_TOKEN=/^(?:%|n\.?c\.?)$/i;   /* "same as the last bar" and "no chord" */
/* charts are read a little better than they used to be. CHART_OLD reads one the old way, so marks made then can be moved to their chords (recMigrate) */
var CHART_OLD=false, CHORD_TOKEN_OLD=/^\(?[A-G][#b♯♭]?(?:maj7|maj9|maj13|maj|min7|min|m7b5|m\(maj7\)|mmaj7|m9|m11|m13|m7|m6|m|M7|dim7|dim|aug|sus2|sus4|sus|add9|add2|7sus4|13|11|6|7|9|5|\+|°|ø|-)?(?:[#b♯♭+-]?(?:5|9|11|13))*(?:\/[A-G][#b♯♭]?)?\)?$/;
var CHORD_TOKEN=/^\(?[A-G][#b♯♭]?(?:maj7|maj9|maj11|maj13|maj6|maj|min7|min9|min6|min|m7b5|m\(maj7\)|mmaj7|m9|m11|m13|m7|m6\/9|m69|m6|m|M7|M9|dim7|dim|aug7|aug|sus2|sus4|sus|add9|add11|add2|add4|(?:7|9|11|13)sus[24]?|6\/9|69|13|11|6|7|9|5|2|4|\+|°7?|ø7?|-7?)?(?:\(?(?:add|sus|no)?[#b♯♭+-]?(?:2|3|4|5|9|11|13)\)?)*\+?(?:\/[A-G][#b♯♭]?)?\)?$/;
/* one string of a riff in tab: "A|--------|", "e|-0-2-3--|". The letter names the string, it is not a chord */
var TAB_RE=/^\s*[A-Ga-g][#b]?\s*[|:].*-{2,}/;
function isTabLine(ln){ return !CHART_OLD&&TAB_RE.test(ln); }
function isChordToken(t){ t=t.replace(/[,;]+$/,''); return CHART_OLD?CHORD_TOKEN_OLD.test(t):CHORD_TOKEN.test(t.replace(/\*+$/,'')); }
/* "G-D-Em-C" and "[G D Em C]": the same line with spaces, every chord still in its place */
function chordGaps(ln){
  if(CHART_OLD) return ln; var br=/^(\s*)\[([^\[\]]*\s[^\[\]]*)\](\s*)$/.exec(ln); if(br&&isChordLine(br[2])) ln=br[1]+' '+br[2]+' '+br[3];
  return ln.replace(/\S+/g,function(w){ if(!/[^-]-[A-G]/.test(w)) return w; var p=w.split('-'); return p.length>1&&p.every(isChordToken)?p.join(' '):w; });
}
function isChordLine(line){
  if(isTabLine(line)) return false; if(!CHART_OLD) line=chordGaps(line);
  var toks=line.replace(/\|/g,' ').replace(/[|:\-–—·•\/\\]+(?=\s|$)/g,' ').replace(/\bx\d+\b|\b\d+x\b|\(?\bx\d\)?/gi,' ').trim().split(/\s+/).filter(function(t){return t&&!REST_TOKEN.test(t.replace(/[(),;]/g,''))});
  if(!toks.length) return false;
  var chordy=toks.filter(isChordToken).length;
  return chordy>0&&chordy/toks.length>=.75;
}
function leadsChords(ln){ var m=SECTION_LEAD.exec(ln); return !!m&&isChordLine(m[4]); }
function cleanChordTok(t){return t.replace(/[(),;*]/g,'');}
function parseChart(text,fallbackTitle){
  var lines=String(text||'').replace(/\r/g,'').replace(/\t/g,'    ').split('\n');
  var title=fallbackTitle||'', sections=[], cur={name:'',lines:[]}, seq=[], added=[], bar=[], lastBar=[];
  function push(){ if(cur.lines.length||cur.name) sections.push(cur); }
  function addChord(sym,line,at){var c=parseChord(sym); if(!c) return; line.chords.push({sym:sym,at:at}); seq.push(sym);}
  for(var i=0;i<lines.length;i++){
    var raw=lines[i]; var ln=raw.replace(/\s+$/,'');
    var meta=/^\{\s*(title|t|subtitle|st|artist|key|capo|tempo)\s*:\s*(.*?)\s*\}$/i.exec(ln.trim());
    if(meta){ if(/^(title|t)$/i.test(meta[1])&&!title) title=meta[2]; continue; }
    var cdir=/^\{\s*(start_of_|so)?(chorus|verse|bridge|soc|sov|sob)[^}]*\}$/i.exec(ln.trim());
    if(cdir){ push(); cur={name:(cdir[2]||'').replace(/^so([cvb])$/i,function(m,x){return {c:'Chorus',v:'Verse',b:'Bridge'}[x.toLowerCase()]})||'',lines:[]}; continue; }
    if(/^\{\s*end_of/i.test(ln.trim())||/^\{\s*eo[cvb]\s*\}$/i.test(ln.trim())){ push(); cur={name:'',lines:[]}; continue; }
    if(!ln.trim()){ if(cur.lines.length&&cur.lines[cur.lines.length-1].blank!==true) cur.lines.push({text:'',chords:[],blank:true}); continue; }
    if(!CHART_OLD){
      var note=/^\{\s*(?:c|ci|cb|comment|comment_italic|comment_box|highlight)\s*:\s*(.*?)\s*\}$/i.exec(ln.trim());
      if(note){ if(note[1]){ push(); cur={name:note[1],lines:[]}; } continue; }
      if(/^\{[^{}]*\}$/.test(ln.trim())) continue;   /* {sot}, {define: ...}: instructions to a printer, not lyrics */
      ln=chordGaps(ln);
    }
    if(HEADER_RE.test(ln)||TUNING_RE.test(ln)||INFO_RE.test(ln)) continue;
    var lead=SECTION_LEAD.exec(ln),fromLead=false;
    if(lead&&isChordLine(lead[4])){ fromLead=true; push(); cur={name:(lead[2]||lead[3]).trim(),lines:[]}; ln=new Array(lead[1].length+1).join(' ')+lead[4]; }
    if(SECTION_RE.test(ln)&&!isChordLine(ln)){ push(); cur={name:ln.replace(/[\[\]\(\):]/g,'').trim(),lines:[]}; continue; }
    if(/\[[A-G][^\]]*\]/.test(ln)){ /* ChordPro inline */
      var out={text:'',chords:[]}, re=/\[([^\]]+)\]/g, last=0, m;
      while((m=re.exec(ln))){ out.text+=ln.slice(last,m.index); if(isChordToken(m[1])&&parseChord(m[1])) addChord(m[1],out,out.text.length); else out.text+=m[0]; last=m.index+m[0].length; }
      out.text+=ln.slice(last); cur.lines.push(out); continue;
    }
    if(isChordLine(ln)){
      var next=lines[i+1]; var lyr=(next!==undefined&&next.trim()&&!isChordLine(next)&&!SECTION_RE.test(next)&&!HEADER_RE.test(next)&&!leadsChords(next)&&!isTabLine(next)&&!/^\s*\{/.test(next))?next.replace(/\s+$/,''):null;
      var row={text:lyr||'',chords:[]}, re2=/\||[^\s|]+/g, mm; bar=[];
      while((mm=re2.exec(ln))){ var t=cleanChordTok(mm[0]);
        if(mm[0]==='|'){ if(bar.length) lastBar=bar; bar=[]; }
        else if(t==='%'){ var rep=bar.length?bar.slice(-1):lastBar; rep.forEach(function(x){ added.push(seq.length); addChord(x,row,mm.index); }); bar=bar.concat(rep); }
        else if(isChordToken(mm[0])&&parseChord(t)){ if(fromLead) added.push(seq.length); addChord(t,row,mm.index); bar.push(t); } }
      if(bar.length) lastBar=bar;
      if(lyr!==null) i++;
      if(row.chords.length) cur.lines.push(row); continue;
    }
    if(!title&&!sections.length&&!cur.lines.length&&ln.trim().length<70&&!/^[-=_*#]+$/.test(ln.trim())){ title=ln.trim().replace(/^[#*\s]+|[#*\s]+$/g,''); continue; }
    cur.lines.push({text:ln.trim(),chords:[]});
  }
  push();
  var capo=/capo\s*[:=]?\s*(?:on\s*)?(?:fret\s*)?(\d+)/i.exec(text); 
  return {title:title||'Untitled',sections:sections,seq:seq,added:added,capo:capo?+capo[1]:0,keyGuess:headerKey(text)||guessKey(seq)};
}
/* "Key: G", "{key: Am}": the chart says it itself */
function headerKey(text){
  var m=/^\s*\{?\s*key\s*(?:[:=]|of\b)\s*([A-G])([#b♯♭]?)\s*(m(?![a-z])|min(?:or)?\b)?(?![a-z0-9]*[a-z])/im.exec(String(text||'').replace(/^(\s*\{?\s*key\s*[:=]\s*[A-G][#b♯♭]?)\s+maj(or)?\b/gim,'$1')); if(!m) return null;
  return m[1].toUpperCase()+(m[2]?(/[#♯]/.test(m[2])?'#':'b'):'')+(m[3]?'m':'');
}
/* no key written down: the major or minor scale that holds the most of the chords' notes. Relatives and near ties go to the key whose own
   chord the song starts on, then ends on, then uses at all */
function guessKey(seq){
  var cs=seq.map(function(s){ return parseChord(s); }).filter(Boolean),best=null; if(!cs.length) return null;
  function home(c,r,minor){ return c.root===r&&(c.q==='5'||/^(m(?!aj)|dim)/.test(c.q)===minor); }
  [false,true].forEach(function(minor){ for(var r=0;r<12;r++){
    var iv=minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11],n=0,miss=0; cs.forEach(function(c){ c.tones.slice(0,3).forEach(function(p){ n++; if(iv.indexOf((p-r+12)%12)<0) miss++; }); });
    var v=-miss/n+(home(cs[0],r,minor)?.04:0)+(home(cs[cs.length-1],r,minor)?.02:0)+(cs.some(function(c){ return home(c,r,minor); })?.02:0); if(!best||v>best.v+1e-9) best={v:v,r:r,minor:minor};
  } });
  var flat=seq.some(function(s){ return /^[A-G][b♭]/.test(s); })||(!seq.some(function(s){ return /^[A-G][#♯]/.test(s); })&&[1,3,8,10].indexOf(best.r)>-1);
  return (flat?FLAT_NAMES:SHARP_NAMES)[best.r]+(best.minor?'m':'');
}
/* Distinct chords in order of first appearance */
function uniqueChords(seq){var seen={},out=[]; seq.forEach(function(s){if(!seen[s]){seen[s]=1;out.push(s)}}); return out;}
/* Plain text back out (used to edit imported text) */
function chartToText(ch){
  var o=[]; ch.sections.forEach(function(s){ if(s.name) o.push('['+s.name+']'); s.lines.forEach(function(l){
    if(l.blank){o.push('');return;}
    if(l.chords.length){var cl='',pad=function(n){return new Array(Math.max(0,n)+1).join(' ')}; l.chords.forEach(function(c){cl+=pad(c.at-cl.length)+(cl.length&&c.at<=cl.length?' ':'')+c.sym}); o.push(cl);}
    if(l.text||!l.chords.length) o.push(l.text);
  });}); return o.join('\n');
}
