// Expansion Wars (combined) — the unit scale on screen: the battle of world.battle, and your orders to its units.
// The battle itself runs in unit/bridge.js (U.live, U.run), at every scale; this file draws it and takes orders.
//   tap a unit            select it (again: let go). Shift, or ➕ on the bar, adds. Twice quickly: all of its type.
//   drag from a unit      send it: on an enemy to attack, on the ground to go there. A curved drag is a path to follow.
//   drag on the ground    a box: every unit of yours in it is selected
//   tap the ground        the selected units go there, keeping their places; tap an enemy and they attack it
// Orders go through the engine (V4.issue) and are recorded in world.battle, so the battle can be rebuilt after a reload.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, W = XW.world, A = XW.app, D = XW.core;
  var ui = { sel: [], add: false, mode: 'march' };
  var st = null, battle = null, svgEl, backdrop, field, units, marks, bar, card, mini, cardT = 0, bound = false, barKey = '';
  function T() { return window.V4.CONFIG.TILE; }
  function find(id) { return window.V4.sim.findUnit(st, id); }

  // The units selected that can still take orders.
  function chosen() {
    ui.sel = ui.sel.filter(function (id) { var u = find(id); return u && u.state === 'active'; });
    return ui.sel.map(find);
  }

  function drawUnits() { U.view.drawUnits(units, st, ui, U.view.colours(battle), U.view3d.showing()); }
  // The 3D picture is up: the flat ground goes, and what is drawn on it moves over the picture.
  function to3d(over) {
    D.clear(field); D.clear(units);
    over.appendChild(units); over.appendChild(marks);
    st.field.objectives.forEach(function (o) { D.svg('circle', { cx: o.x * T(), cy: o.y * T(), r: window.V4.CONFIG.HOLD_RADIUS * T(), 'class': 'objective' }, field); });
    over.insertBefore(field, units);
    drawUnits();
  }

  function redraw() {
    var w = W.get();
    if (!st) return;
    chosen();
    drawUnits();
    drawBar(w, true);
    U.view.drawCard(card, w, st, battle, ui, act);
    A.mini.draw(mini, w, XW.province.window(w, w.view.prov));
  }
  // The bar is only rebuilt when something on it has changed, so a button never goes away under a finger.
  function drawBar(w, force) {
    var key = [st.done ? 1 : 0, U.clock.paused, U.clock.speed, ui.add, ui.mode, ui.sel.map(function (id) { var u = find(id); return id + u.strategy + u.formation + (u.order ? u.order.kind : '') + u.strikePrompt; }).join()].join('|');
    if (!force && key === barKey) return;
    barKey = key;
    U.view.drawBar(bar, w, st, ui, act);
  }

  // Gives commands to the battle, and keeps them with it. True when at least one was taken.
  function issue(list) {
    var ok = 0;
    list.forEach(function (cmd) { if (window.V4.issue(st, cmd)) ok++; });
    if (ok) U.record(W.get(), st);
    return ok > 0;
  }

  var act = {
    redraw: redraw,
    // One order for every selected unit: make(u) gives the command.
    each: function (make) {
      if (!st || st.done) return;
      if (!issue(chosen().map(function (u) { var c = make(u); c.unit = u.id; return c; }))) A.toast('That order cannot be given now.');
      redraw();
    },
    select: function (ids) { ui.sel = ids; redraw(); },
    all: function () { act.select(mine().map(function (u) { return u.id; })); },
    surrender: function () { if (issue([{ kind: 'surrender', side: st.you }])) U.close(W.get()); },
    // The captains fight the rest at once.
    finish: function () { U.close(W.get()); }
  };
  function mine() { return st.units.filter(function (u) { return u.side === st.you && u.state === 'active'; }); }

  // The battle is over: the world has its result already (unit/bridge.js). It stays on screen until you leave.
  function ended() { ui.sel = []; redraw(); }

  // Sends the selected units to a point, each keeping its place in the group (drawn in a little when they are far apart).
  function send(p) {
    var list = chosen(), cx = 0, cy = 0;
    if (!list.length) return;
    list.forEach(function (u) { cx += u.x; cy += u.y; });
    cx /= list.length; cy /= list.length;
    var spread = Math.max.apply(null, list.map(function (u) { return Math.hypot(u.x - cx, u.y - cy); })), k = spread > 4 ? 4 / spread : 1;
    act.each(function (u) {
      return { kind: ui.mode, x: Math.max(0.5, Math.min(st.cols - 0.5, p.x + (u.x - cx) * k)), y: Math.max(0.5, Math.min(st.rows - 0.5, p.y + (u.y - cy) * k)) };
    });
  }

  // ---- Fingers and mouse. Everything is found by place, not by the shape pressed: units are redrawn every frame. ------------
  var press = null, lastTap = { id: null, at: 0 };
  function at(e) { var p = D.svgPoint(svgEl, e); return { x: p.x / T(), y: p.y / T() }; }
  // The unit at a point: within a finger's width of it (at least 22 pixels), nearest first; yours or the enemy's you can see.
  function unitAt(p, ok) {
    var m = svgEl.getScreenCTM(), r = Math.max(1, 22 / ((m ? m.a : 1) * T())), best = null;
    st.units.forEach(function (u) {
      if (u.state !== 'active' || !ok(u)) return;
      var d = Math.hypot(u.x - p.x, u.y - p.y);
      if (d <= r && (!best || d < best.d)) best = { u: u, d: d };
    });
    return best && best.u;
  }
  function own(u) { return u.side === st.you; }
  function foe(u) { return !window.V4.sim.allied(st, u.side, st.you) && st.seen[st.you][u.id]; }

  function drawMarks(e) {
    D.clear(marks);
    if (!press || !press.moved) return;
    var p = at(e), t = T();
    if (!press.unit) {
      D.svg('rect', { x: Math.min(p.x, press.p.x) * t, y: Math.min(p.y, press.p.y) * t, width: Math.abs(p.x - press.p.x) * t, height: Math.abs(p.y - press.p.y) * t, 'class': 'box' }, marks);
      return;
    }
    var target = unitAt(p, foe);
    if (curved()) D.svg('polyline', { points: press.path.map(function (q) { return q.x * t + ',' + q.y * t; }).join(' '), 'class': 'sending' }, marks);
    else D.svg('line', { x1: press.unit.x * t, y1: press.unit.y * t, x2: p.x * t, y2: p.y * t, 'class': 'sending' + (target ? ' attack' : '') }, marks);
    if (target) D.svg('circle', { cx: target.x * t, cy: target.y * t, r: 26, 'class': 'aim' }, marks);
  }
  // A drag of one unit that wanders is a path to follow; one that goes nearly straight is just a place to go.
  function curved() {
    if (chosen().length !== 1 || press.path.length < 3) return false;
    var a = press.path[0], b = press.path[press.path.length - 1];
    return press.len > 1.25 * Math.hypot(a.x - b.x, a.y - b.y) + 1;
  }

  function onDown(e) {
    if (e.button || !st || st.done || st.you === null) return;
    var p = at(e), u = unitAt(p, own);
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, p: p, unit: u, moved: false, path: [p], len: 0, was: u ? ui.sel.indexOf(u.id) >= 0 : false, add: ui.add || e.shiftKey };
    if (u && !press.was) act.select(press.add ? ui.sel.concat(u.id) : [u.id]);
  }
  function onMove(e) {
    if (!press || press.id !== e.pointerId || !st) return;
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 9) return;
    press.moved = true;
    var p = at(e), last = press.path[press.path.length - 1], d = Math.hypot(p.x - last.x, p.y - last.y);
    if (d > 1.5) { press.path.push(p); press.len += d; }
    drawMarks(e);
  }
  function onUp(e) {
    if (!press || press.id !== e.pointerId) return;
    var q = press;
    if (!st || st.done) { press = null; return; }
    var p = at(e), target;
    if (q.moved && q.unit) {                       // a drag from a unit: an order
      target = unitAt(p, foe);
      if (target) act.each(function () { return { kind: 'attack', target: target.id }; });
      else if (curved()) { q.path.push(p); act.each(function () { return { kind: 'route', points: q.path.slice(1), mode: ui.mode }; }); }
      else send(p);
    } else if (q.moved) {                          // a drag on the ground: a box
      var x0 = Math.min(p.x, q.p.x), x1 = Math.max(p.x, q.p.x), y0 = Math.min(p.y, q.p.y), y1 = Math.max(p.y, q.p.y);
      var got = mine().filter(function (u) { return u.x >= x0 && u.x <= x1 && u.y >= y0 && u.y <= y1; }).map(function (u) { return u.id; });
      act.select(q.add ? ui.sel.concat(got.filter(function (id) { return ui.sel.indexOf(id) < 0; })) : got);
    } else if (q.unit) {                           // a tap on one of yours
      var now = Date.now();
      if (lastTap.id === q.unit.id && now - lastTap.at < 350) act.select(mine().filter(function (u) { return u.type === q.unit.type; }).map(function (u) { return u.id; }));
      else if (q.was) act.select(ui.sel.length > 1 && !q.add ? [q.unit.id] : ui.sel.filter(function (id) { return id !== q.unit.id; }));
      lastTap = { id: q.unit.id, at: now };
    } else if (ui.sel.length) {                    // a tap elsewhere: an enemy to attack, or a place to go
      target = unitAt(p, foe);
      if (target) act.each(function () { return { kind: 'attack', target: target.id }; });
      else send(p);
    }
    press = null;
    D.clear(marks);
  }
  function drop() { press = null; if (marks) D.clear(marks); }

  function onKey(e) {
    if (!st || W.get().view.scale !== 'unit' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase();
    if (k === ' ') { U.clock.paused = !U.clock.paused; redraw(); }
    else if (st.done || st.you === null) return;
    else if (k === 'a') act.all();
    else if (k === 'escape') act.select([]);
    else if (k === 'h' && ui.sel.length) act.each(function () { return { kind: 'hold' }; });
    else if (k === 'f' && ui.sel.length) act.each(function () { return { kind: 'proceed' }; });
    else return;
    e.preventDefault();
  }

  function bind() {
    if (bound) return;
    bound = true;
    svgEl.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', drop);
    XW.core.bus.on('gesture:two', drop);
    document.addEventListener('keydown', onKey);
  }

  A.views = A.views || {};
  A.views.unit = {
    section: 'scale-unit',
    show: function (w) {
      svgEl = D.$('unit-map'); bar = D.$('unit-bar'); card = D.$('unit-card'); mini = D.$('unit-mini');
      st = U.live(w);
      if (!st) return false;
      battle = w.battle;
      ui.sel = []; ui.add = false; barKey = '';
      U.clock.paused = false; U.clock.speed = 1;
      D.clear(svgEl);
      // The province goes on round the battlefield, in the same place and size as at province scale.
      var f = A.zoom.field(w, battle.to), k = st.cols * T() / f.w, win = XW.province.window(w, battle.to);
      backdrop = D.svg('g', { 'class': 'backdrop', transform: 'scale(' + k + ') translate(' + -f.x + ',' + -f.y + ')' }, svgEl);
      XW.province.view.drawGround(backdrop, w, win, { sel: null, target: null });
      field = D.svg('g', {}, svgEl); units = D.svg('g', {}, svgEl); marks = D.svg('g', {}, svgEl);
      U.view.drawField(field, st);
      D.svg('rect', { x: 0, y: 0, width: st.cols * T(), height: st.rows * T(), 'class': 'edge' }, field);
      bind();
      redraw();
      U.view3d.show(svgEl, st, U.view.colours(battle), to3d);
      return true;
    },
    // Leaving: the battle goes on under its captains (unit/bridge.js U.run).
    hide: function () { st = null; press = null; U.view3d.hide(); },
    redo: function () { var s = ui.sel; if (st && A.views.unit.show(W.get())) act.select(s); },
    render: function () { redraw(); },
    // In a battle a drag is always yours to order with: two fingers (or the right button) move the map.
    grabs: function () { return true; },
    tick: function (w, dt) {
      if (!st) return;
      U.view3d.draw(st, dt, U.view.shown);
      if (st.done) return;
      drawUnits();
      if (ui.sel.length !== chosen().length) drawBar(w, true); else drawBar(w);
      cardT += dt;
      if (cardT > 0.5) { cardT = 0; U.view.drawCard(card, w, st, battle, ui, act); }
    },
    ended: ended
  };
})();
