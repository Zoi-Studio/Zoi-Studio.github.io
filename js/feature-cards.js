/* The feature cards. Pointing at a stack (or tapping it, or reaching its link with the keyboard) lines its two cards up, and
 * the front one clears so the back one shows through: the glasses are found, to a little confetti,
 * or the letter is read. The VoiceOver stack shows VoiceOver reading the page: its focus box starts there, jumps back
 * along the cards, setting each one off as it lands, and returns, while the stack says each one's title. The movement itself is in css/site.css, under .is-aligned. Escape puts the cards back.
 * With reduced motion, VoiceOver's focus box stays on its own card. */
(function () {
  'use strict';

  var LINED_UP = 320;                        // how long the cards take to meet, ms
  var READING = 800;                         // how long VoiceOver stays on each card, ms
  var PIECES = 26;
  var COLORS = ['#2D5B3D', '#7A9E76', '#A8C4A0', '#FDF9F3', '#E3B94F'];
  var aligners = new Map();                  // each stack's align function, so VoiceOver can set the others off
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

  // Returns a function that starts the read-through (true) or puts everything back (false)
  function voiceOver(stack) {
    var own = stack.closest('article');
    var features = own.parentNode;
    // This card, the others from right to left, then this one again
    var others = Array.from(features.querySelectorAll('article')).filter(function (card) { return card !== own; }).reverse();
    var cards = [own].concat(others, own);
    var words = stack.querySelector('.tile span');
    var resting = words.textContent;
    var box = document.createElement('div');
    var visiting;                            // the other stack in focus, if any
    var timer;
    box.className = 'vo-focus';
    box.setAttribute('aria-hidden', 'true');
    features.appendChild(box);

    function visit(next) {
      if (visiting) aligners.get(visiting)(false);
      visiting = next;
      if (visiting) aligners.get(visiting)(true);
    }

    function read(i) {
      if (reduced.matches) i = 0;            // no tour, also if the setting changes during one
      var card = cards[i];
      var there = card.querySelector('.stack');
      var tile = there.querySelector('.tile');
      // Where the tiles lie once lined up: offsets ignore their tilt, so the box is the same size on every card
      box.style.left = there.offsetLeft + tile.offsetLeft + 'px';
      box.style.top = there.offsetTop + tile.offsetTop + 'px';
      box.style.width = tile.offsetWidth + 'px';
      box.style.height = tile.offsetHeight + 'px';
      visit(there === stack ? null : there);
      words.textContent = card.querySelector('h3').textContent;
      if (i === 0) {
        box.getBoundingClientRect();         // settle on the first card before the glide is switched on
        box.classList.add('is-on');
      }
      if (!reduced.matches && i < cards.length - 1) timer = setTimeout(read, READING, i + 1);
    }

    return function (on) {
      clearTimeout(timer);
      if (on) {
        timer = setTimeout(read, 150, 0);
      } else {
        visit(null);
        box.classList.remove('is-on');
        words.textContent = resting;
      }
    };
  }

  document.querySelectorAll('.stack--live').forEach(function (stack) {
    var timer;
    var over = false, focused = false;       // the pointer is on the stack, keyboard focus is on its link
    var link = stack.closest('a');
    var speak = stack.hasAttribute('data-voiceover') && voiceOver(stack);

    function align(on) {
      if (on === stack.classList.contains('is-aligned')) return;
      stack.classList.toggle('is-aligned', on);
      clearTimeout(timer);
      if (on && stack.hasAttribute('data-confetti')) timer = setTimeout(celebrate, LINED_UP, stack);
      if (speak) speak(on);
    }

    // When VoiceOver moves on, a stack that is pointed at or focused stays as it is
    aligners.set(stack, function (on) { align(on || over || focused); });

    stack.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') align(over = true); });
    stack.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') { over = false; align(focused); } });
    // The contact cards already do this in css/site.css. A click or a tap gives no :focus-visible, so it changes nothing here
    if (link && !link.closest('.contact-cards')) {
      link.addEventListener('focus', function () { if (link.matches(':focus-visible')) align(focused = true); });
      link.addEventListener('blur', function () { if (focused) { focused = false; align(over); } });
    }
    // Escape puts the cards back until they are pointed at or focused again. In a form, Escape only closes the form
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      over = focused = false;
      align(false);
    });
    // A finger has no hover: a tap lines the cards up, and a tap anywhere else lets them go
    document.addEventListener('pointerup', function (e) {
      if (e.pointerType === 'touch') align(stack.contains(e.target) && !stack.classList.contains('is-aligned'));
    });
  });
})();
