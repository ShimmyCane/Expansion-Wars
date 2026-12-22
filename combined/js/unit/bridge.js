// Expansion Wars (combined) — the bridge between the world and the unit battle engine (window.V4).
// A fight between two provinces becomes a battle request; the battle's result goes back into the world. Two kinds:
//   - an attack you start from the province window (U.start), and
//   - a fight already on a province, joined from the red Join battle button (U.startFight).
// world.battle holds the request and every order given, never the engine's live state, so the battle is plain JSON and
// can be rebuilt after a reload by replaying the orders (V4 battles are deterministic for the same request and orders).
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, W = XW.world;
  var V4 = window.V4;

  // The army a side brings. Soldiers become squads (dots) of at least MIN_SQUAD soldiers, in the unlock order: a type
  // joins only once every type before it is in (pikemen, archers, scouts, swordsmen, slingers, catapults). A second squad
  // of a type comes only when a squad of it would be more than SPLIT_OVER soldiers; otherwise there is just one. An army of
  // general (world/generals.js) brings one squad of heavy cavalry: an army of 100 has one, 500 has two.
  var ORDER = ['pikemen', 'archers', 'cavalry', 'swordsmen', 'slingers', 'catapults'];
  var MAX_DOTS = 10, MIN_SQUAD = 5, SPLIT_OVER = 10;

  // People in one squad for a battle of these sizes: the bigger side fields MAX_DOTS squads, and a squad is never under MIN_SQUAD.
  U.grainFor = function (a, d) { return Math.max(MIN_SQUAD, Math.ceil(Math.max(a, d, 1) / MAX_DOTS)); };

  function army(side, soldiers, grain, strategy, generals) {
    var left = soldiers, per = {}, units = [], dots = 0;
    var heavy = Math.min(V4.CONFIG.MAX_PER_TYPE, generals);
    if (heavy) { per.heavy = heavy; left -= heavy * V4.sim.peopleFor(grain, 'heavy'); dots += heavy; }
    for (var pass = 0; pass < 2; pass++) {
      if (pass === 1 && grain <= SPLIT_OVER) break;
      for (var i = 0; i < ORDER.length && dots < MAX_DOTS; i++) {
        var t = ORDER[i], need = V4.sim.peopleFor(grain, t);
        if (left < need) break;                                   // the next type stays locked
        if ((per[t] || 0) >= V4.CONFIG.MAX_PER_TYPE) continue;
        per[t] = (per[t] || 0) + 1; left -= need; dots++;
      }
    }
    ['heavy'].concat(ORDER).forEach(function (t) {
      if (per[t]) units.push({ type: t, count: per[t], strategy: t === 'archers' || t === 'slingers' ? 'kite' : strategy, formation: 'line' });
    });
    return units;
  }

  // A small hash, so each battle in a world has its own seed.
  function seedFor(w, n) { return ((w.seed * 2654435761) ^ (n * 40503)) >>> 0 || 1; }

  // The generals a side brings, as their stars, strongest first. ids: the side's generals in the world; with none (an
  // army that has not been looked at yet), as many as its size calls for, with no stars.
  function generals(w, ids, n) {
    var ranked = W.ranked(w, ids);
    if (ranked.length) return ranked.slice(0, V4.CONFIG.MAX_PER_TYPE).map(function (g) { return W.stars(g); });
    var out = [];
    for (var i = 0; i < W.genCount(n); i++) out.push(0);
    return out;
  }

  // How hard each side strikes, [attacker, defender]: the defender's edge on its own ground (HOME in unit/engine/config.js),
  // and the difficulty, which weakens the computer's side of a battle you are in (battle, in country/config.js DIFFICULTY).
  U.strengthFor = function (w, tier, you) {
    var s = [1, V4.CONFIG.HOME[tier]], D = XW.country.CONFIG.DIFFICULTY[w.difficulty || 'medium'];
    if (you !== null) s[1 - you] *= D.battle;
    return s;
  };

  // The battle request for `count` soldiers from province `from` attacking province `to`. attOwner is who attacks (it is
  // the owner of `from` unless a fight says otherwise); the defender is whoever holds `to` now, with its garrison.
  U.requestFor = function (w, from, to, count, attOwner, attGens, defGens) {
    var a = w.provs[from], d = w.provs[to], def = Math.floor(d.gar || 0);
    var att = attOwner === undefined ? a.owner : attOwner;
    var gA = generals(w, attGens === undefined ? (a.owner === att ? a.gens : []) : attGens, count);
    var gD = generals(w, defGens === undefined ? d.gens : defGens, def);
    var grain = U.grainFor(count, def);
    var you = att === w.you ? 0 : d.owner === w.you ? 1 : null;
    var woods = d.adj.some(function (q) { return w.provs[q].terrain === 'forest'; });
    var river = XW.province.riverBetween(w, from, to);
    var walls = ['t', 'c', 'f'].indexOf(d.tier) >= 0;   // towns, cities and fortresses have walls; villages do not
    return {
      seed: seedFor(w, w.battles.length + 1), scale: 'fortress', grain: grain, mode: you === null ? 'auto' : 'play', you: you === null ? undefined : you,
      attacker: { nation: W.ownerName(w, att), provinces: [from], pool: count, units: army('attacker', count, grain, 'engage', gA.length), reserve: [], generals: gA },
      defender: {
        nation: W.ownerName(w, d.owner), province: to, pool: def, population: 0,
        settlement: W.TIERS[d.tier].settlement, units: army('defender', def, grain, 'engage', gD.length), generals: gD
      },
      border: { river: river, road: true }, land: U.landFor(w, from, to),
      gen: {
        strength: U.strengthFor(w, d.tier, you), cover: [1, V4.CONFIG.HOME[d.tier]],
        brain: 'captain',      // each unit thinks for itself (unit/engine/sim/captain.js)
        size: 'small', river: river ? 'fords' : 'none', roads: true, grass: true,
        woods: woods, walls: walls, fatigue: true, facing: true, ambush: 'auto', approach: 'mixed', gates: 3
      }
    };
  };

  // Starts a battle you order: your soldiers leave their province, and the fight waits in world.battle until it is played.
  // Returns a message when it cannot start, or null.
  U.start = function (w, win, from, to, pct) {
    if (w.battle) return 'A battle is already being fought.';
    var a = w.provs[from], d = w.provs[to];
    if (!a || a.owner !== w.you) return 'Attack from one of your own provinces.';
    if (!d || d.owner === w.you) return 'Pick a province you do not hold.';
    if (XW.province.links(w, win, from).indexOf(to) < 0) return 'A battle is fought between neighbours: pick a province next to yours.';
    var why = W.whyNot(w, w.you, d);
    if (why) return why;
    var have = Math.floor(a.gar || 0), count = Math.min(have, Math.max(2, Math.floor(have * pct / 100)));
    if (count < 2) return 'Muster soldiers into that province first (at least 2).';
    var gens = count >= have - count ? (a.gens || []) : [];     // the generals go with the bigger part
    var req = U.requestFor(w, from, to, count, undefined, gens);
    var bad = V4.validateRequest(req);
    if (bad.length) return 'The battle could not be set up: ' + bad[0];
    a.gar -= count;
    if (gens.length) a.gens = [];
    w.battle = { id: XW.core.uuid(), from: from, to: to, attacker: a.owner, defender: d.owner, count: count, defCount: Math.floor(d.gar || 0), out: true,
      tier: d.tier, request: req, commands: [], tick: 0, started: w.time.t, fight: false, gens: gens, defGens: d.gens || [] };
    d.gar = 0;                                   // the garrison is in the battle until it is over
    d.gens = [];
    W.log(w, 'Battle: ' + count + ' soldiers attack ' + W.aLabel(d.tier) + ' held by ' + W.ownerName(w, d.owner) + '.');
    return null;
  };

  // Joins a fight already on province p (its attackers are waiting there). Either side may join. The garrison fights in
  // the battle, so it leaves the province until the battle is over. Returns a message when it cannot start, or null.
  U.startFight = function (w, p) {
    var f = p && p.fight;
    if (!f) return 'No fight here.';
    if (w.battle) return 'A battle is already being fought.';
    if (f.owner !== w.you && p.owner !== w.you) return 'You are not in this fight.';
    if (f.from === undefined || f.from < 0 || w.provs[f.from].adj.indexOf(p.id) < 0) return 'The attackers are not next to this province.';
    var count = Math.max(1, Math.floor(f.count)), def = Math.floor(p.gar || 0);
    var req = U.requestFor(w, f.from, p.id, count, f.owner, f.gens || [], p.gens || []);
    var bad = V4.validateRequest(req);
    if (bad.length) return 'The battle could not be set up: ' + bad[0];
    w.battle = { id: XW.core.uuid(), from: f.from, to: p.id, attacker: f.owner, defender: p.owner, count: count, defCount: def,
      tier: p.tier, request: req, commands: [], tick: 0, started: w.time.t, fight: true, out: true, gens: f.gens || [], defGens: p.gens || [] };
    p.fight = null;
    p.gar = 0;
    p.gens = [];
    W.log(w, 'Joined the fight at ' + W.aLabel(p.tier) + ': ' + count + ' attacking, ' + def + ' defending.');
    return null;
  };

  // The engine's live battle for world.battle: made from the request, with the orders given so far replayed.
  U.rebuild = function (w) {
    var b = w.battle;
    if (!b) return null;
    var st = V4.createBattle(b.request, { animate: true });
    var list = b.commands.slice(), i = 0;
    while (st.tick < b.tick && !st.done) {
      while (i < list.length && list[i].tick === st.tick) { V4.issue(st, list[i].cmd); i++; }
      V4.step(st);
    }
    st.commands = list.slice(0, i);
    return st;
  };

  // Keeps world.battle in step with the live battle: the tick reached and the orders given.
  U.record = function (w, st) {
    if (!w.battle || !st) return;
    w.battle.tick = st.tick;
    w.battle.commands = st.commands.slice();
  };

  // Plays the rest of a battle with no drawing (when you leave it, or a computer battle).
  U.finishAuto = function (st) {
    var guard = Math.ceil((V4.CONFIG.CAP[st.scale] || 120) / V4.CONFIG.TICK) + 10;
    while (!st.done && guard-- > 0) V4.step(st);
    return V4.result(st);
  };

  // ---- The live battle: it runs at every scale, whether or not you are looking at it --------------------------------
  // The engine's state is made when it is first needed (after a reload too) and kept while world.battle is the same.
  var live = null, owed = 0;
  U.clock = { paused: false, speed: 1 };          // the battle page's pause and speed; the world keeps the same pace
  U.last = null;                                  // the battle that ended last, for the page that still shows it

  U.live = function (w) {
    if (!w.battle) { live = null; return null; }
    if (!live || live.battle !== w.battle) { live = { battle: w.battle, st: U.rebuild(w) }; owed = 0; }
    return live.st;
  };
  // How fast you make the world go from the battle page: 0 while paused, and 1 at the other scales.
  U.pace = function (w) { return w.view.scale !== 'unit' ? 1 : U.clock.paused ? 0 : U.clock.speed; };

  // Runs the battle for `dt` seconds of battle time. When it ends, its result goes into the world at once.
  U.run = function (w, dt) {
    var st = U.live(w), n = 0;
    if (!st) return;
    owed += dt;
    while (owed >= V4.CONFIG.TICK && !st.done && n++ < 200) { V4.step(st); owed -= V4.CONFIG.TICK; }
    if (n >= 200) owed = 0;
    U.record(w, st);
    if (st.done) U.close(w);
  };
  // Ends the battle: the captains fight what is left of it at once, and the result goes into the world.
  U.close = function (w) {
    var st = U.live(w), b = w.battle;
    if (!st) return null;
    var r = U.finishAuto(st);
    U.record(w, st);
    U.last = { battle: b, result: r };
    var won = U.apply(w, r);
    live = null;
    XW.core.bus.emit('battle:end', { battle: b, result: r, won: won });
    return r;
  };

  // The result goes back into the world. A winning attacker takes the province with what it has left. Otherwise the
  // defenders keep what is left, and the attackers that are left go home: to the province they came from (a battle you
  // ordered), or to their nation's field army (a fight that was already on the province).
  U.apply = function (w, result) {
    var b = w.battle;
    if (!b) return null;
    var a = w.provs[b.from], d = w.provs[b.to];
    var attLeft = Math.max(0, Math.round(result.pool.attacker)), defLeft = Math.max(0, Math.round(result.pool.defender));
    var won = result.winner === 'attacker' && d.owner === b.defender;
    // The generals: a win +1 and a loss -1; each goes on with its army if that army is big enough to keep it.
    var gA = b.gens || [], gD = b.defGens || [];
    if (won) W.recordFight(w, gA, gD); else W.recordFight(w, gD, gA);
    if (attLeft < W.GEN.KEEP) gA = W.loseGenerals(w, gA, 'its army fell in battle');
    if (won || defLeft < W.GEN.KEEP) gD = W.loseGenerals(w, gD, won ? 'the province fell' : 'its army fell in battle');
    if (won) {
      W.capture(w, d, b.attacker, attLeft);
      d.gens = gA;
      W.log(w, W.ownerName(w, b.attacker) + ' wins the battle and takes ' + W.aLabel(d.tier) + ' (' + attLeft + ' soldiers hold it).');
    } else {
      if (d.owner === b.defender) {
        // Whoever came to the province meanwhile stays (b.out: the garrison had left it for the battle).
        d.gar = (b.out ? d.gar || 0 : 0) + defLeft;
        d.gens = W.mergeGenerals(w, d.gens, gD, d.gar);
      } else if (b.defender >= 0) {               // the province changed hands meanwhile: the defenders go to their field army
        var dn = w.nations[b.defender];
        dn.soldiers += defLeft; dn.gens = W.mergeGenerals(w, dn.gens, gD, dn.soldiers);
      }
      if (!b.fight && a.owner === b.attacker) { a.gar = (a.gar || 0) + attLeft; a.gens = W.mergeGenerals(w, a.gens, gA, a.gar); }
      else { var n = w.nations[b.attacker]; n.soldiers += attLeft; n.gens = W.mergeGenerals(w, n.gens, gA, n.soldiers); }
      W.log(w, W.ownerName(w, b.defender) + ' holds ' + W.aLabel(d.tier) + ' (' + defLeft + ' left). ' + attLeft + ' attackers fall back.');
    }
    w.battles.push({
      id: b.id, turn: w.time.turn, from: b.from, prov: b.to, attacker: b.attacker, defender: b.defender,
      count: b.count, defCount: b.defCount, winner: result.winner, how: result.how, seconds: result.seconds,
      left: { attacker: attLeft, defender: defLeft }, seed: b.request.seed, orders: b.commands.length, fight: !!b.fight
    });
    while (w.battles.length > W.CONFIG.BATTLES_KEPT) w.battles.shift();
    w.battle = null;
    XW.country.checkFallen(w);
    XW.country.updateNeighbours(w);
    return won;
  };
})();
