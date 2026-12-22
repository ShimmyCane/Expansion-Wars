// Expansion Wars (combined) — the battlefield in 3D: the ground, water, trees, houses, walls and bridges, made once per
// battle from the same data the flat drawing uses (st.field). Lengths are field units, a tile is 20: x goes right, z goes
// down the map, y goes up. Where units walk the ground is flat, at y 0. See three.js for the camera and the drawing.
(function () {
  'use strict';
  var XW = window.XW, U = XW.unit, D = XW.core;
  var X3 = U.view3d = U.view3d || {};
  var STEP = 5, EDGE = 26, WATER = -2.5;       // ground mesh spacing, how wide the edge fades into the map, water level

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Boxes, cones and the like joined into one shape with a colour for each part.
  // parts: [geometry, colour, x, y, z, rotation x, y, z]
  X3.join = function (parts) {
    var G = window.THREE, pos = [], nor = [], col = [], c = new G.Color(), m = new G.Matrix4(), e = new G.Euler();
    parts.forEach(function (p) {
      var g = p[0].index ? p[0].toNonIndexed() : p[0].clone();
      m.makeRotationFromEuler(e.set(p[5] || 0, p[6] || 0, p[7] || 0)).setPosition(p[2] || 0, p[3] || 0, p[4] || 0);
      g.applyMatrix4(m);
      c.set(p[1]);
      for (var i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
      pos.push.apply(pos, g.attributes.position.array); nor.push.apply(nor, g.attributes.normal.array);
    });
    var out = new G.BufferGeometry();
    out.setAttribute('position', new G.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new G.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new G.Float32BufferAttribute(col, 3));
    return out;
  };

  // Many copies of one shape. at: [x, y, z, turn, size, colour?]. sway: how far the top moves in the wind.
  X3.many = function (scene, geo, mat, at) {
    var G = window.THREE, mesh = new G.InstancedMesh(geo, mat, Math.max(1, at.length)), o = new G.Object3D(), c = new G.Color();
    at.forEach(function (p, i) {
      o.position.set(p[0], p[1], p[2]); o.rotation.set(0, p[3] || 0, 0); o.scale.setScalar(p[4] || 1); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (p[5]) mesh.setColorAt(i, c.set(p[5]));
    });
    mesh.count = at.length;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };

  // The field in numbers the drawing needs: tiles, water as a soft mask, and how deep in the mountains each tile lies.
  function survey(st, T) {
    var F = st.field, cols = st.cols, rows = st.rows, S = 8, c = canvas(cols * S, rows * S), g = c.getContext('2d', { willReadFrequently: true });
    function tile(x, y) { return x < 0 || y < 0 || x >= cols || y >= rows ? null : F.tiles[y * cols + x]; }
    function wet(x, y) { var t = tile(x, y); return t === 'r' || t === 'v' || t === 'b'; }
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = 2.3 * S;
    F.lines.cells.forEach(function (l) { if (l.t === 'lake') { X3.trace(g, l.pts, S); g.fill(); } });
    F.lines.rivers.forEach(function (l) { g.beginPath(); g.moveTo(l[0] * S, l[1] * S); g.lineTo(l[2] * S, l[3] * S); g.stroke(); });
    // The place fought over stands on dry ground.
    g.fillStyle = '#000';
    for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
      var near = false;
      for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) near = near || wet(x + i, y + j);
      if (!near) g.fillRect(x * S, y * S, S, S);
    }
    var px = g.getImageData(0, 0, c.width, c.height).data, deep = new Float32Array(cols * rows), others = [];
    F.tiles.forEach(function (t, k) { if (t !== 'm') others.push(k); });
    F.tiles.forEach(function (t, k) {
      if (t !== 'm') return;
      var best = Infinity;
      others.forEach(function (o) { best = Math.min(best, Math.hypot(k % cols - o % cols, Math.floor(k / cols) - Math.floor(o / cols))); });
      deep[k] = Math.min(best, 12);
    });
    function water(x, z) {
      var a = 0, u = x / T * S, v = z / T * S;
      for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
        a += px[(clamp(Math.round(v + j * 3), 0, c.height - 1) * c.width + clamp(Math.round(u + i * 3), 0, c.width - 1)) * 4];
      }
      return a / 9 / 255;
    }
    function depth(x, z) {                       // read between the middles of the tiles
      var u = clamp(x / T - 0.5, 0, cols - 1.001), v = clamp(z / T - 0.5, 0, rows - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      function at(p, q) { return deep[q * cols + p]; }
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    }
    return { mask: c, tile: tile, water: water, depth: depth };
  }
  X3.trace = function (g, pts, s) {
    g.beginPath();
    pts.forEach(function (p, i) { if (i) g.lineTo(p[0] * s, p[1] * s); else g.moveTo(p[0] * s, p[1] * s); });
    g.closePath();
  };

  // A picture of the ground from above: grass, earth, sand by the water, roads, fields and paving.
  function paint(st, T, V, rnd, size) {
    var F = st.field, W = st.cols * T, H = st.rows * T, k = size / W, c = canvas(size, Math.round(H * k)), g = c.getContext('2d'), i;
    g.scale(k, k);
    g.fillStyle = '#93b85c'; g.fillRect(0, 0, W, H);
    function spots(n, colours, r0, r1, alpha, where) {
      g.globalAlpha = alpha;
      for (var q = 0; q < n; q++) {
        var x = rnd() * W, y = rnd() * H, r = r0 + rnd() * (r1 - r0);
        if (where && !where(V.tile(Math.floor(x / T), Math.floor(y / T)))) continue;
        g.fillStyle = colours[Math.floor(rnd() * colours.length)];
        g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }
    spots(260, ['#a9c96b', '#7fa84d', '#b7cf78', '#88ad55'], 18, 70, 0.16);
    function each(code, fn) { F.tiles.forEach(function (t, q) { if (t === code) fn((q % st.cols + 0.5) * T, (Math.floor(q / st.cols) + 0.5) * T); }); }
    function blot(colour, r, alpha) { return function (x, y) { g.globalAlpha = alpha; g.fillStyle = colour; g.beginPath(); g.arc(x + rnd() * 6 - 3, y + rnd() * 6 - 3, r * (0.8 + rnd() * 0.4), 0, 7); g.fill(); g.globalAlpha = 1; }; }
    each('h', blot('#b5b458', 17, 0.55));
    each('w', blot('#5d7f3c', 19, 0.6));
    each('m', blot('#8f8676', 19, 0.9));
    // Blades and specks, so the ground has a grain close up.
    for (i = 0; i < 26000; i++) {
      var x = rnd() * W, y = rnd() * H;
      g.strokeStyle = i % 3 ? 'rgba(70,105,35,0.35)' : 'rgba(214,226,140,0.4)'; g.lineWidth = 0.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 2 - 1, y - 1.5 - rnd() * 2.5); g.stroke();
    }
    // Sand and wet earth along the water, then its bed.
    function tint(colour, grow) {
      var t = canvas(V.mask.width, V.mask.height), h = t.getContext('2d'), d = V.mask.getContext('2d').getImageData(0, 0, t.width, t.height);
      for (var p = 0; p < d.data.length; p += 4) d.data[p + 3] = d.data[p];
      h.putImageData(d, 0, 0);
      h.globalCompositeOperation = 'source-in'; h.fillStyle = colour; h.fillRect(0, 0, t.width, t.height);
      for (var a = 0; a < (grow ? 12 : 1); a++) g.drawImage(t, Math.cos(a * Math.PI / 6) * grow, Math.sin(a * Math.PI / 6) * grow, W, H);
    }
    tint('#cdbb84', 6); tint('#a08d5c', 2); tint('#41636a', 0);
    // Roads: worn earth with two ruts, the same lines as on the province map.
    [[21, '#a58a55', 0.35], [15, '#b99a62', 1], [10, '#c9ac74', 1]].forEach(function (s) {
      g.globalAlpha = s[2]; g.strokeStyle = s[1]; g.lineWidth = s[0]; g.lineCap = 'round';
      F.lines.roads.forEach(function (l) { g.beginPath(); g.moveTo(l[0] * T, l[1] * T); g.lineTo(l[2] * T, l[3] * T); g.stroke(); });
    });
    g.globalAlpha = 0.35; g.strokeStyle = '#8b6d40'; g.lineWidth = 1.2; g.setLineDash([9, 3, 4, 2]);
    F.lines.roads.forEach(function (l) {
      var a = Math.atan2(l[3] - l[1], l[2] - l[0]), ox = -Math.sin(a) * 3, oy = Math.cos(a) * 3;
      [1, -1].forEach(function (s) { g.beginPath(); g.moveTo(l[0] * T + ox * s, l[1] * T + oy * s); g.lineTo(l[2] * T + ox * s, l[3] * T + oy * s); g.stroke(); });
    });
    g.setLineDash([]); g.globalAlpha = 1;
    // Trodden earth round houses, and paving inside walls.
    F.houses.forEach(function (o) { blot('#b79c68', 17, 0.45)(o.x * T, o.y * T); });
    if (F.interior) {
      var I = F.interior, x0 = (I.x0 - 0.5) * T, y0 = (I.y0 - 0.5) * T, w = (I.x1 - I.x0 + 1) * T, h2 = (I.y1 - I.y0 + 1) * T;
      g.fillStyle = '#b8a27c'; g.fillRect(x0, y0, w, h2);
      for (var a = x0; a < x0 + w; a += 5) for (var b = y0; b < y0 + h2; b += 4) {
        g.fillStyle = ['#c4b08b', '#ad9872', '#bba680', '#a89470'][Math.floor(rnd() * 4)];
        g.globalAlpha = 0.7; g.fillRect(a + (Math.round((b - y0) / 4) % 2) * 2.5, b, 4.4, 3.4);
      }
      g.globalAlpha = 1;
    }
    // The edge fades into the map round it.
    g.globalCompositeOperation = 'destination-out';
    [[0, 0, EDGE, 0, 0, 0, EDGE, H], [W, 0, W - EDGE, 0, W - EDGE, 0, EDGE, H], [0, 0, 0, EDGE, 0, 0, W, EDGE], [0, H, 0, H - EDGE, 0, H - EDGE, W, EDGE]].forEach(function (e) {
      var q = g.createLinearGradient(e[0], e[1], e[2], e[3]);
      q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q; g.fillRect(e[4], e[5], e[6], e[7]);
    });
    return c;
  }

  function noise(x, z) {
    return 0.5 + 0.25 * Math.sin(x * 0.071 + Math.sin(z * 0.043) * 2) + 0.25 * Math.sin(z * 0.083 + Math.sin(x * 0.057 + 1) * 2);
  }

  function ground(scene, st, T, V, rnd, size) {
    var G = window.THREE, W = st.cols * T, H = st.rows * T, geo = new G.PlaneGeometry(W, H, W / STEP, H / STEP);
    geo.rotateX(-Math.PI / 2); geo.translate(W / 2, 0, H / 2);
    var p = geo.attributes.position, col = new Float32Array(p.count * 3);
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), d = V.depth(x, z), wet = V.water(x, z), y = 0, s = 1, edge = clamp(Math.min(x, z, W - x, H - z) / 40, 0, 1);
      if (d > 0.05) {
        y = Math.pow(d, 0.75) * 17 * (0.45 + noise(x, z)) + (rnd() - 0.5) * 7 * Math.min(1, d);
        y = Math.max(0, y) * edge;
        s = y > 36 ? 1.75 : 0.9 + rnd() * 0.25;
      } else y = -9 * clamp((wet - 0.25) / 0.5, 0, 1);
      p.setY(i, y);
      col[i * 3] = col[i * 3 + 1] = s; col[i * 3 + 2] = y > 36 ? s * 1.12 : s;
    }
    geo.setAttribute('color', new G.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    var tex = new G.CanvasTexture(paint(st, T, V, rnd, size));
    tex.colorSpace = G.SRGBColorSpace; tex.anisotropy = 4;
    var mesh = new G.Mesh(geo, new G.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true, flatShading: true }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Water that moves: ripples, glints, and foam where it meets the bank.
  function water(scene, st, T, V, time) {
    var G = window.THREE, W = st.cols * T, H = st.rows * T, mask = new G.CanvasTexture(V.mask), geo = new G.PlaneGeometry(W, H);
    geo.rotateX(-Math.PI / 2); geo.translate(W / 2, WATER, H / 2);
    var mesh = new G.Mesh(geo, new G.ShaderMaterial({
      transparent: true, uniforms: { time: time, mask: { value: mask }, size: { value: new G.Vector2(W, H) } },
      vertexShader: 'varying vec2 at; varying vec2 uv2; void main() { at = position.xz; uv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float time; uniform sampler2D mask; uniform vec2 size; varying vec2 at; varying vec2 uv2;',
        'float wave(vec2 p) { return sin(p.x * 0.21 + time * 1.1 + sin(p.y * 0.13 + time * 0.6) * 1.7) * sin(p.y * 0.27 - time * 0.9 + sin(p.x * 0.11) * 2.0); }',
        'void main() {',
        '  float m = texture2D(mask, uv2).r;',
        '  if (m < 0.08) discard;',
        '  float w = wave(at) * 0.6 + wave(at * 2.3 + 7.0) * 0.4;',
        '  vec3 c = mix(vec3(0.36, 0.68, 0.76), vec3(0.16, 0.43, 0.62), smoothstep(0.3, 1.0, m));',
        '  c += w * 0.045 + smoothstep(0.62, 0.8, w) * 0.28;',
        '  float foam = smoothstep(0.75, 0.3, m) * (0.55 + 0.45 * sin(m * 22.0 - time * 2.2 + w * 2.0));',
        '  c = mix(c, vec3(0.93, 0.98, 1.0), clamp(foam, 0.0, 1.0) * 0.75);',
        '  vec2 e = min(at, size - at); float edge = clamp(min(e.x, e.y) / ' + EDGE.toFixed(1) + ', 0.0, 1.0);',
        '  gl_FragColor = vec4(c, 0.86 * edge);',
        '}'].join('\n')
    }));
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  // Leaves and grass bend in the wind.
  function windy(mat, time, much) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.time = time;
      sh.vertexShader = 'uniform float time;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' +
        'transformed.x += sin(time * 1.6 + instanceMatrix[3][0] * 0.05 + instanceMatrix[3][2] * 0.03) * position.y * ' + much.toFixed(3) + ';');
    };
    return mat;
  }

  function plants(scene, st, T, V, rnd, time) {
    var G = window.THREE, pine = [], oak = [], tuft = [], rock = [];
    st.field.tiles.forEach(function (t, k) {
      var x = k % st.cols, y = Math.floor(k / st.cols), n;
      function spot() { return [(x + rnd()) * T, 0, (y + rnd()) * T, rnd() * 6, 0.75 + rnd() * 0.55]; }
      function dry(p) { return V.water(p[0], p[2]) < 0.12 && Math.min(p[0], p[2], st.cols * T - p[0], st.rows * T - p[2]) > 12; }
      if (t === 'w') for (n = 0; n < 2; n++) {
        var p = spot();
        if (!dry(p)) continue;
        if (noise(p[0] * 2, p[2] * 2) > 0.45) { p[5] = ['#ffffff', '#e4f0d0', '#cfe0c0'][n + Math.floor(rnd() * 2)]; pine.push(p); }
        else { p[5] = ['#ffffff', '#f3e9b8', '#d9efc4'][Math.floor(rnd() * 3)]; oak.push(p); }
      }
      if (t === 'h') for (n = 0; n < 9; n++) tuft.push(spot());
      if (t === 'g' && rnd() < 0.35) { var q = spot(); q[4] *= 0.6; if (dry(q)) tuft.push(q); }
      if (t === 'g' && rnd() < 0.025) { var r = spot(); if (dry(r)) rock.push(r); }
      if (t === 'm' && V.depth((x + 0.5) * T, (y + 0.5) * T) < 1.5 && rnd() < 0.5) { var s = spot(); s[4] *= 1.8; if (dry(s)) rock.push(s); }
    });
    function lambert() { return new G.MeshLambertMaterial({ vertexColors: true, flatShading: true }); }
    X3.many(scene, X3.join([
      [new G.CylinderGeometry(0.9, 1.4, 6, 5), '#6b4b2f', 0, 3, 0], [new G.ConeGeometry(7, 11, 7), '#3f6b35', 0, 9.5, 0],
      [new G.ConeGeometry(5.6, 10, 7), '#4a7a3d', 0, 15, 0, 0, 0.4], [new G.ConeGeometry(3.8, 9, 7), '#588a47', 0, 20.5, 0, 0, 0.8]
    ]), windy(lambert(), time, 0.022), pine);
    X3.many(scene, X3.join([
      [new G.CylinderGeometry(1, 1.6, 9, 5), '#75552f', 0, 4.5, 0], [new G.IcosahedronGeometry(6.6, 1), '#6f9a3f', 0, 13, 0],
      [new G.IcosahedronGeometry(4.6, 1), '#7ea94a', 4, 15.5, 2], [new G.IcosahedronGeometry(4.4, 1), '#628c38', -4, 12, -2]
    ]), windy(lambert(), time, 0.026), oak);
    X3.many(scene, X3.join([
      [new G.ConeGeometry(0.7, 6, 3), '#b9bd5a', 0, 3, 0], [new G.ConeGeometry(0.7, 5, 3), '#a4ae4c', 1.6, 2.5, 0.6, 0, 0, -0.35], [new G.ConeGeometry(0.7, 5, 3), '#c6c569', -1.4, 2.5, 0.4, 0, 0, 0.35]
    ]), windy(lambert(), time, 0.07), tuft).castShadow = false;
    X3.many(scene, X3.join([[new G.DodecahedronGeometry(3), '#a39c8e', 0, 1, 0], [new G.DodecahedronGeometry(1.8), '#8f887b', 3, 0.6, 1.2]]), lambert(), rock);
  }

  // A pitched roof: w wide, d deep, h high, its foot at y 0.
  function roof(w, d, h) {
    var G = window.THREE, s = new G.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
    var g = new G.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return g;
  }

  function buildings(scene, st, T, V, rnd, colour) {
    var G = window.THREE, F = st.field, B = function (w, h, d) { return new G.BoxGeometry(w, h, d); };
    function lambert() { return new G.MeshLambertMaterial({ vertexColors: true, flatShading: true }); }
    var stone = F.interior && F.interior.cap >= 12;            // a castle's houses are of stone
    ['#b5543c', '#9c5a3a', '#7d6a57'].forEach(function (tiles, kind) {
      if (stone) tiles = '#5b6675';
      var wall = stone ? '#c9c2b4' : ['#efe2c6', '#e6d3ac', '#f2ead8'][kind], beam = '#6a4a30';
      X3.many(scene, X3.join([
        [B(15, 10, 11), wall, 0, 5, 0], [roof(18, 14, 8), tiles, 0, 10, 0, 0, Math.PI / 2 * (kind === 1 ? 1 : 0)], [B(2.4, 7, 2.4), '#8a7f74', 4, 15, -2.5],
        [B(3, 5.5, 0.6), beam, -2, 2.8, 5.6], [B(2.6, 2.6, 0.6), '#4d6a7d', 3.6, 5.6, 5.6], [B(0.8, 10, 0.8), beam, -7.4, 5, 5.5], [B(0.8, 10, 0.8), beam, 7.4, 5, 5.5], [B(15, 0.8, 0.6), beam, 0, 8.6, 5.6]
      ]), lambert(), F.houses.filter(function (o, i) { return i % 3 === kind; }).map(function (o) { return [o.x * T, 0, o.y * T, (Math.floor(rnd() * 3) - 1) * 0.35, 1 + rnd() * 0.25]; }));
    });

    if (F.interior) {
      var walls = [], gates = [], I = F.interior, big = I.cap >= 12 ? 1.25 : I.cap >= 10 ? 1.1 : 1;
      F.tiles.forEach(function (t, k) {
        var at = [(k % st.cols + 0.5) * T, 0, (Math.floor(k / st.cols) + 0.5) * T];
        if (t === 'x') walls.push(at); else if (t === 'y') gates.push(at);
      });
      var h = 21 * big, light = '#b6ada0', dark = '#9d9486', course = [];
      [0.25, 0.5, 0.75].forEach(function (f) { course.push([B(20.5, 0.7, 20.5), dark, 0, h * f, 0]); });
      X3.many(scene, X3.join([[B(20, h, 20), light, 0, h / 2, 0]].concat(course, [[-7, -8], [3, -8], [-3, 8], [7, 8], [-8, 1], [8, -2]].map(function (m) { return [B(4.4, 5, 4.4), light, m[0], h + 2.5, m[1]]; }))), lambert(), walls);
      X3.many(scene, X3.join([[B(20, 7, 20), light, 0, h + 0.5, 0], [B(20.6, 1.6, 20.6), '#6a4a30', 0, h - 3.4, 0], [B(5, 5, 5), light, -6, h + 6, 6], [B(5, 5, 5), light, 6, h + 6, 6]]), lambert(), gates);
      var towers = [], roofs = [], th = 40 * big;
      [I.x0 - 0.5, I.x1 + 0.5].forEach(function (x) { [I.y0 - 0.5, I.y1 + 0.5].forEach(function (y) { towers.push([x * T, 0, y * T]); roofs.push([x * T, th, y * T, 0, 1, colour(1)]); }); });
      X3.many(scene, X3.join([[new G.CylinderGeometry(14, 16, th, 12), light, 0, th / 2, 0], [new G.CylinderGeometry(16.5, 14, 5, 12), dark, 0, th - 2, 0], [B(2, 7, 1), '#3d3434', 0, th * 0.65, 14.6]]), lambert(), towers);
      X3.many(scene, new G.ConeGeometry(17, 22, 12).translate(0, 11, 0), new G.MeshLambertMaterial({ flatShading: true }), roofs);
    }

    // Bridges: planks and rails along each road, wherever it runs over water.
    var plank = [], rail = [];
    F.lines.roads.forEach(function (l) {
      var a = Math.atan2(l[3] - l[1], l[2] - l[0]), len = Math.hypot(l[2] - l[0], l[3] - l[1]) * T, was = false;
      for (var s = 0; s < len; s += 5) {
        var x = l[0] * T + Math.cos(a) * s, z = l[1] * T + Math.sin(a) * s;
        if (x < 0 || z < 0 || x > st.cols * T || z > st.rows * T) break;
        var on = [0, 12, -12].some(function (q) { return V.water(x + Math.cos(a) * q, z + Math.sin(a) * q) > 0.15; }) &&
          [0, 1, -1].some(function (i) { return [0, 1, -1].some(function (j) { return V.tile(Math.floor(x / T) + i, Math.floor(z / T) + j) === 'b'; }); });
        if (!on) { was = false; continue; }
        plank.push([x, 0.2, z, -a, 1]);
        if (!was || plank.length % 3 === 0) rail.push([x, 0, z, -a, 1]);
        was = true;
      }
    });
    X3.many(scene, X3.join([[B(4.6, 1.8, 27), '#9a7044', 0, 0, 0], [B(5.2, 1, 1.6), '#6e4c2c', 0, 6, 13], [B(5.2, 1, 1.6), '#6e4c2c', 0, 6, -13]]), lambert(), plank);
    X3.many(scene, X3.join([[B(1.8, 16, 1.8), '#5d4027', 0, -1, 13], [B(1.8, 16, 1.8), '#5d4027', 0, -1, -13]]), lambert(), rail);
  }

  // Everything that stands still. colour(side) is a side's colour; size is how wide the picture of the ground is.
  X3.build = function (scene, st, colour, size, time) {
    var T = window.V4.CONFIG.TILE, rnd = D.rng(Math.round(st.field.settle.x * 977 + st.field.settle.y * 131)), V = survey(st, T);
    ground(scene, st, T, V, rnd, size);
    water(scene, st, T, V, time);
    plants(scene, st, T, V, rnd, time);
    buildings(scene, st, T, V, rnd, colour);
    return V;
  };
})();
