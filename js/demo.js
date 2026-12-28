/* The interactive demo in demo.html (#demo): TaskSight's two features, Find Objects and Read Text.
 * Read Text has the app's two modes: Live Text reads whatever text is in view, and Book guides you to a page,
 * saves pages as you turn them, then reads them back. Opens on Find Objects, or on ?feature=read or ?feature=find.
 * Vanilla JS, no dependencies. Returns early if the demo markup is absent. */
(function () {
  'use strict';

  var demo = document.getElementById('demo');
  if (!demo) return;

  var startBtn = document.getElementById('demoStart');
  var leftBtn = document.getElementById('demoLeft');
  var forwardBtn = document.getElementById('demoForward');
  var rightBtn = document.getElementById('demoRight');
  var say = document.getElementById('demoSay');       // the caption
  var heard = document.getElementById('demoHeard');   // the same for screen readers, paced like the voice
  var done = document.getElementById('demoDone');
  var sound = document.getElementById('demoSound');
  var screen = window.DemoScreen(document.getElementById('demoStage'));
  var moveButtons = [leftBtn, forwardBtn, rightBtn];

  var START_DISTANCE = 2.0;   // metres
  var MIN_DISTANCE = 0.5;     // metres; "within reach"
  var STEP = 0.5;             // metres per forward step
  // The start is a whole number of turns away, so turning always lands dead ahead, by way of
  // one step off centre (in view) from two (out of view).
  var TURN_STEP = 12;         // degrees per turn
  var FOV = 16;               // half the camera's view, degrees: the lens in js/demo-screen.js
  var CENTRE = 6;             // "straight ahead" tolerance, degrees
  var MIN_TURNS = 4;          // turns needed to face the target: 4..9, or 48..108 degrees
  var MAX_TURNS = 9;

  var hasSpeech = 'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  var state = {
    running: false,
    feature: '',          // 'find', or Read Text's mode: 'live' or 'book'
    key: selectedKey(),   // the radio's value: the detector's label
    name: '',             // what the app calls it aloud
    heading: 0,
    bearing: 0,
    distance: START_DISTANCE
  };

  function normalise(angle) {
    return ((((angle + 180) % 360) + 360) % 360) - 180;
  }

  // The app's spoken names, where they differ from the detector's label (the radio's value).
  var SPOKEN = { cup: 'drinking vessel', chair: 'seating', microwave: 'kitchen appliances' };
  var PLURAL = ['glasses', 'microwave'];          // "are", not "is"
  var TOUCH = ['switch panel', 'toilet'];         // touched rather than grabbed

  function selectedKey() {
    var checked = demo.querySelector('input[name="target"]:checked');
    return checked ? checked.value : 'cup';
  }

  function selectedName() {
    var key = selectedKey();
    return SPOKEN[key] || key;
  }

  function currentRelative() {
    return normalise(state.bearing - state.heading);
  }

  function isCentred(rel) {
    return Math.abs(rel) <= CENTRE;
  }

  function isReach(rel) {
    return isCentred(rel) && state.distance <= MIN_DISTANCE;
  }

  var GUIDE_EVERY = 3000;               // ms between spoken guidance
  var saying = 0, sayTimer = 0;
  var lastText = '', lastAt = -Infinity, guideTimer = 0;

  // Speaks if sound is on, tells screen readers, and vibrates on centred messages. Cuts off anything being said.
  function announce(text, centred, ended) {
    clearTimeout(guideTimer);
    lastText = text;
    lastAt = performance.now();
    heard.textContent = text;
    if (!sound.checked) return;
    if (hasSpeech) {
      var utterance = new window.SpeechSynthesisUtterance(text);
      if (ended) utterance.onend = ended;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
    if (centred && typeof navigator.vibrate === 'function') {
      navigator.vibrate(30);
    }
  }

  // Says something at once: for what has happened, and for text being read.
  // `then` runs once it has been spoken, or after the time it takes to read, unless something else is said first.
  function speak(text, centred, then) {
    var turn = ++saying;
    function next() {
      if (turn !== saying) return;
      saying++;
      clearTimeout(sayTimer);
      then();
    }
    clearTimeout(sayTimer);
    say.textContent = text;
    // Speech that never starts or never reports its end must not stall the demo.
    if (then) sayTimer = setTimeout(next, sound.checked && hasSpeech ? 4000 + text.length * 120 : 900 + text.length * 45);
    announce(text, centred, then && function () { setTimeout(next, 250); });
  }

  // Says where to go next. The caption keeps up with every press, but the voice speaks at most every
  // GUIDE_EVERY: presses in between are skipped, and the latest guidance is said when the time is up.
  function guide(text, centred) {
    saying++;
    clearTimeout(sayTimer);
    clearTimeout(guideTimer);
    say.textContent = text;
    var wait = lastAt + GUIDE_EVERY - performance.now();
    if (wait > 0) {
      if (text !== lastText) guideTimer = setTimeout(announce, wait, text, centred);
      return;
    }
    // A long line still being spoken should not start over.
    if (text === lastText && sound.checked && hasSpeech && window.speechSynthesis.speaking) return;
    announce(text, centred);
  }

  function guidanceFor(rel) {
    var abs = Math.abs(rel);
    var side = rel < 0 ? 'left' : 'right';
    var plural = PLURAL.indexOf(state.key) !== -1;
    // Like the app, it can't know which way to go until the camera sees the object.
    if (abs > FOV) {
      return {
        text: 'No ' + state.name + ' in view. Pan the phone left or right to find ' + (plural ? 'them.' : 'it.'),
        centred: false
      };
    }
    if (abs > CENTRE) {
      var verb = plural ? ' are' : ' is';
      return { text: 'The ' + state.name + verb + ' to your ' + side + '.', centred: false };
    }
    if (state.distance > MIN_DISTANCE) {
      var metres = Math.round(state.distance * 10) / 10;
      return {
        text: 'You’re facing the ' + state.name + ', about ' + metres + (metres === 1 ? ' metre' : ' metres') + ' away. Walk forward.',
        centred: true
      };
    }
    var action = TOUCH.indexOf(state.key) !== -1 ? 'touch' : 'grab';
    return { text: 'You’re close. Reach out and ' + action + ' the ' + state.name + '.', centred: true };
  }

  function showScreen(status) {
    screen.show({ feature: 'find', key: state.key, relative: currentRelative(), distance: state.distance, status: status });
  }

  function render() {
    var rel = currentRelative();

    showScreen('finding');
    forwardBtn.textContent = isReach(rel) ? 'Reach' : 'Walk forward';

    var guidance = guidanceFor(rel);
    guide(guidance.text, guidance.centred);
  }

  // Disabling a focused button would strand keyboard focus, so move it first.
  function setMovementEnabled(enabled) {
    if (!enabled && moveButtons.indexOf(document.activeElement) !== -1) {
      startBtn.focus({ preventScroll: true });
    }
    moveButtons.forEach(function (button) {
      button.disabled = !enabled;
    });
  }

  /* ---------- Find Objects ---------- */
  var find = {
    idle: function () {
      state.key = selectedKey();
      state.name = selectedName();
      state.heading = 0;
      state.bearing = 0;
      state.distance = START_DISTANCE;
      showScreen('idle');
      forwardBtn.textContent = 'Walk forward';
    },
    begin: function () {
      var sign = Math.random() < 0.5 ? -1 : 1;
      var turns = MIN_TURNS + Math.floor(Math.random() * (MAX_TURNS - MIN_TURNS + 1));
      state.bearing = normalise(sign * turns * TURN_STEP);
      render();
    },
    pan: function (direction) {
      state.heading = normalise(state.heading + direction * TURN_STEP);
      render();
    },
    forward: function () {
      var rel = currentRelative();
      if (!isCentred(rel)) {
        guide(guidanceFor(rel).text, false);
        return;
      }
      if (state.distance <= MIN_DISTANCE) {
        finish();
        showScreen('found');
        speak('Found it.', false);
        return;
      }
      state.distance = Math.max(MIN_DISTANCE, state.distance - STEP);
      render();
    }
  };

  /* ---------- Read Text: Live Text ----------
   * The phone slides along the coffee table in half steps: a parcel lies at 0 and a book at 1. */
  var PARCEL = -0.67, PAGE = 0.095;     // metres; as in js/demo-screen.js
  var LIVE_FIRST = -1, LIVE_LAST = 2;
  var LIVE_TEXT = {
    0: ['Fragile', 'This way up', 'Leave with a neighbour'],
    1: ['Lentil soup', 'Rinse one cup of red lentils.']
  };
  var place = 0;
  var reading = -1;                     // the place whose text is being read, or -1

  function showLive(status) {
    screen.show({ feature: 'read', mode: 'live', x: PARCEL + place * (PAGE - PARCEL), far: 0, turn: 0, outline: '', stack: 0, status: status });
  }

  function readLive(line) {
    speak(LIVE_TEXT[reading][line], false, function () {
      if (line + 1 < LIVE_TEXT[reading].length) {
        readLive(line + 1);
        return;
      }
      reading = -1;
      done.hidden = false;
      if (!LIVE_TEXT[place]) lookForText();
    });
  }

  function lookForText() {
    guide('No text in view. Pan the phone left or right.', false);
  }

  var live = {
    idle: function () {
      place = 0;
      reading = -1;
      showLive('idle');
    },
    begin: function () {
      place = Math.random() < 0.5 ? LIVE_FIRST : LIVE_LAST;
      showLive('finding');
      lookForText();
    },
    pan: function (direction) {
      var next = place + direction * 0.5;
      if (next < LIVE_FIRST || next > LIVE_LAST) {
        if (reading < 0) guide('Nothing more this way. Pan back the other way.', false);
        return;
      }
      place = next;
      showLive('finding');
      // Like the app, it finishes what it is reading unless there is other text to read.
      if (LIVE_TEXT[place]) {
        if (reading === place) return;
        reading = place;
        readLive(0);
      } else if (reading < 0) {
        lookForText();
      }
    },
    forward: function () {}
  };

  /* ---------- Read Text: Book ---------- */
  var BOOK_STEP = 0.165;                // metres per pan: one step off still shows part of the page
  var BOOK_EDGE = 3;                    // steps either side of the page
  var BOOK_PAGES = ['Page 1. Lentil soup. Rinse one cup of red lentils.', 'Page 2. To finish. Simmer for twenty minutes, then add lemon.'];
  var book = { off: 0, far: 0, page: 0, saved: 0, reciting: 0 };   // far: 0..2 steps back; reciting: the page being read, from 1

  function showBook(status) {
    var framed = book.off === 0 && book.far === 0;
    screen.show({
      feature: 'read', mode: 'book', x: PAGE + book.off * BOOK_STEP, far: book.far / 2, turn: book.page,
      outline: book.reciting || Math.abs(book.off) > 1 ? '' : framed ? 'ready' : 'seen',
      ready: status === 'finding' && !book.reciting && book.saved === BOOK_PAGES.length, stack: book.reciting, status: status
    });
    forwardBtn.textContent = book.saved === BOOK_PAGES.length ? 'Read 2 pages' :
      book.saved > book.page ? 'Turn the page' : 'Move closer';
    if (state.running) startBtn.textContent = canStopToRead() ? 'Stop and read' : 'Start again';
  }

  // With some pages saved but not all, the Start button reads those instead of starting again.
  function canStopToRead() {
    return state.running && state.feature === 'book' && !book.reciting &&
      book.saved > 0 && book.saved < BOOK_PAGES.length;
  }

  // Shows where the phone is and says what to do next; framing an unsaved page saves it after a moment.
  function guideBook() {
    showBook('finding');
    if (Math.abs(book.off) > 1) {
      guide('I can’t see a page. Pan the phone left or right.', false);
    } else if (book.off) {
      guide('Move the phone ' + (book.off < 0 ? 'right.' : 'left.'), false);
    } else if (book.far) {
      guide('Move closer.', false);
    } else if (book.saved > book.page) {
      guide(book.saved === BOOK_PAGES.length ? 'Page ' + book.saved + ' saved.' : 'Same page as before. Turn the page.', false);
    } else {
      speak('Hold still.', true, function () {
        book.saved++;
        showBook('finding');
        speak('Page ' + book.saved + ' saved.' + (canStopToRead() ? ' Turn the page or stop to read.' : ''), true);
      });
    }
  }

  function recite() {
    book.reciting++;
    showBook('finding');
    speak(BOOK_PAGES[book.reciting - 1], false, function () {
      if (book.reciting < book.saved) {
        recite();
        return;
      }
      finish();
      showBook('found');
    });
  }

  var bookRound = {
    idle: function () {
      book = { off: 0, far: 1, page: 0, saved: 0, reciting: 0 };
      showBook('idle');
    },
    begin: function () {
      book.off = Math.random() < 0.5 ? -BOOK_EDGE : BOOK_EDGE;
      book.far = 2;
      guideBook();
    },
    pan: function (direction) {
      if (book.reciting) return;
      var next = book.off + direction;
      if (Math.abs(next) > BOOK_EDGE) {
        guide('No page this way. Pan back the other way.', false);
        return;
      }
      book.off = next;
      guideBook();
    },
    forward: function () {
      if (book.reciting) return;
      if (book.saved === BOOK_PAGES.length) {
        setMovementEnabled(false);
        recite();
        return;
      }
      if (book.off === 0 && book.far) {
        book.far--;
      } else if (book.off === 0 && book.saved > book.page) {
        book.page++;
      } else if (book.off === 0) {
        return;                         // holding still while the page is saved
      }
      guideBook();
    }
  };

  /* ---------- A round of any of them ---------- */
  var ROUNDS = { find: find, live: live, book: bookRound };
  var title = document.getElementById('demo-title');
  var ask = document.getElementById('demoAsk');
  var tell = document.getElementById('demoTell');

  function checked(name) { return demo.querySelector('input[name="' + name + '"]:checked').value; }

  function start() {
    reset();
    state.running = true;
    startBtn.textContent = 'Start again';
    setMovementEnabled(true);
    // Safari does not focus a clicked button, which would leave focus on a radio.
    startBtn.focus({ preventScroll: true });
    lastAt = -Infinity;                 // the first guidance of a round is said at once
    ROUNDS[state.feature].begin();
  }

  // Back to the start, showing whatever is chosen.
  function reset() {
    var reads = checked('feature') === 'read';
    state.running = false;
    clearTimeout(guideTimer);
    state.feature = reads ? checked('mode') : 'find';

    title.textContent = (reads ? 'Read' : 'Find') + ' something without looking.';
    document.getElementById('demoModes').hidden = !reads;
    document.getElementById('demoObjects').hidden = reads;
    ask.textContent = reads ? 'That’s it read. What would you want read to you at home?' : 'Found it. What would you want to find at home?';
    tell.href = 'mailto:hello@zoistudio.tech?subject=' + encodeURIComponent('What I would want to ' + (reads ? 'read' : 'find'));
    forwardBtn.hidden = state.feature === 'live';   // Live Text only needs pointing

    done.hidden = true;
    startBtn.textContent = 'Start';
    setMovementEnabled(false);
    ROUNDS[state.feature].idle();
  }

  function finish() {
    state.running = false;
    done.hidden = false;
    setMovementEnabled(false);
  }

  function turn(direction) {
    if (state.running) ROUNDS[state.feature].pan(direction);
  }

  function stepForward() {
    if (state.running) ROUNDS[state.feature].forward();
  }

  startBtn.addEventListener('click', function () {
    if (!canStopToRead()) {
      start();
      return;
    }
    setMovementEnabled(false);
    recite();
  });
  leftBtn.addEventListener('click', function () { turn(-1); });
  rightBtn.addEventListener('click', function () { turn(1); });
  forwardBtn.addEventListener('click', stepForward);

  demo.querySelectorAll('input[type="radio"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      reset();
      // Stepping through the choices should not repeat this to screen readers after every one.
      var ready = 'Press Start when you are ready.';
      if (sound.checked || heard.textContent !== ready) speak(ready, false);
    });
  });

  // Finding it moves focus here. If Enter is still held down from that, it must not start another round.
  startBtn.addEventListener('keydown', function (event) {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  });

  sound.addEventListener('change', function () {
    if (!sound.checked && hasSpeech) {
      window.speechSynthesis.cancel();
    }
  });

  // Radios, text fields, selects and editable text use the arrow keys themselves.
  function usesArrowKeys(element) {
    if (!element) return false;
    if (element.tagName === 'INPUT') {
      return ['button', 'checkbox', 'reset', 'submit'].indexOf(element.type) === -1;
    }
    return element.tagName === 'SELECT' || element.tagName === 'TEXTAREA' ||
      element.isContentEditable;
  }

  // Whether the arrow keys are meant for the demo: focus is in it, or nowhere in particular
  // (the page, or <main> after "Skip to content"), and some of the buttons or phone are on screen.
  var main = document.getElementById('main');
  function arrowsAreForDemo() {
    var focused = document.activeElement;
    if (focused && focused !== document.body && focused !== main && !demo.contains(focused)) return false;
    return [startBtn.parentNode, document.getElementById('demoStage')].some(function (part) {
      var box = part.getBoundingClientRect();
      return box.bottom > 0 && box.top < window.innerHeight;
    });
  }

  // While a round is running, arrow keys mirror the buttons and do not scroll the page.
  // Browser shortcuts and controls that use arrows are left alone.
  document.addEventListener('keydown', function (event) {
    if (!state.running || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (usesArrowKeys(document.activeElement) || !arrowsAreForDemo()) return;

    switch (event.key) {
      case 'ArrowLeft':
        event.preventDefault();
        turn(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        turn(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        stepForward();
        break;
      case 'ArrowDown':
        event.preventDefault(); // There is no step back, but the page should stay put.
        break;
      default:
        break;
    }
  });

  // The feature cards on the home page link straight to their feature.
  var asked = new URLSearchParams(window.location.search).get('feature');
  if (asked === 'read' || asked === 'find') {
    demo.querySelector('input[name="feature"][value="' + asked + '"]').checked = true;
  }
  reset();
})();
