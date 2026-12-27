/* A small 3D living room for the camera view in the hero phone's film (tools/app-video) and the demo (demo-screen.js).
 * Plain WebGL 2, no dependencies. Metres, y up; the room is x -3.2..3.2, z -3.2..2.6, with a
 * bathroom behind the back wall. Sunlight comes through the window on the left wall.
 *
 * LivingRoom(canvas, width, height, focal) returns, in the units of the width x height screen:
 *   things ................ the 7 objects, by name: { points } (for the box around them)
 *   page .................. corners of the book's right-hand page
 *   render(cam, state) .... cam { pos, yaw, pitch }; state { hand: joints or null, turn: 0..1, gain: exposure }
 *   project(cam, point) ... [x, y, depth] */
window.LivingRoom = function (canvas, WIDTH, HEIGHT, FOCAL) {
  'use strict';

  /* Materials, read by the fragment shader */
  var PLAIN = 0, FLOOR = 1, CLOTH = 2, WOOD = 3, GLOSS = 4, GLOW = 5, TILE = 6, RUG = 7, SKIN = 8, IMAGE = 9;

  /* ---------- Vectors ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function unit(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function multiply(a, b) {
    var out = new Float32Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) for (var k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
    return out;
  }
  function viewMatrix(pos, right, up, back) {
    return new Float32Array([right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0,
      -dot(right, pos), -dot(up, pos), -dot(back, pos), 1]);
  }
  function hex(color) { return [1, 3, 5].map(function (i) { return parseInt(color.substr(i, 2), 16) / 255; }); }

  /* ---------- Mesh builder ---------- */
  function Mesh() { this.data = []; this.index = []; this.count = 0; }
  var mesh = new Mesh();
  var frames = [];                           // nested placements: move, turn about y, tilt about x

  function place(p, isNormal) {
    for (var i = frames.length - 1; i >= 0; i--) {
      var f = frames[i];
      var y = p[1] * f.cx - p[2] * f.sx, z = p[1] * f.sx + p[2] * f.cx;
      p = [p[0] * f.cy + z * f.sy, y, -p[0] * f.sy + z * f.cy];
      if (!isNormal) p = [p[0] + f.at[0], p[1] + f.at[1], p[2] + f.at[2]];
    }
    return p;
  }
  function at(pos, turn, draw, tilt) {
    frames.push({ at: pos, cy: Math.cos(turn), sy: Math.sin(turn), cx: Math.cos(tilt || 0), sx: Math.sin(tilt || 0) });
    draw();
    frames.pop();
  }
  function vertex(p, n, color, mat, u, v) {
    p = place(p); n = unit(place(n, true));
    mesh.data.push(p[0], p[1], p[2], n[0], n[1], n[2], color[0], color[1], color[2], mat, u || 0, v || 0);
    return mesh.count++;
  }
  /* A grid of points; point(i, j) gives [position, normal]. */
  function grid(rows, cols, point, color, mat) {
    var first = mesh.count;
    for (var i = 0; i <= rows; i++) for (var j = 0; j <= cols; j++) {
      var pn = point(i, j);
      vertex(pn[0], pn[1], color, mat);
    }
    for (i = 0; i < rows; i++) for (j = 0; j < cols; j++) {
      var a = first + i * (cols + 1) + j, b = a + cols + 1;
      mesh.index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  /* Box with rounded edges, centred on `c`. */
  function box(c, size, radius, color, mat) {
    color = hex(color);
    var h = [size[0] / 2, size[1] / 2, size[2] / 2];
    var r = Math.min(radius, h[0], h[1], h[2]) || 0.0005;
    function ticks(half) { return [-half, -half + r * 0.15, -half + r * 0.45, -half + r, half - r, half - r * 0.45, half - r * 0.15, half]; }
    for (var axis = 0; axis < 3; axis++) [-1, 1].forEach(function (side) {
      var ua = (axis + 1) % 3, va = (axis + 2) % 3, us = ticks(h[ua]), vs = ticks(h[va]);
      grid(7, 7, function (i, j) {
        var p = [0, 0, 0];
        p[axis] = side * h[axis]; p[ua] = us[i]; p[va] = vs[j];
        var inner = p.map(function (x, k) { return Math.max(-h[k] + r, Math.min(h[k] - r, x)); });
        var n = unit(sub(p, inner));
        return [[0, 1, 2].map(function (k) { return c[k] + inner[k] + n[k] * r; }), n];
      }, color, mat || PLAIN);
    });
  }
  /* Profile [radius, y] turned about the y axis; corners over about 40 degrees stay sharp. */
  function lathe(c, profile, color, mat, stretch, segments) {
    color = hex(color); stretch = stretch || [1, 1]; segments = segments || 32;
    var normals = profile.slice(1).map(function (p, i) { return unit([p[1] - profile[i][1], profile[i][0] - p[0], 0]); });
    function blend(a, b) { return b && dot(a, b) > 0.76 ? unit([a[0] + b[0], a[1] + b[1], 0]) : a; }
    normals.forEach(function (n, k) {
      var ends = [blend(n, normals[k - 1]), blend(n, normals[k + 1])];
      grid(1, segments, function (i, j) {
        var a = j / segments * Math.PI * 2, p = profile[k + i], m = ends[i], cos = Math.cos(a), sin = Math.sin(a);
        return [[c[0] + p[0] * cos * stretch[0], c[1] + p[1], c[2] + p[0] * sin * stretch[1]], [m[0] * cos / stretch[0], m[1], m[0] * sin / stretch[1]]];
      }, color, mat || PLAIN);
    });
  }
  /* Round-ended rod from a to b. */
  function rod(a, b, ra, rb, color, mat, sides) {
    if (typeof color === 'string') color = hex(color);
    sides = sides || 10;
    var dir = unit(sub(b, a)), side = unit(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), other = cross(dir, side);
    grid(7, sides, function (i, j) {
      var end = i > 3, r = end ? rb : ra, c = end ? b : a;
      var lat = (end ? i - 4 : i - 3) / 3 * Math.PI / 2, turn = j / sides * Math.PI * 2;
      var n = [0, 1, 2].map(function (k) { return Math.cos(lat) * (side[k] * Math.cos(turn) + other[k] * Math.sin(turn)) + Math.sin(lat) * dir[k]; });
      return [[c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n];
    }, color, mat || PLAIN);
  }
  function path(points, radius, color, mat) {
    for (var i = 1; i < points.length; i++) rod(points[i - 1], points[i], radius, radius, color, mat);
  }
  function arcPath(steps, point) {
    var out = [];
    for (var i = 0; i <= steps; i++) out.push(point(i / steps));
    return out;
  }
  /* Flat picture: corners top-left, top-right, bottom-right, bottom-left; cell of the image sheet. */
  function picture(corners, sheetCell) {
    var n = unit(cross(sub(corners[3], corners[0]), sub(corners[1], corners[0])));
    var u = (sheetCell % 4) / 4, v = Math.floor(sheetCell / 4) / 2, uv = [[0, 0], [0.25, 0], [0.25, 0.5], [0, 0.5]];
    var f = mesh.count;
    corners.forEach(function (p, i) { vertex(p, n, [1, 1, 1], IMAGE, u + uv[i][0], v + uv[i][1]); });
    mesh.index.push(f, f + 2, f + 1, f, f + 3, f + 2);
  }

  /* ---------- The room ---------- */
  var things = {}, contact = [];             // contact: boxes that darken the surface they stand on
  function thing(name, pos, turn, draw) {
    var from = mesh.data.length;
    at(pos, turn, draw);
    var all = [], points = [];
    for (var i = from; i < mesh.data.length; i += 12) all.push([mesh.data[i], mesh.data[i + 1], mesh.data[i + 2]]);
    var step = Math.max(1, Math.floor(all.length / 500));
    for (i = 0; i < all.length; i += step) points.push(all[i]);
    things[name] = { points: points };
  }
  function stands(x, y, z, w, d) { contact.push([x, y, z, w / 2, d / 2]); }

  var BOOK = { x: 0.02, y: 0.446, z: -1.08, w: 0.15, h: 0.21 };

  function shell() {
    var wall = '#E3DCCD', white = '#F3F0E8';
    box([0, -0.05, -1.2], [6.6, 0.1, 7.8], 0, '#A87C52', FLOOR);
    box([0, 2.65, -1.2], [6.6, 0.1, 7.8], 0, '#F4F1EA');
    box([-0.72, 1.3, -3.25], [5.14, 2.6, 0.1], 0, wall);                      // back wall, left of the door
    box([2.97, 1.3, -3.25], [0.54, 2.6, 0.1], 0, wall);
    box([2.275, 2.35, -3.25], [0.85, 0.5, 0.1], 0, wall);
    box([3.25, 1.3, -0.3], [0.1, 2.6, 5.9], 0, wall);
    box([0, 1.3, 2.65], [6.5, 2.6, 0.1], 0, wall);
    /* Left wall around the window: z -1.6..0.4, y 0.95..2.2 */
    box([-3.25, 0.475, -0.3], [0.1, 0.95, 5.9], 0, wall);
    box([-3.25, 2.4, -0.3], [0.1, 0.4, 5.9], 0, wall);
    box([-3.25, 1.575, -2.4], [0.1, 1.25, 1.6], 0, wall);
    box([-3.25, 1.575, 1.5], [0.1, 1.25, 2.2], 0, wall);
    [[-1.6, 0.05], [-0.6, 0.04], [0.4, 0.05]].forEach(function (b) { box([-3.22, 1.575, b[0]], [0.07, 1.27, b[1]], 0.005, white); });
    [0.95, 2.2].forEach(function (y) { box([-3.2, y, -0.6], [0.12, 0.05, 2.1], 0.008, white); });
    /* Skirting and door frame */
    box([-0.72, 0.05, -3.19], [5.14, 0.1, 0.02], 0.004, white);
    box([-3.19, 0.05, -0.3], [0.02, 0.1, 5.8], 0.004, white);
    [1.83, 2.72].forEach(function (x) { box([x, 1.06, -3.24], [0.08, 2.12, 0.15], 0.006, white); });
    box([2.275, 2.13, -3.24], [0.97, 0.08, 0.15], 0.006, white);
    /* Bathroom */
    box([2.35, 0.005, -4.1], [1.75, 0.012, 1.7], 0, '#C9CFCC', TILE);
    box([2.35, 1.3, -4.97], [1.8, 2.6, 0.1], 0, '#DCE6E2', TILE);
    box([1.5, 1.3, -4.1], [0.1, 2.6, 1.7], 0, '#DCE6E2', TILE);
    box([3.2, 1.3, -4.1], [0.1, 2.6, 1.7], 0, '#DCE6E2', TILE);
    /* Curtains */
    [[-1.95, 0.36], [0.72, 0.36]].forEach(function (c) {
      grid(1, 60, function (i, j) {
        var k = j / 60, a = k * Math.PI * 12;
        return [[-3.1 + Math.sin(a) * 0.028, 2.36 - i * 2.3, c[0] + (k - 0.5) * c[1] * 1.6], unit([1, 0, -Math.cos(a) * 0.95])];
      }, hex('#C9D4C2'), CLOTH);
    });
    rod([-3.1, 2.38, -2.35], [-3.1, 2.38, 1.1], 0.012, 0.012, '#4A3A2B', GLOSS);
  }

  function furniture() {
    box([-0.3, 0.008, -1.2], [2.5, 0.016, 1.75], 0.008, '#E6DECB', RUG);

    at([-0.3, 0, -2.68], 0, function () {                                     // sofa
      var c = '#6F8B74', d = '#7C9981';
      box([0, 0.24, 0], [2.0, 0.24, 0.86], 0.05, c, CLOTH);
      box([0, 0.52, -0.33], [1.94, 0.66, 0.22], 0.09, c, CLOTH);
      [-0.92, 0.92].forEach(function (x) { box([x, 0.38, 0.0], [0.19, 0.5, 0.88], 0.08, c, CLOTH); });
      [-0.41, 0.41].forEach(function (x) {
        box([x, 0.42, 0.08], [0.81, 0.17, 0.7], 0.06, d, CLOTH);
        at([x, 0.68, -0.17], 0, function () { box([0, 0, 0], [0.78, 0.42, 0.17], 0.08, d, CLOTH); }, -0.18);
      });
      at([-0.62, 0.66, 0.02], 0.35, function () { box([0, 0, 0], [0.4, 0.4, 0.13], 0.06, '#D9A25F', CLOTH); }, -0.3);
      at([0.6, 0.65, 0.02], -0.3, function () { box([0, 0, 0], [0.38, 0.38, 0.13], 0.06, '#EDE4D2', CLOTH); }, -0.3);
      [[-0.85, 0.33], [0.85, 0.33], [-0.85, -0.33], [0.85, -0.33]].forEach(function (p) { rod([p[0], 0.13, p[1]], [p[0], 0.02, p[1]], 0.025, 0.018, '#5A3D25', WOOD); });
    });
    stands(-0.3, 0, -2.68, 2.0, 0.86);

    at([-0.3, 0, -1.25], 0, function () {                                     // coffee table
      box([0, 0.415, 0], [1.25, 0.04, 0.66], 0.014, '#9C6C42', WOOD);
      box([0, 0.17, 0], [1.05, 0.02, 0.5], 0.008, '#8D5F39', WOOD);
      [[-0.55, 0.26], [0.55, 0.26], [-0.55, -0.26], [0.55, -0.26]].forEach(function (p) { rod([p[0], 0.39, p[1]], [p[0] * 1.03, 0.03, p[1] * 1.05], 0.024, 0.016, '#7E5432', WOOD); });
      box([-0.2, 0.195, 0.02], [0.3, 0.03, 0.22], 0.004, '#B7C7B0'); box([-0.18, 0.222, 0.02], [0.27, 0.025, 0.2], 0.004, '#D9A25F');
    });
    stands(-0.3, 0.016, -1.25, 1.1, 0.5);

    at([1.0, 0, -2.72], 0, function () {                                      // side table and lamp
      lathe([0, 0, 0], [[0, 0.5], [0.24, 0.5], [0.25, 0.51], [0.25, 0.52], [0.24, 0.53], [0, 0.53]], '#A87446', WOOD);
      rod([0, 0.5, 0], [0, 0.03, 0], 0.02, 0.02, '#3A342C', GLOSS);
      lathe([0, 0, 0], [[0.17, 0.0], [0.17, 0.012], [0, 0.03]], '#3A342C', GLOSS);
      lathe([-0.09, 0.53, -0.1], [[0.055, 0], [0.06, 0.02], [0.035, 0.1], [0.012, 0.16], [0.01, 0.26]], '#E9E2D2', GLOSS);
      lathe([-0.09, 0.53, -0.1], [[0.115, 0.23], [0.075, 0.42]], '#FFE2AE', GLOW);
    });
    stands(1.0, 0, -2.72, 0.32, 0.32); stands(0.91, 0.53, -2.82, 0.08, 0.08);

    at([-2.86, 0, -0.45], 0, function () {                                    // desk under the window
      box([0, 0.735, 0], [0.62, 0.035, 1.3], 0.01, '#A87446', WOOD);
      [[-0.26, 0.58], [0.26, 0.58], [-0.26, -0.58], [0.26, -0.58]].forEach(function (p) { rod([p[0], 0.71, p[1]], [p[0], 0.015, p[1]], 0.022, 0.016, '#7E5432', WOOD); });
      at([-0.05, 0.756, -0.02], 0.12, function () { box([0, 0.008, 0], [0.24, 0.014, 0.33], 0.005, '#9AA3A5', GLOSS); });
      lathe([-0.12, 0.753, 0.45], [[0, 0], [0.045, 0], [0.05, 0.09], [0.044, 0.09]], '#C56B48', GLOSS);
    });

    at([2.9, 0, -1.15], 0, function () {                                      // kitchen counter
      box([0, 0.44, 0], [0.56, 0.84, 2.0], 0.006, '#54705E');
      box([-0.01, 0.885, 0], [0.62, 0.04, 2.04], 0.008, '#EDE9E0', GLOSS);
      [-0.67, 0, 0.67].forEach(function (z) {
        box([-0.285, 0.46, z], [0.018, 0.72, 0.63], 0.006, '#5F7D69');
        rod([-0.315, 0.72, z - 0.08], [-0.315, 0.72, z + 0.08], 0.007, 0.007, '#C9A05A', GLOSS);
      });
      box([0.14, 1.62, 0], [0.28, 0.03, 1.8], 0.006, '#A87446', WOOD);
      [[-0.6, '#C56B48', 0.16], [-0.38, '#E9E2D2', 0.2], [-0.16, '#7A9E76', 0.14], [0.35, '#D9A25F', 0.18], [0.55, '#E9E2D2', 0.13]].forEach(function (jar) {
        lathe([0.13, 1.635, jar[0]], [[0, 0], [0.055, 0], [0.06, 0.02], [0.06, jar[2]], [0.03, jar[2] + 0.02], [0, jar[2] + 0.02]], jar[1], GLOSS);
      });
      lathe([0.02, 0.905, 0.72], [[0, 0], [0.06, 0], [0.12, 0.07], [0.11, 0.07], [0.05, 0.015], [0, 0.015]], '#F3EFE4', GLOSS);
      [[0, 0], [0.05, 0.03], [-0.045, 0.02]].forEach(function (p) { lathe([0.02 + p[0], 0.93, 0.72 + p[1]], [[0, 0], [0.03, 0.012], [0.036, 0.034], [0.026, 0.06], [0, 0.066]], '#D98A3C', GLOSS); });
    });
    stands(2.9, 0, -1.15, 0.56, 2.0); stands(2.92, 0.905, -0.43, 0.13, 0.13);

    at([-2.85, 0, 1.75], 0, function () {                                     // bookshelf
      [0.02, 0.42, 0.82, 1.22, 1.62].forEach(function (y) { box([0, y, 0], [0.3, 0.03, 0.9], 0.004, '#8D5F39', WOOD); });
      [-0.45, 0.45].forEach(function (z) { box([0, 0.82, z], [0.3, 1.64, 0.03], 0.004, '#8D5F39', WOOD); });
      var colors = ['#C56B48', '#E9E2D2', '#54705E', '#D9A25F', '#33473D', '#A9B8A4', '#7B3B25'];
      for (var shelf = 0; shelf < 4; shelf++) for (var b = 0; b < 11; b++) {
        var tall = 0.2 + ((b * 7 + shelf * 5) % 6) * 0.018;
        box([0.02, 0.035 + shelf * 0.4 + tall / 2, -0.38 + b * 0.055 + shelf * 0.02], [0.2, tall, 0.045], 0.004, colors[(b * 3 + shelf * 2) % 7]);
      }
    });

    at([-2.8, 0, -2.75], 0, function () {                                     // plant
      lathe([0, 0, 0], [[0, 0], [0.12, 0], [0.16, 0.3], [0.14, 0.3], [0.13, 0.26], [0, 0.26]], '#D8CDB8', PLAIN);
      for (var i = 0; i < 16; i++) {
        var a = i * 2.4, tip = 0.22 + (i % 5) * 0.045, high = 0.62 + (i % 7) * 0.12;
        (function (dx, dz) {
          grid(8, 2, function (k, j) {
            var s = k / 8, w = Math.sin(Math.pow(s, 1.3) * Math.PI) * 0.055 * (j - 1), r = s * s * tip;
            return [[dx * r - dz * w, 0.26 + (high - 0.26) * (s * 1.25 - s * s * 0.25), dz * r + dx * w], unit([-dx * 0.7 - dz * (j - 1) * 0.3, 0.8, -dz * 0.7 + dx * (j - 1) * 0.3])];
          }, hex(i % 3 ? '#4C7A50' : '#6B9A62'), CLOTH);
        })(Math.cos(a), Math.sin(a));
      }
    });
    stands(-2.8, 0, -2.75, 0.24, 0.24);

    /* Picture over the sofa */
    box([-0.3, 1.62, -3.185], [0.98, 0.72, 0.03], 0.006, '#5A4128', WOOD);
    picture([[-0.75, 1.94, -3.168], [0.15, 1.94, -3.168], [0.15, 1.3, -3.168], [-0.75, 1.3, -3.168]], 0);
  }

  function findables() {
    thing('cup', [-0.27, 0.435, -1.38], -0.5, function () {
      var g = '#3F7A55';
      lathe([0, 0, 0], [[0, 0], [0.03, 0], [0.037, 0.006], [0.041, 0.03], [0.042, 0.094], [0.0405, 0.097], [0.038, 0.094], [0.037, 0.02], [0, 0.014]], g, GLOSS);
      lathe([0, 0, 0], [[0.0375, 0.072], [0, 0.072]], '#4A2B18', GLOSS);
      path(arcPath(10, function (k) { var a = -1.35 + k * 2.7; return [0.036 + Math.cos(a) * 0.031, 0.051 + Math.sin(a) * 0.028, 0]; }), 0.0055, g, GLOSS);
    });
    stands(-0.27, 0.435, -1.38, 0.065, 0.065);

    thing('glasses', [1.03, 0.532, -2.6], 0.25, function () {
      var c = '#2A1C14';
      [-1, 1].forEach(function (s) {
        path(arcPath(20, function (k) {
          var a = k * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
          return [s * 0.036 + Math.sign(x) * Math.pow(Math.abs(x), 0.75) * 0.026, 0.024 + Math.sign(y) * Math.pow(Math.abs(y), 0.75) * 0.02, 0.02];
        }), 0.0026, c, GLOSS);
        path([[s * 0.062, 0.034, 0.02], [s * 0.068, 0.034, 0.012], [s * 0.066, 0.03, -0.075], [s * 0.062, 0.006, -0.115]], 0.0026, c, GLOSS);
      });
      path([[-0.011, 0.03, 0.02], [0, 0.034, 0.022], [0.011, 0.03, 0.02]], 0.0026, c, GLOSS);
    });
    stands(1.03, 0.53, -2.62, 0.1, 0.05);

    thing('backpack', [-1.72, 0, -2.3], 0.25, function () {
      at([0, 0.01, 0], 0, function () {
        box([0, 0.22, 0], [0.31, 0.44, 0.17], 0.08, '#C0633F', CLOTH);
        box([0, 0.15, 0.1], [0.25, 0.22, 0.08], 0.035, '#A95336', CLOTH);
        path(arcPath(10, function (k) { return [-0.135 + k * 0.27, 0.3 + Math.sin(k * Math.PI) * 0.09, 0.082 - Math.sin(k * Math.PI) * 0.012]; }), 0.004, '#4E2415', GLOSS);
        path([[-0.1, 0.225, 0.142], [0.1, 0.225, 0.142]], 0.004, '#4E2415', GLOSS);
        path(arcPath(8, function (k) { var a = k * Math.PI; return [-Math.cos(a) * 0.05, 0.43 + Math.sin(a) * 0.05, -0.02]; }), 0.009, '#7B3B25', CLOTH);
        [-1, 1].forEach(function (s) { path(arcPath(8, function (k) { return [s * (0.1 + Math.sin(k * Math.PI) * 0.045), 0.4 - k * 0.33, -0.09 - Math.sin(k * Math.PI) * 0.04]; }), 0.014, '#7B3B25', CLOTH); });
      }, -0.12);
    });
    stands(-1.72, 0, -2.3, 0.26, 0.17);

    thing('chair', [-2.25, 0, -0.35], Math.PI / 2 + 0.25, function () {        // its back faces the room
      var w = '#B07C4C';
      box([0, 0.45, 0], [0.43, 0.035, 0.42], 0.016, w, WOOD);
      box([0, 0.475, 0], [0.39, 0.03, 0.38], 0.015, '#6F8B74', CLOTH);
      [-0.18, 0.18].forEach(function (x) {
        rod([x, 0.44, -0.17], [x * 1.08, 0.015, -0.2], 0.018, 0.013, w, WOOD);
        rod([x * 1.08, 0.015, 0.22], [x, 0.45, 0.19], 0.013, 0.018, w, WOOD);
        rod([x, 0.45, 0.19], [x, 0.86, 0.25], 0.018, 0.015, w, WOOD);
      });
      [[0.83, 0.246, 0.09], [0.66, 0.22, 0.055]].forEach(function (b) { box([0, b[0], b[1]], [0.4, b[2], 0.024], 0.011, w, WOOD); });
    });
    stands(-2.25, 0, -0.35, 0.3, 0.3);

    thing('microwave', [2.92, 0.905, -1.3], -Math.PI / 2, function () {
      box([0, 0.15, 0], [0.5, 0.28, 0.36], 0.014, '#C4CAC9', GLOSS);
      box([-0.065, 0.15, 0.181], [0.35, 0.245, 0.012], 0.005, '#1B2022', GLOSS);
      box([-0.065, 0.15, 0.188], [0.27, 0.165, 0.004], 0.001, '#0B0E0F', GLOSS);
      rod([0.098, 0.06, 0.212], [0.098, 0.24, 0.212], 0.008, 0.008, '#E8ECEB', GLOSS);
      box([0.18, 0.235, 0.182], [0.09, 0.04, 0.006], 0.002, '#123B33', GLOW);
      for (var i = 0; i < 9; i++) box([0.152 + (i % 3) * 0.028, 0.18 - Math.floor(i / 3) * 0.034, 0.183], [0.02, 0.022, 0.006], 0.002, '#6B7577', GLOSS);
      box([0.18, 0.06, 0.183], [0.08, 0.03, 0.008], 0.003, '#8D9796', GLOSS);
      [-0.2, 0.2].forEach(function (x) { rod([x, 0.012, 0.13], [x, 0.004, 0.13], 0.012, 0.012, '#222222', PLAIN); });
    });
    stands(2.92, 0.905, -1.3, 0.34, 0.48);

    thing('switch panel', [1.5, 1.15, -3.2], 0, function () {
      box([0, 0, 0.005], [0.15, 0.09, 0.011], 0.004, '#FBFAF6', GLOSS);
      [-0.045, 0, 0.045].forEach(function (x, i) {
        box([x, 0, 0.0108], [0.035, 0.062, 0.002], 0.001, '#B8B1A4');
        at([x, 0, 0.012], 0, function () { box([0, 0, 0], [0.031, 0.058, 0.008], 0.003, '#FFFFFF', GLOSS); }, i === 1 ? 0.08 : -0.08);
      });
    });

    thing('toilet', [2.3, 0, -4.42], 0, function () {
      var c = '#F7F8F6';
      box([0, 0.57, -0.37], [0.4, 0.36, 0.17], 0.03, c, GLOSS);
      box([0, 0.765, -0.37], [0.43, 0.035, 0.195], 0.015, c, GLOSS);
      lathe([0, 0.79, -0.37], [[0.025, -0.01], [0.025, 0.002], [0, 0.004]], '#AEB8B3', GLOSS);
      lathe([0, 0, 0], [[0.115, 0], [0.105, 0.06], [0.1, 0.16], [0.135, 0.27], [0.18, 0.36], [0.185, 0.39], [0.15, 0.39], [0.1, 0.27], [0, 0.23]], c, GLOSS, [1, 1.3]);
      box([0, 0.2, -0.24], [0.2, 0.4, 0.2], 0.05, c, GLOSS);
      grid(6, 40, function (i, j) {                                           // seat
        var a = j / 40 * Math.PI * 2, b = i / 6 * Math.PI * 2, r = 0.163 + Math.cos(b) * 0.034;
        return [[r * Math.cos(a), 0.402 + Math.sin(b) * 0.012, r * Math.sin(a) * 1.28], [Math.cos(b) * Math.cos(a) * 0.4, Math.sin(b), Math.cos(b) * Math.sin(a) * 0.4]];
      }, hex('#FFFFFF'), GLOSS);
      at([0, 0.42, -0.24], 0, function () { lathe([0, 0.21, 0], [[0, -0.012], [0.185, -0.012], [0.192, 0], [0.185, 0.012], [0, 0.012]], c, GLOSS); }, 0);
    });
    stands(2.3, 0.011, -4.46, 0.24, 0.4);
    rod([2.95, 0.7, -4.3], [3.15, 0.7, -4.3], 0.008, 0.008, '#AEB8B3', GLOSS);
    rod([2.98, 0.7, -4.3], [3.09, 0.7, -4.3], 0.05, 0.05, '#FFFFFF', CLOTH);
  }

  function reading() {
    at([-0.68, 0.435, -1.12], 0.06, function () {                             // parcel
      box([0, 0.055, 0], [0.31, 0.11, 0.24], 0.004, '#C49A6A', CLOTH);
      box([0, 0.1105, 0], [0.05, 0.002, 0.241], 0.0008, '#DBBE93', GLOSS);
      picture([[-0.105, 0.1125, -0.075], [0.105, 0.1125, -0.075], [0.105, 0.1125, 0.075], [-0.105, 0.1125, 0.075]], 1);
    });
    stands(-0.68, 0.435, -1.12, 0.31, 0.24);
    box([BOOK.x, 0.44, BOOK.z], [0.312, 0.008, 0.222], 0.003, '#2D5B3D', CLOTH);  // open book
    [-1, 1].forEach(function (s) { box([BOOK.x + s * 0.0755, 0.4425, BOOK.z], [0.149, 0.007, 0.21], 0.002, '#F4EEDF'); });
    stands(BOOK.x, 0.435, BOOK.z, 0.31, 0.22);
    leaf(-1, 0, 2); leaf(1, 0, 4);
  }
  /* A page beside the spine: side -1 left, 1 right; lift is the turn, 0 flat to PI on the other side. */
  function leaf(side, lift, sheetCell) {
    var l = BOOK.x, y = BOOK.y + 0.0005, t = BOOK.z - BOOK.h / 2, b = BOOK.z + BOOK.h / 2;
    var ox = l + side * BOOK.w * Math.cos(lift), oy = y + BOOK.w * Math.sin(lift);
    var inner = [[l, y, t], [l, y, b]], outer = [[ox, oy, t], [ox, oy, b]];
    var a = side < 0 ? outer : inner, c = side < 0 ? inner : outer;
    picture([a[0], c[0], c[1], a[1]], sheetCell);
  }

  /* Pictures: painting, parcel label, left page, page 1, page 2, blank back of a page */
  function sheet() {
    var c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 2048;
    function cell(i, w, h, draw) {
      g.save();
      g.translate((i % 4) * 512, Math.floor(i / 4) * 1024);
      g.beginPath(); g.rect(0, 0, 512, 1024); g.clip();
      g.scale(512 / w, 1024 / h);
      draw(w, h);
      g.restore();
    }
    function words(text, x, y, font, color, align) {
      g.font = font; g.fillStyle = color || '#2B261E'; g.textAlign = align || 'left';
      g.fillText(text, x, y);
    }
    function sheetPage(i, title, lines, number) {
      cell(i, 230, 322, function (w, h) {
        g.fillStyle = '#FBF7EE'; g.fillRect(0, 0, w, h);
        words(title, 25, 52, '700 27px Georgia, serif');
        lines.forEach(function (line, k) { words(line, 25, 95 + k * 27, '20px Georgia, serif'); });
        g.fillStyle = 'rgba(58,52,42,.25)';
        for (var y = 192; y < 280; y += 17) g.fillRect(25, y, y > 260 ? 96 : 178, 5);
        words(number, w / 2, 305, '12px Georgia, serif', null, 'center');
      });
    }
    cell(0, 900, 640, function (w, h) {
      var sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#E8D9BD'); sky.addColorStop(1, '#F0C99A');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#E2875A'; g.beginPath(); g.arc(620, 240, 80, 0, 7); g.fill();
      [['#A9BFA2', 330, 60, 0.006], ['#6F9474', 420, 50, 0.009], ['#2D5B3D', 510, 40, 0.007]].forEach(function (hill, k) {
        g.fillStyle = hill[0]; g.beginPath(); g.moveTo(0, h);
        for (var x = 0; x <= w; x += 10) g.lineTo(x, hill[1] + Math.sin(x * hill[3] + k * 2) * hill[2]);
        g.lineTo(w, h); g.fill();
      });
    });
    cell(1, 420, 300, function (w, h) {
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#B5432C'; g.fillRect(0, 0, w, 84);
      words('FRAGILE', w / 2, 62, '800 60px Helvetica, Arial, sans-serif', '#FFF', 'center');
      words('This way up', 26, 140, '700 42px Helvetica, Arial, sans-serif');
      words('Leave with a neighbour', 26, 190, '32px Helvetica, Arial, sans-serif');
      g.fillStyle = '#1B1B1B';
      for (var x = 26, k = 0; x < 390; k++) { var bar = 2 + (k * 7 % 5) * 1.6; g.fillRect(x, 222, bar, 54); x += bar + 3 + (k * 3 % 4); }
    });
    sheetPage(2, 'Soups', ['For cold days and', 'full tables.'], '');
    sheetPage(3, 'Lentil soup', ['Rinse one cup of', 'red lentils.'], '1');
    sheetPage(4, 'To finish', ['Simmer for twenty', 'minutes, then add', 'lemon.'], '2');
    cell(5, 1, 1, function () { g.fillStyle = '#F3EDDE'; g.fillRect(0, 0, 1, 1); });
    return c;
  }

  shell(); furniture(); findables(); reading();

  /* ---------- Camera ---------- */
  function axes(cam) {
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    var forward = [sy * cp, sp, -cy * cp], right = [cy, 0, sy];
    return { right: right, up: cross(right, forward), back: [-forward[0], -forward[1], -forward[2]] };
  }
  function project(cam, p) {
    var a = axes(cam), d = sub(p, cam.pos), depth = Math.max(0.05, -dot(d, a.back));
    return [WIDTH / 2 + dot(d, a.right) / depth * FOCAL, HEIGHT / 2 - dot(d, a.up) / depth * FOCAL, depth];
  }

  var room = {
    things: things,
    page: [[0, -1], [1, -1], [1, 1], [0, 1]].map(function (c) { return [BOOK.x + c[0] * BOOK.w, BOOK.y, BOOK.z + c[1] * BOOK.h / 2]; }),
    axes: axes, project: project, render: function () {}
  };

  /* ---------- WebGL ---------- */
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return room;                      // the app's controls still run, over a plain background

  var VERTEX = '#version 300 es\n' +
    'layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in float aM; layout(location=4) in vec2 aT;' +
    'uniform mat4 uView; out vec3 vP, vN, vC; flat out int vM; out vec2 vT;' +
    'void main(){ vP=aP; vN=aN; vC=aC; vM=int(aM+.5); vT=aT; gl_Position=uView*vec4(aP,1.); }';
  var FRAGMENT = '#version 300 es\nprecision highp float; precision highp sampler2DShadow;' +
    'in vec3 vP, vN, vC; flat in int vM; in vec2 vT; out vec4 color;' +
    'uniform vec3 uEye, uSun; uniform float uGain; uniform mat4 uSunView; uniform sampler2DShadow uShadow; uniform sampler2D uSheet;' +
    'uniform vec3 uBoxAt[' + contact.length + ']; uniform vec2 uBoxHalf[' + contact.length + '];' +
    'float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }' +
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }' +
    'float sun(vec3 p, vec3 n){ vec4 q=uSunView*vec4(p+n*.018,1.); vec3 s=q.xyz*.5+.5; float sum=0.;' +
    ' for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) sum+=texture(uShadow, vec3(s.xy+vec2(x,y)*.0011, s.z-.0012)); return sum/9.; }' +
    'void main(){ vec3 n=normalize(gl_FrontFacing||vM!=' + CLOTH + '?vN:-vN), eye=normalize(uEye-vP), base=vC; float shine=0.; vec3 a=abs(n);' +
    ' vec2 flat2 = a.y>.6 ? vP.xz : a.x>a.z ? vP.zy : vP.xy;' +
    ' if(vM==' + FLOOR + '){ float row=floor(vP.x/.15), z=vP.z+hash(vec2(row,3.))*1.7; float plank=floor(z/1.5); float tone=hash(vec2(row,plank));' +
    '  float grain=noise(vec2(vP.x*70.,z*3.+tone*40.))*.6+noise(vec2(vP.x*190.,z*7.))*.4;' +
    '  base*=.8+.24*tone+.2*(grain-.5); float gap=min(min(fract(vP.x/.15),1.-fract(vP.x/.15))*.15, min(fract(z/1.5),1.-fract(z/1.5))*1.5); base*=.55+.45*smoothstep(.0,.0035,gap); shine=.16; }' +
    ' else if(vM==' + CLOTH + '){ base*=.93+.12*noise(flat2*380.)+.06*(noise(flat2*24.)-.5); }' +
    ' else if(vM==' + WOOD + '){ vec2 w=a.y>.6?vP.zx:a.x>a.z?vP.yz:vP.yx; base*=.84+.3*noise(vec2(w.x*85.,w.y*5.))*.7+.1*noise(vec2(w.x*240.,w.y*12.)); shine=.14; }' +
    ' else if(vM==' + GLOSS + ') shine=.55;' +
    ' else if(vM==' + TILE + '){ vec2 t=fract(flat2/vec2(.2,.1)+vec2(step(1.,mod(flat2.y/.1,2.))*.5,0.)); vec2 e=min(t,1.-t)*vec2(.2,.1); base*=.84+.16*smoothstep(.001,.004,min(e.x,e.y)); shine=.3; }' +
    ' else if(vM==' + RUG + '){ vec2 r=vec2(vP.x+.3, vP.z+1.2); float edge=min(1.25-abs(r.x),.875-abs(r.y)); float d=abs(fract(r.x*2.4+.5)-.5)+abs(fract(r.y*2.4+.5)-.5);' +
    '  if(edge<.12&&edge>.08) base=vec3(.42,.54,.43); else if(edge>.16) base=mix(base,vec3(.55,.66,.55),smoothstep(.035,.02,abs(d-.36))); base*=.86+.2*noise(vP.xz*230.); }' +
    ' else if(vM==' + IMAGE + ') base=texture(uSheet,vT).rgb;' +
    ' base=pow(base,vec3(2.2));' +
    /* The nearest wall, floor and furniture take some light away */
    ' float shade=1.; if(vP.z>-3.21){ vec3 lo=vP-vec3(-3.2,0.,-3.2), hi=vec3(3.2,2.6,2.6)-vP;' +
    '  shade*=mix(mix(.62,1.,smoothstep(0.,.45,min(lo.x,hi.x))),1.,a.x); shade*=mix(mix(.62,1.,smoothstep(0.,.45,min(lo.z,hi.z))),1.,a.z); shade*=mix(mix(.66,1.,smoothstep(0.,.4,min(lo.y,hi.y))),1.,a.y); }' +
    ' if(n.y>.8) for(int i=0;i<' + contact.length + ';i++){ vec3 b=uBoxAt[i]; if(abs(vP.y-b.y)>.03) continue; vec2 q=abs(vP.xz-b.xz)-uBoxHalf[i]; float size=min(uBoxHalf[i].x,uBoxHalf[i].y);' +
    '  float d=length(max(q,0.)); shade*=mix(.38,1.,smoothstep(-.1*size,min(.3,size*.9+.01),d)); }' +
    ' vec3 light=mix(vec3(.40,.35,.29),vec3(.60,.62,.64),n.y*.5+.5)*shade;' +
    ' vec3 toWindow=vec3(-3.1,1.6,-.6)-vP; float far=length(toWindow); light+=vec3(.78,.86,.95)*max(0.,dot(n,toWindow/far)*.75+.25)*1.5/(1.+.35*far*far)*shade*step(-3.21,vP.z);' +
    ' vec3 toLamp=vec3(.91,1.,-2.7)-vP; float near=length(toLamp); light+=vec3(1.,.72,.4)*max(0.,dot(n,toLamp/near)*.8+.2)*.32/(.12+near*near)*step(-3.21,vP.z)*shade;' +
    ' if(vP.z<-3.21){ vec3 up=vec3(2.35,2.3,-3.9)-vP; light+=vec3(1.,.95,.86)*(.25+max(0.,dot(n,normalize(up))))*.5; }' +
    ' float lit=max(0.,dot(n,uSun)); if(lit>0.) lit*=sun(vP,n); light+=vec3(1.,.84,.62)*lit*2.6;' +
    ' vec3 c=base*light;' +
    ' if(vM==' + GLOW + ') c=base*(.35+1.1*step(.5,base.r));' +
    ' if(vM==' + SKIN + ') c=base*(light+vec3(.12,.04,.02))+vec3(.05,.03,.025)*pow(1.-max(0.,dot(n,eye)),3.);' +
    ' if(shine>0.){ vec3 r=reflect(-eye,n); float f=.05+.5*pow(1.-max(0.,dot(n,eye)),5.); vec3 w=normalize(toWindow); float glint=pow(max(0.,dot(r,w)),70.)*1.6+pow(max(0.,dot(r,w)),9.)*.22;' +
    '  c+=shine*(vec3(.9,.95,1.)*glint*step(-3.21,vP.z)+f*mix(vec3(.3,.26,.2),vec3(.75,.77,.78),r.y*.5+.5)); }' +
    ' c*=uGain; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));' +
    ' color=vec4(c+(hash(gl_FragCoord.xy)-.5)*.018,1.); }';

  function program(vertexSource, fragmentSource) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].forEach(function (s) {
      var shader = gl.createShader(s[0]);
      gl.shaderSource(shader, s[1]); gl.compileShader(shader); gl.attachShader(p, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
    });
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }
  function Batch(usage) {
    var vao = gl.createVertexArray(), data = gl.createBuffer(), index = gl.createBuffer(), length = 0;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    [[3, 0], [3, 3], [3, 6], [1, 9], [2, 10]].forEach(function (a, i) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 48, a[1] * 4);
    });
    this.load = function (m) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.data), usage);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.index), usage);
      length = m.index.length;
    };
    this.draw = function () { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, length, gl.UNSIGNED_INT, 0); };
  }

  var main, depthOnly, still, moving, uniform, sunView;
  var SUN = unit([-0.8, 0.62, 0.2]);

  function setUp() {
    main = program(VERTEX, FRAGMENT);
    depthOnly = program(VERTEX, '#version 300 es\nprecision highp float; void main(){}');
    if (!main || !depthOnly) return false;
    still = new Batch(gl.STATIC_DRAW); still.load(mesh);
    moving = new Batch(gl.DYNAMIC_DRAW);
    uniform = function (name) { return gl.getUniformLocation(main, name); };

    /* The room never moves, so its shadows are drawn once. */
    var right = unit(cross([0, 1, 0], SUN)), up = cross(SUN, right), SIZE = 2048, reach = 4.6, deep = 7;
    sunView = multiply(new Float32Array([1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -1 / deep, 0, 0, 0, 0, 1]), viewMatrix([0, 1, -0.6], right, up, SUN));
    var map = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    var target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    gl.viewport(0, 0, SIZE, SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depthOnly);
    gl.uniformMatrix4fv(gl.getUniformLocation(depthOnly, 'uView'), false, sunView);
    still.draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    var sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);

    gl.useProgram(main);
    gl.uniform1i(uniform('uShadow'), 0);
    gl.uniform1i(uniform('uSheet'), 1);
    gl.uniform3fv(uniform('uSun'), SUN);
    gl.uniformMatrix4fv(uniform('uSunView'), false, sunView);
    gl.uniform3fv(uniform('uBoxAt'), [].concat.apply([], contact.map(function (c) { return c.slice(0, 3); })));
    gl.uniform2fv(uniform('uBoxHalf'), [].concat.apply([], contact.map(function (c) { return c.slice(3); })));
    uniform = { view: uniform('uView'), eye: uniform('uEye'), gain: uniform('uGain') };
    gl.clearColor(0.86, 0.93, 0.97, 1);      // sky, through the window
    return true;
  }

  /* 21 MediaPipe joints in world space, as rounded bones; the forearm runs on to `hand.elbow`. */
  function drawHand(hand) {
    var j = hand.joints, skin = hex('#C98F6E');
    function bone(a, b, ra, rb) { rod(j[a], j[b], ra, rb, skin, SKIN, 14); }
    for (var f = 0; f < 5; f++) {
      var k = 1 + f * 4, thick = [0.0125, 0.0098, 0.0102, 0.0096, 0.0084][f];
      bone(k, k + 1, thick * 1.18, thick * 1.06);
      bone(k + 1, k + 2, thick * 1.06, thick * 0.96);
      bone(k + 2, k + 3, thick * 0.96, thick * 0.84);
      bone(0, k, 0.021, f ? 0.0145 : 0.017);
      if (f > 1) { bone(k - 4, k, 0.0135, 0.0135); }
    }
    for (f = 1; f < 4; f++) {                                                // fill the back of the hand
      var a = j[1 + f * 4], b = j[5 + f * 4];
      rod(j[0], a.map(function (x, i) { return (x + b[i]) / 2; }), 0.021, 0.0145, skin, SKIN, 14);
    }
    bone(1, 5, 0.017, 0.013);
    var wrist = j[0], cuff = wrist.map(function (x, i) { return x + (hand.elbow[i] - x) * 0.22; });
    rod(wrist, cuff, 0.0245, 0.028, skin, SKIN, 18);
    rod(cuff, hand.elbow, 0.038, 0.05, '#47657A', CLOTH, 20);
  }

  room.render = function (cam, state) {
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (!main || !w || gl.isContextLost()) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var a = axes(cam), n = 0.04, f = 14;
    var lens = new Float32Array([2 * FOCAL / WIDTH, 0, 0, 0, 0, 2 * FOCAL / HEIGHT, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
    gl.uniformMatrix4fv(uniform.view, false, multiply(lens, viewMatrix(cam.pos, a.right, a.up, a.back)));
    gl.uniform3fv(uniform.eye, cam.pos);
    gl.uniform1f(uniform.gain, state.gain || 1.02);
    still.draw();

    var saved = mesh;
    mesh = new Mesh();
    if (state.hand) drawHand(state.hand);
    /* Page 1 lies on page 2 until it is turned. */
    BOOK.y += 0.001;
    leaf(1, state.turn * Math.PI, state.turn < 0.5 ? 3 : 5);
    BOOK.y -= 0.001;
    if (mesh.count) { moving.load(mesh); moving.draw(); }
    mesh = saved;
  };

  canvas.addEventListener('webglcontextlost', function (event) { event.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', setUp);
  setUp();
  return room;
};
