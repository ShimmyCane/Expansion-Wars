// Expansion Wars (combined) — the world clock and time dilation.
// One clock for the whole world, in world seconds. Real time is turned into world time at the rate of the scale you are
// looking at (world/config.js RATE), so a battle slows the country down. A country turn ends every TURN world seconds:
// the clock only says a turn is due; country/turn.js resolves it and moves the turn number on.
(function () {
  'use strict';
  var W = window.XW.world;

  function cfg() { return W.CONFIG; }
  function turnEnd(w) { return w.time.turn * cfg().TURN; }

  // How many world seconds pass per real second on a scale, now. The speed-up (×2, ×4 or ×8, country and province only)
  // multiplies it. A fortress in the province window slows province time, so there is time to react.
  // While the camera is somewhere between two scales (view.depth, set by app/zoom.js: 0 country, 1 province, 2 battle),
  // the rate is in between as well, so time slows down smoothly as you zoom in.
  // The speed chosen in ⚙️ (from 1/10 to 2 times the rates in config). Kept on this device.
  var SPEED_KEY = 'xw-speed', speed = null;
  W.speed = function () {
    if (speed === null) {
      var S = cfg().SPEED, v = null;
      try { v = parseFloat(localStorage.getItem(SPEED_KEY)); } catch (e) { v = null; }
      speed = isNaN(v) ? S.start : Math.min(S.max, Math.max(S.min, v));
    }
    return speed;
  };
  W.setSpeed = function (v) {
    var S = cfg().SPEED;
    speed = Math.min(S.max, Math.max(S.min, Math.round(v * 10) / 10));
    try { localStorage.setItem(SPEED_KEY, String(speed)); } catch (e) { /* no storage: the speed holds for this visit */ }
    return speed;
  };

  W.rateFor = function (w, scale) {
    var rate = cfg().RATE[scale] !== undefined ? cfg().RATE[scale] : 1, z = w.view.depth, near = 1;
    if (z >= 0 && z <= 2) {
      var R = [cfg().RATE.country, cfg().RATE.province, cfg().RATE.unit], i = z < 1 ? 0 : 1;
      rate = R[i] * Math.pow(R[i + 1] / R[i], z - i);
      near = 1 - Math.abs(z - 1);
    }
    if (scale === 'country' || scale === 'province') rate *= w.view.speedUp || 1;
    if (scale === 'province') {
      var p = w.provs[w.view.prov];
      if (p && p.kind === 'province' && p.tier === 'f') rate *= Math.pow(cfg().FORT_DILATION, near);
    }
    return rate * W.speed();
  };

  // World seconds left in this turn.
  W.turnLeft = function (w) { return Math.max(0, turnEnd(w) - w.time.t); };

  // True when the clock has reached the end of the current turn.
  W.turnDue = function (w) { return !w.over && w.time.t >= turnEnd(w); };

  // Moves the world clock on by `real` real seconds at `scale`. A long pause (a tab asleep) ends one turn at most.
  W.advance = function (w, real, scale) {
    if (w.over) return;
    w.time.t = Math.min(w.time.t + Math.max(0, real) * W.rateFor(w, scale), turnEnd(w));
  };

  // Ends the turn now (the Ready button): the clock jumps to the end of the turn.
  W.skipToTurnEnd = function (w) { w.time.t = Math.max(w.time.t, turnEnd(w)); };

  // How long a whole turn takes in real seconds at a scale (for the screen), without the ×2, at the speed chosen.
  W.realTurn = function (scale) { return cfg().TURN / ((cfg().RATE[scale] || 1) * W.speed()); };
})();
