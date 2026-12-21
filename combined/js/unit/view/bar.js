// Expansion Wars (combined) — the battle's action bar and card: pause and speed, orders for the selected units, your units
// and what each is doing, the state of the fight, and the result.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, W = XW.world, A = XW.app, D = XW.core;
  U.view = U.view || {};
  var button = D.button, el = D.el;

  // What a unit is doing, in a word or two.
  function doing(st, u) {
    var sim = window.V4.sim, name = function (id) { var t = sim.findUnit(st, id); return t && t.state === 'active' ? window.V4.CONFIG.UNIT[t.type].label.toLowerCase() : null; };
    if (u.state === 'routing') return 'running away';
    if (u.strikePrompt) return 'ready to strike from cover';
    var o = u.order;
    if (o && o.kind === 'hold') return 'holding' + (st.tick - u.lastHitTick < 20 ? ', fighting' : '');
    if (o && o.kind === 'attack') return 'ordered at ' + (name(o.target) || 'the enemy');
    if (o) return o.mode === 'move' ? 'advancing' : 'marching';
    if (u.resting) return 'pulling back to recover';
    if (u.target && name(u.target)) return 'fighting ' + name(u.target);
    return u.station ? 'on guard' : 'on its captain\'s plan';
  }

  U.view.drawBar = function (bar, w, st, ui, act) {
    D.clear(bar);
    if (st.done) {
      if (A.can('province')) bar.appendChild(button('🗺️ Back to the province', function () { A.scales.go('province'); }, { cls: 'big' }));
      else bar.appendChild(button('⚔️ Next battle', function () { A.modes.next(); }, { cls: 'big' }));
      return;
    }
    var clock = U.clock, V = window.V4.CONFIG;
    bar.appendChild(button(clock.paused ? '▶ Play' : '⏸ Pause', function () { clock.paused = !clock.paused; act.redraw(); }));
    [0.5, 1, 2, 4].forEach(function (s) { bar.appendChild(button((s === 0.5 ? '½' : s) + '×', function () { clock.speed = s; act.redraw(); }, { pressed: clock.speed === s })); });
    if (st.you !== null) {
      bar.appendChild(button('Select all', function () { act.all(); }));
      bar.appendChild(button('➕', function () { ui.add = !ui.add; act.redraw(); }, { pressed: ui.add }));
      var list = ui.sel.map(function (id) { return window.V4.sim.findUnit(st, id); });
      if (list.length) {
        bar.appendChild(el('span', 'note', list.length === 1 ? V.UNIT[list[0].type].label + ':' : list.length + ' units:'));
        bar.appendChild(button('👣 Go', function () { ui.mode = 'march'; act.redraw(); }, { pressed: ui.mode === 'march' }));
        bar.appendChild(button('⚔️ Go and fight', function () { ui.mode = 'move'; act.redraw(); }, { pressed: ui.mode === 'move' }));
        bar.appendChild(button('✋ Hold', function () { act.each(function () { return { kind: 'hold' }; }); }, { pressed: list.every(function (u) { return u.order && u.order.kind === 'hold'; }) }));
        bar.appendChild(button('🧠 Captain decides', function () { act.each(function () { return { kind: 'proceed' }; }); }, { pressed: list.every(function (u) { return !u.order && !u.station; }) }));
        if (list.some(function (u) { return u.strikePrompt; })) bar.appendChild(button('❗ Strike', function () { act.each(function () { return { kind: 'strike' }; }); }, { cls: 'join' }));
        Object.keys(V.FORMATION).forEach(function (k) {
          bar.appendChild(button(V.FORMATION[k].label, function () { act.each(function () { return { kind: 'formation', value: k }; }); }, { pressed: list.every(function (u) { return u.formation === k; }), cls: 'quiet' }));
        });
      } else {
        bar.appendChild(el('span', 'note', 'Tap a unit, or drag a box round several. Then tap or drag to where they should go, or onto an enemy.'));
      }
    }
    bar.appendChild(button('⏩ Let the captains finish', function () { act.finish(); }, { cls: 'quiet' }));
    if (st.you !== null) bar.appendChild(button('🏳️ Give up', function () { act.surrender(); }, { cls: 'quiet' }));
  };

  U.view.drawCard = function (card, w, st, b, ui, act) {
    D.clear(card);
    var att = W.ownerName(w, b.attacker), def = W.ownerName(w, b.defender);
    card.appendChild(el('h3', '', '⚔️ ' + att + ' attacks ' + W.aLabel(b.tier) + ' of ' + def));
    var alive = [0, 0];
    st.units.forEach(function (u) { if (u.state !== 'dead' && u.state !== 'gone' && u.side < 2) alive[u.side] += u.people; });
    card.appendChild(el('p', '', att + ': ' + Math.round(alive[0]) + ' fighting of ' + b.count + ' · ' + def + ': ' + Math.round(alive[1]) + ' of ' + b.defCount));
    if (st.done) {
      var r = U.last && U.last.battle === b ? U.last.result : window.V4.result(st);
      card.appendChild(el('p', 'result', r.winner === 'attacker' ? att + ' wins (' + r.how + ').' : def + ' holds (' + r.how + ').'));
      card.appendChild(el('p', 'small', 'Left: ' + att + ' ' + r.pool.attacker + ', ' + def + ' ' + r.pool.defender + '. The result is in the world: go back to see the province.'));
      return;
    }
    // Who is winning the ground: a side alone on it for HOLD seconds takes it, and with it the battle.
    st.field.objectives.forEach(function (o) {
      var H = window.V4.CONFIG.HOLD, s = o.prog[0] >= o.prog[1] ? 0 : 1;
      if (o.owner === null && o.prog[s] > 0) card.appendChild(el('p', 'small', '🚩 ' + (s ? def : att) + ' is taking ' + o.name + ': ' + Math.floor(o.prog[s]) + ' of ' + H + ' s.'));
      else if (o.owner === 1 && o.prog[0] > 0) card.appendChild(el('p', 'small', '🚩 ' + att + ' is taking ' + o.name + ': ' + Math.floor(o.prog[0]) + ' of ' + H + ' s.'));
      else card.appendChild(el('p', 'small', '🚩 ' + (o.owner === null ? 'Nobody holds ' : (o.owner ? def : att) + ' holds ') + o.name + '. ' + H + ' seconds alone on it wins the battle.'));
    });
    if (st.you !== null) {
      var box = el('div', 'roster');
      st.units.filter(function (u) { return u.side === st.you && u.state !== 'dead' && u.state !== 'gone'; }).forEach(function (u) {
        var on = ui.sel.indexOf(u.id) >= 0;
        var line = button('', function () { act.select(on ? ui.sel.filter(function (id) { return id !== u.id; }) : ui.add ? ui.sel.concat(u.id) : [u.id]); }, { pressed: on, disabled: u.state !== 'active' });
        line.appendChild(el('b', '', window.V4.INSIGNIA.animal[u.type] + ' ' + window.V4.CONFIG.UNIT[u.type].label + (u.general ? ' ⭐' : '')));
        line.appendChild(el('span', '', Math.ceil(u.people) + '/' + u.start + ' · ' + doing(st, u)));
        var m = el('i', 'mood' + (u.morale < 35 ? ' low' : '')); m.style.width = Math.max(0, u.morale) + '%';
        line.appendChild(m);
        box.appendChild(line);
      });
      card.appendChild(box);
    }
    card.appendChild(el('p', 'muted small', 'One dot is about ' + st.grain + ' soldiers. ' + Math.floor(st.t) + ' s of ' + st.cap + ' s.' +
      (A.can('province') ? ' Zoom out whenever you like: your captains carry on, and the battle goes by faster the further out you are.' : '')));
  };
})();
