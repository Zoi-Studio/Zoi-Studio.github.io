/* Interactive "find it without looking" demo for index.html (#demo).
 * Vanilla JS, no dependencies. Returns early if the demo markup is absent. */
(function () {
  'use strict';

  var demo = document.getElementById('demo');
  if (!demo) return;

  var startBtn = document.getElementById('demoStart');
  var leftBtn = document.getElementById('demoLeft');
  var forwardBtn = document.getElementById('demoForward');
  var rightBtn = document.getElementById('demoRight');
  var target = document.getElementById('demoTarget');
  var say = document.getElementById('demoSay');
  var done = document.getElementById('demoDone');
  var sound = document.getElementById('demoSound');
  var moveButtons = [leftBtn, forwardBtn, rightBtn];

  var START_DISTANCE = 2.0;   // metres
  var MIN_DISTANCE = 0.5;     // metres; "within reach"
  var STEP = 0.5;             // metres per forward step
  var TURN_STEP = 20;         // degrees per turn button press
  var FOV = 40;               // half field of view, degrees
  var CENTRE = 12;            // "straight ahead" tolerance, degrees
  var MIN_ANGLE = 60;         // target offset range, degrees
  var ANGLE_SPAN = 90;        // 60..150 inclusive

  var hasSpeech = 'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  var state = {
    running: false,
    name: '',
    heading: 0,
    bearing: 0,
    distance: START_DISTANCE
  };

  function normalise(angle) {
    return ((((angle + 180) % 360) + 360) % 360) - 180;
  }

  function capitalise(text) {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function selectedName() {
    var checked = demo.querySelector('input[name="target"]:checked');
    return capitalise(checked ? checked.value : 'cup');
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

  // Shows a message, speaks it if sound is on, and vibrates on centred messages.
  function speak(text, centred) {
    say.textContent = text;
    if (!sound.checked) return;
    if (hasSpeech) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new window.SpeechSynthesisUtterance(text));
    }
    if (centred && typeof navigator.vibrate === 'function') {
      navigator.vibrate(30);
    }
  }

  function guidanceFor(rel) {
    var abs = Math.abs(rel);
    var side = rel < 0 ? 'left' : 'right';
    if (abs > FOV) {
      return { text: 'Turn ' + side + ' slowly.', centred: false };
    }
    if (abs > CENTRE) {
      return { text: state.name + ', a little to your ' + side + '.', centred: false };
    }
    if (state.distance > MIN_DISTANCE) {
      return {
        text: state.name + ' straight ahead, about ' + state.distance + (state.distance === 1 ? ' metre' : ' metres') + '. Step forward.',
        centred: true
      };
    }
    return { text: 'Within reach. Reach forward.', centred: true };
  }

  function render() {
    var rel = currentRelative();

    if (Math.abs(rel) <= FOV) {
      var d = Math.min(START_DISTANCE, Math.max(MIN_DISTANCE, state.distance));
      var size = Math.round(40 + (START_DISTANCE - d) / (START_DISTANCE - MIN_DISTANCE) * 90);
      target.hidden = false;
      target.style.left = (50 + rel / FOV * 45) + '%';
      target.style.width = size + 'px';
      target.style.height = size + 'px';
      var label = document.createElement('span');
      label.textContent = state.name;
      target.replaceChildren(label);
    } else {
      target.hidden = true;
    }

    forwardBtn.textContent = isReach(rel) ? 'Reach' : 'Step forward';

    var guidance = guidanceFor(rel);
    speak(guidance.text, guidance.centred);
  }

  // Disabling a focused button would strand keyboard focus, so move it first.
  function setMovementEnabled(enabled) {
    if (!enabled && moveButtons.indexOf(document.activeElement) !== -1) {
      startBtn.focus();
    }
    moveButtons.forEach(function (button) {
      button.disabled = !enabled;
    });
  }

  function start() {
    state.name = selectedName();
    state.heading = 0;
    var sign = Math.random() < 0.5 ? -1 : 1;
    var angle = MIN_ANGLE + Math.floor(Math.random() * (ANGLE_SPAN + 1));
    state.bearing = normalise(sign * angle);
    state.distance = START_DISTANCE;
    state.running = true;

    done.hidden = true;
    startBtn.textContent = 'Start again';
    setMovementEnabled(true);
    render();
  }

  function reset() {
    state.running = false;
    state.heading = 0;
    state.distance = START_DISTANCE;

    target.hidden = true;
    done.hidden = true;
    startBtn.textContent = 'Start';
    forwardBtn.textContent = 'Step forward';
    setMovementEnabled(false);
    speak('Press Start when you are ready.', false);
  }

  function turn(direction) {
    if (!state.running) return;
    state.heading = normalise(state.heading + direction * TURN_STEP);
    render();
  }

  function finish() {
    state.running = false;
    done.hidden = false;
    setMovementEnabled(false);
    speak('Got it.', false);
  }

  function stepForward() {
    if (!state.running) return;
    var rel = currentRelative();

    if (!isCentred(rel)) {
      speak('Not that way yet. ' + guidanceFor(rel).text, false);
      return;
    }
    if (state.distance <= MIN_DISTANCE) {
      finish();
      return;
    }
    state.distance = Math.max(MIN_DISTANCE, state.distance - STEP);
    render();
  }

  startBtn.addEventListener('click', start);
  leftBtn.addEventListener('click', function () { turn(-1); });
  rightBtn.addEventListener('click', function () { turn(1); });
  forwardBtn.addEventListener('click', stepForward);

  demo.querySelectorAll('input[name="target"]').forEach(function (radio) {
    radio.addEventListener('change', reset);
  });

  sound.addEventListener('change', function () {
    if (!sound.checked && hasSpeech) {
      window.speechSynthesis.cancel();
    }
  });

  // Arrow keys mirror the buttons while a round is running and focus is in the demo.
  document.addEventListener('keydown', function (event) {
    if (!state.running) return;
    var active = document.activeElement;
    if (!active || !demo.contains(active)) return;
    if (active.tagName === 'INPUT' && active.type === 'radio') return;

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
      default:
        break;
    }
  });
})();
