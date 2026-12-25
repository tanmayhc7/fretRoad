// fretRoad. Copyright (C) 2026 Tanmay Chandavarkar. GNU AGPL-3.0.

/// Small iOS-only adjustments, injected before the page's own scripts run.
/// The web files stay untouched, so GitHub Pages behaves exactly as before.
enum PageScript {
    static let source = """
    (function () {
      // 1. Audio: "playback" keeps the game audible with the silent switch on.
      //    While the mic is open the session must allow recording as well.
      var session = navigator.audioSession, media = navigator.mediaDevices;
      if (session) {
        session.type = 'playback';
        if (media && media.getUserMedia) {
          var original = media.getUserMedia.bind(media), live = 0, pending = 0;
          // An older stream may be let go while a new one is still opening: only the last one out turns recording off.
          var release = function () { if (live === 0 && pending === 0) session.type = 'playback'; };
          media.getUserMedia = function (constraints) {
            pending++;
            session.type = 'play-and-record';
            return original(constraints).then(function (stream) {
              pending--;
              stream.getTracks().forEach(function (track) {
                var stop = track.stop.bind(track), stopped = false;
                live++;
                track.stop = function () {
                  stop();
                  if (!stopped) { stopped = true; live--; release(); }
                };
              });
              return stream;
            }, function (error) { pending--; release(); throw error; });
          };
        }
      }
      // 2. iPhone and iPad cannot cast from a web view, so hide the TV setting.
      document.addEventListener('DOMContentLoaded', function () {
        var style = document.createElement('style');
        style.textContent = '.prefrow:has(#castId){display:none}';
        document.head.appendChild(style);
      });
    })();
    """
}
