/* Studio wall: every painting at its true relative size on an endless, draggable wall.
   All positions and sizes are in inches; `scale()` converts inches to screen pixels. */
(function () {
  var wall = document.getElementById('wall');
  if (!wall || !window.PointerEvent) return;
  var GAP = 9;            // smallest space allowed between two paintings, in inches
  var EDGE = 48;          // room for shadows, so paintings wrap round fully out of sight
  var DEFAULT_LONG = 60;  // long side used when a piece has no "H x W inches" dimensions
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var label = document.getElementById('wall-label');
  var hint = document.getElementById('wall-hint');
  var ruler = document.getElementById('wall-scale');

  // ---- sizes -------------------------------------------------------------
  var pieces = [].map.call(wall.querySelectorAll('.wall__piece'), function (el) {
    var d = (el.dataset.size || '').match(/([\d.]+)\s*x\s*([\d.]+)/i);
    var hIn = d ? +d[1] : DEFAULT_LONG, wIn = d ? +d[2] : DEFAULT_LONG;
    var long = +el.dataset.inches || Math.max(hIn, wIn);
    // The photo decides the shape; the listed dimensions decide the size.
    var ratio = el.dataset.w ? el.dataset.w / el.dataset.h : wIn / hIn;
    return { el: el, w: ratio >= 1 ? long : long * ratio, h: ratio >= 1 ? long / ratio : long, x: 0, y: 0 };
  });
  if (!pieces.length) return;

  // ---- layout: spread the pieces over one tile that repeats forever --------
  var seed = 11;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function wrap(v, size) { return ((v + size / 2) % size + size) % size - size / 2; }
  var area = pieces.reduce(function (s, p) { return s + p.w * p.h; }, 0);
  var maxW = Math.max.apply(null, pieces.map(function (p) { return p.w; }));
  var maxH = Math.max.apply(null, pieces.map(function (p) { return p.h; }));
  var TW = Math.max(maxW * 2.6, Math.sqrt(area / 0.34 * 1.5)), TH = Math.max(maxH * 3.6, TW / 1.5);
  var bySize = pieces.slice().sort(function (a, b) { return b.w * b.h - a.w * a.h; });
  function arrange() {
    var placed = [];
    return bySize.every(function (p) {
      var best = -1, bx, by;
      for (var i = 0; i < 900; i++) {
        var x = rnd() * TW, y = rnd() * TH, near = Infinity;
        for (var j = 0; j < placed.length; j++) {
          var q = placed[j];
          near = Math.min(near, Math.max(Math.abs(wrap(x - q.x, TW)) - (p.w + q.w) / 2,
                                         Math.abs(wrap(y - q.y, TH)) - (p.h + q.h) / 2));
        }
        if (near > best) { best = near; bx = x; by = y; }
      }
      p.x = bx; p.y = by; placed.push(p);
      return best >= GAP;
    });
  }
  for (var tries = 0; !arrange() && tries < 40; tries++) { TW *= 1.02; TH *= 1.02; }

  // ---- camera --------------------------------------------------------------
  // Paintings sit still on one big sheet and only the sheet moves, so a frame costs one
  // style change. A painting is repositioned only when it wraps round to the far side.
  var sheet = document.getElementById('wall-sheet');
  var vw, vh, base, zoom = 1, minZoom, maxZoom = 3;
  var laid = 0;                                    // scale the sheet is currently laid out at
  var cam = { x: pieces[0].x, y: pieces[0].y };    // where we are
  var aim = { x: cam.x, y: cam.y };                // where we are gliding to
  var mid = { x: cam.x, y: cam.y };                // follows aim; cam follows it, so moves start and stop softly
  var ease = 90, zoomGoal = null, raf = 0, then = 0, moving = false;
  function scale() { return base * zoom; }
  function clampZoom(z) { return Math.max(minZoom, Math.min(maxZoom, z)); }
  function measure() {
    vw = wall.clientWidth; vh = wall.clientHeight;
    base = Math.max(vw / 300, vh / 220);
    // Never zoom out so far that the same painting would be visible twice.
    minZoom = Math.min(1, Math.max(vw / (TW - maxW - EDGE), vh / (TH - maxH - EDGE)) / base);
    zoom = clampZoom(zoom);
  }
  function lay() {
    // Re-draw every painting sharply at the current zoom.
    laid = scale();
    pieces.forEach(function (p) {
      p.el.style.width = p.w * laid + 'px'; p.el.style.height = p.h * laid + 'px'; p.kx = null;
    });
    var feet = [1, 2, 3, 5, 10].filter(function (f) { return f * 12 * laid <= 130; }).pop() || 1;
    ruler.lastElementChild.style.width = feet * 12 * laid + 'px';
    ruler.firstElementChild.textContent = feet + ' ft';
  }
  function draw() {
    var s = scale(), dpr = window.devicePixelRatio || 1;
    var x = vw / 2 - cam.x * s, y = vh / 2 - cam.y * s;
    if (!moving) { x = Math.round(x * dpr) / dpr; y = Math.round(y * dpr) / dpr; }
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i], kx = Math.round((cam.x - p.x) / TW), ky = Math.round((cam.y - p.y) / TH);
      if (kx === p.kx && ky === p.ky) continue;
      p.kx = kx; p.ky = ky;
      p.el.style.transform = 'translate3d(' + Math.round((p.x + kx * TW - p.w / 2) * laid) + 'px,' +
        Math.round((p.y + ky * TH - p.h / 2) * laid) + 'px,0)';
    }
    sheet.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + s / laid + ')';
  }
  function tick(now) {
    raf = 0;
    var dt = then ? Math.min(50, now - then) : 16; then = now;
    if (zoomGoal) {
      var z = zoom + (zoomGoal.z - zoom) * (1 - Math.exp(-dt / 90));
      if (Math.abs(zoomGoal.z - z) < 0.002) z = zoomGoal.z;
      zoomAt(zoomGoal.x, zoomGoal.y, z);
      if (z === zoomGoal.z) zoomGoal = null;
    }
    var k = calm ? 1 : 1 - Math.exp(-dt / ease);
    mid.x += (aim.x - mid.x) * k; mid.y += (aim.y - mid.y) * k;
    cam.x += (mid.x - cam.x) * k; cam.y += (mid.y - cam.y) * k;
    if (zoomGoal || down.size || (Math.abs(aim.x - cam.x) + Math.abs(aim.y - cam.y)) * scale() > 0.4) {
      draw(); raf = requestAnimationFrame(tick);
    } else rest();
  }
  function wake() {
    if (!moving) { moving = true; wall.classList.add('is-moving'); label.classList.remove('is-on'); }
    if (!raf) { then = 0; raf = requestAnimationFrame(tick); }
  }
  function rest() {
    cam.x = mid.x = aim.x; cam.y = mid.y = aim.y; moving = false;
    if (laid !== scale()) lay();
    draw();
    wall.classList.remove('is-moving');
    if (mouse) tag(document.elementFromPoint(mouse.x, mouse.y));
  }
  function zoomAt(px, py, z) {
    z = clampZoom(z);
    var d = 1 / scale() - 1 / (base * z), dx = (px - vw / 2) * d, dy = (py - vh / 2) * d;
    cam.x += dx; cam.y += dy; mid.x += dx; mid.y += dy; aim.x += dx; aim.y += dy; zoom = z;
  }
  function zoomBy(f) {
    zoomGoal = { x: vw / 2, y: vh / 2, z: clampZoom((zoomGoal ? zoomGoal.z : zoom) * f) };
    if (calm) { zoomAt(vw / 2, vh / 2, zoomGoal.z); zoomGoal = null; }
    wake();
  }
  function explored() { hint.classList.add('is-done'); }

  // ---- drag, throw, pinch ----------------------------------------------------
  var down = new Map(), moved = false, start, last = 0, vel = { x: 0, y: 0 }, mouse = null;
  wall.addEventListener('dragstart', function (e) { e.preventDefault(); });
  wall.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!down.size) { moved = false; start = { x: e.clientX, y: e.clientY }; }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    zoomGoal = null; aim.x = mid.x = cam.x; aim.y = mid.y = cam.y; vel.x = vel.y = 0; last = e.timeStamp;
  });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; if (!moving) tag(e.target); }
    var p = down.get(e.pointerId);
    if (!p) return;
    if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6 && down.size < 2) return;
    if (!moved) { moved = true; wall.classList.add('is-dragging'); explored(); }
    var others = Array.from(down.entries()).filter(function (d) { return d[0] !== e.pointerId; });
    var share = others.length ? 0.5 : 1;
    if (others.length) {
      var o = others[0][1];
      var was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (was > 0) zoomAt((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, zoom * now / was);
    }
    var dx = -(e.clientX - p.x) * share / scale(), dy = -(e.clientY - p.y) * share / scale();
    var ms = Math.max(1, e.timeStamp - last);
    var mix = 1 - Math.exp(-ms / 40);
    vel.x += (dx / ms - vel.x) * mix; vel.y += (dy / ms - vel.y) * mix;
    aim.x += dx; aim.y += dy; ease = e.pointerType === 'mouse' ? 32 : 12;
    last = e.timeStamp; p.x = e.clientX; p.y = e.clientY;
    wake();
  });
  function release(e) {
    if (!down.delete(e.pointerId)) return;
    if (down.size) { vel.x = vel.y = 0; return; }
    wall.classList.remove('is-dragging');
    if (!moved) return;
    // Let go while moving and the wall glides on, easing to a stop.
    if (!calm && e.timeStamp - last < 80) { ease = 85; aim.x += vel.x * 90; aim.y += vel.y * 90; }
    wake();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  wall.addEventListener('click', function (e) {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
    var a = e.target.closest('.wall__piece');
    if (a) a.querySelector('.wall__img').style.viewTransitionName = 'painting';
  }, true);
  window.addEventListener('pageshow', function () {
    pieces.forEach(function (p) { p.el.querySelector('.wall__img').style.viewTransitionName = ''; });
  });
  wall.addEventListener('wheel', function (e) {
    e.preventDefault(); explored();
    var unit = e.deltaMode === 1 ? 33 : 1;
    if (e.ctrlKey || e.metaKey) {
      var z = (zoomGoal ? zoomGoal.z : zoom) * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) * 0.006);
      zoomGoal = { x: e.clientX, y: e.clientY, z: clampZoom(z) };
    } else {
      var sideways = e.shiftKey && !e.deltaX;
      ease = 85;
      aim.x += (sideways ? e.deltaY : e.deltaX) * unit / scale();
      aim.y += (sideways ? 0 : e.deltaY) * unit / scale();
    }
    wake();
  }, { passive: false });

  // ---- buttons and keyboard ----------------------------------------------------
  document.getElementById('wall-in').addEventListener('click', function () { zoomBy(1.35); });
  document.getElementById('wall-out').addEventListener('click', function () { zoomBy(1 / 1.35); });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault(); explored(); ease = 85;
      aim.x += dir[0] * 160 / scale(); aim.y += dir[1] * 160 / scale(); wake();
    } else if (e.key === '+' || e.key === '=') zoomBy(1.35);
    else if (e.key === '-') zoomBy(1 / 1.35);
  });
  pieces.forEach(function (p) {
    p.el.addEventListener('focus', function () {
      if (!p.el.matches(':focus-visible')) return;
      ease = 110; aim.x = cam.x + wrap(p.x - cam.x, TW); aim.y = cam.y + wrap(p.y - cam.y, TH); wake();
    });
  });

  // ---- name tag that follows the mouse --------------------------------------------
  var tagged = null, tagW = 0, tagH = 0;
  function tag(el) {
    var a = el && el.closest ? el.closest('.wall__piece') : null;
    if (a && a !== tagged) {
      label.textContent = a.dataset.title + ', ' + a.dataset.year;
      tagW = label.offsetWidth; tagH = label.offsetHeight; tagged = a;
    }
    label.classList.toggle('is-on', !!a);
    if (a) label.style.transform = 'translate(' + Math.min(mouse.x + 14, vw - tagW - 8) + 'px,' +
      Math.min(mouse.y + 20, vh - tagH - 8) + 'px)';
  }

  // ---- start ----------------------------------------------------------------------
  wall.classList.add('is-live');
  measure(); lay(); draw();
  pieces.forEach(function (p) {
    var far = Math.hypot(wrap(p.x - cam.x, TW), wrap(p.y - cam.y, TH));
    var img = p.el.querySelector('.wall__img'), art = p.el.querySelector('.wall__art');
    img.fetchPriority = far < 170 ? 'high' : 'low';
    var show = function () {
      art.style.transitionDelay = calm ? '0s' : Math.min(0.6, far / 400) + 's';
      p.el.classList.add('is-in');
      setTimeout(function () { art.style.transitionDelay = ''; }, 1400);
    };
    // Unpack each photo before showing it, so none has to be unpacked mid-scroll.
    img.decode().then(show, show);
  });
  window.addEventListener('resize', function () { measure(); lay(); draw(); });
})();
