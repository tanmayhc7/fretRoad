// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.
// Small Android-only adjustments. The app adds this script to the page before the game's own scripts run,
// so the web files stay untouched and GitHub Pages behaves exactly as before.
(function () {
  // 1. A web view cannot save a file from an <a download> link, so hand the file to the app, which asks where to put it.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[download]');
    if (!a || a.href.slice(0, 5) !== 'blob:') return;
    e.preventDefault();
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (blob) {
      var reader = new FileReader();
      reader.onload = function () {
        FretRoadAndroid.save(a.download, blob.type, String(reader.result).split(',')[1] || '');
      };
      reader.readAsDataURL(blob);
    });
  }, true);

  // 2. The web view lists speech recognition but cannot run it, so take it away and the coach hides its voice button.
  try { delete window.webkitSpeechRecognition; } catch (e) {}
  if (window.webkitSpeechRecognition) window.webkitSpeechRecognition = undefined;

  // 3. A web view cannot cast, so hide the TV setting.
  document.addEventListener('DOMContentLoaded', function () {
    var style = document.createElement('style');
    style.textContent = '.prefrow:has(#castId){display:none}';
    document.head.appendChild(style);
  });

  // 4. A browser tab may keep playing behind other apps, but an app that was left should be quiet.
  //    Sound picks up where it was when the player comes back. A song recording stays paused.
  //    Anything that wakes the sound while the app is hidden (the next phrase, the end of a timer) is put back to sleep.
  var wasPlaying = false, watched = null;
  document.addEventListener('visibilitychange', function () {
    if (typeof ac === 'undefined' || !ac) return;
    if (watched !== ac) {
      watched = ac;
      ac.addEventListener('statechange', function () {
        if (document.hidden && this.state === 'running') { wasPlaying = true; this.suspend(); }
      });
    }
    if (document.hidden) {
      wasPlaying = ac.state === 'running';
      if (wasPlaying) ac.suspend();
      if (typeof REC !== 'undefined' && REC.audio && !REC.audio.paused) recPause();
    } else if (wasPlaying) { wasPlaying = false; ac.resume(); }
  });

  // 5. The Back button: close whatever is open on top of the page, or say whether this is the map.
  window.fretroadBack = function () {
    var ask = document.getElementById('aiAskOverlay');
    if (ask && !ask.hidden) { ask.querySelector('.row').lastChild.click(); return 'closed'; } // the last button changes nothing
    var ids = ['tSkip', 'fbClose', 'aiClose', 'prefClose', 'storyClose', 'mClose'];
    for (var i = 0; i < ids.length; i++) {
      var b = document.getElementById(ids[i]);
      if (b && b.getClientRects().length) { b.click(); return 'closed'; }
    }
    return /^#?(map)?$/.test(location.hash) ? 'home' : 'page';
  };
})();
