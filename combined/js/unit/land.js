// Expansion Wars (combined) — the battlefield as a piece of the map. A battle is fought on the ground round the province it
// is for: the same lakes, forests, mountains and rivers, the roads to its neighbours, and the attackers on the road they
// came by. The result is plain data (req.land), kept with the battle, so it rebuilds the same after a reload.
// The engine puts the settlement on it (unit/engine/land.js). No drawing here.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, D = XW.core, G = XW.core.geom;
  var COLS = 50, ROWS = 32;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  U.FIELD = 110;                       // how wide a battlefield is, in map units: a province and the edge of its neighbours
  var RIVER = 2.4;                     // half the width of a river, in map units

  // A battlefield's place on the map: round the middle of its province, and never over the edge of the map.
  U.fieldRect = function (w, prov) {
    var p = w.provs[prov], C = XW.country.CONFIG, fw = U.FIELD, fh = fw * ROWS / COLS;
    return { x: clamp(p.x - fw / 2, 0, C.W - fw), y: clamp(p.y - fh / 2, 0, C.H - fh), w: fw, h: fh };
  };

  // The lines a river runs along, between and round the provinces on its way (every map draws these).
  U.riverLines = function (w) {
    var out = [];
    w.rivers.forEach(function (path) {
      var edges = [];
      for (var s = 0; s < path.length - 1; s++) {
        var e = G.sharedEdge(w.provs[path[s]].cell, w.provs[path[s + 1]].cell);
        edges.push(e);
        if (e) out.push([e.a, e.b]);
      }
      for (var m = 1; m < path.length - 1; m++) {
        if (!edges[m - 1] || !edges[m]) continue;
        var arc = G.borderArc(w.provs[path[m]].cell, edges[m - 1], edges[m]);
        for (var i = 0; i + 1 < arc.length; i++) out.push([arc[i], arc[i + 1]]);
      }
    });
    return out;
  };

  function toLine(p, a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }

  // The ground for an attack on province `to` from its neighbour `from`.
  U.landFor = function (w, from, to) {
    var R = U.fieldRect(w, to), T = R.w / COLS, p = w.provs[to], tiles = [], c, r;
    var rnd = D.rng((w.seed || 1) * 131 + to);           // the same place always has the same ground
    function at(q) { return { x: (q.x - R.x) / T, y: (q.y - R.y) / T }; }
    var cells = w.provs.filter(function (q) {
      return q.kind === 'terrain' && q.cell &&
        Math.min.apply(null, q.cell.map(function (v) { return v.x; })) < R.x + R.w && Math.max.apply(null, q.cell.map(function (v) { return v.x; })) > R.x &&
        Math.min.apply(null, q.cell.map(function (v) { return v.y; })) < R.y + R.h && Math.max.apply(null, q.cell.map(function (v) { return v.y; })) > R.y;
    });
    var rivers = U.riverLines(w), code = { lake: 'v', forest: 'w', mountain: 'm' };
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      var q = { x: R.x + (c + 0.5) * T, y: R.y + (r + 0.5) * T }, hit = cells.filter(function (t) { return G.inPoly(q, t.cell); })[0];
      tiles.push(rivers.some(function (l) { return toLine(q, l[0], l[1]) < RIVER; }) && !(hit && hit.terrain === 'lake') ? 'r' : hit ? code[hit.terrain] || 'g' : 'g');
    }
    // A few copses and stretches of tall grass, off the middle. More trees beside a forest.
    var home = at(p), wild = p.adj.concat(p.id).some(function (k) { return w.provs[k].terrain === 'forest'; }) ? 4 : 2;
    function patch(kind, size) {
      var x = 2 + rnd() * (COLS - 4), y = 2 + rnd() * (ROWS - 4), s = size * (0.7 + rnd() * 0.6);
      if (Math.hypot(x - home.x, y - home.y) < 9 + s) return;
      for (var i = 0; i < tiles.length; i++) {
        var d = Math.hypot(i % COLS + 0.5 - x, Math.floor(i / COLS) + 0.5 - y);
        if (d < s && tiles[i] === 'g' && rnd() > 0.15) tiles[i] = kind;
      }
    }
    for (var n = 0; n < wild; n++) patch('w', 2.4);
    for (n = 0; n < 4; n++) patch('h', 2.2);

    // The roads to the neighbours, with a bridge wherever one crosses water. The road the attackers come by always gets through.
    function road(other, sure) {
      var a = home, b = at(other), x = Math.floor(a.x), y = Math.floor(a.y), tx = Math.floor(b.x), ty = Math.floor(b.y);
      var dx = Math.abs(tx - x), dy = Math.abs(ty - y), sx = tx > x ? 1 : -1, sy = ty > y ? 1 : -1, ix = 0, iy = 0, line = [];
      while (x >= 0 && y >= 0 && x < COLS && y < ROWS) {
        line.push(y * COLS + x);
        if (ix >= dx && iy >= dy) break;
        if ((ix + 0.5) * dy < (iy + 0.5) * dx) { x += sx; ix++; } else { y += sy; iy++; }
      }
      if (!sure && line.some(function (k) { return tiles[k] === 'v' || tiles[k] === 'm'; })) line = line.slice(0, line.findIndex(function (k) { return tiles[k] === 'v' || tiles[k] === 'm'; }));
      line.forEach(function (k) { tiles[k] = tiles[k] === 'r' || tiles[k] === 'v' || tiles[k] === 'b' ? 'b' : 'd'; });
      return line;
    }
    p.adj.forEach(function (k) { if (w.provs[k].kind === 'province' && k !== from) road(w.provs[k], false); });
    var way = road(w.provs[from], true);

    // Where the attackers start: on that road, as far out as the field goes.
    var start = way[way.length - 1];
    for (var i = way.length - 1; i >= 0; i--) {
      c = way[i] % COLS; r = Math.floor(way[i] / COLS);
      if (c >= 2 && r >= 2 && c < COLS - 2 && r < ROWS - 2) { start = way[i]; break; }
    }
    // The same ground as shapes, in tiles, for drawing it just as the other maps do.
    function pt(q) { var t = at(q); return [Math.round(t.x * 100) / 100, Math.round(t.y * 100) / 100]; }
    var lines = {
      cells: cells.map(function (q) { return { t: q.terrain, pts: q.cell.map(pt) }; }),
      rivers: rivers.filter(function (l) { return toLine(p, l[0], l[1]) < R.w; }).map(function (l) { return pt(l[0]).concat(pt(l[1])); }),
      roads: p.adj.filter(function (k) { return w.provs[k].kind === 'province'; }).map(function (k) { return pt(p).concat(pt(w.provs[k])); })
    };
    return { lines: lines, tiles: tiles.join(''), tier: p.tier, at: { x: Math.floor(home.x) + 0.5, y: Math.floor(home.y) + 0.5 },
      from: { x: start % COLS + 0.5, y: Math.floor(start / COLS) + 0.5 } };
  };
})();
