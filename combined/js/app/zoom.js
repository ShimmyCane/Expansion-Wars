// Expansion Wars — one camera for the whole world. It looks at the map in map units (1000 x 640), from the whole country
// down to a battlefield, which is drawn at its true place inside its province. Every scale shows what this camera sees, so
// crossing from one to the next is a change of detail, not of picture. Time dilation follows the camera too (world/clock.js
// reads world.view.depth): the closer you look, the slower the world goes.
//   wheel, or two fingers   zoom about that point (two fingers also move the map)
//   drag on open ground     move the map (country and province; in a battle a drag selects or orders units)
//   the rail on the map     + and −, a stop for each scale, and 🔒 to lock out pinch and wheel (kept on this device)
// Crossing a line changes the scale (LINES). Zooming into a fight of yours joins it; zooming out of a battle leaves it running.
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, P = XW.province, D = XW.core, bus = XW.core.bus;
  var MW = 1000, MH = 640, ASPECT = MH / MW;
  // The soft margin: the view's centre may go this share of the view's width past the map's edges (so the parts under the
  // buttons can be moved out from under them). It rests there: nothing snaps back when a finger lets go.
  var MARGIN = 0.3;
  var LOCK_KEY = 'xw-zoom-lock';   // '1' locked, '0' or unset unlocked: pinch and wheel off, the rail still zooms
  var FIELD = XW.unit.FIELD; // how wide a battlefield is, in map units (unit/land.js cuts it from the map)
  var CLOSEST = 22;        // the narrowest view (a fifth of a battlefield)
  // The camera widths at which the scale changes. Out is wider than in, so a small wobble does not flip back and forth.
  var LINES = { province: { into: 500, out: 600 }, unit: { into: 150, out: 190 } };
  var NO_BATTLE = 100;     // as close as a province without a battle lets you
  var cam = { x: MW / 2, y: MH / 2, w: MW }, flight = null, push = 0, pushAt = null, refocusT = 0, rail = null, frame = null, shown = '';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function free() { return A.mode.scales.length > 1; }       // the campaign: the camera may cross scales
  function view() { return A.views[W.get().view.scale]; }
  function svgOf() { return D.$(W.get().view.scale + '-map'); }

  // ---- Where things are -------------------------------------------------------------

  // The battlefield's place on the map: centred on the province it is fought over.
  function field(w, prov) {
    return XW.unit.fieldRect(w, prov);
  }
  function battleProv(w) {
    if (w.battle) return w.battle.to;
    return w.view.scale === 'unit' && XW.unit.last ? XW.unit.last.battle.to : null;
  }
  // The whole battlefield of a province, a little to the left, so the rail lies beside it and not on it.
  function onField(w, p) { var f = field(w, p.id); return { x: f.x + f.w * 0.545, y: f.y + f.h / 2, w: FIELD * 1.12 }; }
  // The camera a scale starts from: the whole country, the land around the province, the whole field.
  function home(w, scale, prov) {
    if (scale === 'unit') { var b = w.provs[battleProv(w)]; if (b) return onField(w, b); }
    if (scale === 'province') {
      var win = P.window(w, prov === undefined ? w.view.prov : prov);
      if (win) { var f = P.view.frame(win); return { x: f.x + f.w / 2, y: f.y + f.h / 2, w: free() ? Math.min(f.w, 440) : f.w }; }
    }
    return { x: MW / 2, y: MH / 2, w: MW };
  }
  function limits(w) {
    if (free()) return { min: CLOSEST, max: MW };
    var h = home(w, w.view.scale).w;
    return { min: h / 4, max: h };
  }
  function nearestProv(w, x, y) {
    var best = null, bd = Infinity;
    w.provs.forEach(function (p) {
      if (p.kind !== 'province') return;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p.id; }
    });
    return best;
  }
  // The battle or fight of yours the camera can go into near a point, or null.
  function into(w, x, y) {
    var best = null, bd = 60;
    w.provs.forEach(function (p) {
      var mine = p.fight && !w.battle && (p.owner === w.you || p.fight.owner === w.you);
      if (!mine && !(w.battle && w.battle.to === p.id)) return;
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p.id; }
    });
    return best;
  }

  // How deep the camera is: 0 the country, 1 a province, 2 a battle, with level stretches so time is steady at each scale.
  function depthOf(width) {
    function ramp(a, b) { var t = clamp(Math.log(a / width) / Math.log(a / b), 0, 1); return t * t * (3 - 2 * t); }
    return ramp(900, 440) + ramp(300, 125);
  }

  // ---- Showing it ---------------------------------------------------------------------

  function apply() {
    var w = W.get();
    if (!w) return;
    var L = limits(w), h;
    cam.w = clamp(cam.w, L.min, L.max);
    h = cam.w * shapeOf();
    if (free() || w.view.scale !== 'unit') {
      var lim = limitsOf(h, MARGIN);
      cam.x = clamp(cam.x, lim.x[0], lim.x[1]);
      cam.y = clamp(cam.y, lim.y[0], lim.y[1]);
    }
    w.view.cam = { x: cam.x, y: cam.y, w: cam.w };
    if (free()) w.view.depth = depthOf(cam.w); else delete w.view.depth;
    var svg = svgOf(), box = [cam.x - cam.w / 2, cam.y - h / 2, cam.w, h];
    if (w.view.scale === 'unit') {
      var f = field(w, battleProv(w) === null ? w.view.prov : battleProv(w)), k = MW / f.w;
      box = [(box[0] - f.x) * k, (box[1] - f.y) * k, box[2] * k, box[3] * k];
    }
    svg.style.setProperty('--k', size());
    svg.setAttribute('viewBox', box.map(function (v) { return v.toFixed(3); }).join(' '));
    drawRail(w);
    drawFrame(w, box);
  }

  // The edge of the world, drawn over the map so the margin outside it reads as margin. Not on the battle: its field is
  // mapped in its own way, and the frame would sit wrong.
  function drawFrame(w, box) {
    if (!frame) return;
    var wrap = wrapOf(w);
    if (frame.parentNode !== wrap) wrap.appendChild(frame);
    frame.hidden = w.view.scale === 'unit';
    if (frame.hidden) return;
    frame.style.left = (-box[0] / box[2] * 100).toFixed(3) + '%';
    frame.style.top = (-box[1] / box[3] * 100).toFixed(3) + '%';
    frame.style.width = (MW / box[2] * 100).toFixed(3) + '%';
    frame.style.height = (MH / box[3] * 100).toFixed(3) + '%';
  }
  function wrapOf(w) { return D.$(A.views[w.view.scale].section).querySelector('.map-wrap'); }

  // The height of the map's box over its width, as the screen has it (the map's own shape when it has no size yet).
  // Full screen the view takes the screen's shape, so the map fills it (a landscape or tall screen shows more of the map
  // above and below or to the sides, and the paper colour past its edge). Otherwise the map keeps its own shape.
  function screenShape() {
    var r = svgOf() && svgOf().getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r.height / r.width : ASPECT;
  }
  function shapeOf() { return full() ? screenShape() : ASPECT; }

  // Where the centre of the view may be, for a view h high: the map's edges, a battlefield by the coast sticking out a
  // little, and m (a share of the width) more on every side.
  function limitsOf(h, m) {
    var pad = 30 * (1 - cam.w / MW) + m * cam.w;
    return {
      x: [cam.w / 2 - pad, MW - cam.w / 2 + pad],
      y: h <= MH ? [h / 2 - pad, MH - h / 2 + pad] : [MH / 2, MH / 2]
    };
  }
  // Close up, the spots, roads and lines of the province are drawn finer in map units, so they do not swell up on the screen.
  function size() { return clamp(cam.w / 280, 0.4, 1); }

  // Goes over a line when the camera has crossed one. prov: the province a flight is going to.
  function cross(prov) {
    var w = W.get(), scale = w.view.scale, at = pushAt || cam;
    if (!free()) return;
    if (scale === 'country' && cam.w < LINES.province.into) {
      A.scales.enter('province', prov !== undefined ? prov : nearestProv(w, at.x, at.y));
    } else if (scale === 'province' && cam.w > LINES.province.out) {
      A.scales.enter('country');
    } else if (scale === 'province' && cam.w < LINES.unit.into) {
      var to = into(w, cam.x, cam.y), err = null;
      if (to !== null && !w.battle) err = XW.unit.startFight(w, w.provs[to]);
      if (to === null) { cam.w = Math.max(cam.w, NO_BATTLE); return; }
      if (err) { A.toast(err); cam.w = LINES.unit.into; return; }
      A.scales.enter('unit', to);
    } else if (scale === 'unit' && cam.w > LINES.unit.out) {
      A.scales.enter('province');
    }
  }

  // Zooms by a factor (under 1 is in) about a point of the map.
  function zoomAt(pt, factor) {
    var w = W.get(), L = limits(w), to = clamp(cam.w * factor, L.min, L.max);
    // With nothing to go into here, a province is as deep as it gets.
    if (free() && w.view.scale === 'province' && to < NO_BATTLE && into(w, pt.x, pt.y) === null) { to = Math.max(to, Math.min(cam.w, NO_BATTLE)); }
    var k = to / cam.w;
    cam.x = pt.x + (cam.x - pt.x) * k;
    cam.y = pt.y + (cam.y - pt.y) * k;
    cam.w = to;
    pushAt = pt;
    // Close to a fight, the camera is drawn onto it, so you do not have to aim.
    if (free() && factor < 1 && cam.w < 160 && w.view.scale === 'province') {
      var f = into(w, pt.x, pt.y);
      if (f !== null) { cam.x += (w.provs[f].x - cam.x) * 0.25; cam.y += (w.provs[f].y - cam.y) * 0.25; }
    }
    cross();
    apply();
  }

  // Flies to a camera. prov: where it is going, for the scales it passes on the way.
  function fly(to, prov, then) {
    push = 0;
    var still = document.hidden || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    flight = { from: { x: cam.x, y: cam.y, w: cam.w }, to: to, prov: prov, t: 0, then: then,
      secs: still ? 0 : clamp(0.35 + 0.22 * Math.abs(Math.log(to.w / cam.w)), 0.35, 1.1) };
    if (still) flyStep(1);
  }
  function flyStep(dt) {
    var f = flight;
    f.t += dt;
    var t = f.secs ? Math.min(1, f.t / f.secs) : 1, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    cam.w = f.from.w * Math.pow(f.to.w / f.from.w, e);
    // The centre moves in step with the width, so the place it is going to stays still on the screen.
    var gap = f.to.w - f.from.w, s = Math.abs(gap) < 0.05 * f.from.w ? e : (cam.w - f.from.w) / gap;
    cam.x = f.from.x + (f.to.x - f.from.x) * s;
    cam.y = f.from.y + (f.to.y - f.from.y) * s;
    pushAt = null;
    cross(f.prov); cross(f.prov);            // twice: a jump may go over two lines at once
    if (t >= 1) { flight = null; if (f.then) f.then(); }
    apply();
  }

  // Moving about at province scale: the province nearest the middle becomes the one you are in.
  function refocus() {
    var w = W.get();
    if (!free() || w.view.scale !== 'province' || flight || cam.w < NO_BATTLE) return;
    var p = nearestProv(w, cam.x, cam.y), cur = w.provs[w.view.prov];
    if (p === null || p === w.view.prov) return;
    if (cur && Math.hypot(cur.x - cam.x, cur.y - cam.y) < Math.hypot(w.provs[p].x - cam.x, w.provs[p].y - cam.y) + 20) return;
    w.view.prov = p;
    A.views.province.refocus(w);
    A.glance.render(w);
  }

  // ---- Fingers, mouse and wheel ---------------------------------------------------------

  // A pointer's place in map units.
  function mapPoint(e) {
    var w = W.get(), p = D.svgPoint(svgOf(), e);
    if (w.view.scale !== 'unit') return { x: p.x, y: p.y };
    var f = field(w, battleProv(w) === null ? w.view.prov : battleProv(w)), k = f.w / MW;
    return { x: f.x + p.x * k, y: f.y + p.y * k };
  }
  function onMap(e) { return !!(e.target && e.target.closest && e.target.closest('svg.map')); }
  function moveBy(a, b) { cam.x += a.x - b.x; cam.y += a.y - b.y; pushAt = null; apply(); }

  var down = {}, pan = null, pinch = null, quietUntil = 0;
  function points() { return Object.keys(down).map(function (k) { return down[k]; }); }
  function middle(a, b) { return { clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; }
  function gap(a, b) { return Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)); }

  function bind() {
    var main = document.querySelector('main');
    main.addEventListener('wheel', function (e) {
      if (!e.target.closest('.map-wrap')) return;       // over the rail and the mini map too
      if (locked()) return;                             // locked: the page scrolls as usual
      e.preventDefault();
      flight = null;
      var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1;
      push = clamp(push + e.deltaY * unit * (e.ctrlKey ? 0.01 : 0.0022), -1.6, 1.6);
      pushAt = mapPoint(e);
    }, { passive: false });
    main.addEventListener('pointerdown', function (e) {
      if (!onMap(e)) return;
      down[e.pointerId] = { clientX: e.clientX, clientY: e.clientY };
      flight = null;
      var list = points();
      // Locked, a second finger does nothing: the first one keeps panning.
      if (list.length === 2 && !locked()) {
        pan = null;
        // The pinch is made by these two fingers only: any other finger that is down is not counted.
        pinch = { ids: Object.keys(down).slice(0, 2), d: gap(list[0], list[1]), at: middle(list[0], list[1]) };
        bus.emit('gesture:two');                 // the views drop any drag they had begun
      } else if (list.length === 1 && (e.button === 1 || e.button === 2 || !view().grabs || !view().grabs(e))) {
        pan = { x: e.clientX, y: e.clientY, last: down[e.pointerId], moved: false };
      }
    }, true);
    window.addEventListener('pointermove', function (e) {
      if (!down[e.pointerId]) return;
      down[e.pointerId] = { clientX: e.clientX, clientY: e.clientY };
      var list = points();
      if (pinch && !pinch.ids.every(function (id) { return down[id]; })) pinch = null;     // a finger of it has gone
      if (pinch && pinch.ids.indexOf(String(e.pointerId)) >= 0) {
        var mid = middle(down[pinch.ids[0]], down[pinch.ids[1]]), d = gap(down[pinch.ids[0]], down[pinch.ids[1]]);
        moveBy(mapPoint(pinch.at), mapPoint(mid));
        zoomAt(mapPoint(mid), pinch.d / d);
        pinch = { ids: pinch.ids, d: d, at: mid };
        quietUntil = Date.now() + 400;
      } else if (pan) {
        if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 8) pan.moved = true;
        if (!pan.moved) return;
        moveBy(mapPoint(pan.last), mapPoint(e));
        pan.last = { clientX: e.clientX, clientY: e.clientY };
        quietUntil = Date.now() + 250;
      }
    }, true);
    function up(e) {
      delete down[e.pointerId];
      if (points().length < 2 && pinch) { pinch = null; quietUntil = Date.now() + 400; }
      pan = null;
    }
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('blur', function () { down = {}; pan = null; pinch = null; });
    main.addEventListener('contextmenu', function (e) { if (onMap(e)) e.preventDefault(); });
    // The end of a pan or a pinch is not a tap.
    main.addEventListener('click', function (e) { if (onMap(e) && Date.now() < quietUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  // ---- The rail: zoom buttons, a stop for each scale, the time dilation, full screen --------

  var STOPS = [['country', '🌍', 'The country', 0], ['province', '🗺️', 'The province', 1], ['unit', '⚔️', 'The battle', 2]];
  function step(factor) { flight = null; push = clamp(push + factor, -1.6, 1.6); pushAt = { x: cam.x, y: cam.y }; }
  function makeRail() {
    frame = D.el('div', 'world-frame');
    rail = D.el('div', 'rail');
    rail.appendChild(labelled(D.button('⛶', function () { setFull(!full()); }, { cls: 'rail-full' }), 'Full screen'));
    rail.appendChild(labelled(D.button(locked() ? '🔒' : '🔓', toggleLock, { cls: 'rail-lock', pressed: locked() }), 'Lock zoom'));
    rail.appendChild(labelled(D.button('+', function () { step(-0.55); }), 'Zoom in'));
    if (free()) {
      var track = D.el('div', 'rail-track');
      track.appendChild(D.el('i', 'rail-thumb'));
      STOPS.forEach(function (s) {
        var b = D.button(s[1], function () { goStop(s[0]); }, { cls: 'rail-stop' });
        b.setAttribute('data-stop', s[0]);
        b.setAttribute('aria-label', s[2]);
        b.title = s[2];
        b.style.top = s[3] * 50 + '%';
        track.appendChild(b);
      });
      rail.appendChild(track);
    }
    rail.appendChild(labelled(D.button('−', function () { step(0.55); }), 'Zoom out'));
    rail.appendChild(D.el('span', 'rail-time'));
  }
  function labelled(b, label) { b.setAttribute('aria-label', label); return b; }

  // The lock: off, the pinch and the wheel zoom. On, only the rail (+ − and the stops) does, so a drag cannot zoom by accident.
  var lockNow = false;                      // the lock for this visit, for when there is no storage
  function locked() { try { return localStorage.getItem(LOCK_KEY) === '1'; } catch (e) { return lockNow; } }
  function setLocked(on) { lockNow = on; try { localStorage.setItem(LOCK_KEY, on ? '1' : '0'); } catch (e) { /* no storage */ } }
  function toggleLock() {
    var on = !locked();
    setLocked(on);
    if (on) { push = 0; pinch = null; }     // a wheel or a pinch under way stops where it is
    drawLock();
  }
  function drawLock() {
    var b = rail && rail.querySelector('.rail-lock');
    if (!b) return;
    b.textContent = locked() ? '🔒' : '🔓';
    b.setAttribute('aria-pressed', String(locked()));
    b.title = locked() ? 'Zoom is locked: + and − still zoom' : 'Lock zoom: pinch and wheel off';
  }
  // The stop for the battle goes to the one being fought, or to the first fight of yours.
  function goStop(scale) {
    var w = W.get();
    if (scale === 'unit' && !w.battle) {
      var p = w.provs.filter(function (q) { return q.fight && (q.owner === w.you || q.fight.owner === w.you); })[0];
      if (!p) { A.toast('No battle to zoom into. A fight on one of your provinces, or an attack you order as a battle, opens one.'); return; }
      fly(onField(p), p.id);
      return;
    }
    A.scales.go(scale, scale === 'province' && w.view.scale === 'country' ? nearestProv(w, cam.x, cam.y) : undefined);
  }
  function drawRail(w) {
    if (!rail) return;
    var wrap = D.$(A.views[w.view.scale].section).querySelector('.map-wrap');
    if (rail.parentNode !== wrap) wrap.appendChild(rail);
    var thumb = rail.querySelector('.rail-thumb');
    if (thumb) thumb.style.top = depthOf(cam.w) * 50 + '%';
    var fights = !!w.battle || w.provs.some(function (p) { return p.fight && (p.owner === w.you || p.fight.owner === w.you); });
    var key = w.view.scale + fights;
    if (key !== shown) {
      shown = key;
      rail.querySelectorAll('.rail-stop').forEach(function (b) {
        var s = b.getAttribute('data-stop');
        b.classList.toggle('here', s === w.view.scale);
        b.classList.toggle('live', s === 'unit' && fights);
      });
    }
    var rate = W.rateFor(w, w.view.scale);
    rail.querySelector('.rail-time').textContent = '⏳×' + (rate >= 0.1 ? rate.toFixed(2) : rate.toFixed(3)).replace(/0+$/, '');
  }

  // Full screen: the map fills the screen at every scale (the browser's full screen too, where it allows it).
  function full() { return document.querySelector('main').classList.contains('full'); }
  function setFull(on, fromBrowser) {
    var main = document.querySelector('main'), btn = rail.querySelector('.rail-full');
    main.classList.toggle('full', on);
    if (A.views && W.get()) apply();
    btn.textContent = on ? '✕' : '⛶';
    btn.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
    if (fromBrowser) return;
    try {
      if (on && main.requestFullscreen && !document.fullscreenElement) main.requestFullscreen().catch(function () {});
      if (!on && document.fullscreenElement) document.exitFullscreen().catch(function () {});
    } catch (e) { /* the page still fills the window */ }
  }

  bus.on('world:new', function () { flight = null; push = 0; });

  A.zoom = {
    FIELD: FIELD,
    init: function () {
      makeRail();
      bind();
      // Escape leaves it too, where the browser's own full screen is not on (it handles Escape itself).
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && full() && !document.fullscreenElement) setFull(false); });
      // Turning the screen (or the window) changes its shape: the full-screen map follows.
      window.addEventListener('resize', function () { if (full() && W.get()) apply(); });
      document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && full()) setFull(false, true); });
    },
    // The camera as the page opens on a scale: where it was, when that still fits the scale.
    start: function (w, scale) {
      var c = w.view.cam, h = home(w, scale);
      var fits = c && c.w > 0 && free() && (scale === 'country' ? c.w > LINES.province.into : scale === 'province' ? c.w <= LINES.province.out && c.w >= NO_BATTLE &&
        nearestProv(w, c.x, c.y) === w.view.prov : false);
      cam = fits ? { x: c.x, y: c.y, w: c.w } : h;
      flight = null; push = 0;
      apply();
    },
    to: function (scale, prov) {
      var w = W.get(), p = scale === 'unit' ? battleProv(w) : prov;
      fly(home(w, scale, p === null ? undefined : p), p === null ? undefined : p);
    },
    free: free, apply: apply, size: size, field: field, width: function () { return cam.w; }, setFull: setFull, full: full,
    locked: locked,
    // Each frame: a flight, or what is left of the last push on the wheel.
    tick: function (dt) {
      if (flight) flyStep(dt);
      else if (Math.abs(push) > 0.002 && pushAt) {
        var bit = push * Math.min(1, dt * 14);
        push -= bit;
        zoomAt(pushAt, Math.exp(bit));
      }
      refocusT += dt;
      if (refocusT > 0.2) { refocusT = 0; refocus(); }
    }
  };
})();
