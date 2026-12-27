/* The phone in the demo (demo.html): the living room from the hero video, live, with the TaskSight app
 * drawn over it. The sizes, colours, icons, camera and hand come from tools/app-video/app-screen.js,
 * which films that video; keep the two alike.
 *
 * DemoScreen(stage) returns { show(view) }, where view.status is 'idle', 'finding' (running) or 'found'
 * and the rest depends on view.feature. For 'find':
 *   key ......... what to find, by its detector label ('cup')
 *   relative .... its bearing from where the phone faces, in degrees; negative is left
 *   distance .... metres
 * For 'read':
 *   mode ........ 'live' or 'book'
 *   x ........... where the phone is along the coffee table, in metres: the parcel is at PARCEL, the book's page at PAGE
 *   far ......... how far back it is held, 0 (reading distance) to 1
 *   turn ........ 1 once the book's page is turned
 *   outline ..... '', 'seen' (orange) or 'ready' (green): the frame around the page
 *   ready ....... the pages are saved and Play would read them
 *   stack ....... 0, or the saved page being read aloud, shown over the frosted camera
 * It is only a picture: the page says the same things in words. Without WebGL 2 the app is drawn over
 * the stage's own background. */
window.DemoScreen = function (stage) {
  'use strict';

  var W = 393, H = 838;                      // the app's screen, in points
  var AMBER = '#FFC24A', INK = '#1D1404', BONE = '#F3EEE4', MINT = '#00DAC3';
  var DIAL = { x: W / 2, y: H - 152 }, RING = 75.34, ARC = 170, ARC_STEP = 21;
  var FOCAL = 700;                           // the camera's lens, in points
  var AIM = Math.atan((H / 2 - 312) / FOCAL); // aims low, so things sit above the dial
  var MOVE = 400, GRAB = 900;                // ms: a turn or a step; the hand's reach

  /* ---------- Icons, 24 x 24, stroked ---------- */
  var ICONS = {
    read: '<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 8.5h10M7 12h10M7 15.5h6"/>',
    find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
    live: '<path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-8l-4 3.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4z"/><path d="M7 9v3h2l2.5 2V7L9 9zM14 8.8a2.6 2.6 0 0 1 0 3.4M16.3 7.2a5 5 0 0 1 0 6.6"/>',
    book: '<path d="M12 6.5C10 4.8 6.5 4.5 2.5 5v13.5c4-.5 7.5-.2 9.5 1.5 2-1.7 5.5-2 9.5-1.5V5c-4-.5-7.5-.2-9.5 1.5zM12 6.5V20"/>',
    glasses: '<circle cx="6.5" cy="14" r="4"/><circle cx="17.5" cy="14" r="4"/><path d="M10.5 13.3c1-.8 2-.8 3 0M2.5 13 4.5 6.5M21.5 13l-2-6.5"/>',
    microwave: '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18.5 9v.1M18.5 12v.1M18.5 15v.1"/>',
    chair: '<path d="M7 3h10v9H7zM5.5 12h13v3.5h-13zM7 15.5V21M17 15.5V21"/>',
    toilet: '<path d="M5 3h5v8H5zM5 11h14c0 3.5-2.5 5.5-5.5 6l.5 4H7l.5-4.5C6 15.5 5 13.5 5 11z"/>',
    backpack: '<path d="M6 21V10a6 6 0 0 1 12 0v11zM9.5 4.5V3h5v1.5M9 10h6M8.5 21v-6h7v6"/>',
    cup: '<path d="M4 6h12v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM16 8.5h2a2.5 2.5 0 0 1 2.5 2.5v1a3 3 0 0 1-3 3H16"/>',
    'switch panel': '<rect x="5" y="2.5" width="14" height="19" rx="2"/><rect x="9.5" y="7.5" width="5" height="9" rx="1"/><path d="M9.5 12h5"/>',
    info: '<path d="M12 10.5V18M10 10.5h2M10 18h4"/><path d="M12 6v.1" stroke-width="3"/>',
    layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5z" fill="currentColor"/><path d="m3 12 9 4.5 9-4.5M3 16.3l9 4.5 9-4.5"/>',
    library: '<path d="M4 4h4v16H4zM9.5 6h4v14h-4zM15 6.5l3.8-1 3.2 13.7-3.8 1z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke-width="1"/>',
    play: '<path d="M7.5 4.5v15l12-7.5z" fill="currentColor"/>'
  };
  function icon(name, size) {
    return '<g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ' +
      'transform="scale(' + size / 24 + ') translate(-12 -12)">' + ICONS[name] + '</g>';
  }

  /* ---------- The 7 things to find ----------
   * at: its middle. touch: where the hand lands. from, to: the line the camera walks along. */
  var OBJECTS = {
    cup: { at: [-0.27, 0.48, -1.38], touch: [-0.25, 0.525, -1.345], from: [0.35, 1.4, 1.0], to: [-0.2, 0.82, -0.98] },
    glasses: { at: [1.03, 0.55, -2.62], touch: [1.05, 0.56, -2.585], from: [0.85, 1.4, -0.3], to: [1.03, 0.93, -2.24] },
    backpack: { at: [-1.72, 0.27, -2.28], touch: [-1.7, 0.45, -2.2], from: [-1.1, 1.4, 0.3], to: [-1.6, 0.92, -1.76] },
    'switch panel': { at: [1.5, 1.15, -3.19], touch: [1.5, 1.14, -3.175], from: [1.2, 1.4, -0.8], to: [1.5, 1.24, -2.66] },
    chair: { at: [-2.2, 0.55, -0.33], touch: [-1.99, 0.85, -0.38], from: [0.6, 1.4, 0.6], to: [-1.45, 1.2, -0.16] },
    microwave: { at: [2.85, 1.05, -1.3], touch: [2.7, 1.06, -1.2], from: [0.7, 1.4, -0.2], to: [2.1, 1.28, -1.2] },
    toilet: { at: [2.3, 0.45, -4.5], touch: [2.33, 0.42, -4.2], from: [2.1, 1.4, -1.6], to: [2.3, 0.88, -3.7] }
  };
  var PARCEL = -0.67, PAGE = 0.095;          // where the things to read are, along the table
  var ARC_KEYS = ['glasses', 'microwave', 'chair', 'toilet', 'backpack', 'cup', 'switch panel'];

  /* ---------- Hand: MediaPipe's 21 joints ----------
   * Millimetres from where it touches, as the camera sees it: right, down, towards the viewer. */
  var REACH = [[56, 160, 95], [22, 136, 92], [-6, 110, 78], [-24, 84, 60], [-34, 62, 44], [14, 82, 52], [4, 46, 34], [-1, 22, 22], [-4, 2, 14], [35, 76, 50], [31, 34, 30], [28, 8, 16], [26, -14, 8],
    [54, 80, 50], [55, 42, 32], [55, 18, 18], [54, -3, 10], [71, 90, 52], [77, 62, 38], [79, 43, 28], [80, 26, 20]];
  var GRIP = [[62, 150, 80], [26, 128, 80], [-4, 100, 68], [-26, 74, 48], [-38, 50, 28], [20, 68, 48], [6, 34, 36], [-12, 22, 22], [-29, 21, 10], [40, 64, 46], [30, 26, 38], [10, 9, 24], [-12, 7, 11],
    [58, 70, 44], [54, 34, 40], [36, 17, 28], [15, 14, 15], [72, 84, 42], [75, 52, 40], [61, 35, 31], [42, 30, 20]];
  var BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];

  /* ---------- Helpers ---------- */
  function n(value) { return value.toFixed(1); }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function blend(a, b, k) { return a.map(function (x, i) { return mix(x, b[i], k); }); }
  function glide(t, from, to) { var x = clamp01((t - from) / (to - from)); return x * x * (3 - 2 * x); }
  function shortWay(degrees) { return ((degrees + 180) % 360 + 360) % 360 - 180; }
  function polar(degrees, radius) {
    var a = degrees * Math.PI / 180;
    return [radius * Math.sin(a), -radius * Math.cos(a)];
  }
  function move(spot) { return 'transform="translate(' + n(spot[0]) + ' ' + n(spot[1]) + ')"'; }

  /* ---------- Drawing ---------- */
  function stops(id, list) {
    return '<linearGradient id="as-' + id + '" x2="0" y2="1">' + list.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>';
    }).join('') + '</linearGradient>';
  }
  /* The ring: Read Text, Find Objects and four empty cells. turnDial() puts the chosen feature at 12 o'clock. */
  var ring = ['read', 'find'].map(function (name) {
    return '<g class="as-cell" data-ring="' + name + '"><circle r="35" class="as-glass"/><circle r="35" fill="' + AMBER + '"/>' + icon(name, 30) + '</g>';
  }).join('');
  for (var empty = 0; empty < 4; empty++) ring += '<circle class="as-cell" data-ring="" r="35" fill="#F2ECE0" fill-opacity=".09"/>';
  /* The arc: Read Text's modes or Find Objects' categories, whichever is chosen. */
  function arcCell(feature, key, spot) {
    return '<g class="as-cell" data-of="' + feature + '" data-key="' + key + '" data-at="' + spot.map(n).join('px,') + 'px"><circle r="28" class="as-glass"/><circle r="26.6" fill="none" stroke="' + AMBER + '" stroke-width="2.75"/>' + icon(key, 25) + '</g>';
  }
  var arc = ['live', 'book'].map(function (key, i) { return arcCell('read', key, polar((i - 0.5) * ARC_STEP, ARC)); }).join('') +
    ARC_KEYS.map(function (key, i) { return arcCell('find', key, polar((i - 3) * ARC_STEP, ARC)); }).join('');
  function page(number, title, lines) {
    var out = '<rect x="-115" y="-154" width="230" height="308" rx="4" fill="#FBF7EE"/><text x="-90" y="-104" font-size="27" font-weight="700">' + title + '</text>';
    lines.forEach(function (words, i) { out += '<text x="-90" y="' + (-62 + i * 27) + '" font-size="20">' + words + '</text>'; });
    for (var y = 34; y < 120; y += 17) out += '<path d="M-90 ' + y + 'h' + (y > 100 ? 96 : 178) + '" stroke="#3A342A" stroke-opacity=".22" stroke-width="5"/>';
    return '<g fill="#2B261E" font-family="Georgia, serif">' + out + '<text y="140" font-size="12" text-anchor="middle">' + number + '</text></g>';
  }

  stage.insertAdjacentHTML('afterbegin', '<canvas aria-hidden="true"></canvas>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>' +
    stops('scrim', [[0, 'rgba(8,8,6,.45)'], [0.2, 'rgba(8,8,6,0)'], [0.5, 'rgba(8,8,6,0)'], [1, 'rgba(8,8,6,.6)']]) +
    stops('edge', [[0, 'rgba(255,255,255,.5)'], [0.5, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,.26)']]) +
    '<radialGradient id="as-glow"><stop offset="0" stop-color="' + AMBER + '" stop-opacity=".45"/><stop offset=".42" stop-color="' + AMBER + '" stop-opacity=".45"/><stop offset=".61" stop-color="' + AMBER + '" stop-opacity=".22"/><stop offset=".81" stop-color="' + AMBER + '" stop-opacity=".07"/><stop offset="1" stop-color="' + AMBER + '" stop-opacity="0"/></radialGradient>' +
    '</defs><rect id="as-blink" width="' + W + '" height="' + H + '"/>' +
    '<path id="as-outline" fill="none" stroke-width="3" stroke-linejoin="round"/>' +
    '<g id="as-stack"><rect width="' + W + '" height="' + H + '" fill="#1E1D19" fill-opacity=".62"/><g transform="translate(' + W / 2 + ' 311)">' +
      '<g transform="translate(-8 -6) rotate(-4)"><rect x="-116" y="-155" width="232" height="310" rx="10" fill="#0A0905" opacity=".5"/><rect x="-115" y="-154" width="230" height="308" rx="10" fill="#E6DFD0"/></g>' +
      page(2, 'To finish', ['Simmer for twenty', 'minutes, then add', 'lemon.']) + '<g id="as-flip">' + page(1, 'Lentil soup', ['Rinse one cup of', 'red lentils.']) + '</g></g></g>' +
    '<g id="as-box"><rect id="as-boxRect" rx="8" fill="none" stroke="' + MINT + '" stroke-width="3"/><rect id="as-boxTag" height="19" rx="4" fill="' + MINT + '"/><text id="as-boxText" font-size="12" font-weight="700" fill="#000"></text></g>' +
    '<g id="as-hand"><path id="as-bones" class="as-finger" stroke="' + AMBER + '" stroke-opacity=".85" stroke-width="2"/><path id="as-joints" class="as-finger" stroke="' + AMBER + '" stroke-width="5"/></g>' +
    '<rect id="as-dim" width="' + W + '" height="' + H + '"/>' +

    /* The app's controls */
    '<rect width="' + W + '" height="' + H + '" fill="url(#as-scrim)"/>' +
    '<g fill="#FFF" font-size="16" font-weight="600"><text x="50" y="38">9:41</text><rect x="318" y="26" width="24" height="12" rx="3.5" fill="none" stroke="#FFF" stroke-opacity=".5"/><rect x="320" y="28" width="17" height="8" rx="2"/></g>' +
    '<g transform="translate(' + W / 2 + ' 94)"><rect x="-97" y="-31" width="194" height="62" rx="31" class="as-glass"/><rect x="-93" y="-27" width="94" height="54" rx="27" fill="#FFF" fill-opacity=".13"/>' +
      '<g color="' + AMBER + '" transform="translate(-46 -7)">' + icon('layers', 23) + '</g><g color="' + BONE + '" transform="translate(46 -7)">' + icon('library', 23) + '</g>' +
      '<g font-size="10.5" font-weight="600" text-anchor="middle"><text x="-46" y="19" fill="' + AMBER + '">Features</text><text x="46" y="19" fill="' + BONE + '">Library</text></g></g>' +
    '<g transform="translate(' + (W - 38) + ' 94)" color="' + BONE + '"><circle r="24" class="as-glass"/>' + icon('info', 24) + '</g>' +
    '<g id="as-save" transform="translate(' + W / 2 + ' 438)"><rect x="-34" y="-17" width="68" height="34" rx="17" fill="' + AMBER + '"/><text y="5.5" text-anchor="middle" font-size="15" font-weight="600" fill="' + INK + '">Save</text></g>' +
    '<g transform="translate(' + DIAL.x + ' ' + DIAL.y + ')"><circle cy="' + (8 - RING) + '" r="57" fill="url(#as-glow)"/>' + ring +
      '<rect x="-11" y="-129" width="22" height="3" rx="1.5" fill="' + AMBER + '"/>' +
      '<circle r="35" class="as-glass"/><g id="as-pause" color="' + BONE + '">' + icon('pause', 30) + '</g>' +
      '<g id="as-play" color="' + INK + '"><circle id="as-playOn" r="35"/>' + icon('play', 30) + '</g>' +
      arc + '</g></svg>');

  var nodes = {};
  stage.querySelectorAll('[id^="as-"]').forEach(function (node) { nodes[node.id.slice(3)] = node; });
  var arcCells = stage.querySelectorAll('[data-key]'), ringCells = stage.querySelectorAll('[data-ring]');
  var camera = stage.querySelector('canvas');
  var room = window.LivingRoom(camera, W, H, FOCAL);

  function set(id, attributes) {
    Object.keys(attributes).forEach(function (name) { nodes[id].setAttribute(name, attributes[name]); });
  }
  function fade(id, value) { set(id, { opacity: value.toFixed(2), display: value > 0.004 ? 'inline' : 'none' }); }
  function line(points, indices) {
    return indices.map(function (i, k) { return (k ? 'L' : 'M') + n(points[i][0]) + ' ' + n(points[i][1]); }).join('');
  }

  /* ---------- Camera ---------- */
  /* How far along from -> to the camera is `distance` from the object: 0 at `from`, 1 at `to`.
   * It stops at `to`, 0.5 to 0.7 m away, where the whole object and the hand still fit the screen. */
  function along(o, distance) {
    var a = 0, b = 0, c = -distance * distance;
    o.from.forEach(function (x, i) {
      var step = o.to[i] - x, gap = x - o.touch[i];
      a += step * step; b += step * gap; c += gap * gap;
    });
    return Math.min(1, (-b - Math.sqrt(Math.max(0, b * b - a * c))) / a);
  }
  /* Where to point the camera so `target` sits above the dial. */
  function aim(pos, target) {
    var dx = target[0] - pos[0], dy = target[1] - pos[1], dz = target[2] - pos[2];
    return { pos: pos, yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) - AIM };
  }
  function look(o, distance, relative) {
    var walk = along(o, distance), aside = shortWay(relative) * Math.PI / 180;
    var cam = aim(blend(o.from, o.to, walk), blend(o.at, o.touch, 0.5 * clamp01(walk)));
    cam.yaw -= aside;
    /* Looks up while searching. Two turns (24 degrees) off must put even a near object out of view, as js/demo.js says. */
    cam.pitch = mix(cam.pitch, -0.2 - AIM * 0.5, clamp01(Math.abs(aside) * 3.2 - 0.5));
    return cam;
  }

  /* Over the coffee table, leaning back a little when held far away. */
  function lookDown(x, far) {
    var k = clamp01((x - PARCEL) / (PAGE - PARCEL));
    var cam = aim([x, mix(0.98, 0.87, k) + far * 0.28, -0.86 + far * 0.24], [x, mix(0.55, 0.446, k), mix(-1.12, -1.08, k)]);
    cam.yaw = mix(-0.06, 0, k);
    return cam;
  }

  /* ---------- One frame ---------- */
  /* find: { key, relative, distance, grab: 0..1 }. read: { mode, x, far, turn, frost, flip: 0..1, outline }. Both: { feature, blink: 0..1 } */
  var now = null, from = null, to = null;
  var began = 0, lasts = 0, frame = 0;

  function drawBox(cam, o) {
    var middle = room.project(cam, o.at);
    var seen = Math.abs(shortWay(now.relative)) < 60 && middle[0] > 0 && middle[0] < W;
    fade('box', seen ? 1 : 0);
    if (!seen) return;
    var left = W, top = H, right = 0, bottom = 0;
    room.things[now.key].points.forEach(function (point) {
      var p = room.project(cam, point);
      left = Math.min(left, p[0]); right = Math.max(right, p[0]);
      top = Math.min(top, p[1]); bottom = Math.max(bottom, p[1]);
    });
    left = Math.max(4, left - 5); right = Math.min(W - 4, right + 5); top -= 5; bottom += 5;
    var tag = now.key + ' ' + now.distance.toFixed(1) + ' m', wide = tag.length * 6.5 + 13, tagLeft = Math.min(left, W - 4 - wide);
    set('boxRect', { x: n(left), y: n(top), width: n(right - left), height: n(bottom - top) });
    set('boxTag', { x: n(tagLeft), y: n(top), width: n(wide) });
    set('boxText', { x: n(tagLeft + 6), y: n(top + 13.5) });
    nodes.boxText.textContent = tag;
  }

  /* The hand comes up from below and closes on the object. Returns it for the room to draw. */
  function drawHand(cam, o) {
    fade('hand', now.grab > 0 ? 1 : 0);
    if (!now.grab) return null;
    var away = 1 - glide(now.grab, 0, 0.7), grip = glide(now.grab, 0.6, 1), axes = room.axes(cam);
    /* From the camera's right, down and back into the room's axes. */
    function toRoom(p) {
      var x = p[0] / 1000 + away * 0.06, y = -p[1] / 1000 - away * 0.34, z = p[2] / 1000 + away * 0.1;
      return o.touch.map(function (t, i) { return t + axes.right[i] * x + axes.up[i] * y + axes.back[i] * z; });
    }
    var joints = REACH.map(function (p, i) { return toRoom(blend(p, GRIP[i], grip)); });
    var points = joints.map(function (joint) { return room.project(cam, joint); });
    set('bones', { d: BONES.map(function (bone) { return line(points, bone); }).join('') });
    set('joints', { d: points.map(function (p) { return 'M' + n(p[0]) + ' ' + n(p[1]) + 'h.01'; }).join('') });
    return { joints: joints, elbow: toRoom([150, 390, 190]) };
  }

  function drawRead() {
    var cam = lookDown(now.x, now.far);
    fade('outline', now.outline ? 1 : 0);
    set('outline', {
      d: line(room.page.map(function (p) { return room.project(cam, p); }), [0, 1, 2, 3]) + 'z',
      stroke: now.outline === 'ready' ? '#30D158' : '#FF9F0A'
    });
    fade('stack', now.frost);
    fade('save', now.frost);
    /* The camera blurs behind the saved pages; scaling keeps the blur's faded edge out of sight. */
    camera.style.filter = now.frost ? 'blur(' + n(now.frost * 9) + 'px)' : '';
    camera.style.transform = now.frost ? 'scale(' + (1 + now.frost * 0.12) + ')' : '';
    var flip = now.flip * now.flip;
    set('flip', { transform: 'translate(-115 0) scale(' + (1 - flip).toFixed(3) + ' 1) skewY(' + n(-14 * flip) + ') translate(115 0)' });
    fade('flip', flip < 1 ? 1 : 0);
    room.render(cam, { hand: null, turn: now.turn, gain: 1.4 });
    ['box', 'hand', 'dim'].forEach(function (id) { fade(id, 0); });
    fade('blink', now.blink);
  }

  function draw() {
    if (!now) return;
    if (now.feature === 'read') { drawRead(); return; }
    ['outline', 'stack', 'save'].forEach(function (id) { fade(id, 0); });
    camera.style.filter = camera.style.transform = '';
    var o = OBJECTS[now.key], cam = look(o, now.distance, now.relative);
    drawBox(cam, o);
    room.render(cam, { hand: drawHand(cam, o), turn: 0 });
    fade('dim', 0.5 * glide(now.grab, 0.6, 1));
    fade('blink', now.blink);
  }

  function tick(time) {
    var k = lasts ? clamp01((time - began) / lasts) : 1, eased = glide(k, 0, 1);
    now = to.feature === 'read' ? {
      feature: 'read', mode: to.mode, outline: to.outline,
      x: mix(from.x, to.x, eased), far: mix(from.far, to.far, eased), turn: mix(from.turn, to.turn, eased),
      frost: mix(from.frost, to.frost, eased), flip: mix(from.flip, to.flip, k),
      blink: from.blink * (1 - eased)
    } : {
      feature: 'find',
      key: to.key,
      relative: from.relative + shortWay(to.relative - from.relative) * eased,
      distance: mix(from.distance, to.distance, eased),
      grab: to.grab ? mix(from.grab, 1, k) : 0,
      blink: from.blink * (1 - eased)
    };
    draw();
    frame = k < 1 ? requestAnimationFrame(tick) : 0;
  }

  /* Turns the ring to the chosen feature and fans out its choices; the others fold in behind it. */
  function turnDial(feature, key) {
    ringCells.forEach(function (cell, i) {
      var spot = polar((i - (feature === 'find' ? 1 : 0)) * 60, RING), name = cell.getAttribute('data-ring');
      cell.style.transform = 'translate(' + n(spot[0]) + 'px,' + n(spot[1]) + 'px)';
      if (!name) return;
      cell.setAttribute('color', name === feature ? INK : BONE);
      cell.children[1].setAttribute('display', name === feature ? 'inline' : 'none');
    });
    arcCells.forEach(function (cell) {
      var open = cell.getAttribute('data-of') === feature, chosen = cell.getAttribute('data-key') === key;
      cell.style.transform = open ? 'translate(' + cell.getAttribute('data-at') + ')' : 'translate(0,' + n(-RING) + 'px) scale(.3)';
      cell.style.opacity = open ? 1 : 0;
      cell.setAttribute('color', chosen ? AMBER : BONE);
      cell.children[1].setAttribute('display', chosen ? 'inline' : 'none');
    });
  }

  function show(view) {
    var found = view.status === 'found', reading = view.feature === 'read';
    to = reading ? {
      feature: 'read', mode: view.mode, x: view.x, far: view.far, turn: view.turn, outline: view.outline,
      frost: view.stack ? 1 : 0, flip: view.stack === 2 ? 1 : 0
    } : { feature: 'find', key: view.key, relative: view.relative, distance: view.distance, grab: found ? 1 : 0 };
    turnDial(view.feature, reading ? view.mode : view.key);
    var playing = view.status !== 'finding' || view.ready;
    fade('pause', playing ? 0 : 1);
    fade('play', playing ? 1 : 0);
    set('playOn', { fill: view.ready ? AMBER : BONE });

    cancelAnimationFrame(frame);
    /* Another object, or something else to read, is elsewhere in the room: jump there behind a short dip to black, as in the video. */
    var jump = !now || now.feature !== to.feature || now.key !== to.key || now.mode !== to.mode;
    if (jump) {
      from = Object.assign({}, to, { blink: now ? 1 : 0 });
      if (!reading) from.grab = 0;
    } else {
      from = now;
    }
    var slow = found && !reading || !jump && reading && now.turn !== to.turn;
    lasts = !now || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : slow ? GRAB : MOVE;
    began = performance.now();
    tick(began);
  }

  /* While the 3D context is lost the canvas is blank, so the stage's background shows instead. */
  camera.addEventListener('webglcontextlost', function () { camera.style.visibility = 'hidden'; });
  camera.addEventListener('webglcontextrestored', function () { camera.style.visibility = ''; draw(); });
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(stage);
  else window.addEventListener('resize', draw);

  return { show: show };
};
