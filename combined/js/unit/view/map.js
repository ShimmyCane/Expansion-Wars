// Expansion Wars (combined) — drawing a battle from the engine's state. The ground once per battle; the units every
// frame. Each side wears its nation's colour, the same as on the country and province maps.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, D = XW.core;
  U.view = U.view || {};
  var TILE_COLOUR = {
    g: '#cfe6a0', w: '#5f8f4e', h: '#b9c76a', d: '#c8a46a', r: '#8fc6e8', v: '#4a86b8', b: '#a0764a',
    f: '#c9e7f5', t: '#dcc7a0', x: '#8d857c', y: '#b48c55'
  };

  // A battlefield cut from the map: soft-edged ground, trees, peaks and houses, and the walls of the place fought over.
  var clips = 0;
  function drawLand(layer, st, T) {
    var F = st.field, at = {}, i, w = st.cols * T, h = st.rows * T;
    function add(k, c, r) { (at[k] = at[k] || []).push({ x: (c + 0.5) * T, y: (r + 0.5) * T, n: (c * 7 + r * 13) % 5 }); }
    for (i = 0; i < F.tiles.length; i++) add(F.tiles[i], i % st.cols, Math.floor(i / st.cols));
    function blobs(list, r, fill) {
      if (!list) return;
      D.svg('path', { fill: fill, d: list.map(function (p) { return 'M' + (p.x - r) + ' ' + p.y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0'; }).join('') }, layer);
    }
    function shapes(list, fill, d) { if (list && list.length) D.svg('path', { fill: fill, d: list.map(d).join('') }, layer); }
    D.svg('rect', { x: 0, y: 0, width: w, height: h, fill: TILE_COLOUR.g, 'fill-opacity': 0.75 }, layer);   // whose land it is shows through
    var id = 'field-clip-' + (++clips), clip = D.svg('clipPath', { id: id }, layer), all = D.svg('g', { 'clip-path': 'url(#' + id + ')' }, layer), outer = layer;
    D.svg('rect', { x: 0, y: 0, width: w, height: h }, clip);
    layer = all;
    function strokes(list, width, colour) {
      list.forEach(function (l) { D.svg('line', { x1: l[0] * T, y1: l[1] * T, x2: l[2] * T, y2: l[3] * T, stroke: colour, 'stroke-width': width * T, 'stroke-linecap': 'round' }, layer); });
    }
    var GROUND = { forest: '#8fb873', mountain: '#a9a294', lake: TILE_COLOUR.v };
    blobs(at.h, T * 0.8, TILE_COLOUR.h);
    blobs(at.w, T * 0.85, GROUND.forest);
    F.lines.cells.forEach(function (c) { D.svg('polygon', { points: c.pts.map(function (q) { return q[0] * T + ',' + q[1] * T; }).join(' '), fill: GROUND[c.t] || TILE_COLOUR.g }, layer); });
    strokes(F.lines.rivers, 2.2, TILE_COLOUR.r);
    strokes(F.lines.roads, 1.1, TILE_COLOUR.d);
    shapes(at.b, TILE_COLOUR.b, function (p) { return 'M' + (p.x - T * 0.55) + ' ' + (p.y - T * 0.55) + 'h' + T * 1.1 + 'v' + T * 1.1 + 'h' + -T * 1.1 + 'z'; });
    if (F.interior) {
      D.svg('rect', { x: (F.interior.x0 - 0.5) * T, y: (F.interior.y0 - 0.5) * T, width: (F.interior.x1 - F.interior.x0 + 1) * T, height: (F.interior.y1 - F.interior.y0 + 1) * T, fill: TILE_COLOUR.t }, layer);
      blobs((at.d || []).filter(function (p) { return p.x > F.interior.x0 * T && p.x < F.interior.x1 * T && p.y > F.interior.y0 * T && p.y < F.interior.y1 * T; }), T * 0.6, TILE_COLOUR.d);
    }
    // Trees and peaks: one to a tile or fewer, a little off the grid.
    shapes((at.w || []).filter(function (p) { return p.n !== 0; }), TILE_COLOUR.w, function (p) { return 'M' + (p.x - 8 + p.n) + ' ' + (p.y + 7) + 'l7 -17l7 17z'; });
    var peaks = (at.m || []).filter(function (p) { return p.n === 1; });
    shapes(peaks, '#7d766b', function (p) { return 'M' + (p.x - 18) + ' ' + (p.y + 14) + 'l18 -34l18 34z'; });
    shapes(peaks, '#ffffff', function (p) { return 'M' + (p.x - 6) + ' ' + (p.y - 9) + 'l6 -11l6 11z'; });
    // Houses; a castle has its keep in the middle.
    F.houses.forEach(function (o) {
      var x = o.x * T, y = o.y * T;
      D.svg('rect', { x: x - 8, y: y - 4, width: 16, height: 12, fill: '#f3e6cc', stroke: '#6b5a45', 'stroke-width': 1 }, layer);
      D.svg('path', { d: 'M' + (x - 11) + ' ' + (y - 3) + 'l11 -10l11 10z', fill: '#b5573f', stroke: '#6b5a45', 'stroke-width': 1 }, layer);
    });
    // Walls and gates, with a tower at each corner.
    shapes(at.x, TILE_COLOUR.x, function (p) { return 'M' + (p.x - T / 2) + ' ' + (p.y - T / 2) + 'h' + (T + 0.5) + 'v' + (T + 0.5) + 'h' + -(T + 0.5) + 'z'; });
    shapes(at.y, TILE_COLOUR.y, function (p) { return 'M' + (p.x - T / 2) + ' ' + (p.y - T / 2) + 'h' + (T + 0.5) + 'v' + (T + 0.5) + 'h' + -(T + 0.5) + 'z'; });
    if (F.interior) [F.interior.x0 - 0.5, F.interior.x1 + 0.5].forEach(function (x) {
      [F.interior.y0 - 0.5, F.interior.y1 + 0.5].forEach(function (y) { D.svg('circle', { cx: x * T, cy: y * T, r: T * 0.9, fill: '#6f6860', stroke: '#4e4942', 'stroke-width': 2 }, layer); });
    });
    layer = outer;
    F.objectives.forEach(function (o) { D.svg('circle', { cx: o.x * T, cy: o.y * T, r: window.V4.CONFIG.HOLD_RADIUS * T, 'class': 'objective' }, layer); });
  }

  // Tiles, in runs of the same ground along each row (far fewer shapes than one per tile).
  U.view.drawField = function (layer, st) {
    var T = window.V4.CONFIG.TILE;
    D.clear(layer);
    if (st.field.land) { drawLand(layer, st, T); return; }
    for (var r = 0; r < st.rows; r++) {
      var c = 0;
      while (c < st.cols) {
        var code = st.field.tiles[r * st.cols + c], end = c;
        while (end + 1 < st.cols && st.field.tiles[r * st.cols + end + 1] === code) end++;
        D.svg('rect', { x: c * T, y: r * T, width: (end - c + 1) * T + 0.5, height: T + 0.5, fill: TILE_COLOUR[code] || TILE_COLOUR.g }, layer);
        c = end + 1;
      }
    }
    st.field.objectives.forEach(function (o) {
      D.svg('circle', { cx: o.x * T, cy: o.y * T, r: window.V4.CONFIG.HOLD_RADIUS * T, 'class': 'objective' }, layer);
    });
  };

  // Enemies you cannot see are not drawn; your units and allies always are; everything once the battle is over.
  function shown(st, u) {
    if (st.done || st.you === null || window.V4.sim.allied(st, u.side, st.you)) return true;
    return !!st.seen[st.you][u.id];
  }

  // Each side's colour in a battle: its nation's CSS owner class.
  U.view.colours = function (b) {
    return [b.attacker >= 0 ? 'o' + b.attacker : 'neutral', b.defender >= 0 ? 'o' + b.defender : 'neutral', 'neutral'];
  };

  // Arrows and stones in the air.
  function drawShots(layer, st, T) {
    st.events.forEach(function (e) {
      var age = st.t - e.t, stone = e.kind === 'shot', life = stone ? 0.9 : 0.5;
      if (age > life) return;
      var k = age / life, x = e.x1 + (e.x2 - e.x1) * k, y = e.y1 + (e.y2 - e.y1) * k, up = Math.sin(k * Math.PI) * (stone ? 1.6 : 0.7);
      if (stone) { D.svg('circle', { cx: x * T, cy: (y - up) * T, r: 4, 'class': 'stone' }, layer); return; }
      var a = Math.atan2(e.y2 - e.y1, e.x2 - e.x1);
      for (var i = -1; i <= 1; i++) {
        var ox = x * T - Math.sin(a) * i * 6, oy = (y - up) * T + Math.cos(a) * i * 6;
        D.svg('line', { x1: ox, y1: oy, x2: ox - Math.cos(a) * 9, y2: oy - Math.sin(a) * 9, 'class': 'arrow' }, layer);
      }
    });
  }

  // over: the soldiers themselves are drawn in 3D under this, so a unit here is a ring on the ground and a badge above it.
  // colours: the CSS owner class for each side. ui.sel: the ids of the selected units (their orders are drawn too).
  U.view.shown = shown;
  U.view.drawUnits = function (layer, st, ui, colours, over) {
    var T = window.V4.CONFIG.TILE, I = window.V4.INSIGNIA, sel = ui.sel || [];
    var z = over ? Math.max(0.4, Math.min(1, XW.app.zoom.width() / XW.app.zoom.FIELD)) : 1;      // badges keep their size on the screen
    D.clear(layer);
    // Orders of the selected units, under the units: the way they will go, their target, and how far they shoot.
    sel.forEach(function (id) {
      var u = window.V4.sim.findUnit(st, id);
      if (!u || u.state !== 'active') return;
      var path = window.V4.plannedPath(st, u), t = u.order && u.order.kind === 'attack' ? window.V4.sim.findUnit(st, u.order.target) : null;
      if (t && t.state === 'active') D.svg('line', { x1: u.x * T, y1: u.y * T, x2: t.x * T, y2: t.y * T, 'class': 'order attack' }, layer);
      else if (path && path.kind === 'march' && u.order) {
        D.svg('polyline', { points: path.points.map(function (q) { return (q.x * T).toFixed(1) + ',' + (q.y * T).toFixed(1); }).join(' '), 'class': 'order' }, layer);
        var end = path.points[path.points.length - 1];
        D.svg('circle', { cx: end.x * T, cy: end.y * T, r: 6, 'class': 'order-end' }, layer);
      }
      var C = window.V4.CONFIG.UNIT[u.type];
      if (!C.melee) D.svg('circle', { cx: u.x * T, cy: u.y * T, r: C.range * T, 'class': 'reach' }, layer);
    });
    st.units.forEach(function (u) {
      if (u.state === 'dead' || u.state === 'gone' || !shown(st, u)) return;
      var on = sel.indexOf(u.id) >= 0, hit = st.tick - u.lastHitTick < 6;
      var g = D.svg('g', { 'class': 'unit' + (u.state === 'routing' ? ' routing' : '') + (on ? ' sel' : '') + (hit ? ' hit' : ''), 'data-id': u.id,
        transform: 'translate(' + (u.x * T).toFixed(1) + ',' + (u.y * T).toFixed(1) + ')' }, layer);
      if (over) {
        D.svg('circle', { r: 25, 'class': on ? 'foot on' : 'foot', 'stroke-width': (on ? 3 : 1.5) * z }, g);
        if (st.gen.facing) D.svg('path', { d: 'M0 -6 L8 0 L0 6 Z', 'class': 'front', transform: 'rotate(' + (u.dir * 180 / Math.PI).toFixed(0) + ') translate(26,0) scale(' + z + ')' }, g);
        g = D.svg('g', { transform: 'translate(0,-' + (24 + 13 * z) + ') scale(' + 0.68 * z + ')' }, g);      // the badge, over their heads
      } else if (on) D.svg('circle', { r: 23, 'class': 'halo' }, g);
      D.svg('circle', { r: 17, 'class': 'ring ' + colours[u.side], stroke: '#fff' }, g);
      // The front of the unit: a side or a back turned to the enemy is hit harder.
      if (st.gen.facing && !over) D.svg('path', { d: 'M17 -6 L25 0 L17 6 Z', 'class': 'front', transform: 'rotate(' + (u.dir * 180 / Math.PI).toFixed(0) + ')' }, g);
      D.svgText(g, 0, -1, I.animal[u.type], { 'font-size': 19 });
      // Men left (the bar) and morale (the thin line under it): red when it is about to break.
      var men = Math.max(0, u.people / u.start), mood = Math.max(0, u.morale / 100);
      D.svg('rect', { x: -16, y: 18, width: 32, height: 5, rx: 2, 'class': 'bar-back' }, g);
      D.svg('rect', { x: -16, y: 18, width: 32 * men, height: 5, rx: 2, 'class': 'bar-men' }, g);
      D.svg('rect', { x: -16, y: 23.5, width: 32 * mood, height: 2.5, rx: 1, 'class': 'bar-mood' + (mood < 0.35 ? ' low' : '') }, g);
      D.svgText(g, 0, 34, String(Math.ceil(u.people - 0.001)), { 'class': 'people' });
      if (u.general) D.svgText(g, 14, -14, '⭐' + (u.stars ? '★'.repeat(u.stars) : ''), { 'font-size': 11 });
      if (u.side === st.you && u.resting) D.svgText(g, -16, -14, '💤', { 'font-size': 11 });
      if (u.side === st.you && u.strikePrompt) D.svgText(g, -16, -14, '❗', { 'font-size': 14 });
    });
    if (!over) drawShots(layer, st, T);
  };

  // The battle being fought, small, at its place on the country and province maps. The ground is drawn once and kept.
  var ground = null, groundOf = null;
  U.view.inset = function (layer, w) {
    var st = U.live(w);
    if (!st) return;
    var f = XW.app.zoom.field(w, w.battle.to), k = f.w / (st.cols * window.V4.CONFIG.TILE);
    if (groundOf !== w.battle.id) { groundOf = w.battle.id; ground = D.svg('g', {}); U.view.drawField(ground, st); }
    var g = D.svg('g', { 'class': 'battle-inset', transform: 'translate(' + f.x + ',' + f.y + ') scale(' + k + ')' }, layer);
    g.appendChild(ground);
    U.view.drawUnits(D.svg('g', {}, g), st, {}, U.view.colours(w.battle));
    D.svg('rect', { x: 0, y: 0, width: st.cols * window.V4.CONFIG.TILE, height: st.rows * window.V4.CONFIG.TILE, 'class': 'edge' }, g);
  };
})();
