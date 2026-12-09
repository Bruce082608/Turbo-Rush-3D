/* 通用工具:随机数、噪声、几何合并、程序化贴图 */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils = {};

  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smoothstep = (a, b, x) => { const t = U.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // 可复现随机数
  U.RNG = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
    return f;
  };

  // 2D 值噪声 + fbm
  U.makeNoise = function (seed) {
    const rnd = U.RNG(seed);
    const N = 256, perm = new Uint8Array(N * 2), val = new Float32Array(N);
    for (let i = 0; i < N; i++) { perm[i] = i; val[i] = rnd(); }
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (let i = 0; i < N; i++) perm[i + N] = perm[i];
    const fade = (t) => t * t * (3 - 2 * t);
    function noise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const X = xi & 255, Y = yi & 255;
      const v00 = val[perm[X + perm[Y]]], v10 = val[perm[X + 1 + perm[Y]]];
      const v01 = val[perm[X + perm[Y + 1]]], v11 = val[perm[X + 1 + perm[Y + 1]]];
      const u = fade(xf), v = fade(yf);
      return (v00 + (v10 - v00) * u) + ((v01 + (v11 - v01) * u) - (v00 + (v10 - v00) * u)) * v;
    }
    noise.fbm = function (x, y, oct) {
      let amp = 0.5, f = 1, sum = 0, norm = 0;
      for (let o = 0; o < (oct || 4); o++) { sum += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
      return sum / norm;
    };
    return noise;
  };

  // 给几何体加顶点色(线性空间,与 Color 一致)
  U.colorize = function (geo, hex, jitter, rnd) {
    const col = new THREE.Color(hex);
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const j = jitter ? (1 + (rnd ? rnd() - 0.5 : Math.random() - 0.5) * jitter) : 1;
      arr[i * 3] = col.r * j; arr[i * 3 + 1] = col.g * j; arr[i * 3 + 2] = col.b * j;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  };

  // 合并若干几何体(统一转为非索引,保留 position/normal/uv/color)
  U.merge = function (list) {
    const parts = list.map(g => g.index ? g.toNonIndexed() : g);
    let total = 0;
    parts.forEach(g => { total += g.attributes.position.count; });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2), col = new Float32Array(total * 3).fill(1);
    let o = 0;
    for (const g of parts) {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      if (g.attributes.color) col.set(g.attributes.color.array, o * 3);
      o += c;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  };

  // 画布工具
  U.canvas = function (w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  };
  U.texFrom = function (canvas, opts) {
    opts = opts || {};
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = opts.wrapS || THREE.RepeatWrapping;
    t.wrapT = opts.wrapT || THREE.RepeatWrapping;
    t.anisotropy = opts.anisotropy || 8;
    t.needsUpdate = true;
    return t;
  };

  U.hex = (n) => '#' + n.toString(16).padStart(6, '0');
  U.shade = function (hex, f) {
    const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
    const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
    const b = Math.min(255, Math.round((hex & 255) * f));
    return (r << 16) | (g << 8) | b;
  };
})(typeof window !== 'undefined' ? window : globalThis);
