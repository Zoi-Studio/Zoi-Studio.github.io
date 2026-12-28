/* The hero phone's video: plays and loops by itself while it is on screen, with what the app is
 * saying below it. Tapping the screen pauses and plays it, together with the moving background and the
 * phone's tilt: js/canvas.js, loaded first, hears about each change through 'motionchange'. If the
 * visitor prefers reduced motion, or the browser refuses autoplay (Low Power Mode), all of it waits
 * behind the play button instead.
 * The video and js/app-captions.js are made by tools/app-video. */
(function () {
  'use strict';

  var video = document.getElementById('appVideo');
  if (!video) return;
  var button = document.getElementById('appPlay');
  var caption = document.getElementById('appSay');
  var STILL = 10;                            // where the poster is in the video, seconds

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var started = false, visible = false;
  var wanted = !reduced.matches;             // scrolling away stops the video but does not change this
  var pausedByPreference = reduced.matches;  // paused by reduced motion, not by the visitor or the browser

  function showCaption(time) {
    var words = '';
    appCaptions.forEach(function (cue) { if (time >= cue[0]) words = cue[1]; });
    words = words && '“' + words + '”';
    if (caption.textContent !== words) caption.textContent = words;
  }

  video.addEventListener('playing', function () { started = true; });
  video.addEventListener('timeupdate', function () { if (started) showCaption(video.currentTime); });

  function showState() {
    button.hidden = false;
    button.classList.toggle('is-playing', wanted);
    button.setAttribute('aria-label', wanted ? 'Pause animations' : 'Play animations');
    document.dispatchEvent(new CustomEvent('motionchange', { detail: { playing: wanted } }));
  }

  function setWanted(on) {
    pausedByPreference = false;
    if (on === wanted) return;
    wanted = on;
    showState();
    update();
  }

  function update() {
    if (!wanted || !visible) {
      video.pause();
      return;
    }
    video.play().catch(function (error) {
      /* Refused, so pause the rest too. Other errors are the video being cut short by scrolling away,
       * or failing to load; the background still moves then, and the button still pauses it. */
      if (error.name === 'NotAllowedError') setWanted(false);
    });
  }

  /* Pressing play is the visitor's own choice, so it counts even with reduced motion on */
  button.addEventListener('click', function () { setWanted(!wanted); });

  /* Turning reduced motion on always pauses. Turning it off only undoes a pause it caused itself:
   * whoever pressed pause stays paused. */
  reduced.addEventListener('change', function () {
    if (reduced.matches && wanted) {
      setWanted(false);
      pausedByPreference = true;
    } else if (!reduced.matches && pausedByPreference) {
      setWanted(true);
    }
  });

  /* Started from outside the page's button, such as the browser's own video controls */
  video.addEventListener('play', function () { if (!video.paused) setWanted(true); });

  showCaption(STILL);
  showState();
  new IntersectionObserver(function (entries) {
    visible = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(video);
})();
