// Expansion Wars — records kept on this device for the home page: your best province battle wins (scores/index.html), and your
// last battles, to play again (recent/index.html). The keys and shapes are the ones the archived builds used. Nothing here
// goes to the network.
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, C = XW.country, U = XW.unit, bus = XW.core.bus;
  var SCORES = 'xw_scores_v1', BATTLES = 'xw4-replays', KEEP_SCORES = 10, KEEP_BATTLES = 50;

  // A list kept under a key. Null when what is there cannot be read: then it is left alone.
  function read(key) {
    try { var v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : null; } catch (e) { return null; }
  }
  function write(key, list) { try { localStorage.setItem(key, JSON.stringify(list)); return true; } catch (e) { return false; } }

  // A level won: 1000, up to 1200 more for speed (2 a second under ten minutes), 50 a province and 1 a soldier.
  function score(w) {
    var mine = w.provs.filter(function (p) { return p.owner === w.you; }), secs = Math.round(w.played || 0);
    var men = mine.reduce(function (n, p) { return n + (p.gar || 0); }, 0);
    return { score: Math.round(1000 + Math.max(0, 600 - secs) * 2 + mine.length * 50 + men), level: w.level, seconds: secs, at: new Date().toISOString() };
  }

  A.records = {
    // Each frame: the time played on a level, and its score once, when it is won.
    tick: function (w, dt) {
      if (!w.level || w.scored) return;
      if (!w.over && !(w.countdown > 0)) { w.played = (w.played || 0) + dt; return; }
      if (w.over !== 'won' || w.played === undefined) return;      // a level won before scores were kept has no time
      w.scored = true;
      var list = read(SCORES);
      if (list) write(SCORES, list.concat(score(w)).sort(function (a, b) { return b.score - a.score; }).slice(0, KEEP_SCORES));
    },
    // Keeps a finished battle of yours, with where in which world it was, so the same ground can be made again.
    battle: function (w, e) {
      var b = e.battle, req = b.request, list = read(BATTLES);
      if (!list || req.you === undefined || req.you === null) return;
      list.push({ id: b.id, created_at: new Date().toISOString(), scale: req.scale, seed: req.seed, mode: 'play', request: req, commands: b.commands,
        result: { winner: e.result.winner, how: e.result.how, seconds: e.result.seconds }, world: { seed: w.seed, from: b.from, to: b.to } });
      list = list.slice(-KEEP_BATTLES);
      while (list.length && !write(BATTLES, list)) list.shift();   // no room: the oldest go
    },
    // The battle picked on the Map creator page, as a new world with that battle in it; null when none was, or it cannot be played.
    launch: function () {
      var rec = null;
      try { rec = JSON.parse(sessionStorage.getItem('xw-launch-battle')); sessionStorage.removeItem('xw-launch-battle'); } catch (e) { return null; }
      return rec ? A.records.again(rec) : null;
    },
    again: function (rec) {
      var req = rec && rec.request, at = rec && rec.world;
      if (!req || !req.attacker || !req.defender || !at || window.V4.validateRequest(req).length || (req.you !== 0 && req.you !== 1)) return null;
      var w = C.newWorld(at.seed), from = w.provs[at.from], to = w.provs[at.to];
      if (!from || !to || from.kind !== 'province' || to.kind !== 'province') return null;
      from.owner = req.you === 0 ? w.you : 1; to.owner = req.you === 0 ? 1 : w.you;
      if (req.land) to.tier = req.land.tier;
      to.gar = 0;
      w.battle = { id: XW.core.uuid(), from: from.id, to: to.id, attacker: from.owner, defender: to.owner, count: req.attacker.pool, defCount: req.defender.pool,
        out: true, tier: to.tier, request: req, commands: [], tick: 0, started: w.time.t, fight: false, gens: [], defGens: [] };
      w.view.scale = 'unit'; w.view.prov = to.id;
      return w;
    }
  };
  bus.on('battle:end', function (e) { if (W.get()) A.records.battle(W.get(), e); });
})();
