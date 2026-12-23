// Expansion Wars (combined) — country scale: what a nation can see (the cloud of war), and the retinue of a settlement's
// tower. Answers only; nothing here changes the world.
(function () {
  'use strict';
  var XW = window.XW, C = XW.country, W = XW.world;
  function K() { return C.CONFIG; }

  // The soldiers in a settlement's tower. Not stored: they are replenished every turn, so a province's retinue is
  // whatever its tier holds. Empty dots and terrain have none.
  C.retinue = function (p) {
    if (!p || p.kind !== 'province') return 0;
    return K().RETINUE[p.tier] || 0;
  };

  // Every province nation i can see, as { provinceId: true }. A nation sees its own land, the land within its sight of each
  // of its provinces (by tier, one more hop with generals), and within TRADE_SIGHT hops of each nation it trades with.
  // One multi-source search over the map: each cell keeps the most hops left to see it with. Terrain is passed through.
  C.visibleOf = function (w, i) {
    var P = w.provs, n = w.nations[i], general = n && n.gens && n.gens.length ? K().GENERAL_SIGHT : 0;
    var budget = {}, buckets = [], top = 0, seen = {};
    function push(id, hops) {
      if (budget[id] !== undefined && budget[id] >= hops) return;
      budget[id] = hops;
      (buckets[hops] = buckets[hops] || []).push(id);
      if (hops > top) top = hops;
    }
    P.forEach(function (p) {
      if (p.kind !== 'province') return;
      if (p.owner === i) push(p.id, (K().SIGHT[p.tier] || 0) + general);
      else if (p.owner >= 0 && p.owner !== i && w.nations[p.owner] && w.nations[p.owner].alive && W.rel(w, i, p.owner).trade) {
        push(p.id, K().TRADE_SIGHT);
      }
    });
    for (var h = top; h >= 0; h--) {
      (buckets[h] || []).forEach(function (id) {
        if (budget[id] !== h) return;                      // a later, longer reach replaced this entry
        if (h > 0) P[id].adj.forEach(function (q) { push(q, h - 1); });
      });
    }
    Object.keys(budget).forEach(function (id) { if (P[id].kind === 'province') seen[id] = true; });
    return seen;
  };

  // Does nation i see any of nation n's land (or is it i itself)? Its numbers are shown only then. Pass `seen` as above.
  C.nationSeen = function (w, i, n, seen) {
    if (n.id === i) return true;
    var s = seen || C.visibleOf(w, i);
    return w.provs.some(function (p) { return p.kind === 'province' && p.owner === n.id && s[p.id]; });
  };

  // Can nation i see province p? Its own land and terrain always. Pass `seen` (from visibleOf) to check many at once.
  C.canSee = function (w, i, p, seen) {
    if (p.kind !== 'province' || p.owner === i) return true;
    return !!(seen || C.visibleOf(w, i))[p.id];
  };
})();
