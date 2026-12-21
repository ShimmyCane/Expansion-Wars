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

  // Tiles, in runs of the same ground along each row (far fewer shapes than one per tile).
  U.view.drawField = function (layer, st) {
    var T = window.V4.CONFIG.TILE;
    D.clear(layer);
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

  // colours: the CSS owner class for each side. ui.sel: the ids of the selected units (their orders are drawn too).
  U.view.drawUnits = function (layer, st, ui, colours) {
    var T = window.V4.CONFIG.TILE, I = window.V4.INSIGNIA, sel = ui.sel || [];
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
      if (on) D.svg('circle', { r: 23, 'class': 'halo' }, g);
      D.svg('circle', { r: 17, 'class': 'ring ' + colours[u.side], stroke: '#fff' }, g);
      // The front of the unit: a side or a back turned to the enemy is hit harder.
      if (st.gen.facing) D.svg('path', { d: 'M17 -6 L25 0 L17 6 Z', 'class': 'front', transform: 'rotate(' + (u.dir * 180 / Math.PI).toFixed(0) + ')' }, g);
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
    drawShots(layer, st, T);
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
