// Expansion Wars (combined) — keeping the world on this device. One saved world (the one being played).
// The family database copy is in world/cloud.js; this file never talks to the network.
(function () {
  'use strict';
  var XW = window.XW, W = XW.world, bus = XW.core.bus;

  // A save this version cannot read (damaged, or made by a newer version) is set aside before anything is written over it.
  // Up to KEPT of them; when one cannot be kept, saving on this device stops for this visit rather than lose it.
  var KEPT = 5, blocked = false;
  function keptKeys() {
    var out = [];
    for (var i = 1; i <= KEPT; i++) out.push(W.CONFIG.SAVE_KEY + '-kept-' + i);
    return out;
  }
  function setAside(raw) {
    var keys = keptKeys();
    if (keys.some(function (k) { return localStorage.getItem(k) === raw; })) return true;
    var free = keys.filter(function (k) { return localStorage.getItem(k) === null; })[0];
    if (!free) return false;
    try { localStorage.setItem(free, raw); return true; } catch (e) { return false; }
  }
  function open(raw) {
    try { return W.migrate(JSON.parse(raw)); } catch (e) { return null; }
  }
  // What was set aside: [{ key, text, world }], world when this version can read it after all.
  W.keptSaves = function () {
    try {
      return keptKeys().map(function (k) { return { key: k, text: localStorage.getItem(k) }; }).filter(function (s) { return s.text !== null; })
        .map(function (s) { s.world = open(s.text); return s; });
    } catch (e) { return []; }
  };
  W.dropKept = function (key) { try { localStorage.removeItem(key); } catch (e) { /* no storage */ } };

  W.saveLocal = function (w) {
    if (blocked) {
      bus.emit('world:saved', { where: 'device', ok: false, message: 'Not saved: an older save here cannot be read, and there is no room to keep it as well.' });
      return false;
    }
    try {
      localStorage.setItem(W.CONFIG.SAVE_KEY, JSON.stringify(w));
      bus.emit('world:saved', { where: 'device', ok: true, message: 'Saved on this device.' });
      return true;
    } catch (e) {
      bus.emit('world:saved', { where: 'device', ok: false, message: 'The world could not be saved on this device: ' + e.message });
      return false;
    }
  };

  // The saved world, brought up to date (world/state.js migrate), or null if there is none or it cannot be read.
  // W.unread says what became of a save that could not be read: '', 'kept' or 'blocked'.
  W.loadLocal = function () {
    var raw = null;
    W.unread = ''; blocked = false;
    try { raw = localStorage.getItem(W.CONFIG.SAVE_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var w = open(raw);
    if (w) return w;
    blocked = !setAside(raw);
    W.unread = blocked ? 'blocked' : 'kept';
    return null;
  };
})();
