// Expansion Wars — unit battle engine: a battlefield cut from the map (req.land), instead of a generated one (field.js).
// It brings its own ground and roads, the place fought over, and where the attackers come from. This file puts the settlement
// on it, by tier, and works out where each side stands. Directions follow the attack: field.dir points the way the attackers go.
(function () {
  'use strict';
  var V4 = window.V4, C = V4.CONFIG;

  V4.landField = function (req) {
    var L = req.land, COLS = C.COLS, ROWS = C.ROWS, tiles = L.tiles.split(''), S = C.PLACE[L.tier] || C.PLACE.e;
    var cx = Math.floor(L.at.x), cy = Math.floor(L.at.y), rng = V4.rng(req.geoSeed || req.seed || 1), houses = [], interior = null, x, y;
    function get(xx, yy) { return xx >= 0 && xx < COLS && yy >= 0 && yy < ROWS ? tiles[yy * COLS + xx] : null; }
    function put(xx, yy, code) { if (get(xx, yy) !== null) tiles[yy * COLS + xx] = code; }
    function road(code) { return code === 'd' || code === 'b'; }
    var dx = L.at.x - L.from.x, dy = L.at.y - L.from.y, len = Math.hypot(dx, dy) || 1, dir = { x: dx / len, y: dy / len };

    // Nobody builds in a lake: the place itself stands on dry ground.
    for (y = cy - S.hy - 1; y <= cy + S.hy + 1; y++) for (x = cx - S.hx - 1; x <= cx + S.hx + 1; x++) if (get(x, y) !== null && !road(get(x, y))) put(x, y, 'g');
    if (S.walls) {
      // A wall all round, with gates where roads come in: the nearest to the attackers first, up to the number for the place.
      var ring = [], seen = {}, groups = [];
      for (x = -S.hx; x < S.hx; x++) ring.push([cx + x, cy - S.hy]);
      for (y = -S.hy; y < S.hy; y++) ring.push([cx + S.hx, cy + y]);
      for (x = S.hx; x > -S.hx; x--) ring.push([cx + x, cy + S.hy]);
      for (y = S.hy; y > -S.hy; y--) ring.push([cx - S.hx, cy + y]);
      ring.forEach(function (p, i) {
        if (seen[i] || !road(get(p[0], p[1]))) return;
        var g = [], k = i;
        while (g.length < ring.length && ring[k] && road(get(ring[k][0], ring[k][1])) && !seen[k]) { seen[k] = true; g.push(ring[k]); k = (k + 1) % ring.length; }
        var last = groups[0];                                        // a gate over the start of the ring is one gate
        if (last && k === 0 && last[0] === ring[0]) last.push.apply(last, g); else groups.push(g);
      });
      groups.sort(function (a, b) { return Math.hypot(a[0][0] - L.from.x, a[0][1] - L.from.y) - Math.hypot(b[0][0] - L.from.x, b[0][1] - L.from.y); });
      ring.forEach(function (p) { put(p[0], p[1], 'x'); });
      groups.slice(0, S.gates).forEach(function (g) { g.forEach(function (p) { put(p[0], p[1], 'y'); }); });
      for (y = cy - S.hy + 1; y < cy + S.hy; y++) for (x = cx - S.hx + 1; x < cx + S.hx; x++) if (!road(get(x, y))) put(x, y, 't');
      interior = { x0: cx - S.hx + 1, x1: cx + S.hx, y0: cy - S.hy + 1, y1: cy + S.hy, cap: S.cap };
    }
    // Houses, off the roads and off the middle.
    for (var n = 0, tries = 0; n < S.houses && tries < 80; tries++) {
      x = cx + Math.round((rng() * 2 - 1) * (S.hx - 1)); y = cy + Math.round((rng() * 2 - 1) * (S.hy - 1));
      if (road(get(x, y)) || get(x, y) === null || Math.abs(x - cx) + Math.abs(y - cy) < 2) continue;
      if (houses.some(function (h) { return Math.abs(h.x - x - 0.5) < 2 && Math.abs(h.y - y - 0.5) < 2; })) continue;
      put(x, y, 't'); houses.push({ x: x + 0.5, y: y + 0.5 }); n++;
    }

    // What can be walked to from the middle.
    var walk = {}, queue = [cy * COLS + cx];
    walk[queue[0]] = true;
    for (var i = 0; i < queue.length; i++) {
      var c0 = queue[i] % COLS, r0 = Math.floor(queue[i] / COLS);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) {
        var code = get(c0 + o[0], r0 + o[1]), k = (r0 + o[1]) * COLS + c0 + o[0];
        if (code === null || C.TERRAIN[code].impassable || walk[k]) return;
        walk[k] = true; queue.push(k);
      });
    }
    var open = queue.slice().sort(function (a, b) { return a - b; }).map(function (k) { return { x: k % COLS + 0.5, y: Math.floor(k / COLS) + 0.5 }; });
    // The walkable tiles in a box lying across the attack: from a to b along it, and `side` tiles either way.
    function zone(o, a, b, side) {
      return open.filter(function (p) {
        var along = (p.x - o.x) * dir.x + (p.y - o.y) * dir.y, across = (p.y - o.y) * dir.x - (p.x - o.x) * dir.y;
        return along >= a && along <= b && Math.abs(across) <= side;
      });
    }
    function inside(p) { return interior && p.x > interior.x0 && p.x < interior.x1 && p.y > interior.y0 && p.y < interior.y1; }
    var spawn = { 0: zone(L.from, -3, 2.5, 8).filter(function (p) { return !inside(p) && Math.hypot(p.x - L.at.x, p.y - L.at.y) > len * 0.7; }),
      1: interior ? open.filter(inside) : zone(L.at, -2, 5, 7) };
    var bbox = {};
    [0, 1].forEach(function (t) {
      var xs = spawn[t].map(function (p) { return p.x; }), ys = spawn[t].map(function (p) { return p.y; });
      bbox[t] = xs.length ? { x0: Math.max(0, Math.min.apply(null, xs) - 1), x1: Math.min(COLS, Math.max.apply(null, xs) + 1),
        y0: Math.max(0, Math.min.apply(null, ys) - 1), y1: Math.min(ROWS, Math.max.apply(null, ys) + 1) } : null;
    });
    // Where the beaten run to: the attackers back down their road, the defenders out the far side.
    var away = L.from, best = -Infinity;
    open.forEach(function (p) {
      if (p.x > 1 && p.y > 1 && p.x < COLS - 1 && p.y < ROWS - 1) return;
      var s = (p.x - L.at.x) * dir.x + (p.y - L.at.y) * dir.y;
      if (s > best) { best = s; away = p; }
    });
    return {
      cols: COLS, rows: ROWS, deployX: C.DEPLOY_X, tiles: tiles, land: true, lines: L.lines, dir: dir, home: [L.from, away], houses: houses,
      woodTiles: open.filter(function (p) { return tiles[Math.floor(p.y) * COLS + Math.floor(p.x)] === 'w'; }),
      objectives: [{ id: 'settlement', name: S.name, x: L.at.x, y: L.at.y, r: C.HOLD_RADIUS, settlement: true, owner: 1, prog: [0, C.HOLD] }],
      spawn: spawn, bbox: bbox, edge: { 0: [L.from], 1: [away] }, bell: L.at, interior: interior, settle: L.at,
      flank: [Math.round(ROWS * 0.25), Math.round(ROWS * 0.75)]
    };
  };
})();
