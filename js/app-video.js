/* The hero phone's video: plays and loops by itself while it is on screen, with what the app is
 * saying below it. If the visitor prefers reduced motion, or the browser refuses autoplay (Low Power
 * Mode), it waits behind a play button instead; tapping the screen then plays and pauses it.
 * The video and js/app-captions.js are made by tools/app-video. */
(function () {
  'use strict';

  var video = document.getElementById('appVideo');
  if (!video) return;
  var button = document.getElementById('appPlay');
  var caption = document.getElementById('appSay');
  var STILL = 10;                            // where the poster is in the video, seconds

  var started = false, visible = false;
  var wanted = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function showCaption(time) {
    var words = '';
    appCaptions.forEach(function (cue) { if (time >= cue[0]) words = cue[1]; });
    words = words && '“' + words + '”';
    if (caption.textContent !== words) caption.textContent = words;
  }

  video.addEventListener('playing', function () { started = true; });
  video.addEventListener('timeupdate', function () { if (started) showCaption(video.currentTime); });

  function showButton() {
    button.hidden = false;
    button.classList.toggle('is-playing', wanted);
    button.setAttribute('aria-label', wanted ? 'Pause video' : 'Play video');
  }

  function update() {
    if (!wanted || !visible) {
      video.pause();
      return;
    }
    video.play().catch(function (error) {
      if (error.name !== 'NotAllowedError') return;   // only cut short by scrolling away
      wanted = false;
      showButton();
    });
  }

  button.addEventListener('click', function () {
    wanted = !wanted;
    showButton();
    update();
  });

  showCaption(STILL);
  if (!wanted) showButton();
  new IntersectionObserver(function (entries) {
    visible = entries[entries.length - 1].isIntersecting;
    update();
  }).observe(video);
})();
