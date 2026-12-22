// Expansion Wars — unit battle engine: the captain, the brain of each unit in a battle with gen.brain 'captain'.
// A captain does what it is told first (march, attack-move, attack, hold), and thinks for itself the rest of the time:
//   - it picks its target by match-up, distance, weakness and who else is on it, not simply the nearest enemy;
//   - it finds its way by road, round rivers and woods, and keeps clear of the enemies that beat it;
//   - it marches in column, scatters under arrows, and stands in a shield wall face to face (unless you choose its formation);
//   - foot soldiers close round a target's side and rear; ranged units shoot from behind the line and step back from a charge;
//   - a general leads from just behind the fighting; a badly shaken unit pulls back to its friends to recover.
// It only knows what its side can see. Every number is in C.CAPTAIN. No random draws, so replays stay exact.
// Part of the battle simulation (no DOM). Functions shared between the parts live on V4._ (K).
(function () {
  'use strict';
  var V4 = window.V4, C = V4.CONFIG, K = V4._ = V4._ || {};
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  // gen.brain is one word for every side, or a list with one for each side (the bot tests play one brain against another).
  K.smart = function (st, side) {
    var b = st.gen.brain;
    return (Array.isArray(b) ? b[side] : b) === 'captain';
  };

  // ---- Finding the way ---------------------------------------------------------

  // Travel time from every tile to a target tile (Dijkstra), for foot or for horse. With avoid, tiles near the enemies that
  // beat this unit type cost more, so horse ride round pikemen and archers do not walk into swords.
  function heapPush(h, n, d) {
    var i = h.length;
    h.push([d, n]);
    while (i > 0) { var p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; var t = h[p]; h[p] = h[i]; h[i] = t; i = p; }
  }
  function heapPop(h) {
    var top = h[0], last = h.pop();
    if (h.length) {
      h[0] = last;
      for (var i = 0; ;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < h.length && h[l][0] < h[m][0]) m = l;
        if (r < h.length && h[r][0] < h[m][0]) m = r;
        if (m === i) break;
        var t = h[m]; h[m] = h[i]; h[i] = t; i = m;
      }
    }
    return top;
  }

  function dangers(st, u) {
    var seen = st.seen[u.side], U = C.UNIT[u.type];
    return st.units.filter(function (e) {
      if (e.state !== 'active' || K.allied(st, e.side, u.side) || !seen[e.id] || !C.UNIT[e.type].melee) return false;
      return U.melee ? U.mounted && K.counter(e.type, u.type) > 1 : true;
    });
  }

  function costField(st, u, tx, ty, avoid) {
    var B = C.CAPTAIN, mounted = C.UNIT[u.type].mounted, epoch = Math.floor(st.tick / B.think);
    if (st.pathEpoch !== epoch) { st.pathEpoch = epoch; st.danger = {}; }
    var c0 = K.clamp(Math.floor(tx), 0, st.cols - 1), r0 = K.clamp(Math.floor(ty), 0, st.rows - 1);
    var key = c0 + ',' + r0 + (mounted ? 'm' : 'f'), cache = st.paths = st.paths || {}, extra = null;
    if (avoid) {
      var foes = dangers(st, u);
      if (foes.length) {
        key += u.side + u.type; cache = st.danger;
        if (!cache[key]) {
          extra = new Float32Array(st.cols * st.rows);
          foes.forEach(function (e) {
            var R = Math.ceil(B.avoid), ec = Math.floor(e.x), er = Math.floor(e.y);
            for (var y = Math.max(0, er - R); y <= Math.min(st.rows - 1, er + R); y++) {
              for (var x = Math.max(0, ec - R); x <= Math.min(st.cols - 1, ec + R); x++) {
                var d = K.dist(x + 0.5, y + 0.5, e.x, e.y);
                if (d < B.avoid) extra[y * st.cols + x] += B.avoidCost * (1 - d / B.avoid);
              }
            }
          });
        }
      }
    }
    var F = cache[key];
    if (!F) {
      var N = st.cols * st.rows, cost = new Float32Array(N);
      for (var i = 0; i < N; i++) {
        var T = C.TERRAIN[st.field.tiles[i]];
        cost[i] = T.impassable ? Infinity : 1 / (T.speed * (mounted && T.cavSpeed ? T.cavSpeed : 1)) + (extra ? extra[i] : 0);
      }
      F = cache[key] = { d: new Float32Array(N).fill(Infinity), cost: cost, heap: [] };
      F.d[r0 * st.cols + c0] = 0;
      heapPush(F.heap, r0 * st.cols + c0, 0);
    }
    return F;
  }

  // Works the field out only as far as it is needed: until tile `to` is settled. A later call carries on from there.
  function reach(st, F, to) {
    var d = F.d, h = F.heap, cost = F.cost, cols = st.cols;
    while (h.length && h[0][0] <= d[to]) {
      var top = heapPop(h), n = top[1];
      if (top[0] > d[n]) continue;
      var c = n % cols, r = (n - c) / cols, own = cost[n] === Infinity ? 1 : cost[n];
      for (var k = 0; k < 8; k++) {
        var nc = c + DIRS[k][0], nr = r + DIRS[k][1];
        if (nc < 0 || nr < 0 || nc >= cols || nr >= st.rows) continue;
        var m = nr * cols + nc;
        if (cost[m] === Infinity) continue;
        if (k > 3 && (cost[r * cols + nc] === Infinity || cost[nr * cols + c] === Infinity)) continue;   // no cutting corners
        var nd = top[0] + (k > 3 ? 1.4142 : 1) * (own + cost[m]) / 2;
        if (nd < d[m] - 1e-4) { d[m] = nd; heapPush(h, m, nd); }
      }
    }
  }

  // The next tile on the quickest way, or null when there is none (or this is the target's tile).
  function next(st, F, x, y) {
    var c = K.clamp(Math.floor(x), 0, st.cols - 1), r = K.clamp(Math.floor(y), 0, st.rows - 1), f = F.d, cost = F.cost;
    reach(st, F, r * st.cols + c);
    var best = null, bd = f[r * st.cols + c];
    if (!(bd > 0)) return null;
    for (var k = 0; k < 8; k++) {
      var nc = c + DIRS[k][0], nr = r + DIRS[k][1];
      if (nc < 0 || nr < 0 || nc >= st.cols || nr >= st.rows) continue;
      if (k > 3 && (cost[r * st.cols + nc] === Infinity || cost[nr * st.cols + c] === Infinity)) continue;
      var nd = f[nr * st.cols + nc];
      if (nd < bd) { bd = nd; best = { x: nc + 0.5, y: nr + 0.5 }; }
    }
    return best;
  }

  // Walks there by the quickest way. Close by, over open ground, it goes straight.
  function travel(st, u, tx, ty, mul, dt, avoid) {
    var d = K.dist(u.x, u.y, tx, ty);
    if (d < 1.5 && K.passableAt(st, tx, ty) && K.passableAt(st, (u.x + tx) / 2, (u.y + ty) / 2)) return K.moveUnit(st, u, tx, ty, mul, dt);
    // Towards something far off, the middle of its patch of ground will do: a moving target then needs few new fields.
    if (d > 9) {
      var qx = Math.floor(tx / 3) * 3 + 1.5, qy = Math.floor(ty / 3) * 3 + 1.5;
      if (K.passableAt(st, qx, qy) && K.insideWalls(st, qx, qy) === K.insideWalls(st, tx, ty)) { tx = qx; ty = qy; }
    }
    var f = costField(st, u, tx, ty, avoid), n = next(st, f, u.x, u.y);
    if (n) K.moveUnit(st, u, n.x, n.y, mul, dt);
    else K.moveUnit(st, u, tx, ty, mul, dt);
  }

  // The way a unit will take to a point, for drawing.
  K.captainPath = function (st, u, x0, y0, x1, y1) {
    var pts = [{ x: x0, y: y0 }], x = x0, y = y0, f = costField(st, u, x1, y1, false);
    for (var g = 0; g < 400; g++) {
      var n = next(st, f, x, y);
      if (!n) break;
      pts.push(n); x = n.x; y = n.y;
    }
    if (pts.length > 1) pts.pop();                 // the last tile is the target's own: end on the point itself
    pts.push({ x: x1, y: y1 });
    return pts;
  };

  // ---- Choosing a target ---------------------------------------------------------

  // How good target e is for unit u. Higher is better; under 0 is a fight u would rather not start.
  function worth(st, u, e, d) {
    var B = C.CAPTAIN, U = C.UNIT[u.type], E = C.UNIT[e.type];
    var give = U.atk * K.counter(u.type, e.type) * u.people / Math.max(1, e.people);
    var take = E.atk * K.counter(e.type, u.type) * e.people / Math.max(1, u.people);
    if (!U.melee && E.melee) take *= 0.5;          // it has to reach the shooter first
    var s = Math.log((give + 0.05) / (take + 0.05)) * B.matchup;
    s -= Math.max(0, d - U.range) / U.speed * B.travel;
    s += (1 - e.people / e.start) * B.weak + (1 - e.morale / 100) * B.shaken;
    s += Math.min(3, e.claimed || 0) * B.focus;
    if (u.target === e.id) s += B.stick;
    // The enemy that is on a friend's archers is everybody's business.
    if (e.preys) s += B.rescue;
    if (e.general) s += B.general;
    if (e.onPoint) s += B.point;                   // it is taking an objective
    if (K.facingOn(st) && d < 6 && K.hitZone(st, u, e) > 0) s += B.exposed;
    return s;
  }

  // The best target among the seen enemies that pass ok(e, d), or null.
  function pick(st, u, ok) {
    var best = null, seen = st.seen[u.side];
    for (var i = 0; i < st.units.length; i++) {
      var e = st.units[i];
      if (e.state !== 'active' || !seen[e.id] || K.allied(st, e.side, u.side)) continue;
      var d = K.dist(u.x, u.y, e.x, e.y);
      if (ok && !ok(e, d)) continue;
      var s = worth(st, u, e, d);
      if (!best || s > best.s) best = { e: e, d: d, s: s };
    }
    return best;
  }

  // Ground wins battles: for each objective its side does not hold (or that an enemy is standing on), the captains nearest
  // to it with no orders go and stand on it. Foot soldiers only, and only once they
  // are near: nobody runs out alone.
  function holders(st, side) {
    var B = C.CAPTAIN;
    st.field.objectives.forEach(function (o) {
      var theirs = o.owner === null || !K.allied(st, o.owner, side), foes = 0;
      st.units.forEach(function (e) {
        if (e.state === 'active' && !K.allied(st, e.side, side) && K.dist(e.x, e.y, o.x, o.y) <= o.r) { e.onPoint = true; foes++; }
      });
      if (!theirs && !foes) return;
      // The enemy has nearly taken it: anyone who can walk goes, shooters and horse too. One of ours on it stops the clock.
      var late = o.prog.some(function (p, t) { return p > B.late && o.owner !== t && !K.allied(st, t, side); });
      var free = st.units.filter(function (u) {
        return u.side === side && u.state === 'active' && !u.order && !(u.station && u.station.guard) && !u.resting && !u.holder &&
          u.type !== 'catapults' && (late || (C.UNIT[u.type].melee && !C.UNIT[u.type].mounted && K.dist(u.x, u.y, o.x, o.y) < B.holdFrom)) &&
          !(u.strategy === 'ambush' && !u.sprung);
      });
      free.sort(function (a, b) {
        return (K.dist(a.x, a.y, o.x, o.y) / C.UNIT[a.type].speed - K.dist(b.x, b.y, o.x, o.y) / C.UNIT[b.type].speed) || a.id - b.id;
      });
      free.slice(0, late ? B.holders + 1 : foes ? Math.max(B.holders, foes) : B.holders).forEach(function (u) { u.holder = o; u.late = late; });
    });
  }

  // Once a step, for each side with captains: who is being attacked by how many, and which enemies are in among the shooters.
  K.captainStep = function (st) {
    var any = false;
    for (var t = 0; t < st.teams; t++) if (K.smart(st, t)) any = true;
    if (!any) return;
    st.units.forEach(function (u) { u.claimed = 0; u.preys = false; u.onPoint = false; u.holder = null; u.late = false; });
    st.units.forEach(function (u) {
      if (u.state !== 'active') return;
      if (u.target) { var e = K.findUnit(st, u.target); if (e && e.state === 'active') e.claimed++; else u.target = null; }
      if (!C.UNIT[u.type].melee) return;
      u.preys = st.units.some(function (v) {
        return v.state === 'active' && !K.allied(st, v.side, u.side) && !C.UNIT[v.type].melee && K.dist(u.x, u.y, v.x, v.y) < C.CAPTAIN.preyRange;
      });
    });
    for (t = 0; t < st.teams; t++) if (K.smart(st, t)) holders(st, t);
  };

  // ---- Fighting ------------------------------------------------------------------

  // Steps away from an enemy, towards friends when there are any, over ground it can walk on.
  function stepBack(st, u, from, dt) {
    var best = null, f = K.forward(st, u.side);
    for (var k = 0; k < 8; k++) {
      var len = k > 3 ? 1.4142 : 1, x = u.x + DIRS[k][0] / len * 1.2, y = u.y + DIRS[k][1] / len * 1.2;
      if (!K.passableAt(st, x, y)) continue;
      var s = K.dist(x, y, from.x, from.y) - 0.25 * (f.x * (x - u.x) + f.y * (y - u.y)) + 0.3 * K.terrainAt(st, x, y).speed;
      st.units.forEach(function (v) {
        if (v.state !== 'active' || v === u) return;
        var dv = K.dist(x, y, v.x, v.y);
        if (K.allied(st, v.side, u.side)) { if (C.UNIT[v.type].melee && dv < 6) s += 0.15 * (6 - dv) / 6; }
        else if (dv < 3) s -= 3 - dv;
      });
      if (!best || s > best.s) best = { s: s, x: x, y: y };
    }
    if (best) K.moveUnit(st, u, best.x, best.y, 1, dt);
  }

  // Where to stand to hit target e: foot soldiers take a free place round it, its side or rear for choice.
  function standAt(st, u, e) {
    var B = C.CAPTAIN, best = null;
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4, x = e.x + Math.cos(a), y = e.y + Math.sin(a);
      if (!K.passableAt(st, x, y)) continue;
      var s = -K.dist(u.x, u.y, x, y) + B.flank * (K.facingOn(st) ? K.hitZone(st, { x: x, y: y }, e) : 0);
      for (var i = 0; i < st.units.length; i++) {
        var v = st.units[i];
        if (v !== u && v !== e && v.state === 'active' && K.dist(v.x, v.y, x, y) < 0.8) s -= 2;
      }
      if (!best || s > best.s) best = { s: s, x: x, y: y };
    }
    return best || e;
  }

  // Fights target t: closes, flanks, shoots, or keeps its distance, by what kind of unit it is.
  function fight(st, u, t, dt, hits, mul) {
    var U = C.UNIT[u.type], e = t.e, d = K.dist(u.x, u.y, e.x, e.y), B = C.CAPTAIN;
    u.target = e.id;
    if (!U.melee) {
      // A melee enemy is nearly on it: step back while that gets it clear, as long as someone is there to step back to.
      var near = pick(st, u, function (v, dv) { return C.UNIT[v.type].melee && dv < B.stepBack; });
      if (near && U.speed > C.UNIT[near.e.type].speed && near.d > 1.2) { stepBack(st, u, near.e, dt); return; }
      if (d <= U.range && d >= U.minRange) { K.fire(st, u, e, d, hits); return; }
      if (d < U.minRange) { stepBack(st, u, e, dt); return; }
      travel(st, u, e.x, e.y, mul, dt, true);
      return;
    }
    if (d <= U.range) { K.fire(st, u, e, d, hits); return; }
    // On its way to a chosen target, a foot soldier fights whoever is already in reach. Horse ride on.
    if (!U.mounted) {
      var touch = pick(st, u, function (v, dv) { return dv <= U.range; });
      if (touch) { K.fire(st, u, touch.e, touch.d, hits); return; }
    }
    var at = d < B.surround ? standAt(st, u, e) : e;
    travel(st, u, at.x, at.y, mul, dt, U.mounted);
    if (U.mounted) u.chargeT = C.CHARGE.window;
  }

  // Shoots or strikes at the best enemy in reach without moving. True when there was one.
  function fireInReach(st, u, hits) {
    var U = C.UNIT[u.type], t = pick(st, u, function (e, d) { return d <= U.range && d >= U.minRange; });
    if (!t) return false;
    u.target = t.e.id;
    K.fire(st, u, t.e, t.d, hits);
    return true;
  }

  // The order is carried out: from here on the unit guards this spot.
  function guardHere(u, x, y) { u.order = null; u.station = { x: x, y: y, guard: true }; }

  // ---- Orders ----------------------------------------------------------------------

  function obey(st, u, o, dt, hits) {
    var U = C.UNIT[u.type], B = C.CAPTAIN;
    if (o.kind === 'hold') { fireInReach(st, u, hits); return; }
    if (o.kind === 'attack') {
      var t = K.findUnit(st, o.target);
      if (!t || t.state !== 'active') { guardHere(u, u.x, u.y); return; }
      if (st.seen[u.side][t.id]) { o.x = t.x; o.y = t.y; fight(st, u, { e: t }, dt, hits, 1); return; }
      // Out of sight: go to where it was last seen, and give up the chase there.
      if (o.x === undefined || K.dist(u.x, u.y, o.x, o.y) < 0.5) { guardHere(u, u.x, u.y); return; }
      travel(st, u, o.x, o.y, 1, dt, false);
      return;
    }
    // A route. 'move' is an attack-move: it stops to fight what comes near. 'march' and 'rush' go where they are told.
    var p = o.points[o.i], mul = o.mode === 'rush' ? C.RUSH_MOVE : 1;
    if (o.mode === 'move') {
      var foe = pick(st, u, function (e, d) { return d <= Math.max(U.range, B.aggro); });
      if (foe) { fight(st, u, foe, dt, hits, 1); return; }
    } else if (o.mode === 'march' && U.melee) fireInReach(st, u, hits);   // strikes at what it brushes past, and keeps going
    if (K.dist(u.x, u.y, p.x, p.y) > 0.3) {
      var x = u.x, y = u.y;
      travel(st, u, p.x, p.y, mul, dt, false);
      // Pushed about by friends at the point itself, or the point is not walkable: near enough is there.
      o.stuck = K.dist(u.x, u.y, x, y) < 0.2 * U.speed * dt || (K.dist(u.x, u.y, p.x, p.y) < 1.2 && (o.near = (o.near || 0) + dt) > 2) ? (o.stuck || 0) + dt : 0;
      if (o.stuck < 1.5) return;
    }
    o.i++; o.near = 0; o.stuck = 0;
    if (o.i >= o.points.length) guardHere(u, p.x, p.y);
  }

  // ---- Thinking for itself -----------------------------------------------------------

  // The point a side works towards: the first objective it does not hold (a side that holds them all guards the first).
  function goal(st, side) {
    var list = st.field.objectives, o = list.filter(function (q) { return q.owner === null || !K.allied(st, q.owner, side); })[0];
    return o || list[0] || { x: st.cols / 2, y: st.rows / 2 };
  }

  // Whether to wait for the others this step. On the march the army keeps loosely together. Near the enemy it forms up: the
  // line closes up, the shooters stay behind it, and the horse waits for the lines to meet before it strikes. Nobody waits
  // while the enemy is taking an objective.
  function formUp(st, u, foe, g) {
    if (u.side > 1) return false;
    var B = C.CAPTAIN, U = C.UNIT[u.type], close = foe && foe.d <= B.contact;
    if (foe && foe.d <= U.range + 0.5) return false;
    var losing = st.field.objectives.some(function (o) {
      return o.prog.some(function (p, t) { return p > B.urgent && t !== u.side && (o.owner === null || o.owner !== t) && !K.allied(st, t, u.side); });
    });
    if (losing) return false;
    var f = K.forward(st, u.side), way = function (v) { return v.x * f.x + v.y * f.y; }, me = way(u);
    // Open ground is taken first and the army forms up on it. A walled place is gone into together: the army gathers outside.
    if (!K.insideWalls(st, g.x, g.y)) { if (!U.mounted && me < way(g) - 1) return false; }
    else if (me > way(g) - B.gather + 3 || (me < way(g) - B.gather && !close)) return false;
    var rear = Infinity, front = -Infinity, met = false;
    st.units.forEach(function (v) {
      if (v.side !== u.side || v.state !== 'active' || v.resting) return;
      if (st.tick - v.lastHitTick < 40) met = true;
      if (v.order || v.station || !C.UNIT[v.type].melee || C.UNIT[v.type].mounted) return;
      var p = way(v);
      if (me - p < B.stray) rear = Math.min(rear, p);      // one that is left far behind is not waited for
      front = Math.max(front, p);
    });
    if (front === -Infinity) return false;
    if (U.mounted) return !met && me > front + (close ? 0 : B.loose);
    if (!U.melee) return me > front - (close ? 1 : -1);
    return me > rear + (close ? B.tight : B.loose);
  }

  // Shaken units go back to recover: until steady again, or for good if everybody else has gone.
  function recover(st, u, dt) {
    var B = C.CAPTAIN;
    if (u.morale < B.withdraw) u.resting = true;
    if (!u.resting) return false;
    var near = null, mates = 0;
    st.units.forEach(function (v) {
      if (v.state !== 'active' || v === u) return;
      if (K.allied(st, v.side, u.side)) { if (!v.resting) mates++; return; }
      var d = K.dist(u.x, u.y, v.x, v.y);
      if (st.seen[u.side][v.id] && (!near || d < near.d)) near = { e: v, d: d };
    });
    if (u.morale >= B.steady || !mates) { u.resting = false; return false; }
    if (!near || near.d > B.safe) return true;           // clear of the enemy: stand and recover
    // Running from something faster only shows it your back: turn and fight.
    if (near.d < 1.6 && C.UNIT[near.e.type].melee && C.UNIT[near.e.type].speed >= C.UNIT[u.type].speed) return false;
    stepBack(st, u, near.e, dt);
    return true;
  }

  function alone(st, u, dt, hits) {
    var U = C.UNIT[u.type], B = C.CAPTAIN, S = u.station;
    // The enemy has nearly taken the ground: stand on it, whatever else is going on. One unit there stops the clock.
    if (u.late && K.dist(u.x, u.y, u.holder.x, u.holder.y) > u.holder.r * 0.9) { u.resting = false; travel(st, u, u.holder.x, u.holder.y, 1, dt, false); return; }
    if (recover(st, u, dt)) return;
    if (u.general && !u.holder && !S && u.strategy !== 'rush' && lead(st, u, dt, hits)) return;
    if (S && !u.holder) {
      // At a post: fight what comes near it. An enemy that shoots at it from outside the post is gone after.
      var reach = S.guard ? B.guard : K.insideWalls(st, S.x, S.y) ? B.walls : B.post, hit = st.tick - u.lastHitTick < 20;
      var t = pick(st, u, function (e, d) { return d <= U.range || K.dist(e.x, e.y, S.x, S.y) <= reach + (hit ? B.sally : 0); });
      if (t) { fight(st, u, t, dt, hits, 1); return; }
      u.target = null;
      if (K.dist(u.x, u.y, S.x, S.y) > 0.3) travel(st, u, S.x, S.y, 1, dt, false);
      return;
    }
    // Take the ground, then hold it: work towards the goal, fight what is in the way or near it, and do not chase off.
    var g = goal(st, u.side), speed = C.STRATEGY[u.strategy === 'ambush' ? 'rush' : u.strategy].speed, eager = u.strategy === 'rush' || u.sprung;
    var foe = pick(st, u, function (e, d) {
      if (d <= U.range || e.onPoint) return true;
      if (u.general && !eager && !withFriends(st, u, e)) return false;       // the general fights where its soldiers are
      return d <= B.aggro || K.dist(e.x, e.y, g.x, g.y) <= B.keep;
    });
    var inGround = K.dist(u.x, u.y, g.x, g.y) <= g.r * 0.9;
    if (foe) {
      if (foe.d > U.range && !eager && !foe.e.onPoint) {
        if (formUp(st, u, foe, g)) { K.face(st, u, foe.e); return; }
        var local = K.localCount(st, u);
        if (local.foes > (local.friends + u.people) * C.LOCAL.outnumbered && foe.d < 4) {
          if (U.mounted || !U.melee) { stepBack(st, u, foe.e, dt); return; }
          if (local.friends > 0 && !u.holder) { K.face(st, u, foe.e); return; }
        }
        if (u.holder && inGround && foe.d > 2.5) { K.face(st, u, foe.e); return; }   // let them come
      }
      if (u.holder && !inGround && foe.d > U.range) { travel(st, u, g.x, g.y, speed, dt, false); return; }
      fight(st, u, foe, dt, hits, speed);
      return;
    }
    u.target = null;
    if (formUp(st, u, null, g)) return;
    // Everyone has a place of their own by the goal: the line in front, the rest behind it.
    var f = K.forward(st, u.side), k = ((u.id * 7) % 5 - 2) * 0.9, on = U.melee && !U.mounted ? 0.8 : -1.6;
    var gx = g.x + f.x * on - f.y * k, gy = g.y + f.y * on + f.x * k;
    if (u.holder || !K.passableAt(st, gx, gy)) { gx = g.x; gy = g.y; }
    if (K.dist(u.x, u.y, gx, gy) > (u.holder ? g.r * 0.5 : 0.5)) travel(st, u, gx, gy, speed, dt, true);
  }

  // The general leads from just behind the fighting: its soldiers strike half as hard again near it, and lose heart when it
  // falls. It strikes what comes close, and otherwise keeps up with the foremost of them. False when it is on its own.
  function lead(st, u, dt, hits) {
    var B = C.CAPTAIN, f = K.forward(st, u.side), best = null, foes = st.units.filter(function (e) { return e.state === 'active' && !K.allied(st, e.side, u.side) && st.seen[u.side][e.id]; });
    st.units.forEach(function (v) {
      if (v === u || v.side !== u.side || v.state !== 'active' || v.resting || v.general || C.UNIT[v.type].mounted || v.type === 'catapults') return;
      // The friend with the most friends round it, nearest to the enemy.
      var s = 0, near = Infinity;
      foes.forEach(function (e) { near = Math.min(near, K.dist(v.x, v.y, e.x, e.y)); });
      st.units.forEach(function (o) { if (o.side === u.side && o.state === 'active' && K.dist(o.x, o.y, v.x, v.y) <= C.GENERAL.radius) s += 1; });
      s -= (near === Infinity ? 0 : Math.min(near, 20) * 0.3);
      if (!best || s > best.s) best = { v: v, s: s, near: near };
    });
    if (!best) return false;
    var t = pick(st, u, function (e, d) { return d <= C.UNIT[u.type].range || (d <= B.leadReach && K.dist(e.x, e.y, best.v.x, best.v.y) <= B.leadReach); });
    if (t && u.morale > B.steady) { fight(st, u, t, dt, hits, 1); return true; }
    u.target = null;
    var x = best.v.x - f.x * B.leadBack, y = best.v.y - f.y * B.leadBack;
    if (!K.passableAt(st, x, y)) { x = best.v.x; y = best.v.y; }
    if (K.dist(u.x, u.y, x, y) > 0.6) travel(st, u, x, y, 1, dt, false);
    else fireInReach(st, u, hits);
    return true;
  }

  function withFriends(st, u, e) {
    return st.units.some(function (v) { return v !== u && v.side === u.side && v.state === 'active' && K.dist(v.x, v.y, e.x, e.y) <= C.GENERAL.radius; });
  }

  // The formation for the moment, unless you have chosen one yourself (u.drilled): a march column while the enemy is far off,
  // scattered under arrows or with enemies on several sides, a shield wall face to face with one, and a line for a charge.
  function drill(st, u) {
    var B = C.CAPTAIN, U = C.UNIT[u.type], near = Infinity, close = 0, shot = false;
    if (u.drilled || (st.tick + u.id) % 5) return;
    st.units.forEach(function (e) {
      if (e.state !== 'active' || K.allied(st, e.side, u.side) || !st.seen[u.side][e.id]) return;
      var d = K.dist(u.x, u.y, e.x, e.y), E = C.UNIT[e.type];
      near = Math.min(near, d - (E.melee ? E.speed * 1.5 : E.range));
      if (!U.melee && d <= U.range) near = 0;                // in range to shoot: done marching
      if (E.melee && d < B.press) close++;
      if (!E.melee && d < E.range + 1) shot = true;
    });
    if (st.tick - u.lastHitTick < 20) near = 0;
    u.formation = near > B.column && !u.station ? 'column' : U.mounted ? 'line' : !U.melee ? 'scatter' :
      close === 1 ? 'shield' : close > 1 || shot ? 'scatter' : 'line';
  }

  // What a unit with a captain does this step. The ambush of a hidden unit works as it always has (sim/decide.js).
  K.captain = function (st, u, dt, hits) {
    drill(st, u);
    if (u.order) { obey(st, u, u.order, dt, hits); return; }
    if (u.strategy === 'ambush' && !u.sprung) {
      var near = K.nearestAny(st, u);
      if (!near || near.d > C.STRATEGY.ambush.trigger) { u.strikePrompt = false; return; }
      if (!K.isPlayer(st, u) || st.gen.ambush === 'auto' || u.strikeOrdered) { K.strike(st, u, hits); return; }
      u.strikePrompt = true;
      return;
    }
    alone(st, u, dt, hits);
  };
})();
