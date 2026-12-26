/* Liquid-glass tab bar, after the iOS 26 one.

   At rest a flat pill sits behind the current tab. Press the bar and the pill
   lifts into a clear glass lens, larger than the bar, that magnifies and bends
   what is under it; drag it along the bar and it stretches with its speed. Let
   go and it springs to the nearest tab, opens it and settles back into a pill.
   While you scroll, the pill slides flat to the section in view.
   When a tab opens another page, that page picks the glide up where this one left it.

   Fixed layers, bottom to top:
     .nav-bg    the frosted bar
     .nav-pill  the resting highlight
     .nav       the real links; their text is transparent, the next two draw it
     .nav-base  a copy of the labels, cut away where the pill/lens is
     .nav-tint  an accent-coloured copy, magnified, showing only inside the pill/lens
     .nav-lens  the glass; it is on top, so it bends the labels too

   The bending is an SVG displacement filter used as a backdrop-filter, which
   only Chromium renders. Elsewhere the lens is clear glass without bending. */
(function () {
  'use strict';

  var nav = document.querySelector('.nav');
  if (!nav) return;

  var GROW_X = 14;       // how much wider than the pill the lens is, px
  var GROW_Y = 22;       // how much taller than the pill the lens is, px
  var MAGNIFY = 1.14;    // how much the lens enlarges the labels
  var LENS_BEND = 24;    // how far the lens's rim bends the image, px
  var BAR_BEND = 26;     // same for the bar's rim, px
  var DISPERSION = 0.05; // how much less green and blue bend than red
  var DRAG_START = 5;    // px the pointer must move before a press becomes a drag

  var root = document.documentElement;
  // Smooth scrolling for in-page links only, not for arriving at a #section.
  document.addEventListener('click', function (e) {
    if (e.target.closest('a[href^="#"]')) root.classList.add('smooth-scroll');
  }, true);
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* --- Layers --- */
  function layer(name) {
    var el = document.createElement('div');
    el.className = name;
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  var bg = layer('nav-bg'), pill = layer('nav-pill'), lens = layer('nav-lens');

  // A copy of the labels inside a wrapper that starts at the window's corner, so
  // it can be clipped in window coordinates.
  function copyLabels(name) {
    var wrap = layer(name), copy = nav.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('a'), function (a) {
      a.removeAttribute('href');       // not focusable, not a link
      a.removeAttribute('aria-current');
    });
    wrap.appendChild(copy);
    return wrap;
  }
  var base = copyLabels('nav-base'), tint = copyLabels('nav-tint');
  var tintLabels = tint.firstChild;

  nav.parentNode.insertBefore(bg, nav);
  nav.parentNode.insertBefore(pill, nav);
  nav.parentNode.insertBefore(lens, nav.nextSibling);
  nav.parentNode.insertBefore(base, lens);
  nav.parentNode.insertBefore(tint, lens);
  root.classList.add('has-glass-nav');

  var logo = nav.querySelector('.logo');
  var links = Array.prototype.slice.call(nav.querySelectorAll('nav a'));
  var targets = (logo ? [logo] : []).concat(links);
  targets.forEach(function (t) { t.setAttribute('draggable', 'false'); });

  /* --- Which tab is current: aria-current, otherwise the section in view --- */
  var pinned = links.filter(function (a) { return a.hasAttribute('aria-current'); })[0] || null;
  var spy = links.map(function (a) {
    var hash = a.getAttribute('href').split('#')[1];
    var section = hash && a.pathname === location.pathname ? document.getElementById(hash) : null;
    return section ? { link: a, section: section } : null;
  }).filter(Boolean);

  function currentItem() {
    if (pinned) return pinned;
    var line = window.innerHeight * 0.4;
    var found = logo || links[0];
    spy.forEach(function (s) {
      if (s.section.getBoundingClientRect().top <= line) found = s.link;
    });
    // At the very bottom, the last section may never reach the line.
    if (spy.length && window.scrollY > 0 &&
        window.innerHeight + window.scrollY >= root.scrollHeight - 2) {
      found = spy[spy.length - 1].link;
    }
    return found;
  }

  /* --- Motion: springs for position and for how far the glass has lifted --- */
  var bar = null;                       // the bar's rectangle
  var size = { w: 0, h: 0 };            // the pill
  var x = { at: 0, v: 0, to: 0 };       // centre of the pill/lens
  var y = { at: 0, v: 0, to: 0 };
  var wide = { at: 0, v: 0, to: 0 };    // width of the pill (the logo can be wider)
  var lift = { at: 0, v: 0, to: 0 };    // 0 = flat pill, 1 = raised lens
  var pressed = false, dragging = false;
  var frame = 0, last = 0;

  function step(s, stiffness, damping, dt) {
    s.v += ((s.to - s.at) * stiffness - s.v * damping) * dt;
    s.at += s.v * dt;
  }
  function snap(s) { s.at = s.to; s.v = 0; }
  function resting(s, tolerance) {
    return Math.abs(s.to - s.at) < tolerance && Math.abs(s.v) < tolerance * 20;
  }

  function tick(now) {
    var dt = Math.min((now - last) / 1000, 0.032);
    last = now;
    // Once let go, stay raised until the lens has reached its tab.
    if (!pressed && Math.abs(x.to - x.at) < size.w * 0.12) lift.to = 0;

    if (reducedMotion.matches) {
      snap(x); snap(y); snap(wide); lift.to = 0; snap(lift);
    } else {
      for (var t = dt; t > 0; t -= 1 / 240) {
        var h = Math.min(t, 1 / 240);
        step(x, dragging ? 900 : 150, dragging ? 48 : 18, h); // lower stiffness = slower glide
        step(y, 340, 30, h);
        step(wide, 340, 30, h);
        step(lift, 420, 27, h);
      }
    }
    if (!pressed && resting(x, 0.1) && resting(y, 0.1) && resting(wide, 0.1) && lift.to === 0 && resting(lift, 0.002)) {
      snap(x); snap(y); snap(wide); snap(lift);
      frame = 0;
    } else {
      frame = requestAnimationFrame(tick);
    }
    draw();
  }
  function wake() {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function draw() {
    var up = Math.max(0, lift.at);
    var shown = Math.min(1, up * 1.6);
    // Moving glass stretches along its path and thins across it.
    var stretch = Math.min(Math.abs(x.v) / 5000, 0.2) * Math.min(1, up);
    var w = (wide.at + GROW_X * up) * (1 + stretch);
    var h = (size.h + GROW_Y * up) * (1 - stretch * 0.6);
    var left = x.at - w / 2, top = y.at - h / 2;

    var sx = w / (size.w + GROW_X), sy = h / (size.h + GROW_Y);
    var round = Math.min(size.w + GROW_X, size.h + GROW_Y) / 2;
    // A true capsule at rest, easing into the scaled lens's corners as it lifts.
    var flat = Math.min(w, h) / 2, k = Math.min(1, up);
    var rx = Math.min(w / 2, flat + (round * sx - flat) * k);
    var ry = Math.min(h / 2, flat + (round * sy - flat) * k);

    box(pill, w, h);
    pill.style.borderRadius = rx + 'px / ' + ry + 'px';
    pill.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    pill.style.opacity = 1 - shown;

    // The lens keeps one size and is scaled, so its bend map never has to be redrawn.
    lens.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + sx + ',' + sy + ')';
    lens.style.opacity = shown;
    lens.style.visibility = shown > 0.01 ? 'visible' : 'hidden';

    // The glass's outline, used to show the accent labels and hide the plain ones.
    var arc = 'a' + rx + ' ' + ry + ' 0 0 1 ';
    var outline = 'M' + (left + rx) + ' ' + top + 'h' + (w - 2 * rx) + arc + rx + ' ' + ry +
      'v' + (h - 2 * ry) + arc + -rx + ' ' + ry + 'h' + (2 * rx - w) + arc + -rx + ' ' + -ry +
      'v' + (2 * ry - h) + arc + rx + ' ' + -ry + 'z';
    tint.style.clipPath = 'path("' + outline + '")';
    base.style.clipPath = 'path(evenodd, "M-99 -99H9999V999H-99z' + outline + '")';
    tintLabels.style.transformOrigin = (x.at - bar.left) + 'px ' + (y.at - bar.top) + 'px';
    tintLabels.style.transform = 'translateX(-50%) scale(' + (1 + (MAGNIFY - 1) * up) + ')';

    bg.style.transform = 'translate(' + bar.left + 'px,' + bar.top + 'px) scale(' +
      (1 + 0.012 * up) + ',' + (1 + 0.05 * up) + ')';
  }

  function centre(t) {
    var r = t.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function aim(t, atX) {
    var c = centre(t);
    x.to = atX === undefined ? c.x : atX;
    y.to = c.y;
    wide.to = t.offsetWidth;
    wake();
  }

  function nearest(px, py) {
    var best = null, bestD = Infinity;
    targets.forEach(function (t) {
      var r = t.getBoundingClientRect();
      var dy = py < r.top ? r.top - py : py > r.bottom ? py - r.bottom : 0;
      var d = Math.abs(px - (r.left + r.width / 2)) + dy * 4;
      if (d < bestD) { bestD = d; best = t; }
    });
    return best;
  }

  var chosen = null; // a tab just opened; holds the pill while the page scrolls there
  var settle = 0;
  function update() { if (!pressed) aim(chosen || currentItem()); }
  var leaving = false; // the chosen tab opens another page
  function release() { chosen = null; leaving = false; update(); }
  function hold(t, ms) {
    chosen = t;
    clearTimeout(settle);
    settle = setTimeout(release, ms);
  }
  function choose(t) {
    var url = t.href.split('#');
    leaving = url.length < 2 || url[0] !== location.href.split('#')[0];
    // In case the click causes no scrolling, or the other page never opens.
    hold(t, leaving ? 4000 : 1200);
    lift.to = 1;
    update();
  }

  /* --- Press, drag, click --- */
  var press = null; // { id, startX }
  var suppressClick = false;

  targets.forEach(function (t) {
    t.addEventListener('click', function (e) {
      if (suppressClick) { e.preventDefault(); return; }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opens elsewhere
      choose(t);
    });
  });

  nav.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || press) return;
    press = { id: e.pointerId, startX: e.clientX };
    pressed = true;
    lift.to = 1;
    aim(nearest(e.clientX, e.clientY));
  });

  window.addEventListener('pointermove', function (e) {
    if (!press || e.pointerId !== press.id) return;
    if (!dragging) {
      if (Math.abs(e.clientX - press.startX) < DRAG_START) return;
      dragging = true;
      try { nav.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    }
    var t = nearest(e.clientX, e.clientY);
    var half = size.w / 2 - 6; // the lens may poke out past the ends a little
    aim(t, Math.max(bar.left + half, Math.min(bar.right - half, e.clientX)));
  });

  function endPress(e, cancelled) {
    if (!press || e.pointerId !== press.id) return;
    var wasDrag = dragging;
    press = null;
    pressed = dragging = false;
    if (cancelled || !wasDrag) { update(); return; } // a plain click has its own handler
    nearest(e.clientX, e.clientY).click();
    // Letting go after a drag must not also click whatever is under the pointer.
    suppressClick = true;
    setTimeout(function () { suppressClick = false; }, 0);
  }
  window.addEventListener('pointerup', function (e) { endPress(e, false); });
  window.addEventListener('pointercancel', function (e) { endPress(e, true); });

  /* --- Scrolling: follow the section in view, unless a click is still settling --- */
  var queued = false;
  window.addEventListener('scroll', function () {
    // Scrolling can stutter while the page is still loading, so wait longer then.
    if (chosen && !leaving) hold(chosen, document.readyState === 'complete' ? 150 : 600);
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      updateTone();
      if (restoring && !pressed && !chosen) reset();
      else if (!chosen) update();
    });
  }, { passive: true });

  /* --- Label colour: cream over dark sections, deep green over light ones --- */
  var darkSections = document.querySelectorAll('.hero--short, .contact');
  function updateTone() {
    var mid = bar.top + bar.height / 2;
    var overDark = Array.prototype.some.call(darkSections, function (s) {
      var r = s.getBoundingClientRect();
      return r.top <= mid && r.bottom >= mid;
    });
    root.classList.toggle('nav-on-light', !overDark);
  }

  /* --- Refraction (Chromium only) --- */
  var refract = !!window.chrome && /Chrome\//.test(navigator.userAgent) &&
    !window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  var LENS = { id: 'liquid-lens', bend: LENS_BEND, vertical: 0.7, rim: 22 };
  var BAR = { id: 'liquid-bar', bend: BAR_BEND, vertical: 1, rim: 20 };

  if (refract) {
    [LENS, BAR].forEach(function (s) { s.scale = 2 * s.bend; });
    var holder = document.createElement('div');
    holder.innerHTML = '<svg aria-hidden="true" width="0" height="0" style="position:absolute">' +
      filter(LENS) + filter(BAR) + '</svg>';
    document.body.appendChild(holder.firstChild);
    root.classList.add('liquid-glass');
  }

  // Displace red, green and blue by slightly different amounts, then recombine:
  // that is the coloured fringe at the rim.
  function filter(spec) {
    function channel(name, factor, matrix) {
      return '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + (spec.scale * factor).toFixed(1) +
        '" xChannelSelector="R" yChannelSelector="G" result="d' + name + '"/>' +
        '<feColorMatrix in="d' + name + '" values="' + matrix + '" result="c' + name + '"/>';
    }
    return '<filter id="' + spec.id + '" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
      '<feImage result="map" x="0" y="0" preserveAspectRatio="none"/>' +
      channel('R', 1, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0') +
      channel('G', 1 - DISPERSION, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0') +
      channel('B', 1 - DISPERSION * 2, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0') +
      '<feBlend in="cR" in2="cG" mode="screen" result="rg"/><feBlend in="rg" in2="cB" mode="screen"/></filter>';
  }

  // Signed distance to the edge of a rounded rectangle centred on the origin.
  function sdf(px, py, hw, hh, r) {
    var dx = Math.abs(px) - (hw - r), dy = Math.abs(py) - (hh - r);
    var ox = Math.max(dx, 0), oy = Math.max(dy, 0);
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(dx, dy), 0) - r;
  }

  // Draw the bend map: red is the sideways offset, green the vertical one.
  function drawMap(spec, w, h, r) {
    if (!refract) return;
    var key = w + 'x' + h + 'x' + r;
    if (spec.key === key || !w || !h) return;
    spec.key = key;

    var canvas = document.createElement('canvas');
    var DETAIL = 3; // map pixels per CSS pixel; a coarse map makes jagged edges
    var cols = Math.round(w * DETAIL), rows = Math.round(h * DETAIL);
    canvas.width = cols; canvas.height = rows;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(cols, rows);
    var hw = w / 2, hh = h / 2;
    function encode(px) { return 128 + Math.max(-1, Math.min(1, px / (spec.scale / 2))) * 127; }

    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var px = (i + 0.5) / DETAIL - hw, py = (j + 0.5) / DETAIL - hh;
        var ox = 0, oy = 0;
        var d = sdf(px, py, hw, hh, r);
        if (d < 0 && -d < spec.rim) {
          var nx = sdf(px + 0.5, py, hw, hh, r) - sdf(px - 0.5, py, hw, hh, r);
          var ny = sdf(px, py + 0.5, hw, hh, r) - sdf(px, py - 0.5, hw, hh, r);
          var len = Math.sqrt(nx * nx + ny * ny) || 1;
          // 0 where the flat top starts, 1 at the edge, rising smoothly.
          var u = 1 + d / spec.rim;
          var bend = Math.pow(u, 2.6) * spec.bend;
          ox -= nx / len * bend;
          oy -= ny / len * bend * spec.vertical;
        }
        var k = (j * cols + i) * 4;
        img.data[k] = encode(ox);
        img.data[k + 1] = encode(oy);
        img.data[k + 2] = 128;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    var image = document.querySelector('#' + spec.id + ' feImage');
    image.setAttribute('width', w);
    image.setAttribute('height', h);
    image.setAttribute('href', canvas.toDataURL());
  }

  /* --- Layout --- */
  function box(el, w, h) {
    el.style.width = w + 'px';
    el.style.height = h + 'px';
  }
  function layout() {
    bar = nav.getBoundingClientRect();
    var tab = links[0].getBoundingClientRect(); // every tab is the same size
    size.w = tab.width;
    size.h = tab.height;
    var barRadius = Math.min(parseFloat(getComputedStyle(nav).borderTopLeftRadius) || 0, bar.height / 2);
    box(bg, bar.width, bar.height);
    bg.style.borderRadius = barRadius + 'px';
    box(lens, size.w + GROW_X, size.h + GROW_Y);
    drawMap(BAR, bar.width, bar.height, barRadius);
    drawMap(LENS, size.w + GROW_X, size.h + GROW_Y, Math.min(size.w + GROW_X, size.h + GROW_Y) / 2);
    updateTone();
  }
  function reset() {               // place everything without animating
    press = null;
    pressed = dragging = false;
    chosen = null;
    leaving = false;
    clearTimeout(settle);
    layout();
    aim(currentItem());
    snap(x); snap(y); snap(wide);
    lift.to = 0; snap(lift);
    draw();
  }
  function refit() {               // the layout changed; do not cut a glide short
    if (!chosen || pressed) { reset(); return; }
    var old = bar;
    layout();
    x.at += bar.left - old.left;
    y.at += bar.top - old.top;
    update();
    draw();
  }
  window.addEventListener('resize', refit);
  if ('ResizeObserver' in window) {
    new ResizeObserver(function () {
      var r = nav.getBoundingClientRect();
      if (r.width !== bar.width || r.height !== bar.height) refit();
    }).observe(nav);
  }

  /* --- Between pages: hand the moving pill to the page being opened --- */
  var HANDOFF = 'glass-nav';
  window.addEventListener('pagehide', function () {
    if (!leaving || reducedMotion.matches) return;
    try {
      sessionStorage.setItem(HANDOFF, JSON.stringify({
        tab: targets.indexOf(chosen), time: Date.now(), view: window.innerWidth, bar: bar.width,
        x: x.at - bar.left, xv: x.v, y: y.at - bar.top, yv: y.v,
        wide: wide.at, widev: wide.v, lift: lift.at, liftv: lift.v, liftto: lift.to
      }));
    } catch (err) { /* no storage: the next page starts at rest */ }
  });
  function takeHandoff() {         // read once, then forget
    try {
      var s = JSON.parse(sessionStorage.getItem(HANDOFF));
      sessionStorage.removeItem(HANDOFF);
      var valid = s && ['tab', 'time', 'view', 'bar', 'x', 'xv', 'y', 'yv', 'wide', 'widev', 'lift', 'liftv', 'liftto']
        .every(function (k) { return Number.isFinite(s[k]); });
      return valid ? s : null;
    } catch (err) { return null; }
  }

  var visit = performance.getEntriesByType('navigation')[0];
  var restoring = !!visit && visit.type !== 'navigate'; // reload, back or forward: the old scroll position returns
  function start() {
    var s = takeHandoff();
    reset();
    if (restoring) {               // jump with the restored scroll position, do not glide
      window.addEventListener('load', function () {
        setTimeout(function () { restoring = false; }, 150);
      });
      return;
    }
    var hashed = spy.filter(function (p) { return location.hash && p.link.hash === location.hash; })[0];
    var tab = hashed ? hashed.link : currentItem();
    var age = s ? Date.now() - s.time : -1;
    var resume = age >= 0 && age < 2000 && !reducedMotion.matches && targets[s.tab] === tab &&
      s.view === window.innerWidth && Math.abs(s.bar - bar.width) < 1;
    if (!hashed && !resume) return;

    hold(tab, hashed ? 4000 : 1200);
    aim(tab);
    if (resume) {
      x.at = bar.left + s.x; x.v = s.xv;
      y.at = bar.top + s.y; y.v = s.yv;
      wide.at = s.wide; wide.v = s.widev;
      lift.at = s.lift; lift.v = s.liftv;
      lift.to = s.liftto;          // tick() lowers it on arrival
    } else {
      snap(x); snap(y); snap(wide);
    }
    draw();
    // The scroll to the hash may only begin once everything has loaded.
    if (hashed) window.addEventListener('load', function () { if (chosen === tab && !leaving) hold(tab, 1200); });
  }
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) { takeHandoff(); reset(); }
  });

  // Start in the right label colour instead of fading to it on load.
  root.classList.add('nav-init');
  start();
  targets.concat(Array.prototype.slice.call(document.querySelectorAll('.nav-base a, .nav-tint a, .nav-pill')))
    .forEach(function (el) { void getComputedStyle(el).color; }); // apply before transitions return
  root.classList.remove('nav-init');
})();
