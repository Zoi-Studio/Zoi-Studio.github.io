(function() {
   'use strict';

  /* --- Canvas palette (default green) --- */
    /* Override by setting `canvasPalette` before loading this script:
       canvasPalette = { muted, light, pale, dark } — each a hex string like "#A06B45"
    */
  var defaults = {
    muted: '#7A9E76',
    light: '#A8C4A0',
    pale: '#D4E4D2',
    dark: '#2D5B3D'
   };
  var palette = Object.assign({}, defaults, typeof canvasPalette !== 'undefined' ? canvasPalette : {});

  /* --- Canvas size --- */
    /* Override the same way: canvasSize = { cloud, dot }, each a multiplier */
  var size = Object.assign({ cloud: 1, dot: 1 }, typeof canvasSize !== 'undefined' ? canvasSize : {});

   /* --- Hero Canvas: Spatial Point Cloud Animation --- */
    /* Moves unless the visitor prefers reduced motion. On a page with a pause button, js/app-video.js
       takes over: its 'motionchange' event on the document says when to stop and start.
       Paused, the last frame stays up, and the phone keeps the angle it had.
    */
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var playing = !reduced.matches;

  var canvasWrap = document.querySelector('.hero-canvas-wrap');
  if (canvasWrap) {
    var canvas = canvasWrap.querySelector('canvas');
    if (canvas) {
      var ctx = canvas.getContext('2d');
      var width, height, ratio;
      var points = [];
      var mouseX = 0, mouseY = 0;

      var phone = document.querySelector('.hero .phone');
      var TILT = 5;                // most the phone turns towards the pointer, degrees
      var tiltX = 0, tiltY = 0;

      function hexToRgba(hex, alpha) {
        /* Returns "rgba(r, g, b, a)" — comma-separated, works in every browser */
        return 'rgba(' +
          parseInt(hex.slice(1, 3), 16) + ', ' +
          parseInt(hex.slice(3, 5), 16) + ', ' +
          parseInt(hex.slice(5, 7), 16) + ', ' + alpha + ')';
       }

      var MAX_POINTS = 250;
      var EASE_MS = 140;           // how quickly the cloud settles after a resize
      var view = null;             // the layout on screen, easing towards the measured one
      var stale = true;            // the canvas needs measuring again
      var lastT = 0;               // when the last frame was drawn
      var clock = 0;               // the animation's own time, which stands still while paused

      function resize() {
        var wrap = canvas.parentElement;
        var dpr = window.devicePixelRatio || 1;
        /* A phone's toolbar folding resizes the window but often not the canvas */
        if (width === wrap.offsetWidth && height === wrap.offsetHeight && ratio === dpr) return;
        ratio = dpr;
        width = wrap.offsetWidth;
        height = wrap.offsetHeight;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.scale(dpr, dpr);
       }

      /* Ease the cloud's centre, scale and point count towards the current canvas size */
      function easeView(dt) {
        var target = {
          cx: width / 2,
          cy: height / 2,
          scale: Math.min(width, height) * 0.35 * size.cloud,
          count: Math.min(Math.floor((width * height) / 5000), MAX_POINTS)
         };
        if (!view || !playing) {
          view = target;
          return;
         }
        var k = 1 - Math.exp(-dt / EASE_MS);
        for (var key in target) view[key] += (target[key] - view[key]) * k;
       }

      /* Made once, so a resize keeps the same cloud; view.count sets how many show */
      function initPoints() {
        for (var i = 0; i < MAX_POINTS; i++) {
           /* Distribute in a soft sphere / organic cluster */
          var theta = Math.random() * Math.PI * 2;
          var phi = Math.acos(2 * Math.random() - 1);
          var r = 0.5 + Math.pow(Math.random(), 0.6) * 0.5;
          points.push({
            baseX: r * Math.sin(phi) * Math.cos(theta),
            baseY: r * Math.sin(phi) * Math.sin(theta),
            baseZ: r * Math.cos(phi),
            radius: (1.2 + Math.random() * 2.5) * size.dot,
            opacity: 0.15 + Math.random() * 0.45,
            speed: 0.2 + Math.random() * 0.6,
            phase: Math.random() * Math.PI * 2,
           });
         }
       }

      /* Turn the phone a little towards the pointer; the CSS moves its sheen to match */
      function tiltPhone() {
        var toX = mouseX ? Math.max(-1, Math.min(1, mouseX / width - 0.75)) : 0;
        var toY = mouseY ? Math.max(-1, Math.min(1, mouseY / height - 0.5)) : 0;
        if (Math.abs(toX - tiltX) + Math.abs(toY - tiltY) < 0.001) return;
        tiltX += (toX - tiltX) * 0.06;
        tiltY += (toY - tiltY) * 0.06;
        phone.style.setProperty('--turn', (tiltX * TILT).toFixed(2) + 'deg');
        phone.style.setProperty('--nod', (-tiltY * TILT).toFixed(2) + 'deg');
        phone.style.setProperty('--glint', (tiltX * 60).toFixed(1) + 'px');
       }

      /* The glassy dot, painted once and stamped for every point: a gradient per point is slow on phones */
      var dot = document.createElement('canvas');
      (function () {
        var R = 32, c = dot.getContext('2d');
        dot.width = dot.height = R * 2;
        var gradient = c.createRadialGradient(R * 0.7, R * 0.7, 0, R, R, R);
        gradient.addColorStop(0, hexToRgba(palette.muted, 0.7));
        gradient.addColorStop(0.5, hexToRgba(palette.light, 0.35));
        gradient.addColorStop(1, hexToRgba(palette.pale, 0.05));
        c.fillStyle = gradient;
        c.arc(R, R, R, 0, Math.PI * 2);
        c.fill();
       })();

      /* Rest while the hero is scrolled away */
      var onScreen = true, frame = 0;
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          onScreen = entries[entries.length - 1].isIntersecting;
          cancelAnimationFrame(frame);
          if (onScreen) frame = requestAnimationFrame(draw);
         }).observe(canvasWrap);
       }

      function draw(now) {
        /* Resizing wipes the canvas, so do it here, right before repainting */
        if (stale) {
          stale = false;
          resize();
         }
        var dt = playing ? Math.max(0, now - lastT) : 0;
        lastT = now;
        clock += dt;
        var t = clock;
        easeView(dt);

        ctx.clearRect(0, 0, width, height);

        var cx = view.cx;
        var cy = view.cy;
        var scale = view.scale;
        var rotY = t * 0.00018;
        var rotX = 0.3 + Math.sin(t * 0.00012) * 0.15;

         /* Mouse influence (subtle) */
        var mx = (mouseX / (width || 1) - 0.5) * 0.3;
        var my = (mouseY / (height || 1) - 0.5) * 0.3;

        points.forEach(function(p, i) {
           /* Points past the count fade out rather than vanish */
          var shown = Math.min(1, view.count - i);
          if (shown <= 0) return;

           /* Rotate around Y axis */
          var cosY = Math.cos(rotY);
          var sinY = Math.sin(rotY);
          var x = p.baseX * cosY - p.baseZ * sinY;
          var z = p.baseX * sinY + p.baseZ * cosY;
          var y = p.baseY;

           /* Rotate around X axis */
          var cosX = Math.cos(rotX);
          var sinX = Math.sin(rotX);
          var y2 = y * cosX - z * sinX;
          var z2 = y * sinX + z * cosX;
          y = y2;
          z = z2;

           /* Add gentle breathing */
          var breathe = 1 + Math.sin(t * 0.001 * p.speed + p.phase) * 0.04;

           /* Project */
          var perspective = 2 / (2 + z2);
          var px = x * scale * perspective + cx;
          var py = y * scale * perspective + cy;

           /* Mouse parallax */
          var parallaxX = (px - cx) * (0.5 + mx);
          var parallaxY = (py - cy) * (0.5 + my);

          var finalX = px + parallaxX * 0.15;
          var finalY = py + parallaxY * 0.15;

           /* Depth-based opacity */
          var depthOpacity = Math.max(0, p.opacity * perspective) * shown;

           /* Draw soft translucent sphere */
          var r = p.radius * perspective * breathe;
          ctx.globalAlpha = Math.min(1, depthOpacity);
          ctx.drawImage(dot, finalX - r, finalY - r, r * 2, r * 2);

           /* Subtle connection lines for nearby points */
          if (z2 > -0.3) {
            ctx.beginPath();
            ctx.arc(finalX, finalY, size.dot, 0, Math.PI * 2);
            ctx.globalAlpha = Math.min(1, depthOpacity * 0.5);
            ctx.fillStyle = palette.dark;
            ctx.fill();
           }
         });

        ctx.globalAlpha = 1;

        if (phone && playing) tiltPhone();
        if (playing && onScreen) frame = requestAnimationFrame(draw);
       }

      /* Pausing lets a frame already asked for draw once more, so there is always a picture */
      function setPlaying(on) {
        if (on === playing) return;
        playing = on;
        if (!on) return;
        lastT = performance.now();   // carry on from the paused moment, not from the time now
        cancelAnimationFrame(frame);
        if (onScreen) frame = requestAnimationFrame(draw);
       }

      var hasButton = false;
      document.addEventListener('motionchange', function(e) {
        hasButton = true;
        setPlaying(e.detail.playing);
       });
      reduced.addEventListener('change', function() {
        if (!hasButton) setPlaying(!reduced.matches);
       });

      function remeasure() {
        stale = true;
        if (!playing) draw(lastT);
       }
      window.addEventListener('resize', remeasure);

      /* Moving to a sharper or softer screen may not resize the window */
      (function watchRatio() {
        window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)').addEventListener('change', function() {
          remeasure();
          watchRatio();
         }, { once: true });
       })();

      window.addEventListener('mousemove', function(e) {
        mouseX = e.clientX;
        mouseY = e.clientY;
       }, { passive: true });

      initPoints();
      frame = requestAnimationFrame(draw);
     }
   }

})();
