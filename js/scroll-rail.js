/* The timeline on the left of the home page. Its line fills with the scroll: it leaves
   the top at the top of the page, reaches each dot as that section comes into view and
   ends at the bottom of the page. The dots are links and work without this script. */
(function () {
  'use strict';

  var rail = document.querySelector('.rail');
  if (!rail) return;

  var LINE = 0.4;         // a section is in view once its top is this far down the window, as in js/liquid-glass.js
  var LABEL_TIME = 1200;  // ms the current name stays after scrolling, where names are hidden

  var root = document.documentElement;
  var list = rail.querySelector('ol');
  var stops = Array.prototype.map.call(rail.querySelectorAll('a'), function (a) {
    return { link: a, section: document.querySelector(a.getAttribute('href')) };
  });
  var fill = document.createElement('li');
  fill.className = 'rail-fill';
  fill.setAttribute('aria-hidden', 'true');
  list.appendChild(fill);

  function update() {
    var end = Math.max(1, root.scrollHeight - window.innerHeight);
    var now = Math.max(0, Math.min(end, window.scrollY)); // without iOS's bounce past the ends
    var height = list.offsetHeight;
    var current = -1;
    var from = { scroll: 0, at: 0 }, filled = 0;

    // Each stretch of line covers the scrolling between two sections, however long that is.
    stops.map(function (s, i) {
      var top = s.section.getBoundingClientRect().top + window.scrollY - window.innerHeight * LINE;
      var scroll = Math.max(1, Math.min(end, top)); // the last section may never reach the line
      if (now >= scroll - 1) current = i;
      return { scroll: scroll, at: s.link.offsetTop + s.link.offsetHeight / 2 };
    }).concat({ scroll: end, at: height }).forEach(function (to) {
      if (now >= to.scroll - 1) filled = to.at;
      else if (now > from.scroll) filled = from.at + (to.at - from.at) * (now - from.scroll) / (to.scroll - from.scroll);
      from = to;
    });

    fill.style.transform = 'scaleY(' + filled / height + ')';
    stops.forEach(function (s, i) {
      s.link.classList.toggle('is-passed', i < current);
      if (i === current) s.link.setAttribute('aria-current', 'location');
      else s.link.removeAttribute('aria-current');
    });
  }

  // Where the names are chips lying over the page, Escape puts them away until the pointer or focus moves on.
  var chips = window.matchMedia('(max-width: 88.74875em)'); // as in css/site.css
  function putAway(away) {
    stops.forEach(function (s) {
      var name = s.link.querySelector('span');
      name.style.opacity = away ? '0' : '';
      name.style.pointerEvents = away ? 'none' : '';
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && chips.matches && rail.matches(':hover, :focus-within')) putAway(true);
  });
  ['pointerleave', 'focusin', 'focusout'].forEach(function (type) {
    rail.addEventListener(type, function () { putAway(false); });
  });
  chips.addEventListener('change', function () { putAway(false); });

  var timer = 0;
  window.addEventListener('scroll', function () {
    update();
    rail.classList.add('is-scrolling');
    clearTimeout(timer);
    timer = setTimeout(function () { rail.classList.remove('is-scrolling'); }, LABEL_TIME);
  }, { passive: true });
  window.addEventListener('resize', update);
  // Opening an answer in the FAQ moves the sections below it.
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(document.body);
  update();
})();
