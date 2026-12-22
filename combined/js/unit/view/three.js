// Expansion Wars (combined) — the 3D picture of a battle, with three.js (vendor/three.min.js, fetched the first time a battle
// is shown). It lies over the flat map and takes no touches. The camera looks down at an angle but without perspective, and
// the picture is stretched so that the ground falls exactly on the flat map under it: zooming, taps, drags, routes and rings
// need to know nothing about it. Without WebGL, or with 3D off in ⚙️, the flat drawing (map.js) is used.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, X3 = U.view3d;
  var KEY = 'xw-3d', TILT = 50 * Math.PI / 180, FAR = 1600;
  var canvas = null, over = null, renderer = null, scene = null, cam = null, sun = null, march = null, svg = null, time = { value: 0 };
  var loading = null, broken = false, level = 0, spent = 0, frames = 0, size = '';

  X3.on = function () { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };
  X3.set = function (on) { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* no storage */ } };
  X3.showing = function () { return !!scene; };

  // Draws the battle on screen afresh, flat or in 3D, after a change of either.
  function again() { var w = XW.world.get(); if (w && w.view.scale === 'unit') XW.app.views.unit.redo(); else X3.hide(); }
  X3.change = function (on) { X3.set(on); broken = false; again(); };

  function load() {
    if (window.THREE) return Promise.resolve();
    if (!loading) loading = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = 'vendor/three.min.js'; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
    return loading;
  }

  function start() {
    var G = window.THREE;
    canvas = document.createElement('canvas');
    canvas.className = 'field-3d';
    over = XW.core.svg('svg', { 'class': 'field-over' });      // rings, bars, badges and routes, over the 3D picture
    renderer = new G.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = G.PCFSoftShadowMap;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); broken = true; again(); });
    cam = new G.OrthographicCamera(-1, 1, 1, -1, 1, FAR * 2);
  }

  // Shows a battle over the flat map `under`. colours: the CSS owner class of each side. done(layer) runs once it is
  // on screen, with the drawing that lies over it.
  X3.show = function (under, st, colours, done) {
    X3.hide();
    if (broken || !X3.on() || !st.field.land || !st.field.lines) return;
    var mine = svg = under;
    load().then(function () {
      if (svg !== mine || scene) return;                         // left again while it was loading
      if (!renderer) start();
      build(st, colours);
      under.parentNode.insertBefore(canvas, under.nextSibling);
      under.parentNode.insertBefore(over, canvas.nextSibling);
      done(over);
    }).catch(function (e) { broken = true; X3.hide(); if (window.console) console.warn('3D is not available: ' + (e && e.message)); });
  };

  function build(st, colours) {
    var G = window.THREE, W = st.cols * window.V4.CONFIG.TILE, H = st.rows * window.V4.CONFIG.TILE, small = Math.min(window.innerWidth, window.innerHeight) < 700;
    // The nations' colours come from the page's own styles.
    var tint = colours.map(function (cls) {
      var e = XW.core.svg('circle', { 'class': cls }, svg), c = new G.Color(getComputedStyle(e).fill);
      e.parentNode.removeChild(e);
      return c.offsetHSL(0, 0.12, -0.06);
    });
    var s = new G.Scene();
    s.add(new G.HemisphereLight('#dcecff', '#8f8a5c', 1.7));
    sun = new G.DirectionalLight('#fff0d2', 2.5);
    sun.position.set(W / 2 - 420, 640, H / 2 + 160); sun.target.position.set(W / 2, 0, H / 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -620, right: 620, top: 480, bottom: -480, near: 50, far: 1500 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6;
    s.add(sun, sun.target);
    var V = X3.build(s, st, function (side) { return tint[side]; }, Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize), time);
    march = X3.troops(s, V, function (side) { return tint[side]; });
    scene = s; size = ''; level = 0; spent = frames = 0;
  }

  // Puts the camera over exactly what the flat map shows.
  function aim() {
    var m = svg.getScreenCTM(), box = svg.getBoundingClientRect(), wrap = svg.parentNode.getBoundingClientRect();
    if (!m || !box.width) return false;
    var ratio = Math.min(window.devicePixelRatio || 1, [2, 1.25, 1][level]), key = [box.width, box.height, box.left - wrap.left, box.top - wrap.top, ratio].join();
    if (key !== size) {
      size = key;
      renderer.setPixelRatio(ratio);
      renderer.setSize(box.width, box.height);
      [canvas, over].forEach(function (e) {
        e.style.left = (box.left - wrap.left - svg.parentNode.clientLeft) + 'px';
        e.style.top = (box.top - wrap.top - svg.parentNode.clientTop) + 'px';
      });
      over.style.width = box.width + 'px'; over.style.height = box.height + 'px';
    }
    over.setAttribute('viewBox', svg.getAttribute('viewBox'));
    var w = box.width / m.a, h = box.height / m.d, x = (box.left - m.e) / m.a + w / 2, z = (box.top - m.f) / m.d + h / 2;
    cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2 * Math.sin(TILT); cam.bottom = -cam.top;
    cam.position.set(x, FAR * Math.sin(TILT), z + FAR * Math.cos(TILT));
    cam.lookAt(x, 0, z);
    cam.updateProjectionMatrix();
    return true;
  }

  // Each frame. On a device that cannot keep up, first the picture gets coarser, then the shadows go, and at last
  // the flat map comes back.
  X3.draw = function (st, dt, shown) {
    if (!scene || !aim()) return;
    time.value += dt;
    march(st, U.clock.paused && !st.done ? 0 : dt, shown);
    renderer.render(scene, cam);
    if (X3.steady) return;
    frames++; spent += dt;
    if (frames < 60 && spent < 3) return;
    var each = spent / frames;
    frames = spent = 0;
    if (each < 0.04) return;
    level++;
    if (level === 2) sun.castShadow = false;
    if (level > 2 && each > 0.09) { broken = true; again(); XW.app.toast('The 3D battlefield is too slow on this device, so the flat map is back.'); }
    level = Math.min(level, 2);
  };

  X3.hide = function () {
    svg = null;
    if (canvas && canvas.parentNode) { canvas.parentNode.removeChild(canvas); over.parentNode.removeChild(over); XW.core.clear(over); }
    if (!scene) return;
    scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (o.material.map) o.material.map.dispose(); if (o.material.uniforms && o.material.uniforms.mask) o.material.uniforms.mask.value.dispose(); o.material.dispose(); }
      if (o.isInstancedMesh) o.dispose();
      if (o.isLight && o.shadow) o.shadow.dispose();
    });
    renderer.renderLists.dispose();
    scene = march = sun = null;
  };
})();
