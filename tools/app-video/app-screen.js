/* The film in the hero phone: a copy of the TaskSight app (EyeSight.xcodeproj, scheme TaskSight), with a
 * 3D living room (living-room.js) as its camera view and the app's screen drawn over it in SVG.
 *
 * Sizes, colours and spoken lines come from the app's source, in its own points (393 wide):
 *   dial, arc, tick .......... Home/HoneycombDial.swift      colours ... Home/Theme.swift
 *   top bar, Save capsule .... Home/HomeScreen.swift         page stack  Home/PageStackView.swift
 *   mint box and label ....... FindObjects/FindObjectsView   objects ... FindObjects/ObjectCategory
 *   page outline ............. ReadText/DocumentSegmentationOverlay
 *   phrases .................. Guidance/NavigationPhrases, SpeakingGuidance, ReadTextModel
 * The icons are drawn here to resemble the app's; they are not SF Symbols artwork.
 *
 * Every frame is a pure function of time, so render.mjs can photograph them one by one. The film:
 * find a cup, read a parcel and a book, then find the other six objects; it ends where it began.
 */
(function () {
  'use strict';

  var screen = document.getElementById('appScreen');

  var W = 393, H = 838;
  var AMBER = '#FFC24A', INK = '#1D1404', BONE = '#F3EEE4', MINT = '#00DAC3';
  var DIAL = { x: W / 2, y: H - 152 }, RING = 75.34, ARC = 170, ARC_STEP = 21;
  var FOCAL = 700;                           // the camera's lens, in points
  var AIM = Math.atan((H / 2 - 312) / FOCAL); // aims low, so things sit above the dial

  /* ---------- Icons, 24 x 24, stroked ---------- */
  var ICONS = {
    read: '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 8.5h10M7 12h10M7 15.5h6"/>',
    find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
    live: '<path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-8l-4 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4z"/><path d="M7 9v3h2l2.5 2V7L9 9zM14 8.8a2.6 2.6 0 0 1 0 3.4M16.3 7.2a5 5 0 0 1 0 6.6"/>',
    book: '<path d="M12 6.5C10 4.8 6.5 4.5 2.5 5v13.5c4-.5 7.5-.2 9.5 1.5 2-1.7 5.5-2 9.5-1.5V5c-4-.5-7.5-.2-9.5 1.5zM12 6.5V20"/>',
    glasses: '<circle cx="6.5" cy="14" r="4"/><circle cx="17.5" cy="14" r="4"/><path d="M10.5 13.3c1-.8 2-.8 3 0M2.5 13 4.5 6.5M21.5 13l-2-6.5"/>',
    kitchen: '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18.5 9v.1M18.5 12v.1M18.5 15v.1"/>',
    seating: '<path d="M7 3h10v9H7zM5.5 12h13v3.5h-13zM7 15.5V21M17 15.5V21"/>',
    toilet: '<path d="M5 3h5v8H5zM5 11h14c0 3.5-2.5 5.5-5.5 6l.5 4H7l.5-4.5C6 15.5 5 13.5 5 11z"/>',
    backpack: '<path d="M6 21V10a6 6 0 0 1 12 0v11zM9.5 4.5V3h5v1.5M9 10h6M8.5 21v-6h7v6"/>',
    cup: '<path d="M4 6h12v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM16 8.5h2a2.5 2.5 0 0 1 2.5 2.5v1a3 3 0 0 1-3 3H16"/>',
    panel: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="9.5" y="7.5" width="5" height="9" rx="1"/><path d="M9.5 12h5"/>',
    info: '<path d="M12 10.5V18M10 10.5h2M10 18h4"/><path d="M12 6v.1" stroke-width="3"/>',
    layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5z" fill="currentColor"/><path d="m3 12 9 4.5 9-4.5M3 16.3l9 4.5 9-4.5"/>',
    library: '<path d="M4 4h4v16H4zM9.5 6h4v14h-4zM15 6.5l3.8-1 3.2 13.7-3.8 1z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke-width="1"/>',
    play: '<path d="M7.5 4.5v15l12-7.5z" fill="currentColor"/>'
  };

  function icon(name, size, attrs) {
    var s = size / 24;
    return '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ' +
      (attrs || '') + ' transform="scale(' + s + ') translate(-12 -12)">' + ICONS[name] + '</g>';
  }

  /* ---------- The 7 things to find ----------
   * slot: place on the arc. says: the app's spoken name. label: the detector's name, on the box.
   * at: its middle. touch: where the hand lands. from, to: the walk, as camera positions. */
  var OBJECTS = [
    { slot: 5, title: 'Drinking Vessel', says: 'drinking vessel', label: 'cup', at: [-0.27, 0.48, -1.38], touch: [-0.25, 0.525, -1.345], from: [0.35, 1.4, 1.0], to: [-0.2, 0.82, -0.98] },
    { slot: 0, title: 'Glasses', says: 'glasses', label: 'glasses', at: [1.03, 0.55, -2.62], touch: [1.05, 0.56, -2.585], from: [0.85, 1.4, -0.3], to: [1.03, 0.93, -2.24] },
    { slot: 4, title: 'Backpack', says: 'backpack', label: 'backpack', at: [-1.72, 0.27, -2.28], touch: [-1.7, 0.45, -2.2], from: [-1.1, 1.4, 0.3], to: [-1.6, 0.92, -1.76] },
    { slot: 6, title: 'Switch Panel', says: 'switch panel', label: 'switch panel', at: [1.5, 1.15, -3.19], touch: [1.5, 1.14, -3.175], from: [1.2, 1.4, -0.8], to: [1.5, 1.24, -2.66] },
    { slot: 2, title: 'Seating', says: 'seating', label: 'chair', at: [-2.2, 0.55, -0.33], touch: [-1.99, 0.85, -0.38], from: [0.6, 1.4, 0.6], to: [-1.45, 1.2, -0.16] },
    { slot: 1, title: 'Kitchen Appliances', says: 'kitchen appliances', label: 'microwave', at: [2.85, 1.05, -1.3], touch: [2.7, 1.06, -1.2], from: [0.7, 1.4, -0.2], to: [2.1, 1.28, -1.2] },
    { slot: 3, title: 'Toilet', says: 'toilet', label: 'toilet', at: [2.3, 0.45, -4.5], touch: [2.33, 0.42, -4.2], from: [2.1, 1.4, -1.6], to: [2.3, 0.88, -3.7] }
  ];
  var ARC_ICONS = ['glasses', 'kitchen', 'seating', 'toilet', 'backpack', 'cup', 'panel'];

  /* ---------- Hand: MediaPipe's 21 joints ----------
   * Millimetres from where it touches, as the camera sees it: right, down, towards the viewer. */
  var REACH = [[56, 160, 95], [22, 136, 92], [-6, 110, 78], [-24, 84, 60], [-34, 62, 44], [14, 82, 52], [4, 46, 34], [-1, 22, 22], [-4, 2, 14], [35, 76, 50], [31, 34, 30], [28, 8, 16], [26, -14, 8],
    [54, 80, 50], [55, 42, 32], [55, 18, 18], [54, -3, 10], [71, 90, 52], [77, 62, 38], [79, 43, 28], [80, 26, 20]];
  var GRIP = [[62, 150, 80], [26, 128, 80], [-4, 100, 68], [-26, 74, 48], [-38, 50, 28], [20, 68, 48], [6, 34, 36], [-12, 22, 22], [-29, 21, 10], [40, 64, 46], [30, 26, 38], [10, 9, 24], [-12, 7, 11],
    [58, 70, 44], [54, 34, 40], [36, 17, 28], [15, 14, 15], [72, 84, 42], [75, 52, 40], [61, 35, 31], [42, 30, 20]];
  var BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];

  /* ---------- Each scene, in seconds ----------
   * A find runs 0..READ and a read READ..LOOP. A find that follows a find starts at HOP instead,
   * just after the tap on the next object, and the one before it ends at CUT. */
  var GRAB = 14.3, READ = 17.8, LOOP = 40, HOP = 1.75, CUT = 17.2;
  var SWITCH = 0.75;                         // tap to feature running, after the ring settles
  var SCENES = [{ o: 0, prev: 6, from: HOP, to: LOOP, next: 1 }, { o: 1, prev: 0, from: 0, to: CUT, next: 2 }];
  for (var k = 2; k < OBJECTS.length; k++) SCENES.push({ o: k, prev: k - 1, from: HOP, to: CUT, next: (k + 1) % OBJECTS.length });

  function cues(o, prev) {
    return [
      [0.3, 'Find Objects, ' + prev.title + '.'],
      [1.8, o.title + '.'],
      [2.8, 'No ' + o.says + ' in view. Sweep the phone to find one.'],
      [4.9, 'Found the ' + o.says + '.'],
      [6.1, 'The ' + o.says + ' is to your right.'],
      [7.9, 'You’re facing the ' + o.says + '. Walk forward.'],
      [11.3, 'You’re close. Reach out and grab the ' + o.says + '.'],
      [GRAB, 'Found it.'],
      [READ + 0.3, 'Read Text.'],
      [READ + 1.9, 'Fragile'],
      [READ + 3.5, 'This way up'],
      [READ + 5.1, 'Leave with a neighbour'],
      [READ + 7.2, 'Book.'],
      [READ + 8.8, 'Hold still.'],
      [READ + 10.4, 'Page 1 saved.'],
      [READ + 13.3, 'Page 2 saved.'],
      [READ + 14.9, 'Page 1. Lentil soup. Rinse one cup of red lentils.'],
      [READ + 18.6, 'Page 2. Simmer for twenty minutes, then add lemon.']
    ];
  }

  /* ---------- Drawing ---------- */
  function cell(id, r, inner) {
    return '<g id="as-' + id + '"><circle r="' + r + '" class="as-glass"/>' + inner + '</g>';
  }

  function page(n) {
    var title = n === 1 ? 'Lentil soup' : 'To finish';
    var lines = n === 1 ? ['Rinse one cup of', 'red lentils.'] : ['Simmer for twenty', 'minutes, then add', 'lemon.'];
    var out = '<rect x="-115" y="-154" width="230" height="308" rx="4" fill="#FBF7EE"/>' +
      '<text x="-90" y="-104" font-size="27" font-weight="700">' + title + '</text>';
    lines.forEach(function (line, i) { out += '<text x="-90" y="' + (-62 + i * 27) + '" font-size="20">' + line + '</text>'; });
    for (var y = 34; y < 120; y += 17) out += '<path d="M-90 ' + y + 'h' + (y > 100 ? 96 : 178) + '" stroke="#3A342A" stroke-opacity=".22" stroke-width="5"/>';
    return '<g fill="#2B261E" font-family="Georgia, serif">' + out + '<text y="140" x="0" font-size="12" text-anchor="middle">' + n + '</text></g>';
  }

  function stops(id, list, extra) {
    return '<linearGradient id="as-' + id + '" ' + (extra || '') + '>' + list.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>';
    }).join('') + '</linearGradient>';
  }

  var DOWN = 'x2="0" y2="1"';
  var ringCells = '';
  for (var s = 0; s < 6; s++) {
    ringCells += s < 2
      ? cell('ring' + s, 35, '<circle id="as-ringOn' + s + '" r="35" fill="' + AMBER + '"/><circle id="as-ringWait' + s + '" r="33.7" fill="none" stroke="' + AMBER + '" stroke-width="2.5"/>' +
          '<g id="as-ringIcon' + s + '">' + icon(s ? 'find' : 'read', 30) + '</g>')
      : '<g id="as-ring' + s + '"><circle r="35" fill="#F2ECE0" fill-opacity=".09"/></g>';
  }
  var arcCells = '';
  ['live', 'book'].concat(ARC_ICONS).forEach(function (name, i) {
    arcCells += cell('arc' + i, 28, '<circle id="as-arcOn' + i + '" r="26.6" fill="none" stroke="' + AMBER + '" stroke-width="2.75"/><g id="as-arcIcon' + i + '">' + icon(name, 25) + '</g>');
  });

  screen.innerHTML = '<canvas class="app-camera" aria-hidden="true"></canvas>' +
    '<svg class="app-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    stops('scrim', [[0, 'rgba(8,8,6,.45)'], [0.2, 'rgba(8,8,6,0)'], [0.5, 'rgba(8,8,6,0)'], [1, 'rgba(8,8,6,.6)']], DOWN) +
    stops('edge', [[0, 'rgba(255,255,255,.5)'], [0.5, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,.26)']], DOWN) +
    '<radialGradient id="as-glow"><stop offset="0" stop-color="' + AMBER + '" stop-opacity=".45"/><stop offset=".42" stop-color="' + AMBER + '" stop-opacity=".45"/><stop offset=".61" stop-color="' + AMBER + '" stop-opacity=".22"/><stop offset=".81" stop-color="' + AMBER + '" stop-opacity=".07"/><stop offset="1" stop-color="' + AMBER + '" stop-opacity="0"/></radialGradient>' +
    '</defs><rect id="as-blink" width="' + W + '" height="' + H + '"/>' +

    /* Read Text: the page outline, then the scanned pages over the blurred camera */
    '<g id="as-read"><path id="as-outline" fill="none" stroke-width="3" stroke-linejoin="round"/>' +
    '<g id="as-stack"><rect width="' + W + '" height="' + H + '" fill="#1E1D19" fill-opacity=".62"/><g transform="translate(' + W / 2 + ' 311)">' +
      '<g transform="translate(-8 -6) rotate(-4)"><rect x="-116" y="-155" width="232" height="310" rx="10" fill="#0A0905" opacity=".5"/><rect x="-115" y="-154" width="230" height="308" rx="10" fill="#E6DFD0"/></g>' +
      '<g>' + page(2) + '</g><g id="as-flip">' + page(1) + '</g></g></g></g>' +

    /* Find Objects: the tracked box, the hand's joints, and the dimming once it is grabbed */
    '<g id="as-find"><g id="as-box"><rect id="as-boxRect" rx="8" fill="none" stroke="' + MINT + '" stroke-width="3"/><rect id="as-boxTag" height="19" rx="4" fill="' + MINT + '"/><text id="as-boxText" font-size="12" font-weight="700" fill="#000"></text></g>' +
      '<g id="as-hand"><path id="as-bones" class="as-finger" stroke="' + AMBER + '" stroke-opacity=".85" stroke-width="2"/><path id="as-joints" class="as-finger" stroke="' + AMBER + '" stroke-width="5"/></g>' +
      '<rect id="as-dim" width="' + W + '" height="' + H + '"/></g>' +

    /* The app's controls */
    '<rect width="' + W + '" height="' + H + '" fill="url(#as-scrim)"/>' +
    '<g fill="#FFF" font-size="16" font-weight="600"><text x="50" y="38">9:41</text><rect x="318" y="26" width="24" height="12" rx="3.5" fill="none" stroke="#FFF" stroke-opacity=".5"/><rect x="320" y="28" width="17" height="8" rx="2"/></g>' +
    '<g transform="translate(' + W / 2 + ' 94)"><rect x="-97" y="-31" width="194" height="62" rx="31" class="as-glass"/><rect x="-93" y="-27" width="94" height="54" rx="27" fill="#FFF" fill-opacity=".13"/>' +
      '<g color="' + AMBER + '" transform="translate(-46 -7)">' + icon('layers', 23) + '</g><g color="' + BONE + '" transform="translate(46 -7)">' + icon('library', 23) + '</g>' +
      '<g font-size="10.5" font-weight="600" text-anchor="middle"><text x="-46" y="19" fill="' + AMBER + '">Features</text><text x="46" y="19" fill="' + BONE + '">Library</text></g></g>' +
    '<g transform="translate(' + (W - 38) + ' 94)" color="' + BONE + '"><circle r="24" class="as-glass"/>' + icon('info', 24) + '</g>' +
    '<g id="as-save" transform="translate(' + W / 2 + ' 438)"><rect x="-34" y="-17" width="68" height="34" rx="17" fill="' + AMBER + '"/><text y="5.5" text-anchor="middle" font-size="15" font-weight="600" fill="' + INK + '">Save</text></g>' +
    '<g transform="translate(' + DIAL.x + ' ' + DIAL.y + ')"><circle id="as-glowDot" r="57" fill="url(#as-glow)"/>' + ringCells +
      '<rect x="-11" y="-129" width="22" height="3" rx="1.5" fill="' + AMBER + '"/>' +
      '<circle r="35" class="as-glass"/><circle id="as-centreOn" r="35"/><g id="as-pause" color="' + BONE + '">' + icon('pause', 30) + '</g><g id="as-play" color="' + INK + '">' + icon('play', 30) + '</g>' +
      arcCells + '<circle id="as-tap" fill="#FFF" stroke="#FFF" stroke-opacity=".8" stroke-width="1.5"/></g></svg>';

  /* ---------- Helpers ---------- */
  var nodes = {}, last = {};
  screen.querySelectorAll('[id^="as-"]').forEach(function (node) { nodes[node.id.slice(3)] = node; });

  /* Writes an attribute only when it changed, so still parts of the screen cost nothing. */
  function set(id, name, value) {
    var key = id + ' ' + name;
    if (last[key] === value) return;
    last[key] = value;
    nodes[id].setAttribute(name, value);
  }
  function fade(id, value) {
    set(id, 'opacity', value.toFixed(2));
    set(id, 'display', value > 0.004 ? 'inline' : 'none');
  }
  function n(value) { return value.toFixed(1); }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function ramp(t, from, to) { return clamp01((t - from) / (to - from)); }
  function ease(x) { return x * x * (3 - 2 * x); }
  function glide(t, from, to) { return ease(ramp(t, from, to)); }
  function mix(a, b, k) { return a + (b - a) * k; }
  /* Overshoots a little, like the app's ring and arc springs. */
  function spring(x) { return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(5 * x) * (1 - x); }
  function polar(degrees, radius) {
    var a = degrees * Math.PI / 180;
    return [radius * Math.sin(a), -radius * Math.cos(a)];
  }
  function line(points, indices) {
    return indices.map(function (i, k) { return (k ? 'L' : 'M') + n(points[i][0]) + ' ' + n(points[i][1]); }).join('');
  }

  var ARC_COUNT = 9;
  /* Where arc cell i rests: 0-1 are Read Text's modes, 2-8 are Find Objects' categories. */
  function arcSpot(i) { return polar((i < 2 ? i - 0.5 : i - 5) * ARC_STEP, ARC); }

  /* ---------- One frame ---------- */
  var camera = screen.querySelector('canvas');
  var room = window.LivingRoom(camera, W, H, FOCAL);

  function blend(a, b, k) { return a.map(function (x, i) { return mix(x, b[i], k); }); }
  /* Where to point the camera so `target` sits above the dial. */
  function aim(pos, target) {
    var dx = target[0] - pos[0], dy = target[1] - pos[1], dz = target[2] - pos[2];
    return { pos: pos, yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) - AIM };
  }
  /* Nobody holds a phone perfectly still. */
  function sway(cam, t, amount) {
    cam.yaw += (Math.sin(t * 1.3) + Math.sin(t * 2.9) * 0.4) * 0.004 * amount;
    cam.pitch += (Math.cos(t * 1.1) + Math.sin(t * 2.3) * 0.4) * 0.003 * amount;
    return cam;
  }

  function drawFind(t, o) {
    /* Sweep until it comes into view on the right, turn to face it, then walk up to it. */
    var walk = glide(t, 8.3, 11.2), stride = Math.sin(ramp(t, 8.3, 11.2) * Math.PI);
    var pos = blend(o.from, o.to, walk);
    pos[1] += Math.sin(t * 9) * 0.012 * stride;
    var cam = aim(pos, blend(o.at, o.touch, 0.5 * walk));
    var aside = mix(1.35, 0.15, glide(t, 0.9, 4.7)) - 0.15 * glide(t, 6.3, 7.8);
    cam.yaw -= aside;
    cam.pitch = mix(cam.pitch, -0.2 - AIM * 0.5, clamp01(aside * 1.2 - 0.18));
    sway(cam, t, 1);

    fade('box', t >= 4.9 ? 1 : 0);
    if (t >= 4.9) {
      var left = W, top = H, right = 0, bottom = 0;
      room.things[o.label].points.forEach(function (point) {
        var p = room.project(cam, point);
        left = Math.min(left, p[0]); right = Math.max(right, p[0]);
        top = Math.min(top, p[1]); bottom = Math.max(bottom, p[1]);
      });
      left = Math.max(4, left - 5); right = Math.min(W - 4, right + 5); top -= 5; bottom += 5;
      set('boxRect', 'x', n(left)); set('boxRect', 'y', n(top));
      set('boxRect', 'width', n(right - left)); set('boxRect', 'height', n(bottom - top));
      var metres = Math.hypot(pos[0] - o.touch[0], pos[1] - o.touch[1], pos[2] - o.touch[2]);
      var tag = o.label + ' ' + metres.toFixed(1) + ' m', wide = tag.length * 6.5 + 13;
      if (nodes.boxText.textContent !== tag) nodes.boxText.textContent = tag;
      var tagLeft = Math.min(left, W - 4 - wide);
      set('boxTag', 'x', n(tagLeft)); set('boxTag', 'y', n(top)); set('boxTag', 'width', n(wide));
      set('boxText', 'x', n(tagLeft + 6)); set('boxText', 'y', n(top + 13.5));
    }

    var hand = null;
    fade('hand', t >= 12 ? 1 : 0);
    if (t >= 12) {
      var away = 1 - glide(t, 12, 13.6), grip = glide(t, 13.6, 14.2), axes = room.axes(cam);
      /* From the camera's right, down and back into the room's axes. */
      var toRoom = function (p) {
        var x = p[0] / 1000 + away * 0.06, y = -p[1] / 1000 - away * 0.34, z = p[2] / 1000 + away * 0.1;
        return [0, 1, 2].map(function (i) { return o.touch[i] + axes.right[i] * x + axes.up[i] * y + axes.back[i] * z; });
      };
      hand = { joints: REACH.map(function (p, i) { return toRoom(blend(p, GRIP[i], grip)); }), elbow: toRoom([150, 390, 190]) };
      var points = hand.joints.map(function (joint) { return room.project(cam, joint); });
      set('bones', 'd', BONES.map(function (bone) { return line(points, bone); }).join(''));
      set('joints', 'd', points.map(function (p) { return 'M' + n(p[0]) + ' ' + n(p[1]) + 'h.01'; }).join(''));
    }
    room.render(cam, { hand: hand, turn: 0 });
  }

  function drawRead(r) {
    var toBook = glide(r, 7.3, 8.5);
    var cam = aim(blend([-0.66, 0.98, -0.86], [0.095, 0.87, -0.86], toBook), blend([-0.68, 0.55, -1.12], [0.095, 0.446, -1.08], toBook));
    cam.yaw = mix(-0.06, 0, toBook);
    sway(cam, r, 1.2);

    var frosted = ramp(r, 14.5, 14.9);
    fade('stack', frosted);
    var blur = frosted ? 'blur(' + n(frosted * 9) + 'px)' : '';
    if (camera.style.filter !== blur) camera.style.filter = blur;
    camera.style.transform = frosted ? 'scale(' + (1 + frosted * 0.12) + ')' : ''; // keeps the blur's faded edge out of sight
    if (frosted < 1 || !drawRead.done) room.render(cam, { hand: null, turn: glide(r, 11.1, 12), gain: 1.4 });
    drawRead.done = frosted === 1;           // the blurred view behind the pages stays still

    var outlined = (r >= 8.6 && r < 11.1) || (r >= 12.1 && r < 14.5);
    var ready = (r >= 9.7 && r < 11.1) || r >= 12.7;
    fade('outline', outlined ? 1 : 0);
    if (outlined) set('outline', 'd', line(room.page.map(function (p) { return room.project(cam, p); }), [0, 1, 2, 3]) + 'z');
    set('outline', 'stroke', ready ? '#30D158' : '#FF9F0A');

    var flip = ramp(r, 18.6, 19);
    flip *= flip;
    set('flip', 'transform', 'translate(-115 0) scale(' + (1 - flip).toFixed(3) + ' 1) skewY(' + n(-14 * flip) + ') translate(115 0)');
    fade('flip', flip < 1 ? 1 : 0);
  }

  function drawControls(t, r, o, prev, next, reading) {
    /* Ring: Read Text and Find Objects sit side by side; the chosen one turns to 12 o'clock. */
    var turned = spring(ramp(t, 0.15, SWITCH)) - spring(ramp(t, READ + 0.15, READ + SWITCH));
    var findOn = t >= SWITCH && t < READ + SWITCH;
    var waiting = t >= 0.15 && t < SWITCH ? 1 : t >= READ + 0.15 && t < READ + SWITCH ? 0 : -1;
    for (var i = 0; i < 6; i++) {
      var p = polar((i - turned) * 60, RING);
      set('ring' + i, 'transform', 'translate(' + n(p[0]) + ' ' + n(p[1]) + ')');
      if (i > 1) continue;
      var on = (i === 1) === findOn;
      fade('ringOn' + i, on ? 1 : 0);
      fade('ringWait' + i, waiting === i ? 1 : 0);
      set('ringIcon' + i, 'color', on ? INK : BONE);
      if (on) set('glowDot', 'transform', 'translate(' + n(p[0]) + ' ' + n(p[1] + 8) + ')');
    }

    /* Arc: folds into the 12 o'clock cell and fans out again with the other feature's choices. */
    var category = 2 + (t >= 1.7 ? o : prev).slot;
    var mode = r >= 7.1 ? 1 : 0;
    for (var k = 0; k < ARC_COUNT; k++) {
      var isMode = k < 2;
      var opens = isMode ? READ + SWITCH : SWITCH, closes = isMode ? 0.15 : READ + 0.15;
      var delay = Math.abs(isMode ? k - 0.5 : k - 5) * 0.022;
      var since = t - opens - delay;
      var open = since >= 0 && (isMode || t < closes) ? spring(clamp01(since / 0.45)) : 0;
      if (isMode && t < closes) open = 1;
      if (t >= closes && t < closes + 0.17) open = 1 - ramp(t, closes, closes + 0.17);
      var spot = arcSpot(k);
      set('arc' + k, 'transform', 'translate(' + n(spot[0] * open) + ' ' + n(mix(-RING, spot[1], open)) + ') scale(' + mix(0.3, 1, open).toFixed(3) + ')');
      fade('arc' + k, clamp01(open * 1.5));
      var chosen = k === (isMode ? mode : category);
      fade('arcOn' + k, chosen ? 1 : 0);
      set('arcIcon' + k, 'color', chosen ? AMBER : BONE);
    }

    /* Centre: pause; bone play once the object is grabbed; amber play when pages are ready to read. */
    var grabbed = t >= GRAB && t < READ + 0.6;
    var pagesReady = reading && r >= 10.4 && r < 14.5;
    fade('centreOn', grabbed || pagesReady ? 1 : 0);
    set('centreOn', 'fill', pagesReady ? AMBER : BONE);
    fade('play', grabbed || pagesReady ? 1 : 0);
    fade('pause', grabbed || pagesReady ? 0 : 1);
    fade('save', reading ? ramp(r, 14.7, 14.9) : 0);

    /* Finger taps, from the dial's centre. */
    var taps = [[0, polar(60, RING)], [1.7, arcSpot(2 + o.slot)], [READ, polar(-60, RING)], [READ + 7.1, arcSpot(1)], [READ + 14.4, [0, 0]]];
    if (next) taps[2] = [CUT - 0.05, arcSpot(2 + next.slot)];
    var tapped = 0;
    taps.forEach(function (tap) {
      var d = t - tap[0];
      if (d < -0.35 || d > 0.35) return;
      tapped = d < 0 ? (d + 0.35) / 0.35 : 1 - d / 0.35;
      set('tap', 'cx', n(tap[1][0])); set('tap', 'cy', n(tap[1][1]));
      set('tap', 'r', n(mix(26, 17, tapped)));
    });
    fade('tap', tapped * 0.55);
  }

  var length = SCENES.reduce(function (sum, scene) {
    scene.start = sum;
    return sum + scene.to - scene.from;
  }, 0);

  function render(time) {
    var scene = SCENES.filter(function (s) { return s.start <= time % length; }).pop();
    var t = time % length - scene.start + scene.from;
    var o = OBJECTS[scene.o], hops = scene.to === CUT;
    /* The book stays on screen while the next scene's first tap turns the ring. */
    var reading = t < 0.6 || t >= READ + 0.6;
    var r = t < 0.6 ? t + LOOP - READ : t - READ;

    fade('find', reading ? 0 : 1);
    fade('read', reading ? 1 : 0);
    if (reading) {
      drawRead(r);
    } else {
      camera.style.filter = camera.style.transform = '';
      drawFind(t, o);
    }
    /* A short dip to black hides the jump to the next spot in the room. */
    var blink = Math.max(ramp(t, 0.4, 0.6) - ramp(t, 0.6, 0.85), ramp(t, READ + 0.4, READ + 0.6) - ramp(t, READ + 0.6, READ + 0.85));
    if (hops) blink = Math.max(blink, ramp(t, CUT - 0.2, CUT));
    if (scene.from === HOP) blink = Math.max(blink, 1 - ramp(t, HOP, HOP + 0.25));
    fade('blink', blink);
    fade('dim', 0.5 * glide(t, GRAB, GRAB + 0.6));
    drawControls(t, r, o, OBJECTS[scene.prev], hops ? OBJECTS[scene.next] : null, reading);
  }

  /* What the app says and when, in film time: [[seconds, words], ...] */
  function captions() {
    var out = [];
    SCENES.forEach(function (scene) {
      cues(OBJECTS[scene.o], OBJECTS[scene.prev]).forEach(function (cue) {
        if (cue[0] >= scene.from && cue[0] < scene.to) out.push([Math.round((cue[0] - scene.from + scene.start) * 100) / 100, cue[1]]);
      });
    });
    return out;
  }

  window.AppFilm = { length: length, render: render, captions: captions };
})();
