// Expansion Wars — start-up: load the world saved on this device for the mode (or make a new one), show the scale it was
// left on, and start the frame loop.
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, D = XW.core;

  var saved = W.loadLocal(), again = A.mode.id === 'unit' ? A.records.launch() : null, w = again || A.modes.ensure(saved);
  W.set(w);
  A.settings.init();
  // ×2 fast-forward: the country and province scales run at double time while it is on.
  D.$('fast').addEventListener('click', function () {
    var cur = W.get();
    if (!cur) return;
    cur.view.fast = !cur.view.fast;
    A.glance.clock(cur);
    W.changed('fast');
  });
  D.$('ready').addEventListener('click', function () {
    var cur = W.get();
    if (cur && !cur.over) W.skipToTurnEnd(cur);
  });
  A.zoom.init();
  A.scales.open(w, w.view.scale);
  W.saveLocal(w);
  A.start();
  if (W.unread === 'kept') A.toast('Your saved game could not be read by this version. It is kept safe: see Saving in ⚙️.');
  if (W.unread === 'blocked') A.toast('Your saved game could not be read, and there is no room to keep a copy. This game is not being saved, so the old one stays.');
  if (!saved) A.modes.pickDifficulty(w);   // a new campaign starts with the difficulty
})();
