// Expansion Wars — the ⚙️ panel: the world (seed, new world), saving (this device and the family database),
// the time dilation of each scale, and notes with the family sign-in (shared/notes.js).
(function () {
  'use strict';
  var XW = window.XW, A = XW.app, W = XW.world, C = XW.country, D = XW.core, bus = XW.core.bus;
  var el = D.el, button = D.button;
  var lines = { device: null, cloud: null, world: null };

  function describe() {
    var w = W.get();
    if (!w) return A.describeMode();
    var s = w.view.scale, p = W.prov(w, w.view.prov);
    return A.describeMode() + ' · ' + s + ' · turn ' + w.time.turn + (p && s !== 'country' ? ' · ' + W.label(p.tier) + ' of ' + W.ownerName(w, p.owner) : '');
  }

  // Province battles: a button for every level you have reached, with the one you are on pressed.
  function levelButtons() {
    var w = W.get();
    if (!lines.levels || !w) return;
    D.clear(lines.levels);
    for (var n = 1; n <= A.modes.unlocked(); n++) {
      (function (level) {
        lines.levels.appendChild(button('Level ' + level, function () {
          var cur = W.get() || {};
          if (!cur.over && !window.confirm(level === cur.level ? 'Start level ' + level + ' again from the beginning?' : 'Start level ' + level + '? The level you are on is not kept.')) return;
          A.modes.level(level);
          levelButtons();
          worldLine();
        }, { pressed: level === w.level }));
      })(n);
    }
  }

  function difficultyButtons() {
    var w = W.get();
    if (!lines.difficulty || !w) return;
    D.clear(lines.difficulty);
    var DD = C.CONFIG.DIFFICULTY;
    Object.keys(DD).forEach(function (level) {
      lines.difficulty.appendChild(button(DD[level].label, function () {
        var cur = W.get();
        cur.difficulty = level;
        W.log(cur, 'Difficulty changed to ' + DD[level].label + ' (the computer plays that way from now on).');
        difficultyButtons();
        W.changed('difficulty');
      }, { pressed: (w.difficulty || 'medium') === level }));
    });
  }

  // Saves this version could not read, set aside when the game started (world/save.js): keep a file, open, or remove.
  function keptSaves() {
    D.clear(lines.kept);
    W.keptSaves().forEach(function (s, i) {
      var row = el('div', 'row');
      row.appendChild(el('span', 'small', 'Unreadable save ' + (i + 1) + (s.world ? ' (this version can open it)' : '')));
      if (s.world) row.appendChild(button('Open it', function () {
        if (!window.confirm('Open this save? It takes the place of the game you are playing.')) return;
        var w = A.modes.ensure(s.world);
        W.set(w);
        A.scales.open(w, w.view.scale);
        if (W.saveLocal(w)) W.dropKept(s.key);
        worldLine(); keptSaves();
      }));
      row.appendChild(button('Save as a file', function () {
        var a = el('a'), url = URL.createObjectURL(new Blob([s.text], { type: 'application/json' }));
        a.href = url; a.download = s.key + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      }));
      row.appendChild(button('Remove', function () {
        if (!window.confirm('Remove this save for good?')) return;
        W.dropKept(s.key); keptSaves();
      }));
      lines.kept.appendChild(row);
    });
  }

  function worldLine() {
    var w = W.get();
    levelButtons();
    difficultyButtons();
    if (!w || !lines.world) return;
    lines.world.textContent = 'Map seed ' + w.seed + ' · turn ' + w.time.turn + ' · world ' + w.id.slice(0, 8) + '.';
  }

  function build(body) {
    body.appendChild(el('p', 'small', A.describeMode() + '. The other modes are on the home page.'));
    if (A.mode.id === 'province') {
      body.appendChild(el('h3', '', 'Level'));
      lines.levels = el('div', 'row');
      body.appendChild(lines.levels);
      var sur = el('label', 'check'), box = el('input');
      box.type = 'checkbox'; box.checked = A.surrenderOn();
      box.addEventListener('change', function () { A.setSurrender(box.checked); });
      sur.appendChild(box);
      sur.appendChild(document.createTextNode(' Surrender: a side outnumbered ' + XW.province.CONFIG.SURRENDER + ' to 1 gives up (you too)'));
      body.appendChild(sur);
    }
    // The difficulty of the world being played. Changing it here changes how the computer plays from now on, and battles
    // that have not started; the starting stocks were given when the world began.
    body.appendChild(el('h3', '', 'Difficulty'));
    lines.difficulty = el('div', 'row');
    body.appendChild(lines.difficulty);
    if (A.can('unit')) {
      var three = el('label', 'check'), tick = el('input');
      tick.type = 'checkbox'; tick.checked = XW.unit.view3d.on();
      tick.addEventListener('change', function () { XW.unit.view3d.change(tick.checked); });
      three.appendChild(tick);
      three.appendChild(document.createTextNode(' 3D battlefield (turn it off if battles run slowly)'));
      body.appendChild(three);
    }
    body.appendChild(el('h3', '', 'World'));
    lines.world = el('p', 'small');
    body.appendChild(lines.world);
    var row = el('div', 'row'), seed = el('input');
    seed.type = 'number'; seed.min = 1; seed.placeholder = 'random seed';
    seed.setAttribute('aria-label', 'Map seed');
    row.appendChild(seed);
    row.appendChild(button('New world', function () {
      if (!window.confirm('Start a new world? This one stays in the family database if it was saved there, but not on this device.')) return;
      var w = A.modes.fresh(D.parseSeed(seed.value));
      W.set(w);
      A.scales.open(w, w.view.scale);
      A.saveNow('button');
      worldLine();
      A.modes.pickDifficulty(w);
    }));
    body.appendChild(row);

    body.appendChild(el('h3', '', 'Saving'));
    lines.device = el('p', 'small', 'Saved on this device after every turn, scale change and battle.');
    lines.cloud = el('p', 'small', W.cloud.status().message);
    body.appendChild(lines.device);
    body.appendChild(lines.cloud);
    var srow = el('div', 'row');
    srow.appendChild(button('Save now', function () { A.saveNow('button'); }));
    srow.appendChild(button('Load the latest from the family database', function () {
      lines.cloud.textContent = 'Loading…';
      W.cloud.latest().then(function (w) {
        if (!w) { lines.cloud.textContent = 'No world in the family database yet.'; return; }
        W.set(w);
        A.scales.open(w, w.view.scale);
        W.saveLocal(w);
        worldLine();
        lines.cloud.textContent = 'Loaded the world saved at turn ' + w.time.turn + '.';
      }).catch(function (err) { lines.cloud.textContent = 'Could not load: ' + (err && err.message ? err.message : err); });
    }));
    body.appendChild(srow);
    lines.kept = el('div');
    body.appendChild(lines.kept);
    keptSaves();

    // The version log: the newest version open, the others below it.
    var log = el('details', 'log-versions');
    log.appendChild(el('summary', '', 'Version ' + A.VERSION + ' · what changed'));
    (A.changelog || []).forEach(function (v) {
      log.appendChild(el('h4', '', 'Version ' + v.version + ' · ' + v.date));
      var list = el('ul', 'small');
      v.notes.forEach(function (n) { list.appendChild(el('li', '', n)); });
      log.appendChild(list);
    });
    body.appendChild(log);

    // The speed of time, on every scale: a slider from 1/10 to 2 times. The rates per scale are in js/world/config.js.
    body.appendChild(el('h3', '', 'Time'));
    var S = W.CONFIG.SPEED, range = el('input');
    range.type = 'range'; range.min = String(S.min); range.max = String(S.max); range.step = '0.1';
    range.value = String(W.speed());
    range.setAttribute('aria-label', 'Speed of time, from one tenth to twice');
    var speedText = el('p', 'small');
    function speedLine() {
      var sp = W.speed(), mins = function (s) { return Math.round(s / 60); };
      speedText.textContent = 'Speed ×' + sp + ' on every scale (the battle page has its own ½×, 1× and 2× as well). ' +
        'A country turn is ' + W.CONFIG.TURN + ' world seconds, and takes ' + Math.round(W.realTurn('country')) + ' s on the country map, ' +
        mins(W.realTurn('province')) + ' min in a province and ' + mins(W.realTurn('unit')) + ' min in a battle up close.';
    }
    range.addEventListener('input', function () { W.setSpeed(parseFloat(range.value)); speedLine(); });
    body.appendChild(range);
    body.appendChild(speedText);
    speedLine();
  }

  bus.on('world:saved', function (s) {
    var line = s.where === 'cloud' ? lines.cloud : lines.device;
    if (!line) return;
    line.textContent = s.message;
    line.className = 'small ' + (s.ok ? 'ok' : s.where === 'cloud' && /device/.test(s.message) ? '' : 'bad');
  });
  bus.on('world:turn', worldLine);
  bus.on('world:new', worldLine);

  A.settings = {
    init: function () {
      var gear = D.$('gear'), panel = D.$('settings-panel'), body = D.$('settings-body');
      function open(on) { panel.hidden = !on; gear.setAttribute('aria-expanded', String(on)); if (on) worldLine(); }
      gear.addEventListener('click', function () { open(panel.hidden); });
      D.$('settings-close').addEventListener('click', function () { open(false); });
      build(body);
      if (window.XWNotes) window.XWNotes.attach({ panel: body, page: A.mode.title, context: describe });
    }
  };
})();
