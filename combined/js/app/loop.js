// Expansion Wars (combined) — the frame loop and saving. Each frame: the world clock moves on at the rate of the scale
// on screen (time dilation), any country turn that is due is resolved, the scale on screen runs its own time, and the
// world is saved now and then. Whatever the scale, the same world is the one being changed.
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, C = XW.country, bus = XW.core.bus;
  var last = null, saveT = 0, glanceT = 0, genT = 0, pendingRender = false, running = false;

  // Save on this device at once, and to the family database (at once for a turn or a battle, otherwise when due).
  A.saveNow = function (reason) {
    var w = W.get();
    if (!w) return;
    W.saveLocal(w);
    W.cloud.sync(w, reason === 'turn' || reason === 'battle' || reason === 'button');
    saveT = 0;
  };

  function frame(now) {
    var w = W.get();
    var dt = last === null ? 0 : Math.min(0.25, (now - last) / 1000);
    last = now;
    if (w) {
      A.records.tick(w, dt);
      A.zoom.tick(dt);                             // the camera first: it may change the scale, and time with it
      // The battle page's pause and speed hold for the whole world. go: real seconds at that pace.
      var scale = w.view.scale, rate = W.rateFor(w, scale), go = dt * XW.unit.pace(w);
      W.advance(w, go, scale);
      // Fights on the provinces run in world time, so one resolves whether or not you are looking at it. A game that
      // is over stands still.
      if (!w.over && !(w.countdown > 0)) {
        XW.province.fights(w, go * rate, go);
        // Garrisons keep drifting towards the border, in peace and in war.
        XW.country.migrate(w, go * rate);
        // Marches walk on at every scale; at province scale its view runs them, with the garrisons.
        if (scale !== 'province' && w.marches.length) XW.province.step(w, { ids: [], inside: {} }, go * XW.province.pace(w), { grow: false });
      }
      var turned = false;
      while (W.turnDue(w)) { C.endTurn(w); turned = true; }
      if (turned) { bus.emit('world:turn', w); W.changed('turn'); A.saveNow('turn'); }
      // The battle goes on wherever you look, at the pace of the world: as fast as real time up close, four times that from the
      // country (W.CONFIG.BATTLE_COUNTRY).
      if (w.battle) XW.unit.run(w, go * rate / W.CONFIG.RATE.unit * (scale === 'country' ? W.CONFIG.BATTLE_COUNTRY : 1));
      A.views[w.view.scale].tick(w, dt);
      glanceT += dt;
      if (glanceT > 0.25) { glanceT = 0; A.glance.clock(w); A.glance.numbers(w); }
      genT += dt;
      if (genT >= 1) { genT = 0; W.tendGenerals(w); }
      saveT += dt;
      if (saveT > W.CONFIG.AUTOSAVE) { saveT = 0; W.saveLocal(w); W.cloud.sync(w, false); }
    }
    requestAnimationFrame(frame);
  }

  // A change redraws the scale on screen once, on the next frame, however many changes there were.
  bus.on('world:changed', function () {
    if (pendingRender) return;
    pendingRender = true;
    requestAnimationFrame(function () {
      pendingRender = false;
      var w = W.get();
      if (!w) return;
      A.views[w.view.scale].render(w);
      A.glance.render(w);
    });
  });

  // A battle is over. On its own page the result is on the card; anywhere else, say so.
  bus.on('battle:end', function (e) {
    var w = W.get();
    if (w.view.scale === 'unit') A.views.unit.ended();
    else A.toast('⚔️ ' + W.ownerName(w, e.won ? e.battle.attacker : e.battle.defender) + (e.won ? ' wins the battle and takes ' : ' holds ') + W.aLabel(e.battle.tier) + '.');
    W.changed('battle');
    A.saveNow('battle');
  });

  // A new fight on a province you hold or attack: say so, with the join button on the country and province screens.
  bus.on('fight:new', function (e) {
    if (e && e.you) A.toast(A.can('unit') ? 'A fight has started on one of your provinces. Zoom in to command it: left to itself, you need a quarter more soldiers.' : 'A fight has started on one of your provinces. It is fought in rounds.');
  });

  // Leaving the page or hiding the tab saves the world first.
  function flush() { if (W.get()) W.saveLocal(W.get()); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); else last = null; });

  A.start = function () {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  };
})();
