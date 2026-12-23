// Expansion Wars (combined) — country scale: the end of a turn. Called by the app when the world clock says a turn is due
// (world/clock.js), or when you press Ready. Everything queued plays out together, then the economy runs.
(function () {
  'use strict';
  var XW = window.XW, C = XW.country, W = XW.world;
  function K() { return C.CONFIG; }

  C.endTurn = function (w) {
    if (!w || w.over) return;
    // Power at the start of each turn, so the computer can see who is falling.
    C.alive(w).forEach(function (n) { n.powerOld = n.powerNow; n.powerNow = C.power(w, n); });
    w.offers = w.offers.filter(function (o) { return w.time.turn - o.turn < K().OFFER_TURNS; });
    C.alive(w).forEach(function (n) { C.autopilot(w, n); });
    C.planAI(w);
    var q = w.queue;
    w.queue = [];
    q.filter(function (x) { return x.type !== 'attack' && x.type !== 'claim' && x.type !== 'move'; }).forEach(function (x) { C.applyDiplomacy(w, x); });
    // Garrison moves: the orders you queued, then the garrisons that move to the border on their own.
    C.resolveMoves(w, q);
    // Armies on the road: the marches due this turn fight now; a queued attack that is too far for one turn sets out
    // and fights when it arrives (C.marchTurns). The rest fight at once, as before.
    w.used = {};
    var fights = [];
    (w.marching || []).filter(function (m) { return m.arrive <= w.time.turn; }).forEach(function (m) {
      if (W.rel(w, m.from, m.to).war) fights.push({ from: m.from, to: m.to, pct: m.pct });
      else W.log(w, w.nations[m.from].name + "'s march on " + w.nations[m.to].name + ' is called off: the war is over.');
    });
    w.marching = (w.marching || []).filter(function (m) { return m.arrive > w.time.turn; });
    q.filter(function (x) { return x.type === 'attack'; }).forEach(function (x) {
      var R = C.route(w, x.from, x.to), turns = R ? C.marchTurns(R.dist) : 0;
      if (turns === 0) { fights.push(x); return; }
      if (w.marching.some(function (m) { return m.from === x.from; })) { W.log(w, w.nations[x.from].name + ' is still on the march.'); return; }
      w.marching.push({ from: x.from, to: x.to, pct: x.pct, arrive: w.time.turn + turns });
      W.log(w, w.nations[x.from].name + ' sets out for ' + w.nations[x.to].name + '; fights at the end of turn ' + (w.time.turn + turns) + '.');
    });
    fights.sort(function () { return Math.random() - 0.5; }).forEach(function (x) { C.battle(w, x); });
    q.filter(function (x) { return x.type === 'claim'; }).sort(function () { return Math.random() - 0.5; })
      .forEach(function (x) { C.claimLand(w, x); });
    // Neutral garrisons grow back slowly.
    w.provs.forEach(function (p) {
      if (p.kind === 'province' && p.owner < 0) p.gar = Math.min(K().NEUTRAL_MAX, (p.gar || 0) + K().NEUTRAL_GROW);
    });
    C.alive(w).forEach(function (n) { C.economy(w, n); });
    C.updateNeighbours(w);
    Object.keys(w.rel).forEach(function (k) {
      var r = w.rel[k];
      if (r.trade) r.rep = Math.min(100, r.rep + 1);
      if (r.ally) r.rep = Math.min(100, r.rep + 1);
      if (r.truce > 0) r.truce--;
    });
    C.checkFallen(w);
    C.checkWin(w);
    w.time.turn++;
  };

  // A nation with no provinces left has fallen; its wars and treaties end. Also called after a capture at province scale.
  C.checkFallen = function (w) {
    w.nations.forEach(function (n) {
      if (!n.alive || C.provCount(w, n) > 0) return;
      n.alive = false;
      w.nations.forEach(function (k) {
        if (k.id !== n.id) { var r = W.rel(w, n.id, k.id); r.war = false; r.trade = false; r.ally = false; }
      });
      w.offers = (w.offers || []).filter(function (o) { return o.from !== n.id && o.to !== n.id; });   // a fallen nation offers nothing
      W.log(w, n.name + ' has fallen.');
    });
  };

  C.checkWin = function (w) {
    if (!w.nations[w.you].alive) { w.over = 'lost'; W.log(w, 'Your nation has fallen.'); return; }
    // In province battles your allies are on your side: the game is won when every opponent has fallen.
    var foe = function (n) { return n.id !== w.you && !(w.level && W.rel(w, w.you, n.id).ally); };
    if (!C.alive(w).some(foe)) { w.over = 'won'; W.log(w, w.level ? 'Every opponent has fallen. You win!' : 'Every other nation has fallen. You win!'); }
  };
})();
