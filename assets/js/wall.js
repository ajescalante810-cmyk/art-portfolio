/* Studio wall: every painting at its true relative size on an endless, draggable wall.
   All positions and sizes are in inches; `scale()` converts inches to screen pixels. */
(function () {
  var wall = document.getElementById('wall');
  if (!wall || !window.PointerEvent) return;
  var GAP = 9;            // smallest space allowed between two paintings, in inches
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
  var vw, vh, base, zoom = 1, minZoom, maxZoom = 3;
  var cam = { x: pieces[0].x, y: pieces[0].y }, vel = { x: 0, y: 0 }, goal = null, zoomGoal = null, raf = 0;
  function scale() { return base * zoom; }
  function measure() {
    vw = wall.clientWidth; vh = wall.clientHeight;
    base = Math.max(vw / 300, vh / 220);
    // Never zoom out so far that the same painting would be visible twice.
    minZoom = Math.min(1, Math.max(vw / (TW - maxW), vh / (TH - maxH)) / base);
    zoom = Math.max(minZoom, Math.min(maxZoom, zoom));
  }
  function draw() {
    var s = scale();
    pieces.forEach(function (p) {
      var x = vw / 2 + wrap(p.x - cam.x, TW) * s - p.w * s / 2;
      var y = vh / 2 + wrap(p.y - cam.y, TH) * s - p.h * s / 2;
      if (p.s !== s) { p.el.style.width = p.w * s + 'px'; p.el.style.height = p.h * s + 'px'; p.s = s; }
      p.el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    });
    var feet = [1, 2, 3, 5, 10].filter(function (f) { return f * 12 * s <= 130; }).pop() || 1;
    ruler.lastElementChild.style.width = feet * 12 * s + 'px';
    ruler.firstElementChild.textContent = feet + ' ft';
  }
  function tick() {
    raf = 0;
    var more = false;
    if (goal) {
      var dx = wrap(goal.x - cam.x, TW), dy = wrap(goal.y - cam.y, TH);
      cam.x += dx * 0.12; cam.y += dy * 0.12;
      if (Math.abs(dx) + Math.abs(dy) > 0.05) more = true; else goal = null;
    } else if (!down.size && Math.abs(vel.x) + Math.abs(vel.y) > 0.01) {
      cam.x += vel.x; cam.y += vel.y; vel.x *= 0.94; vel.y *= 0.94; more = true;
    }
    if (zoomGoal) {
      var step = (zoomGoal.z - zoom) * 0.18;
      if (Math.abs(step) < 0.0005) { step = zoomGoal.z - zoom; }
      zoomAt(zoomGoal.x, zoomGoal.y, zoom + step);
      if (zoom === zoomGoal.z) zoomGoal = null; else more = true;
    }
    draw();
    if (more) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  function zoomAt(px, py, z) {
    z = Math.max(minZoom, Math.min(maxZoom, z));
    var before = scale(), after = base * z;
    cam.x += (px - vw / 2) * (1 / before - 1 / after);
    cam.y += (py - vh / 2) * (1 / before - 1 / after);
    zoom = z;
  }
  function zoomBy(f) {
    var z = Math.max(minZoom, Math.min(maxZoom, (zoomGoal ? zoomGoal.z : zoom) * f));
    if (calm) { zoomAt(vw / 2, vh / 2, z); draw(); return; }
    zoomGoal = { x: vw / 2, y: vh / 2, z: z }; wake();
  }
  function explored() { hint.classList.add('is-done'); }

  // ---- drag, throw, pinch ----------------------------------------------------
  var down = new Map(), moved = false, start, last = 0;
  wall.addEventListener('dragstart', function (e) { e.preventDefault(); });
  wall.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!down.size) { moved = false; start = { x: e.clientX, y: e.clientY }; }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    goal = zoomGoal = null; vel.x = vel.y = 0; last = e.timeStamp;
  });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') point(e);
    var p = down.get(e.pointerId);
    if (!p) return;
    if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6 && down.size < 2) return;
    if (!moved) { moved = true; wall.classList.add('is-dragging'); explored(); }
    var others = Array.from(down.entries()).filter(function (d) { return d[0] !== e.pointerId; });
    if (others.length) {
      var o = others[0][1];
      var was = Math.hypot(p.x - o.x, p.y - o.y), now = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (was > 0) zoomAt((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, zoom * now / was);
      cam.x -= (e.clientX - p.x) / 2 / scale(); cam.y -= (e.clientY - p.y) / 2 / scale();
    } else {
      var dx = -(e.clientX - p.x) / scale(), dy = -(e.clientY - p.y) / scale();
      var frames = Math.max(1, (e.timeStamp - last) / 16.7);
      cam.x += dx; cam.y += dy;
      vel.x = vel.x * 0.5 + dx / frames * 0.5; vel.y = vel.y * 0.5 + dy / frames * 0.5;
    }
    last = e.timeStamp; p.x = e.clientX; p.y = e.clientY;
    wake();
  });
  function release(e) {
    if (!down.delete(e.pointerId)) return;
    if (down.size) { vel.x = vel.y = 0; return; }
    wall.classList.remove('is-dragging');
    if (calm || e.timeStamp - last > 80) vel.x = vel.y = 0;
    wake();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  wall.addEventListener('click', function (e) {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; return; }
    var a = e.target.closest('.wall__piece');
    if (a) a.firstElementChild.style.viewTransitionName = 'painting';
  }, true);
  window.addEventListener('pageshow', function () {
    pieces.forEach(function (p) { p.el.firstElementChild.style.viewTransitionName = ''; });
  });
  wall.addEventListener('wheel', function (e) {
    e.preventDefault(); goal = zoomGoal = null; vel.x = vel.y = 0; explored();
    var unit = e.deltaMode === 1 ? 24 : 1;
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, zoom * Math.exp(-e.deltaY * unit * 0.005));
    else {
      cam.x += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * unit / scale();
      cam.y += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * unit / scale();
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
      e.preventDefault(); explored(); vel.x = vel.y = 0;
      var from = goal || cam, stride = 160 / scale();
      go(from.x + dir[0] * stride, from.y + dir[1] * stride);
    } else if (e.key === '+' || e.key === '=') zoomBy(1.35);
    else if (e.key === '-') zoomBy(1 / 1.35);
  });
  function go(x, y) {
    if (calm) { cam.x = x; cam.y = y; draw(); } else { goal = { x: x, y: y }; wake(); }
  }
  pieces.forEach(function (p) {
    p.el.addEventListener('focus', function () { if (p.el.matches(':focus-visible')) go(p.x, p.y); });
  });

  // ---- name tag that follows the mouse --------------------------------------------
  function point(e) {
    var a = !down.size && e.target.closest ? e.target.closest('.wall__piece') : null;
    label.classList.toggle('is-on', !!a);
    if (!a) return;
    label.textContent = a.dataset.title + ', ' + a.dataset.year;
    var x = Math.min(e.clientX + 14, vw - label.offsetWidth - 8);
    var y = Math.min(e.clientY + 20, vh - label.offsetHeight - 8);
    label.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }

  // ---- start ----------------------------------------------------------------------
  wall.classList.add('is-live');
  measure(); draw();
  pieces.forEach(function (p) {
    var far = Math.hypot(wrap(p.x - cam.x, TW), wrap(p.y - cam.y, TH));
    var img = p.el.firstElementChild;
    img.style.transitionDelay = calm ? '0s' : Math.min(0.9, far / 260) + 's';
    var show = function () { requestAnimationFrame(function () { p.el.classList.add('is-in'); }); };
    if (img.complete) show(); else { img.addEventListener('load', show); img.addEventListener('error', show); }
    img.addEventListener('transitionend', function () { img.style.transitionDelay = ''; }, { once: true });
  });
  window.addEventListener('resize', function () { measure(); draw(); });
})();
