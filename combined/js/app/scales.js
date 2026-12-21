// Expansion Wars — moving between the scales of the current mode (the campaign has all three).
// The camera (app/zoom.js) decides when: go() sends it somewhere, and it calls enter() as it crosses into a scale. enter()
//   1. tells the scale you leave (nothing stops: marches walk on, and a battle goes on under its captains),
//   2. records where you are in world.view (so a reload comes back there),
//   3. shows the new scale, which reads everything it needs from the world, and saves.
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, D = XW.core, bus = XW.core.bus;
  var SCALES = ['country', 'province', 'unit'];

  function showSection(scale) {
    SCALES.forEach(function (s) { D.$(A.views[s].section).hidden = s !== scale; });
  }

  // Shows a scale without leaving another one first. Falls back to a higher scale when it cannot be shown.
  function show(w, scale) {
    if (!A.can(scale)) scale = A.mode.start;
    if (scale === 'unit' && !w.battle && A.can('province')) scale = 'province';
    if (scale === 'province' && !(W.prov(w, w.view.prov) && w.provs[w.view.prov].kind === 'province') && A.can('country')) scale = 'country';
    w.view.scale = scale;
    showSection(scale);
    if (A.views[scale].show(w) === false && scale === 'unit' && A.can('province')) return show(w, 'province');
    A.glance.render(w);
    bus.emit('scale:enter', { scale: scale, prov: w.view.prov });
    return scale;
  }

  A.scales = {
    // At start-up, or with a new world: the scale, and the camera where it belongs.
    open: function (w, scale) {
      scale = show(w, scale);
      A.zoom.start(w, scale);
      return scale;
    },
    // Go to a scale. prov: the province to zoom into (province scale); kept as it is when left out.
    go: function (scale, prov) {
      var w = W.get();
      if (!w || SCALES.indexOf(scale) < 0 || !A.can(scale)) return;
      if (scale === 'unit' && !w.battle) return;
      A.zoom.to(scale, prov);
    },
    // The camera has crossed into a scale: change over, under the same camera.
    enter: function (scale, prov) {
      var w = W.get();
      A.views[w.view.scale].hide(w);
      if (prov !== undefined && prov !== null) w.view.prov = prov;
      show(w, scale);
      W.changed('scale');
      A.saveNow('scale');
    }
  };
})();
