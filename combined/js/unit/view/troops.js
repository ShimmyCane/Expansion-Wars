// Expansion Wars (combined) — the soldiers of a 3D battle: each unit is a squad of small figures that march, close ranks,
// fight and fall; their standards; arrows and stones in the air; dust. Only looks: the battle itself is the engine's.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, X3 = U.view3d;
  var MAX = 400, DUST = 240;
  // How many figures a full squad of each type shows, and the room each takes.
  var SQUAD = { pikemen: [12, 7], swordsmen: [12, 7], archers: [10, 8], slingers: [10, 8], cavalry: [6, 12], heavy: [6, 13], catapults: [2, 22] };

  // The figure for each type, facing along x. `cloth` takes the side's colour; `rest` keeps its own.
  function figures() {
    var G = window.THREE, B = function (w, h, d) { return new G.BoxGeometry(w, h, d); }, skin = '#e8b98f', steel = '#c3c9d0', wood = '#7b5431', dark = '#4a3c36';
    var head = new G.SphereGeometry(1.7, 7, 5), cap = new G.ConeGeometry(2.1, 2.4, 7), body = B(3, 5, 4.4);
    function man(x, y, helmet) {
      return [[head, skin, x, y + 10.6, 0], [helmet === 'hood' ? new G.SphereGeometry(1.95, 7, 5) : cap, helmet === 'hood' ? '#8a6b48' : steel, x - (helmet === 'hood' ? 0.4 : 0), y + (helmet === 'hood' ? 11 : 12.4), 0]];
    }
    var legs = [[B(1.4, 4.2, 1.5), dark, 0.5, 2.1, 1.1], [B(1.4, 4.2, 1.5), dark, -0.5, 2.1, -1.1], [B(1.4, 1.4, 6.4), skin, 0.8, 7, 0]];
    function horse(coat) {
      return [[B(11, 4.6, 4), coat, 0, 7.6, 0], [B(3, 6.4, 2.4), coat, 6, 11, 0, 0, 0, -0.5], [B(4.6, 2.4, 2.2), coat, 8.6, 13.4, 0, 0, 0, -0.35], [B(1, 5, 1), dark, -6, 7, 0, 0, 0, -0.4], [B(0.8, 5, 0.9), dark, 5.2, 12.6, 0, 0, 0, -0.5]]
        .concat([[4, 1.3], [4, -1.3], [-4, 1.3], [-4, -1.3]].map(function (l) { return [B(1.3, 6, 1.3), coat, l[0], 3, l[1]]; }));
    }
    var rider = [[body, '#ffffff', -0.5, 12.4, 0]];
    return {
      pikemen: { rest: legs.concat(man(0, 0), [[B(0.6, 24, 0.6), wood, 3.4, 12, 2.4, 0, 0, -0.3], [new G.ConeGeometry(0.9, 3, 5), steel, 7.2, 24, 2.4, 0, 0, -0.3]]), cloth: [[body, '#ffffff', 0, 6.4, 0]] },
      swordsmen: { rest: legs.concat(man(0, 0), [[B(0.6, 7, 1.1), steel, 3.6, 9.6, 2.8, 0, 0, -0.5], [B(0.5, 1.4, 1.4), '#d9b24c', 3, 6.2, -2.2]]), cloth: [[body, '#ffffff', 0, 6.4, 0], [B(0.8, 5.4, 4.2), '#ffffff', 2.6, 6.2, -2.2]] },
      archers: { rest: legs.concat(man(0, 0, 'hood'), [[new G.TorusGeometry(4, 0.35, 4, 8, Math.PI), wood, 2, 8, 2, 0, 0, -Math.PI / 2], [B(1.4, 5, 1.4), '#8a5a33', -2, 7.4, -0.8, 0, 0, 0.3]]), cloth: [[body, '#ffffff', 0, 6.4, 0]] },
      slingers: { rest: legs.concat([[head, skin, 0, 10.6, 0], [new G.SphereGeometry(1.8, 6, 4), '#5b4030', -0.4, 11.2, 0], [B(5, 0.35, 0.35), '#8a6b48', 2, 12.6, 2.8, 0, 0, 0.5], [new G.SphereGeometry(0.9, 5, 4), '#777777', 4.2, 13.8, 2.8]]), cloth: [[body, '#ffffff', 0, 6.4, 0]] },
      cavalry: { rest: horse('#8b5e3c').concat(man(-0.5, 6), [[B(16, 0.6, 0.6), wood, 5, 12, 2.8, 0, 0, 0.15]]), cloth: rider.concat([[B(5, 0.8, 5), '#ffffff', -0.5, 10.2, 0]]) },
      heavy: { rest: horse('#4b4039').concat([[head, steel, -0.5, 16.8, 0], [B(0.8, 3, 0.8), '#c23b3b', -0.8, 19.4, 0], [B(20, 0.9, 0.9), '#e9dfc8', 7, 12.6, 3, 0, 0, 0.12], [B(3, 3, 3), steel, 7, 13.5, 0, 0, 0, -0.35]]), cloth: rider.concat([[B(12, 5.4, 5), '#ffffff', 0, 7, 0], [B(0.8, 5, 4), '#ffffff', 2.2, 12.6, -2.6]]) },
      catapults: { rest: [[B(18, 1.8, 2), wood, 0, 4, 4.4], [B(18, 1.8, 2), wood, 0, 4, -4.4], [B(2, 11, 2), wood, 1, 9, 4.4], [B(2, 11, 2), wood, 1, 9, -4.4], [B(2, 2, 11), wood, 1, 14, 0], [B(16, 1.4, 1.4), '#94683d', -5, 11, 0, 0, 0, -0.5], [new G.SphereGeometry(2.4, 7, 5), '#77716a', -11.5, 15.6, 0]]
        .concat([[6, 5.8], [-6, 5.8], [6, -5.8], [-6, -5.8]].map(function (w) { return [new G.CylinderGeometry(3, 3, 1.2, 9), dark, w[0], 3, w[1], Math.PI / 2]; }), [[head, skin, -9, 10.6, 8], [B(1.4, 4.2, 2.6), dark, -9, 2.1, 8]]), cloth: [[body, '#ffffff', -9, 6.4, 8]] },
      standard: { rest: legs.concat(man(0, 0), [[B(0.7, 26, 0.7), wood, 2, 13, 0], [new G.SphereGeometry(1, 6, 4), '#e2b93f', 2, 26.4, 0]]), cloth: [[body, '#ffffff', 0, 6.4, 0], [B(0.5, 8, 11), '#ffffff', 2, 21, 5.6]] }
    };
  }

  // Where each figure of a squad stands, seen from its middle: [forward, across]. n is how many there are now.
  function places(form, n, gap) {
    var wide = { line: Math.ceil(n / 2), column: 2, shield: Math.ceil(n / 2.5), scatter: Math.ceil(Math.sqrt(n * 1.4)) }[form] || Math.ceil(n / 2), out = [];
    var g = gap * (form === 'shield' ? 0.75 : form === 'scatter' ? 1.35 : 1), rows = Math.ceil(n / wide);
    if (wide * g > 44) g = 44 / wide;
    for (var i = 0; i < n; i++) {
      var r = Math.floor(i / wide), here = Math.min(wide, n - r * wide), loose = form === 'scatter' ? 0.5 : 0.08;
      out.push([((rows - 1) / 2 - r) * Math.max(g, gap * 0.9) + Math.sin(i * 12.9) * g * loose, (i % wide - (here - 1) / 2) * g + Math.cos(i * 7.3) * g * loose]);
    }
    return out;
  }

  // Makes the soldiers for a battle. Returns draw(st, dt, shown), called every frame.
  X3.troops = function (scene, V, colour) {
    var G = window.THREE, T = window.V4.CONFIG.TILE, parts = figures(), mesh = {}, o = new G.Object3D(), c = new G.Color();
    var squads = {}, fallen = [], dust = [], clock = 0, seen = {};
    function make(geo, mat, n, shadow) {
      var m = new G.InstancedMesh(geo, mat, n);
      m.frustumCulled = false; m.castShadow = shadow; m.count = 0;
      scene.add(m);
      return m;
    }
    Object.keys(parts).forEach(function (k) {
      mesh[k] = { rest: make(X3.join(parts[k].rest), new G.MeshLambertMaterial({ vertexColors: true }), MAX, true), cloth: make(X3.join(parts[k].cloth), new G.MeshLambertMaterial({ vertexColors: true }), MAX, true) };
      mesh[k].cloth.setColorAt(0, c.set('#ffffff'));
    });
    var arrow = make(X3.join([[new G.BoxGeometry(9, 0.5, 0.5), '#5b4030'], [new G.ConeGeometry(0.8, 2.2, 4), '#d5dade', 5.4, 0, 0, 0, 0, -Math.PI / 2], [new G.BoxGeometry(2, 1.6, 0.3), '#ffffff', -4, 0, 0]]), new G.MeshLambertMaterial({ vertexColors: true }), 300, true);
    var stone = make(new G.DodecahedronGeometry(3), new G.MeshLambertMaterial({ color: '#6d675d', flatShading: true }), 40, true);
    var puff = make(new G.IcosahedronGeometry(3, 1), new G.MeshLambertMaterial({ color: '#e6d9bb', transparent: true, opacity: 0.5, depthWrite: false }), DUST, false);

    function put(m, x, y, z, turn, lean, roll, size) {
      if (m.count >= m.instanceMatrix.count) return -1;
      o.position.set(x, y, z); o.rotation.set(roll || 0, turn, lean || 0, 'YZX'); o.scale.setScalar(size || 1); o.updateMatrix();
      m.setMatrixAt(m.count, o.matrix);
      return m.count++;
    }
    function figure(kind, side, x, y, z, turn, lean, roll, size) {
      put(mesh[kind].rest, x, y, z, turn, lean, roll, size);
      var i = put(mesh[kind].cloth, x, y, z, turn, lean, roll, size);
      if (i >= 0) mesh[kind].cloth.setColorAt(i, colour(side));
    }
    function kick(x, z, size, n) {
      for (var i = 0; i < n && dust.length < DUST; i++) dust.push({ x: x + (Math.random() - 0.5) * 9, z: z + (Math.random() - 0.5) * 9, t: 0, life: 0.5 + Math.random() * 0.6, size: size * (0.6 + Math.random() * 0.6) });
    }
    function footing(x, z) { return V.tile(Math.floor(x / T), Math.floor(z / T)) === 'b' ? 1.4 : V.water(x, z) > 0.4 ? -4 : 0; }

    function squad(st, u, dt) {
      var S = SQUAD[u.type], cap = Math.min(S[0], Math.max(1, Math.round(u.start))), n = Math.max(1, Math.min(cap, Math.ceil(cap * u.people / u.start - 0.01))), q = squads[u.id];
      if (!q) q = squads[u.id] = { x: u.x * T, z: u.y * T, turn: -u.dir, men: [], at: clock };
      // Out of sight for a while: it does not slide to where it is now.
      if (clock - q.at > 0.4) { q.x = u.x * T; q.z = u.y * T; q.turn = -u.dir; q.men = []; }
      q.at = clock;
      var ease = 1 - Math.exp(-dt * 9), dx = u.x * T - q.x, dz = u.y * T - q.z, going = Math.hypot(dx, dz) > 0.25, d = Math.atan2(Math.sin(-u.dir - q.turn), Math.cos(-u.dir - q.turn));
      q.x += dx * ease; q.z += dz * ease; q.turn += d * (1 - Math.exp(-dt * 7));
      var spots = places(u.state === 'routing' ? 'scatter' : u.formation, n, S[1]), cos = Math.cos(q.turn), sin = Math.sin(q.turn);
      while (q.men.length > n) {                                  // those who fell lie where they stood
        var gone = q.men.pop();
        if (fallen.length < 120) fallen.push({ kind: u.type, side: u.side, x: gone.x, z: gone.z, turn: q.turn, t: 0 });
        kick(gone.x, gone.z, 1, 2);
      }
      var hit = st.tick - u.lastHitTick < 8, mounted = u.type === 'cavalry' || u.type === 'heavy', engine = u.type === 'catapults';
      var foe = !st.done && (hit || st.units.some(function (e) { return e.state === 'active' && !window.V4.sim.allied(st, e.side, u.side) && Math.hypot(e.x - u.x, e.y - u.y) < 1.6; }));
      spots.forEach(function (p, i) {
        var tx = q.x + p[0] * cos + p[1] * sin, tz = q.z - p[0] * sin + p[1] * cos, m = q.men[i];
        if (!m) m = q.men[i] = { x: tx, z: tz };
        var k = 1 - Math.exp(-dt * (5 + i % 4)), walk = going || Math.hypot(tx - m.x, tz - m.z) > 1.2;
        m.x += (tx - m.x) * k; m.z += (tz - m.z) * k;
        var beat = clock * (mounted ? 13 : 11) + i * 1.9, y = footing(m.x, m.z), lean = 0, push = 0;
        if (walk && !engine) { y += Math.abs(Math.sin(beat)) * (mounted ? 2.2 : 1.2); lean = Math.sin(beat) * (mounted ? 0.09 : 0.04); }
        if (foe && u.state === 'active' && !engine) { push = Math.max(0, Math.sin(clock * 8 + i * 2.4)) * 2.6; lean -= push * 0.09; }
        figure(u.type, u.side, m.x + cos * push, y, m.z - sin * push, q.turn + (u.state === 'routing' ? Math.sin(beat * 0.5) * 0.4 : 0), lean, 0, u.general && i === 0 ? 1.25 : 1);
      });
      if (going && mounted && Math.random() < dt * 14) kick(q.x - cos * 12, q.z + sin * 12, 0.8, 1);
      if (u.state === 'active' && !engine) {
        var back = -(Math.abs(spots[spots.length - 1][0]) + 7), sx = q.x + back * cos, sz = q.z - back * sin;
        figure('standard', u.side, sx, footing(sx, sz) + (going ? Math.abs(Math.sin(clock * 11)) : 0), sz, q.turn, Math.sin(clock * 2 + u.id) * 0.04, 0, u.general ? 1.3 : 1);
      }
    }

    function shots(st) {
      st.events.forEach(function (e) {
        var big = e.kind === 'shot', life = big ? 0.9 : 0.5, k = (st.t - e.t) / life;
        if (k > 1) { if (big && !seen[e.t + '|' + e.x1]) { seen[e.t + '|' + e.x1] = true; kick(e.x2 * T, e.y2 * T, 2.4, 9); } return; }
        var x = (e.x1 + (e.x2 - e.x1) * k) * T, z = (e.y1 + (e.y2 - e.y1) * k) * T, a = Math.atan2(e.y2 - e.y1, e.x2 - e.x1), far = Math.hypot(e.x2 - e.x1, e.y2 - e.y1) * T;
        var top = far * (big ? 0.42 : 0.24), y = 9 + 4 * top * k * (1 - k), slope = Math.atan2(4 * top * (1 - 2 * k), far);
        if (big) { put(stone, x, y, z, clock * 5, clock * 3, 0, 1); return; }
        for (var i = -2; i <= 2; i++) put(arrow, x - Math.sin(a) * i * 5 - Math.cos(a) * (i * i % 3) * 5, y - (i * i % 3), z + Math.cos(a) * i * 5 - Math.sin(a) * (i * i % 3) * 5, -a, slope, 0, 1);
      });
    }

    return function draw(st, dt, shown) {
      clock += dt;
      Object.keys(mesh).forEach(function (k) { mesh[k].rest.count = mesh[k].cloth.count = 0; });
      arrow.count = stone.count = puff.count = 0;
      st.units.forEach(function (u) { if (u.state !== 'dead' && u.state !== 'gone' && shown(st, u)) squad(st, u, dt); });
      // The last men of a squad that is lost fall too.
      st.units.forEach(function (u) {
        var q = squads[u.id];
        if (u.state !== 'dead' || !q || !q.men.length) return;
        if (clock - q.at < 0.4) q.men.forEach(function (m) { fallen.push({ kind: u.type, side: u.side, x: m.x, z: m.z, turn: q.turn, t: 0 }); kick(m.x, m.z, 1, 1); });
        q.men = [];
      });
      fallen = fallen.filter(function (f) { f.t += dt; return f.t < 7; });
      fallen.forEach(function (f) { figure(f.kind, f.side, f.x, 1 - Math.max(0, f.t - 5) * 3, f.z, f.turn, 0, Math.min(1, f.t * 3) * Math.PI / 2, 1); });
      shots(st);
      dust = dust.filter(function (p) { p.t += dt; return p.t < p.life; });
      dust.forEach(function (p) { var k = p.t / p.life; put(puff, p.x, 2 + k * 8, p.z, p.x, 0, 0, p.size * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75))); });
      Object.keys(mesh).forEach(function (k) { mesh[k].rest.instanceMatrix.needsUpdate = mesh[k].cloth.instanceMatrix.needsUpdate = true; mesh[k].cloth.instanceColor.needsUpdate = true; });
      arrow.instanceMatrix.needsUpdate = stone.instanceMatrix.needsUpdate = puff.instanceMatrix.needsUpdate = true;
    };
  };
})();
