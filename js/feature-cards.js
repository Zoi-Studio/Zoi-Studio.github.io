/* The feature cards. Pointing at a stack (or tapping it) lines its two cards up, and
 * the front one clears so the back one shows through: the glasses are found, to a little confetti,
 * or the letter is read. The VoiceOver stack only lines up for now. The movement itself is in css/site.css, under .is-aligned. */
(function () {
  'use strict';

  var LINED_UP = 320;                        // how long the cards take to meet, ms
  var PIECES = 26;
  var COLORS = ['#2D5B3D', '#7A9E76', '#A8C4A0', '#FDF9F3', '#E3B94F'];
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  function celebrate(stack) {
    if (reduced.matches || !stack.animate) return;
    for (var i = 0; i < PIECES; i++) {
      var piece = document.createElement('i');
      piece.className = 'confetti';
      piece.style.background = COLORS[i % COLORS.length];
      if (i % 3 === 0) piece.style.borderRadius = '50%';
      stack.appendChild(piece);

      var x = (Math.random() - 0.5) * 230;
      var up = -50 - Math.random() * 75;
      var turn = (Math.random() - 0.5) * 900;
      piece.animate([
        { transform: 'translate(0, 0) scale(0.4)', opacity: 1, easing: 'cubic-bezier(.15, .7, .4, 1)' },
        { transform: 'translate(' + x * 0.8 + 'px, ' + up + 'px) rotate(' + turn / 2 + 'deg)', opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5, 0, .8, .6)' },
        { transform: 'translate(' + x + 'px, ' + (up + 150) + 'px) rotate(' + turn + 'deg)', opacity: 0 }
      ], { duration: 1000 + Math.random() * 400, fill: 'both' }).onfinish = piece.remove.bind(piece);
    }
  }

  document.querySelectorAll('.stack--live').forEach(function (stack) {
    var timer;

    function align(on) {
      if (on === stack.classList.contains('is-aligned')) return;
      stack.classList.toggle('is-aligned', on);
      clearTimeout(timer);
      if (on && stack.hasAttribute('data-confetti')) timer = setTimeout(celebrate, LINED_UP, stack);
    }

    stack.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') align(true); });
    stack.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') align(false); });
    // A finger has no hover: a tap lines the cards up, and a tap anywhere else lets them go
    document.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'touch') align(stack.contains(e.target) && !stack.classList.contains('is-aligned'));
    });
  });
})();
