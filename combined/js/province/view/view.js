// Expansion Wars (combined) — the province scale on screen. Runs province time for the window while you look at it:
// garrisons grow, soldiers march, computer nations move. The camera (app/zoom.js) goes in and out, and moves the window.
(function () {
  'use strict';
  var XW = window.XW, P = XW.province, W = XW.world, A = XW.app, D = XW.core;
  var ui = { sel: null, target: null };
  var win = null, svgEl, ground, live, inset, bar, card, mini, groundKey = '', bound = false, cardT = 0;

  // The spots and marches, and the battle being fought at its place on the map: zoom in on it to take command.
  function drawMoving(w) {
    P.view.drawLive(live, w, win, ui);
    if (w.battle || inset.firstChild) { D.clear(inset); XW.unit.view.inset(inset, w); }
  }

  function redraw() {
    var w = W.get();
    if (!win) return;
    var key = P.view.groundKey(w, win, ui);
    if (key !== groundKey) { P.view.drawGround(ground, w, win, ui); groundKey = key; }
    drawMoving(w);
    P.view.drawBar(bar, w, win, ui, act);
    P.view.drawCard(card, w, win, ui);
    A.mini.draw(mini, w, win);
  }
  var act = {
    redraw: redraw,
    done: function (msg) { if (msg) A.toast(msg); W.changed('province'); }
  };

  var FOLD_KEY = 'xw-province-mini-folded';
  function readFold() { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { return false; } }
  function foldMini(on) {
    mini.classList.toggle('folded', on);
    var t = D.$('province-mini-toggle');
    t.textContent = on ? '▶' : '◀';
    t.setAttribute('aria-label', on ? 'Show the mini map' : 'Hide the mini map');
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0'); } catch (e) { /* not remembered */ }
  }

  // The countdown at the start of a province battles level: the number big over the map, then Go. True while it runs.
  var goT = 0, surT = 0;
  function countdown(w, dt) {
    var el = D.$('province-count');
    if (!el) return false;
    if (w.countdown > 0) {
      w.countdown = Math.max(0, w.countdown - dt);
      el.hidden = false;
      el.textContent = w.countdown > 0 ? String(Math.ceil(w.countdown)) : 'Go!';
      goT = 0.7;
      return w.countdown > 0;
    }
    if (goT > 0) { goT -= dt; if (goT <= 0) el.hidden = true; }
    return false;
  }

  function tap(id) {
    var w = W.get(), p = w.provs[id];
    if (!p || p.kind !== 'province' || !win.inside[id]) { ui.sel = null; ui.target = null; return redraw(); }
    if (ui.sel === null) {                       // nothing selected: select yours, or just look at another
      ui.sel = p.owner === w.you ? id : null;
      ui.target = p.owner === w.you ? null : id;
    } else if (id === ui.sel) {                  // the selected one again: clear
      ui.sel = null; ui.target = null;
    } else if (!A.mode.turns) {                  // province battles: tap a source, then a target, and the soldiers go
      var err = P.send(w, win, w.you, ui.sel, id, w.view.marchPct);
      ui.sel = null; ui.target = null;
      act.done(err);
      return;
    } else {                                     // anything else is the target: the bar offers Send (and Battle)
      ui.target = id;
    }
    redraw();
  }

  // Drag: press on one of your provinces and let go on another (in this window). The garrisons move there, at the share
  // chosen on the bar, along your roads. Passing over your other provinces on the way adds them to the group (as in the
  // spot game): a drop sends each one that has a route to the target, and a drop on your own province reinforces it.
  // A drag that starts anywhere else moves the map (app/zoom.js).
  var drag = null, press = null, dragLayer = null;
  function idAt(e) { var t = e.target.closest ? e.target.closest('[data-id]') : null; return t ? Number(t.getAttribute('data-id')) : null; }
  function idUnder(e) { var hit = document.elementFromPoint(e.clientX, e.clientY); var v = hit && hit.getAttribute ? hit.getAttribute('data-id') : null; return v === null ? null : Number(v); }
  function ownSource(w, id) { var p = w.provs[id]; return !!p && p.kind === 'province' && p.owner === w.you && p.gar >= 1; }

  // The drag lines: from each dragged province to the pointer, green where the target can be reached by road.
  function drawDrag(e) {
    if (!dragLayer) return;
    D.clear(dragLayer);
    if (!drag || !drag.moved || !e) return;
    var w = W.get(), end = D.svgPoint(svgEl, e), target = drag.target;
    drag.sources.forEach(function (s) {
      var p = w.provs[s], ok = target !== null && target !== s && P.routeTo(w, win, s, target, w.you);
      D.svg('line', { x1: p.x, y1: p.y, x2: end.x, y2: end.y, 'class': 'drag' + (target === null ? '' : ok ? ' ok' : ' bad') }, dragLayer);
    });
  }

  function bind() {
    if (bound) return;
    bound = true;
    // A tap is a press and a release at one place. (The browser's own click is not used: the spots are redrawn every frame,
    // so the spot pressed is often gone by the release, and the click is lost.)
    svgEl.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var w = W.get(), id = idAt(e);
      press = { x: e.clientX, y: e.clientY, id: e.pointerId };
      drag = (id !== null && ownSource(w, id)) ? { sources: [id], x: e.clientX, y: e.clientY, moved: false, target: null } : null;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag || !win) return;
      var w = W.get();
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
      drag.target = idUnder(e);
      if (drag.moved && drag.target !== null && ownSource(w, drag.target) && drag.sources.indexOf(drag.target) < 0) drag.sources.push(drag.target);
      drawDrag(e);
    });
    window.addEventListener('pointerup', function (e) {
      if (!win) return;
      var tapped = press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 8, d = drag;
      press = null; drag = null;
      drawDrag(null);
      if (tapped) { var on = idUnder(e); tap(on === null ? -1 : on); return; }
      if (!d || !d.moved) return;
      var to = idUnder(e);
      if (to === null) return;
      var w = W.get(), group = d.sources.filter(function (s) { return s !== to; });
      if (!group.length) return;
      var sent = 0, first = null;
      group.forEach(function (s) {
        var err = P.send(w, win, w.you, s, to, w.view.marchPct);
        if (err) { if (first === null) first = err; } else sent++;
      });
      ui.sel = null; ui.target = null;
      act.done(sent ? (sent === 1 ? 'Soldiers sent.' : 'Sent from ' + sent + ' provinces.') : first);
    });
    function drop() { drag = null; press = null; drawDrag(null); }
    window.addEventListener('pointercancel', drop);
    XW.core.bus.on('gesture:two', drop);
    // The mini map folded away (remembered on this device).
    D.$('province-mini-toggle').addEventListener('click', function () { foldMini(!mini.classList.contains('folded')); });
    foldMini(readFold());
    A.mini.bind(mini);
  }

  A.views = A.views || {};
  A.views.province = {
    section: 'scale-province',
    show: function (w) {
      svgEl = D.$('province-map'); bar = D.$('province-bar'); card = D.$('province-card'); mini = D.$('province-mini');
      win = P.window(w, w.view.prov);
      D.clear(svgEl);
      ground = D.svg('g', {}, svgEl); live = D.svg('g', {}, svgEl); inset = D.svg('g', {}, svgEl); dragLayer = D.svg('g', {}, svgEl);
      groundKey = '';
      goT = 0;
      if (D.$('province-count')) D.$('province-count').hidden = !(w.countdown > 0);
      ui.sel = w.provs[win.focus].owner === w.you ? win.focus : null;
      ui.target = null;
      P.aiReset();
      bind();
      redraw();
    },
    // Leaving: the marches walk on (app/loop.js), and are drawn at every scale.
    hide: function () { win = null; drag = null; press = null; },
    // The camera has moved on to another province: the window goes with it.
    refocus: function (w) {
      win = P.window(w, w.view.prov);
      if (ui.sel !== null && !win.inside[ui.sel]) ui.sel = null;
      if (ui.target !== null && !win.inside[ui.target]) ui.target = null;
      groundKey = '';
      redraw();
    },
    // A drag from one of your provinces sends soldiers; any other drag moves the map.
    grabs: function (e) { var id = idAt(e); return id !== null && ownSource(W.get(), id); },
    render: function () { redraw(); },
    tick: function (w, dt) {
      if (!win) return;
      // 3, 2, 1, Go: nothing moves until it is over. A level that has ended stands still.
      if (countdown(w, dt)) return;
      if (!w.over) {
        P.step(w, win, dt * P.pace(w));
        P.aiThink(w, win, dt);
        surT += dt;
        if (surT >= 1) { surT = 0; if (!A.mode.turns && A.surrenderOn() && P.surrender(w).length) W.changed('surrender'); }
      }
      // The ground and spots every frame; the bar and card a few times a second.
      var key = P.view.groundKey(w, win, ui);
      if (key !== groundKey) { P.view.drawGround(ground, w, win, ui); groundKey = key; }
      drawMoving(w);
      cardT += dt;
      if (cardT > 0.5) {
        cardT = 0;
        P.view.drawCard(card, w, win, ui); P.view.drawBar(bar, w, win, ui, act); A.mini.draw(mini, w, win);
        var pop = D.$('province-pop');
        if (pop) { D.clear(pop); A.glance.population(w, pop); }
      }
    },
    window: function () { return win; }
  };
})();
