// Eases the FAQ answers open and closed. Without this script, <details> still works, just abruptly.
(function () {
  'use strict';

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const timing = { duration: 320, easing: 'cubic-bezier(.25, .8, .3, 1)' };

  document.querySelectorAll('.faq details').forEach((item) => {
    const summary = item.querySelector('summary');
    const answer = item.querySelector('p');
    let running = [];

    summary.addEventListener('click', (event) => {
      if (reduced.matches || !item.animate) return;
      event.preventDefault();

      // Read before cancelling, so a click partway through carries on from there.
      const from = item.getBoundingClientRect().height;
      const fade = item.open ? getComputedStyle(answer).opacity : 0;
      const opening = !item.open || item.classList.contains('is-closing');
      running.forEach((animation) => animation.cancel());

      item.open = true;
      item.classList.toggle('is-closing', !opening);
      const full = item.getBoundingClientRect().height;
      const to = opening ? full : full - answer.getBoundingClientRect().height;

      item.style.overflowY = 'clip'; // not sideways: the hover panel is wider than the list
      const slide = item.animate({ height: [from + 'px', to + 'px'] }, timing);
      running = [slide, answer.animate({ opacity: [fade, opening ? 1 : 0] }, timing)];
      slide.onfinish = () => {
        item.open = opening;
        item.classList.remove('is-closing');
        item.style.overflowY = '';
      };
    });
  });
})();
