/* ============================================================
 *  路边装饰:树木/灌木/岩石/花丛/房屋/风车/广告牌/看台/起跑门/警示牌/轮胎墙/热气球
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils;

  const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",Arial,sans-serif';

  /* ---------- 分块实例化(便于视锥裁剪与距离裁剪) ---------- */
  function Chunked(geo, mat, cell, opt) {
    opt = opt || {};
    const buckets = new Map();
    const meshes = [];
    return {
      meshes, maxDist: opt.maxDist || 1000,
      add(x, z, matrix, color) {
        const key = Math.floor(x / cell) + ',' + Math.floor(z / cell);
        let b = buckets.get(key); if (!b) { b = { m: [], c: [] }; buckets.set(key, b); }
        b.m.push(matrix.clone()); b.c.push(color || null);
      },
      finish(scene) {
        buckets.forEach((b) => {
          const im = new THREE.InstancedMesh(geo, mat, b.m.length);
          let anyColor = false;
          for (let i = 0; i < b.m.length; i++) {
            im.setMatrixAt(i, b.m[i]);
            if (b.c[i]) { im.setColorAt(i, b.c[i]); anyColor = true; }
          }
          if (anyColor && !im.instanceColor) { /* 保持兼容 */ }
          im.instanceMatrix.needsUpdate = true;
          im.computeBoundingSphere();
          im.castShadow = !!opt.cast; im.receiveShadow = !!opt.receive;
          scene.add(im); meshes.push(im);
        });
        buckets.clear();
      }
    };
  }

  /* ---------- 几何:树、灌木、岩石 ---------- */
  function pineGeo(rnd, pal, trunk) {
    pal = pal || [0x2d6a36, 0x34763b, 0x3d8643];
    const parts = [];
    const t = new THREE.CylinderGeometry(0.2, 0.34, 2.4, 6); t.translate(0, 1.2, 0); parts.push(U.colorize(t, trunk || 0x6a4a2c, 0.25, rnd));
    const defs = [[2.5, 3.6, 3.5, pal[0]], [2.0, 3.2, 5.5, pal[1]], [1.4, 2.9, 7.3, pal[2]]];
    for (const [r, h, y, c] of defs) {
      const g = new THREE.ConeGeometry(r, h, 9, 1, true); g.translate(0, y, 0); parts.push(U.colorize(g, c, 0.25, rnd));
    }
    return U.merge(parts);
  }
  function broadGeo(rnd, palette) {
    const parts = [];
    const t = new THREE.CylinderGeometry(0.22, 0.4, 3.2, 6); t.translate(0, 1.6, 0); parts.push(U.colorize(t, 0x70502f, 0.25, rnd));
    const blobs = [[0, 5.0, 0, 2.7], [1.3, 4.2, 0.7, 2.0], [-1.2, 4.5, -0.6, 2.1], [0.2, 6.4, -0.2, 1.7], [-0.5, 4.0, 1.4, 1.7]];
    blobs.forEach(([x, y, z, r], i) => {
      const g = new THREE.IcosahedronGeometry(r, i === 0 ? 1 : 0);
      // 轻微扰动顶点,使轮廓更自然
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const s = 1 + (rnd() - 0.5) * 0.18;
        p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.9, p.getZ(k) * s);
      }
      g.translate(x, y, z); g.computeVertexNormals();
      parts.push(U.colorize(g, palette[i % palette.length], 0.22, rnd));
    });
    return U.merge(parts);
  }
  function bushGeo(rnd, color) {
    const parts = [];
    for (const [x, z, r] of [[0, 0, 1.0], [0.8, 0.3, 0.7], [-0.7, 0.2, 0.75]]) {
      const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, 0.72, 1); g.translate(x, r * 0.55, z);
      parts.push(U.colorize(g, color || 0x4b9a34, 0.3, rnd));
    }
    return U.merge(parts);
  }

  /* 两点之间的圆柱(用于弯曲的棕榈树干、枯枝) */
  function cylBetween(p0, p1, r0, r1, seg) {
    const dir = new THREE.Vector3().subVectors(p1, p0), len = dir.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, seg || 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
    return g;
  }
  function cactusGeo(rnd) {
    const parts = [], green = 0x4e8f4a, dk = 0x3f7a40;
    const trunk = new THREE.CylinderGeometry(0.42, 0.5, 5.4, 8); trunk.translate(0, 2.7, 0); parts.push(U.colorize(trunk, green, 0.2, rnd));
    const cap = new THREE.SphereGeometry(0.42, 8, 6); cap.translate(0, 5.4, 0); parts.push(U.colorize(cap, green, 0.2, rnd));
    const arm = (side, y, up) => {
      const h = new THREE.CylinderGeometry(0.3, 0.3, 1.5, 7); h.rotateZ(Math.PI / 2); h.translate(side * 0.95, y, 0); parts.push(U.colorize(h, dk, 0.2, rnd));
      const v = new THREE.CylinderGeometry(0.28, 0.3, up, 7); v.translate(side * 1.7, y + up / 2, 0); parts.push(U.colorize(v, dk, 0.2, rnd));
      const c = new THREE.SphereGeometry(0.28, 7, 5); c.translate(side * 1.7, y + up, 0); parts.push(U.colorize(c, dk, 0.2, rnd));
    };
    arm(1, 2.3, 1.8); arm(-1, 3.3, 1.3);
    return U.merge(parts);
  }
  function palmGeo(rnd) {
    const parts = [], V = THREE.Vector3;
    const pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new V(2.0 * t * t, i * 1.25, 0)); }
    for (let i = 0; i < 6; i++) parts.push(U.colorize(cylBetween(pts[i], pts[i + 1], 0.36 - i * 0.03, 0.33 - i * 0.03, 6), i % 2 ? 0x9b7a52 : 0x8a6a45, 0.15, rnd));
    const top = pts[6];
    for (let k = 0; k < 9; k++) {
      const fr = new THREE.ConeGeometry(0.55, 4.0, 4); fr.translate(0, 2.0, 0); fr.scale(1, 1, 0.2);
      fr.rotateZ(-(1.15 + (k % 3) * 0.18));                     // 向外并略微下垂
      fr.rotateY(k * Math.PI * 2 / 9 + rnd() * 0.3);
      fr.translate(top.x, top.y, 0);
      parts.push(U.colorize(fr, k % 2 ? 0x3f9a3a : 0x57b04a, 0.2, rnd));
    }
    for (const [x, z] of [[0.3, 0.2], [-0.2, 0.3]]) { const c = new THREE.SphereGeometry(0.28, 6, 5); c.translate(top.x + x, top.y - 0.3, z); parts.push(U.colorize(c, 0x6b4a2a, 0.1, rnd)); }
    return U.merge(parts);
  }
  function dryGeo(rnd) {
    const parts = [];
    const t = cylBetween(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, 3.2, 0), 0.3, 0.16, 6); parts.push(U.colorize(t, 0x7a5a38, 0.2, rnd));
    for (const [x, y, z, r, c] of [[0.5, 3.6, 0, 2.2, 0x8d9a4a], [-0.8, 3.2, 0.7, 1.7, 0x9aa650], [1.6, 3.1, -0.6, 1.6, 0x7e8c42]]) {
      const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, 0.38, 1); g.translate(x, y, z); parts.push(U.colorize(g, c, 0.22, rnd));
    }
    return U.merge(parts);
  }
  function bareGeo(rnd, trunkCol) {
    const parts = [], V = THREE.Vector3;
    parts.push(U.colorize(cylBetween(new V(0, 0, 0), new V(0, 4.6, 0), 0.32, 0.12, 6), trunkCol, 0.2, rnd));
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + rnd(), y = 1.8 + k * 0.38, len = 1.9 - k * 0.12;
      const b = new V(Math.cos(a) * len * 0.8, y + len * 0.7, Math.sin(a) * len * 0.8);
      parts.push(U.colorize(cylBetween(new V(0, y, 0), b, 0.11, 0.04, 5), trunkCol, 0.2, rnd));
    }
    return U.merge(parts);
  }
  function butteGeo(rnd, customBands) {
    const parts = [], bands = customBands || [0xb85a34, 0xd0763f, 0xa84a2c, 0xe09a58, 0xc2653a, 0x9c452a];
    let y = 0;
    const ph = rnd() * 6;
    [[13, 11, 14], [10.5, 9.2, 10], [8.2, 7, 9]].forEach(([rb, rt, h]) => {
      const g = new THREE.CylinderGeometry(rt, rb, h, 10, 3);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const th = Math.atan2(p.getZ(i), p.getX(i)), s = 1 + 0.13 * Math.sin(th * 3 + ph) + 0.07 * Math.sin(th * 7 + ph * 2);
        p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s);
        c.setHex(bands[Math.floor((p.getY(i) + h / 2 + y) / 3.4) % bands.length]);
        const j = 0.92 + rnd() * 0.12; col[i * 3] = c.r * j; col[i * 3 + 1] = c.g * j; col[i * 3 + 2] = c.b * j;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.translate(0, y + h / 2, 0);
      parts.push(g); y += h;
    });
    return U.merge(parts);
  }
  function rockGeo(rnd) {
    const g = new THREE.DodecahedronGeometry(1, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const s = 0.78 + rnd() * 0.45; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.75, p.getZ(i) * s); }
    g.computeVertexNormals();
    return U.colorize(g, 0x8f8f8a, 0.25, rnd);
  }

  /* ---------- 广告牌/看台贴图 ---------- */
  function billboardTexture(i) {
    const W = 1024, H = 384, [c, g] = U.canvas(W, H);
    const defs = [
      { a: '#ff3d2e', b: '#ffb400', t: '极速狂飙', s: 'TURBO RUSH', f: '#fff' },
      { a: '#0a6cff', b: '#00d1ff', t: '星河轮胎', s: 'GALAXY TYRES · 抓地无敌', f: '#fff' },
      { a: '#19b35a', b: '#c6f04a', t: '绿能动力', s: 'GREEN POWER · 清爽出发', f: '#0b3a1d' },
      { a: '#7a2cff', b: '#ff5ec8', t: '氮气加速', s: 'NITRO BOOST', f: '#fff' },
      { a: '#111827', b: '#ef4444', t: '雷霆车队', s: 'THUNDER RACING TEAM', f: '#fff' },
      { a: '#ffcf1f', b: '#ff7a00', t: '风驰能量饮', s: 'WINDY ENERGY · 一饮而飞', f: '#3b1d00' },
      { a: '#00b3a4', b: '#0b5ea8', t: '云端旅行', s: 'CLOUD TRAVEL · 带你环游世界', f: '#fff' }
    ];
    const d = defs[i % defs.length];
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, d.a); gr.addColorStop(1, d.b);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // 斜纹
    g.save(); g.globalAlpha = 0.14; g.fillStyle = '#fff';
    for (let x = -H; x < W + H; x += 70) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + 30, H); g.lineTo(x + 30 + H * 0.6, 0); g.lineTo(x + H * 0.6, 0); g.fill(); }
    g.restore();
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, W, 10);
    g.fillStyle = d.f; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${i % 2 ? 170 : 190}px ${FONT}`;
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    g.fillText(d.t, W / 2, H * 0.42);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.font = `700 54px ${FONT}`; g.globalAlpha = 0.95;
    g.fillText(d.s, W / 2, H * 0.80);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }

  function chevronTexture(dir) {
    const [c, g] = U.canvas(256, 128);
    g.fillStyle = '#f5c400'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#111';
    for (let k = 0; k < 3; k++) {
      const x = 30 + k * 70;
      g.beginPath();
      if (dir > 0) { g.moveTo(x, 14); g.lineTo(x + 36, 64); g.lineTo(x, 114); g.lineTo(x + 24, 114); g.lineTo(x + 60, 64); g.lineTo(x + 24, 14); }
      else { g.moveTo(x + 60, 14); g.lineTo(x + 24, 64); g.lineTo(x + 60, 114); g.lineTo(x + 36, 114); g.lineTo(x, 64); g.lineTo(x + 36, 14); }
      g.closePath(); g.fill();
    }
    g.strokeStyle = '#111'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 120);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }

  function crowdTexture(seed) {
    const W = 1024, H = 128, [c, g] = U.canvas(W, H);
    const rnd = U.RNG(seed);
    const shirts = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#ffffff', '#8e24aa', '#fb8c00', '#00acc1', '#f06292', '#212121'];
    const skin = ['#f2c9a0', '#e0a97a', '#c68642', '#8d5524', '#ffdbac'];
    for (let row = 0; row < 3; row++) {
      for (let x = -6; x < W; x += 15 + rnd() * 8) {
        const y = 104 - row * 34 + rnd() * 5, sh = shirts[Math.floor(rnd() * shirts.length)];
        g.fillStyle = sh; g.beginPath(); g.arc(x + 8, y + 22, 13, Math.PI, 0); g.fillRect(x - 5, y + 22, 26, 22); g.fill();
        g.fillStyle = skin[Math.floor(rnd() * skin.length)]; g.beginPath(); g.arc(x + 8, y + 3, 7.5, 0, Math.PI * 2); g.fill();
        if (rnd() < 0.12) { g.fillStyle = sh; g.fillRect(x + 12, y - 22 - rnd() * 10, 4, 22); g.beginPath(); g.arc(x + 14, y - 26, 5, 0, 7); g.fill(); }
      }
    }
    const t = U.texFrom(c, { anisotropy: 4 });
    return t;
  }

  function banner(text, sub, w, h, a, b) {
    const [c, g] = U.canvas(w, h);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let x = -h; x < w; x += 60) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 24, h); g.lineTo(x + 24 + h, 0); g.lineTo(x + h, 0); g.fill(); }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${Math.round(h * (sub ? 0.5 : 0.62))}px ${FONT}`; g.fillText(text, w / 2, sub ? h * 0.38 : h * 0.52);
    if (sub) { g.font = `700 ${Math.round(h * 0.2)}px ${FONT}`; g.fillText(sub, w / 2, h * 0.78); }
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }

  function gantryTexture() {
    const W = 2048, H = 128, [c, g] = U.canvas(W, H);
    g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, W, H);
    // 上下黑白格带
    for (let x = 0; x < W; x += 32) for (let y = 0; y < 2; y++) { g.fillStyle = (x / 32 + y) % 2 ? '#111' : '#f2f2ee'; g.fillRect(x, y * 32, 32, 32); g.fillStyle = (x / 32 + y) % 2 ? '#f2f2ee' : '#111'; g.fillRect(x, H - 64 + y * 32, 32, 32); }
    g.fillStyle = '#d9261c'; g.fillRect(0, 64, W, 0);
    g.fillStyle = '#e53935'; g.font = `900 52px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const x of [300, 1024, 1748]) { g.fillStyle = '#111'; g.fillText('START / FINISH · 起点 / 终点', x, 64); }
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  }

  /* ============================================================ */
  G.buildDecor = function (scene0, renderer, world, theme) {
    const scene = world.root;                 // 全部挂到本地图的根节点,切换地图时随之释放
    const D = theme.decor;
    const T = G.Track, CF = T.CFG, n = T.n, L = T.L;
    const rnd = U.RNG(D.seed);
    const noise = U.makeNoise(777);
    const B = T.bounds, hAt = world.heightAt, lake = world.lake;
    const waterY = world.waterY != null ? world.waterY : -1.15;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const chunks = [];
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), ev = new THREE.Euler();
    const yAxis = new THREE.Vector3(0, 1, 0);
    function compose(x, y, z, rotY, sx, sy, sz) {
      q.setFromAxisAngle(yAxis, rotY); pv.set(x, y, z); sv.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
      return mtx.compose(pv, q, sv);
    }

    // 占位表(大型物体)
    const occupied = [];
    const free = (x, z, r) => { for (const o of occupied) { if ((x - o.x) ** 2 + (z - o.z) ** 2 < (r + o.r) ** 2) return false; } return true; };

    const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true });
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });

    const treeDefs = {
      pine: () => pineGeo(rnd),
      snowpine: () => pineGeo(rnd, [0xe9f1f7, 0xdce8f1, 0xf4f9fc], 0x6b5a48),
      broad: () => broadGeo(rnd, [0x58a53a, 0x66b440, 0x4f9a35]),
      autumn: () => broadGeo(rnd, [0xe3992b, 0xd9742a, 0xf0c53a]),
      maple: () => broadGeo(rnd, [0xd93026, 0xe85324, 0xf28b20]),
      jungle: () => broadGeo(rnd, [0x1c6b2d, 0x298537, 0x3ba044]),
      cherry: () => broadGeo(rnd, [0xf7a8c4, 0xfbbfd3, 0xf290b4]),
      snowbroad: () => broadGeo(rnd, [0xf1f6fa, 0xe2ecf4, 0xf8fbfd]),
      dry: () => dryGeo(rnd), cactus: () => cactusGeo(rnd), palm: () => palmGeo(rnd),
      bare: () => bareGeo(rnd, theme.id === 'snow' ? 0x5a4a3c : 0x7a6244)
    };
    const kinds = {};
    function kind(type) {
      if (!kinds[type]) { kinds[type] = Chunked(treeDefs[type](), leafMat, 170, { cast: true, maxDist: 900 }); chunks.push(kinds[type]); }
      return kinds[type];
    }
    const bushCol = { forest: 0x4b9a34, canyon: 0xa8985a, snow: 0xe3ecf4, coast: 0x58a83c, mountain: 0x5c7a3b, rainforest: 0x247d34, autumn: 0xc97428, volcano: 0x3b3538 }[theme.id] || 0x4b9a34;
    const bush = Chunked(bushGeo(rnd, bushCol), leafMat, 170, { cast: false, maxDist: 520 });
    const rockG = rockGeo(rnd); U.colorize(rockG, D.rockColor, 0.25, rnd);
    const rocks = Chunked(rockG, rockMat, 170, { cast: true, maxDist: 700 });
    const flowerGeo = U.colorize(new THREE.IcosahedronGeometry(0.14, 0), 0xffffff);
    const flowers = Chunked(flowerGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), 170, { maxDist: 260 });
    chunks.push(bush, rocks, flowers);
    const treeTotal = D.trees.reduce((a, t) => a + t[1], 0);
    function pickTree(r) { let a = r * treeTotal; for (const t of D.trees) { if (a < t[1]) return t[0]; a -= t[1]; } return D.trees[0][0]; }

    /* --- 树木散布 --- */
    const spatial = new Map();
    function spaceFree(x, z, minD) {
      const cx = Math.floor(x / 6), cz = Math.floor(z / 6);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const arr = spatial.get((cx + i) + ',' + (cz + j)); if (!arr) continue;
        for (const p of arr) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < minD * minD) return false;
      }
      return true;
    }
    function reserve(x, z) {
      const k = Math.floor(x / 6) + ',' + Math.floor(z / 6);
      let a = spatial.get(k); if (!a) { a = []; spatial.set(k, a); } a.push([x, z]);
    }

    const colTmp = new THREE.Color();
    function placeTrees(attempts, dMin, dMax, pBase, maskLo, maskHi) {
      let placed = 0;
      for (let a = 0; a < attempts; a++) {
        const i = Math.floor(rnd() * n);
        const ang = rnd() * Math.PI * 2;
        const dist = dMin + Math.pow(rnd(), 1.5) * (dMax - dMin);
        const x = T.px[i] + Math.cos(ang) * dist, z = T.pz[i] + Math.sin(ang) * dist;
        const d = T.distTo(x, z);
        if (d < dMin) continue;
        const mask = noise.fbm(x * 0.007 + 100, z * 0.007 + 100, 3);
        const p = (pBase + (1 - pBase) * U.smoothstep(maskLo, maskHi, mask)) * (D.density || 1);
        if (rnd() > p) continue;
        const h = hAt(x, z);
        if (h < waterY + 0.7) continue;
        if (D.clearOuterRim && d < 95 && h < (T._lastY || 0) - 1.5) continue;
        if (Math.hypot(x - lake.x, z - lake.z) < lake.r + 6 && h < waterY + 1.5) continue;
        if (!free(x, z, 3) || !spaceFree(x, z, 4.6)) continue;
        reserve(x, z);
        const type = pickTree(rnd());
        const sc = 0.85 + rnd() * 0.9;
        const rot = rnd() * 6.28;
        const ch = kind(type);
        if (type === 'pine' || type === 'snowpine') {
          ch.add(x, z, compose(x, h - 0.1, z, rot, sc * (0.85 + rnd() * 0.3), sc * (0.95 + rnd() * 0.5), sc * (0.85 + rnd() * 0.3)),
            colTmp.setRGB(0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2, 0.9 + rnd() * 0.2).clone());
        } else if (type === 'broad' || type === 'snowbroad' || type === 'maple') {
          ch.add(x, z, compose(x, h - 0.1, z, rot, sc * 0.95, sc * (0.9 + rnd() * 0.3), sc * 0.95), colTmp.setRGB(0.9 + rnd() * 0.25, 0.92 + rnd() * 0.2, 0.9 + rnd() * 0.2).clone());
        } else if (type === 'jungle') {
          ch.add(x, z, compose(x, h - 0.1, z, rot, sc * 1.15, sc * (1.1 + rnd() * 0.45), sc * 1.15), colTmp.setRGB(0.88 + rnd() * 0.22, 0.92 + rnd() * 0.2, 0.88 + rnd() * 0.2).clone());
        } else if (type === 'cactus') {
          const k = sc * (0.7 + rnd() * 0.5); ch.add(x, z, compose(x, h - 0.05, z, rot, k, k * (0.8 + rnd() * 0.6), k), null);
        } else {
          ch.add(x, z, compose(x, h - 0.1, z, rot, sc * 0.92), null);
        }
        placed++;
      }
      return placed;
    }

    // 为大型物体预留位置(看台/广告牌/房屋),先注册
    function at(sv0, off) {
      const p = T.sample(sv0, {});
      return { x: p.x + p.nx * off, z: p.z + p.nz * off, p };
    }

    /* --- 看台 --- */
    const crowdTexA = crowdTexture(1), crowdTexB = crowdTexture(2);
    function grandstand(s0, len, side, tiers) {
      const p = T.sample(s0, {});
      const off = side * (CF.WALL + 9);
      const cx = p.x + p.nx * off, cz = p.z + p.nz * off;
      const fx = -p.nx * side, fz = -p.nz * side;        // 面向赛道
      const grp = new THREE.Group();
      grp.position.set(cx, p.y || 0, cz);
      grp.rotation.y = Math.atan2(fx, fz);
      const concrete = new THREE.MeshStandardMaterial({ color: 0xc4c8cf, roughness: 0.9 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x8e949d, roughness: 0.9 });
      const depth = 2.0;
      if (T.hasElevation) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(len + 1.5, 18, tiers * depth + 2.5), dark);
        plinth.position.set(0, -9, -(tiers - 1) * depth * 0.5);
        grp.add(plinth);
      }
      for (let k = 0; k < tiers; k++) {
        const h = 1.1 + k * 1.15;
        const box = new THREE.Mesh(new THREE.BoxGeometry(len, h, depth), [concrete, concrete, dark, concrete, concrete, concrete]);
        box.position.set(0, h / 2, -k * depth); box.castShadow = true; box.receiveShadow = true; grp.add(box);
        const crowd = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.35),
          new THREE.MeshBasicMaterial({ map: (k % 2 ? crowdTexA : crowdTexB).clone(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
        crowd.material.map.repeat.set(len / 24, 1); crowd.material.map.offset.x = rnd(); crowd.material.map.needsUpdate = true;
        crowd.material.color.setRGB(0.92, 0.92, 0.92);
        crowd.position.set(0, h + 0.62, -k * depth + 0.25); grp.add(crowd);
      }
      const top = 1.1 + (tiers - 1) * 1.15;
      // 屋顶
      const roofW = len + 3, roofD = tiers * depth + 3;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.35, roofD),
        new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.6 }));
      roof.position.set(0, top + 5.2, -(tiers - 1) * depth / 2 - 1); roof.castShadow = true; grp.add(roof);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.2, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xd9261c, roughness: 0.6 }));
      stripe.position.set(0, top + 5.2, roof.position.z + roofD / 2); grp.add(stripe);
      const colG = new THREE.CylinderGeometry(0.22, 0.22, top + 5.2, 8);
      const colM = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.4, roughness: 0.5 });
      for (let x = -len / 2; x <= len / 2 + 0.1; x += len / 6) {
        const col = new THREE.Mesh(colG, colM); col.position.set(x, (top + 5.2) / 2, -(tiers - 1) * depth - 0.5); grp.add(col);
      }
      // 前沿广告带
      const adTex = banner('极速狂飙 · TURBO RUSH', '国际赛车场', 1024, 128, '#d9261c', '#ff9d00');
      const ad = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), new THREE.MeshBasicMaterial({ map: adTex }));
      ad.position.set(0, 0.62, 1.02); grp.add(ad);
      scene.add(grp);
      occupied.push({ x: cx, z: cz, r: Math.max(len, 30) * 0.55 + 6 });
      return grp;
    }
    grandstand(-30 + L, 96, 1, 6);          // 起点左侧大看台(以起跑线为中心)
    grandstand(L - 170, 50, -1, 4);         // 起点前方右侧小看台
    // 发卡弯外侧看台(山区悬崖地图跳过外侧看台以保证无遮挡山景)
    if (!D.noCliffGrandstands) {
      let best = -1, bk = 0;
      for (let i = 0; i < n; i += 3) if (Math.abs(T.kappa[i]) > bk && T.s[i] > L * 0.26 && T.s[i] < L * 0.40) { bk = Math.abs(T.kappa[i]); best = i; }
      if (best >= 0) grandstand(T.s[best], 46, T.kappa[best] > 0 ? -1 : 1, 4);
    }

    /* --- 起跑门 + 红绿灯 --- */
    {
      const p = T.sample(0, {});
      const grp = new THREE.Group();
      grp.position.set(p.x, p.y || 0, p.z);
      grp.rotation.y = Math.atan2(p.tx, p.tz);   // 局部 +Z = 前进方向,局部 +X = 左侧?(见下)
      const half = CF.WALL + 1.4;
      const pillarM = new THREE.MeshStandardMaterial({ color: 0x1d2a4a, roughness: 0.55, metalness: 0.3 });
      for (const sd of [-1, 1]) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(1.7, 16.4, 1.7), pillarM);
        pl.position.set(sd * half, 0.2, 0); pl.castShadow = true; grp.add(pl);
      }
      const gt = gantryTexture();
      const beamMat = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.5, metalness: 0.2 });
      const side = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.5 });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 1.7, 2.0, 1.3), [side, side, side, side, beamMat, beamMat]);
      beam.position.set(0, 8.6, 0); beam.castShadow = true; grp.add(beam);
      // 红绿灯板
      const board = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.2, 0.5), new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.5 }));
      board.position.set(0, 6.2, 0); grp.add(board);
      const lights = [];
      for (let i = 0; i < 3; i++) {
        const m = new THREE.MeshBasicMaterial({ color: 0x3a0c0c });
        const l1 = new THREE.Mesh(new THREE.CircleGeometry(0.78, 24), m);
        l1.position.set((i - 1) * 2.8, 6.2, 0.27); grp.add(l1);
        const l2 = l1.clone(); l2.position.z = -0.27; l2.rotation.y = Math.PI; grp.add(l2);
        lights.push(m);
      }
      scene.add(grp);
      world.startLights = {
        set(count, green) {
          lights.forEach((m, i) => {
            if (green) m.color.setHex(0x20ff55);
            else m.color.setHex(i < count ? 0xff2a1a : 0x3a0c0c);
          });
        }
      };
      world.startLights.set(0, false);
      // 赛道旁彩旗
      const flagColors = [0xe53935, 0xffffff, 0x1e88e5, 0xfdd835];
      for (let k = 0; k < 8; k++) {
        const sd = k % 2 ? 1 : -1, s0 = (k < 4 ? -1 : 1) * (16 + Math.floor(k / 2) * 12);
        const q0 = T.sample((s0 + L) % L, {});
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
        const px0 = q0.x + q0.nx * sd * (CF.WALL + 2.2), py0 = q0.y || 0, pz0 = q0.z + q0.nz * sd * (CF.WALL + 2.2);
        pole.position.set(px0, py0 + 3, pz0); scene.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.2), new THREE.MeshStandardMaterial({ color: flagColors[k % 4], side: THREE.DoubleSide, roughness: 0.8 }));
        flag.position.set(px0 + q0.tx * 1.0, py0 + 5.2, pz0 + q0.tz * 1.0);
        flag.rotation.y = Math.atan2(q0.tx, q0.tz) + Math.PI / 2; flag.userData.base = flag.rotation.y; flag.userData.ph = rnd() * 6;
        scene.add(flag);
        world.updaters.push((dt, t) => { flag.rotation.y = flag.userData.base + Math.sin(t * 3 + flag.userData.ph) * 0.22; });
      }
    }

    /* --- 广告牌 --- */
    {
      const texCount = 7, texs = [], bgMat = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.7 });
      for (let i = 0; i < texCount; i++) texs.push(billboardTexture(i));
      let k = 0;
      for (let s0 = 120; s0 < L - 60; s0 += L / 22) {
        // 找附近曲率小的点
        let sPick = -1;
        for (let ds = 0; ds < 50; ds += 6) {
          const pp = T.sample(s0 + ds, {});
          if (Math.abs(pp.k) < 0.004) { sPick = s0 + ds; break; }
        }
        if (sPick < 0) continue;
        const side = k % 2 ? 1 : -1;
        const off = CF.WALL + 5.5;
        const pp = at(sPick, side * off);
        if (!free(pp.x, pp.z, 8)) continue;
        const p = pp.p;
        const w = 17, h = 6.2;
        const grp = new THREE.Group();
        grp.position.set(pp.x, p.y || 0, pp.z);
        grp.rotation.y = Math.atan2(-p.nx * side, -p.nz * side);
        const boardM = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), [bgMat, bgMat, bgMat, bgMat, new THREE.MeshStandardMaterial({ map: texs[k % texCount], roughness: 0.6 }), bgMat]);
        boardM.position.set(0, 4.8 + h / 2 - 1.7, 0); boardM.castShadow = true; grp.add(boardM);
        for (const sx of [-w * 0.34, w * 0.34]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 11.2, 0.4), bgMat); post.position.set(sx, -0.4, -0.1); post.castShadow = true; grp.add(post);
        }
        scene.add(grp);
        occupied.push({ x: pp.x, z: pp.z, r: 11 });
        k++;
      }
    }

    /* --- 房屋(村庄) --- */
    {
      const wallG = U.merge([U.colorize(new THREE.BoxGeometry(5, 3.4, 4.2).translate(0, 1.7, 0), 0xffffff, 0.0)]);
      const roofG = new THREE.ConeGeometry(4.3, 2.4, 4); roofG.rotateY(Math.PI / 4); roofG.scale(1.05, 1, 0.9); roofG.translate(0, 4.5, 0);
      U.colorize(roofG, 0xffffff, 0.0);
      const wallM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      const walls = Chunked(wallG, wallM, 400, { cast: true, receive: true, maxDist: 1000 });
      const roofs = Chunked(roofG, wallM, 400, { cast: true, maxDist: 1000 });
      const wallCols = D.houses.walls, roofCols = D.houses.roofs;
      chunks.push(walls, roofs);
      let villages = 0, tries = 0;
      const vMinH = D.houses.minH != null ? D.houses.minH : 1;
      const vMaxH = D.houses.maxH != null ? D.houses.maxH : 26;
      while (villages < D.houses.villages && tries++ < 500) {
        const a = rnd() * 6.28, dist = 330 + rnd() * 260;
        const cx = B.cx + Math.cos(a) * dist * 1.0, cz = B.cz + Math.sin(a) * dist * 0.95;
        const d = T.distTo(cx, cz);
        if (d < 85 || d > 440) continue;
        const h = hAt(cx, cz);
        if (h < Math.max(vMinH, waterY + 0.8) || h > vMaxH) continue;
        if (Math.hypot(cx - lake.x, cz - lake.z) < lake.r + 40) continue;
        let cnt = 0;
        for (let k = 0; k < 9; k++) {
          const hx = cx + (rnd() - 0.5) * 70, hz = cz + (rnd() - 0.5) * 70;
          if (T.distTo(hx, hz) < 60) continue;
          const hh = hAt(hx, hz);
          if (hh < waterY + 0.6 || hh > vMaxH + 4 || !free(hx, hz, 8) || !spaceFree(hx, hz, 9)) continue;
          reserve(hx, hz); occupied.push({ x: hx, z: hz, r: 6 });
          const rot = Math.floor(rnd() * 4) * Math.PI / 2 + (rnd() - 0.5) * 0.3, sc = 0.9 + rnd() * 0.5;
          const wc = wallCols[Math.floor(rnd() * wallCols.length)], rc = roofCols[Math.floor(rnd() * roofCols.length)];
          walls.add(hx, hz, compose(hx, hh - 0.2, hz, rot, sc), new THREE.Color(wc));
          roofs.add(hx, hz, compose(hx, hh - 0.2, hz, rot, sc), new THREE.Color(rc));
          cnt++;
        }
        if (cnt > 2) villages++;
      }
    }

    /* --- 风力发电机 --- */
    {
      const poleM = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.5 });
      let cnt = 0, tries = 0;
      while (cnt < D.turbines && tries++ < 600) {
        const a = rnd() * 6.28, dist = 520 + rnd() * 250;
        const x = B.cx + Math.cos(a) * dist, z = B.cz + Math.sin(a) * dist * 0.95;
        const h = hAt(x, z);
        if (h < 14) continue;
        const grp = new THREE.Group(); grp.position.set(x, h - 0.5, z);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.4, 52, 10), poleM); pole.position.y = 26; pole.castShadow = true; grp.add(pole);
        const hub = new THREE.Group(); hub.position.set(0, 52, 2.2); grp.add(hub);
        const nac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 6.5), poleM); nac.position.set(0, 52, 0); grp.add(nac);
        const bladeM = new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.4 });
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(1.1, 26, 0.35), bladeM);
          const arm = new THREE.Group(); arm.rotation.z = b * Math.PI * 2 / 3; blade.position.y = 13; arm.add(blade); hub.add(arm);
        }
        grp.rotation.y = rnd() * 6.28; scene.add(grp);
        const spd = 0.7 + rnd() * 0.5; world.updaters.push((dt) => { hub.rotation.z += dt * spd; });
        cnt++;
      }
    }

    /* --- 热气球 --- */
    {
      const [c, g] = U.canvas(256, 128);
      const cols = ['#e53935', '#ffffff', '#1e88e5', '#fdd835', '#43a047', '#ffffff'];
      for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * 256 / 12, 0, 256 / 12 + 1, 128); }
      const tex = U.texFrom(c, { wrapT: THREE.ClampToEdgeWrapping });
      for (let k = 0; k < D.balloons; k++) {
        const grp = new THREE.Group();
        const sph = new THREE.Mesh(new THREE.SphereGeometry(16, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
        sph.scale.y = 1.2; sph.position.y = 26; grp.add(sph);
        const bas = new THREE.Mesh(new THREE.BoxGeometry(5, 3.5, 5), new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 }));
        bas.position.y = 2; grp.add(bas);
        for (const [ax, az] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
          const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 14, 4), new THREE.MeshBasicMaterial({ color: 0x333333 }));
          l.position.set(ax * 1.6, 9, az * 1.6); l.rotation.z = ax * 0.1; l.rotation.x = -az * 0.1; grp.add(l);
        }
        const a = k * 2.6 + 0.8, r = 600 + k * 350;
        const bY = 110 + Math.max(0, T.maxY || 0) * 0.7 + k * 60;
        grp.position.set(B.cx + Math.cos(a) * r, bY, B.cz + Math.sin(a) * r);
        grp.scale.setScalar(1.6 + k * 0.4);
        scene.add(grp);
        world.updaters.push((dt, t) => {
          grp.position.y = bY + Math.sin(t * 0.3 + k) * 6;
          grp.rotation.y += dt * 0.03;
          grp.position.x += dt * 1.6;
          if (grp.position.x > B.cx + 1500) grp.position.x -= 3000;
        });
      }
    }

    /* --- 警示牌(弯道外侧)+ 轮胎墙 --- */
    {
      const chevL = new THREE.MeshStandardMaterial({ map: chevronTexture(-1), roughness: 0.55 });
      const chevR = new THREE.MeshStandardMaterial({ map: chevronTexture(1), roughness: 0.55 });
      const postM = new THREE.MeshStandardMaterial({ color: 0x40454d, roughness: 0.7 });
      const tyreG = new THREE.TorusGeometry(0.36, 0.17, 6, 12); tyreG.rotateX(Math.PI / 2); U.colorize(tyreG, 0xffffff, 0);
      const tyreM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      const tyres = Chunked(tyreG, tyreM, 220, { cast: false, maxDist: 520 });
      chunks.push(tyres);
      // 警示牌改为分块实例化:以前每块牌子是 1 个组 + 4 个独立网格(牌面 / 背板 / 2 根立柱),整张地图约 400 次 draw call;
      // 现在牌面按左右箭头各一套实例,背板与立柱合并成一个几何体再实例化,每个区块只需 3 次 draw call。
      const boardG = new THREE.PlaneGeometry(3.6, 1.8); boardG.translate(0, 2.5, 0.05);
      const backG = new THREE.PlaneGeometry(3.6, 1.8); backG.rotateY(Math.PI); backG.translate(0, 2.5, 0);
      const postGs = [-1.3, 1.3].map(sx => { const g = new THREE.BoxGeometry(0.12, 8.5, 0.12); g.translate(sx, -1.75, -0.02); return g; });
      const frameG = U.merge([backG, ...postGs]);
      const signL = Chunked(boardG, chevL, 220, { cast: true, maxDist: 700 });
      const signR = Chunked(boardG, chevR, 220, { cast: true, maxDist: 700 });
      const signFrame = Chunked(frameG, postM, 220, { cast: false, maxDist: 700 });
      chunks.push(signL, signR, signFrame);
      const tyreCols = [0x1d1d20, 0xd9261c, 0x1d1d20, 0xf1f1ee, 0x1d1d20, 0x1e5fbf].map(c => new THREE.Color(c));
      let tIdx = 0;
      for (const r of world.kerbRuns) {
        let kmax = 0;
        for (let i = r.a; i <= r.b; i++) kmax = Math.max(kmax, Math.abs(T.kappa[i]));
        if (kmax < 0.017 || r.b - r.a < 8) continue;
        const sign = Math.sign(T.kappa[Math.round((r.a + r.b) / 2)]);
        const outer = -sign;               // 外侧(κ>0 左转 → 外侧为右 = -1)
        // 轮胎墙(外侧护栏外面)
        for (let i = r.a; i <= r.b; i++) {
          for (let f = 0; f < 3; f++) {
            const p = T.sample(T.s[i] + f, {});
            const off = outer * (CF.WALL + 1.0);
            for (let layer = 0; layer < 2; layer++) {
              const x = p.x + p.nx * off, z = p.z + p.nz * off;
              if (!(x === x)) continue;
              const m = compose(x + p.tx * layer * 0.5, (p.y || 0) + 0.18 + layer * 0.34, z + p.tz * layer * 0.5, rnd() * 6.28, 1, 1, 1);
              tyres.add(x, z, m, tyreCols[(tIdx++) % tyreCols.length]);
            }
          }
        }
        // 警示牌:弯道段内每隔约 14m 一块
        for (let i = r.a + 3; i <= r.b - 2; i += 5) {
          const p = T.sample(T.s[i], {});
          const off = outer * (CF.WALL + 2.6);
          const x = p.x + p.nx * off, z = p.z + p.nz * off;
          const m = compose(x, p.y || 0, z, Math.atan2(-p.nx * outer, -p.nz * outer), 1, 1, 1);
          (sign > 0 ? signL : signR).add(x, z, m);
          signFrame.add(x, z, m);
          occupied.push({ x, z, r: 3 });
        }
      }
    }

    /* --- 树木 / 灌木 / 岩石 / 花丛 --- */
    const t0 = performance.now();
    placeTrees(7000, 27, 150, D.treeP, 0.38, 0.56);      // 赛道两侧林带
    placeTrees(5500, 150, 430, D.treeP * 0.23, 0.46, 0.60);     // 远处山坡森林
    placeTrees(2200, 430, 760, 0.0, 0.50, 0.62);
    // 灌木
    for (let a = 0; a < D.bushes; a++) {
      const i = Math.floor(rnd() * n), side = rnd() < 0.5 ? 1 : -1;
      const off = side * (CF.WALL + 3 + Math.pow(rnd(), 1.4) * 55);
      const x = T.px[i] + T.nx[i] * off + (rnd() - 0.5) * 6, z = T.pz[i] + T.nz[i] * off + (rnd() - 0.5) * 6;
      if (T.distTo(x, z) < CF.WALL + 2.5 || !free(x, z, 2)) continue;
      const h = hAt(x, z); if (h < waterY + 0.5) continue;
      if (D.clearOuterRim && h < (T._lastY || 0) - 1.5 && T.distTo(x, z) < 75) continue;
      const sc = 0.7 + rnd() * 1.1;
      bush.add(x, z, compose(x, h - 0.05, z, rnd() * 6.28, sc, sc * (0.8 + rnd() * 0.5), sc), colTmp.setRGB(0.85 + rnd() * 0.3, 0.9 + rnd() * 0.25, 0.85 + rnd() * 0.2).clone());
    }
    // 岩石
    for (let a = 0; a < D.rocks; a++) {
      const i = Math.floor(rnd() * n), ang = rnd() * 6.28, dist = 26 + Math.pow(rnd(), 1.4) * 220;
      const x = T.px[i] + Math.cos(ang) * dist, z = T.pz[i] + Math.sin(ang) * dist;
      if (T.distTo(x, z) < CF.WALL + 3 || !free(x, z, 3)) continue;
      const h = hAt(x, z); if (h < waterY + 0.5) continue;
      const sc = (0.5 + Math.pow(rnd(), 2.5) * 3.2) * D.rockScale;
      rocks.add(x, z, compose(x, h + sc * 0.1, z, rnd() * 6.28, sc, sc * (0.6 + rnd() * 0.5), sc * (0.8 + rnd() * 0.4)), null);
    }
    // 花丛
    const flowerCols = [0xff4d6d, 0xffd23f, 0xffffff, 0xc77dff, 0xff8fab, 0xff9f1c].map(c => new THREE.Color(c));
    for (let i = 0; i < n && D.flowers; i += 2) {
      for (const side of [1, -1]) {
        if (rnd() < 0.45) continue;
        const off = side * (CF.WALL + 2.5 + rnd() * 9);
        const cx = T.px[i] + T.nx[i] * off, cz = T.pz[i] + T.nz[i] * off;
        if (!free(cx, cz, 2)) continue;
        const col = flowerCols[Math.floor(rnd() * flowerCols.length)];
        const cnt = 5 + Math.floor(rnd() * 8);
        for (let k = 0; k < cnt; k++) {
          const x = cx + (rnd() - 0.5) * 5, z = cz + (rnd() - 0.5) * 5;
          const h = hAt(x, z);
          const sc = 0.7 + rnd() * 0.7;
          flowers.add(x, z, compose(x, h + 0.12, z, 0, sc, sc * 0.8, sc), col);
        }
      }
    }

    /* --- 红岩峡谷 / 火山:层叠岩台(远景地标) --- */
    if (D.buttes) {
      const bu = Chunked(butteGeo(rnd, D.butteColors), rockMat, 300, { cast: true, maxDist: 2200 });
      chunks.push(bu);
      let cnt = 0, tries = 0;
      while (cnt < D.buttes && tries++ < 900) {
        const i = Math.floor(rnd() * n), ang = rnd() * 6.28, dist = 90 + rnd() * 420;
        const x = T.px[i] + Math.cos(ang) * dist, z = T.pz[i] + Math.sin(ang) * dist;
        if (T.distTo(x, z) < 85 || !free(x, z, 28)) continue;
        const h = hAt(x, z), sc = 0.55 + rnd() * 0.95;
        bu.add(x, z, compose(x, h - 1, z, rnd() * 6.28, sc, sc * (0.8 + rnd() * 0.7), sc), null);
        occupied.push({ x, z, r: 15 * sc });
        cnt++;
      }
    }

    /* --- 蔚蓝海岸:沙滩遮阳伞、帆船、灯塔 --- */
    if (D.coast && world.seaZ) {
      const seaZ = world.seaZ;
      // 遮阳伞
      const poleG = U.colorize(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 5).translate(0, 1.15, 0), 0xe8e8e8, 0);
      const topG = U.colorize(new THREE.ConeGeometry(1.35, 0.7, 8).translate(0, 2.55, 0), 0xffffff, 0);
      const poles = Chunked(poleG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 200, { maxDist: 420 });
      const tops = Chunked(topG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true }), 200, { maxDist: 420 });
      chunks.push(poles, tops);
      const umbCols = [0xff4d4d, 0xffd23f, 0x2f9bff, 0xffffff, 0x43d17a, 0xff8fc0].map(c => new THREE.Color(c));
      for (let k = 0; k < 90; k++) {
        const x = B.minX + 20 + rnd() * (B.maxX - B.minX), z = seaZ(x) - (38 + rnd() * 34);
        const h = hAt(x, z);
        if (h < -0.2 || T.distTo(x, z) < 40) continue;
        const rot = rnd() * 6.28, tint = umbCols[Math.floor(rnd() * umbCols.length)];
        poles.add(x, z, compose(x, h, z, rot, 1), null);
        const mm = compose(x, h, z, rot, 1); mm.multiply(new THREE.Matrix4().makeRotationZ((rnd() - 0.5) * 0.18));
        tops.add(x, z, mm, tint);
        if (rnd() < 0.5) { const bx = x + (rnd() - 0.5) * 3, bz = z + 1.4 + rnd(); poles.add(bx, bz, compose(bx, h, bz, rot, 0.001), null); }
      }
      // 帆船
      const hullM = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 });
      const sailM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
      const boats = [];
      for (let k = 0; k < 7; k++) {
        const grp = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 7), new THREE.MeshStandardMaterial({ color: [0xffffff, 0x2a74c7, 0xe8553d][k % 3], roughness: 0.5 }));
        hull.position.y = 0.2; grp.add(hull);
        const bow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 4), hull.material); bow.rotation.x = Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, 0.2, 4.6); grp.add(bow);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 9, 5), hullM); mast.position.set(0, 5, 0.5); grp.add(mast);
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 9, 0.5, 0, 1.2, 0.5, 0, 1.2, -3.6]), 3)); sg.computeVertexNormals();
        grp.add(new THREE.Mesh(sg, sailM));
        const sg2 = new THREE.BufferGeometry();
        sg2.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 8.2, 0.9, 0, 1.4, 0.9, 0, 1.4, 4.6]), 3)); sg2.computeVertexNormals();
        grp.add(new THREE.Mesh(sg2, sailM));
        const x = B.minX - 200 + rnd() * (B.maxX - B.minX + 400);
        grp.position.set(x, -0.7, seaZ(x) + 110 + rnd() * 320);
        grp.rotation.y = Math.PI / 2 + (rnd() - 0.5) * 0.5;
        grp.userData = { spd: 0.9 + rnd() * 1.4, ph: rnd() * 6, x0: B.minX - 400, x1: B.maxX + 400 };
        scene.add(grp); boats.push(grp);
      }
      world.updaters.push((dt, t) => {
        for (const b of boats) {
          const u = b.userData;
          b.position.x += u.spd * dt; if (b.position.x > u.x1) b.position.x = u.x0;
          b.position.y = -0.7 + Math.sin(t * 0.9 + u.ph) * 0.12; b.rotation.z = Math.sin(t * 0.7 + u.ph) * 0.04;
        }
      });
      // 灯塔
      {
        const lx = B.minX + 150, lz = seaZ(lx) - 22, lh = hAt(lx, lz);
        const [c, g] = U.canvas(64, 256);
        for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d9302a' : '#f6f6f2'; g.fillRect(0, i * 32, 64, 32); }
        const lt = U.texFrom(c, { wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
        const grp = new THREE.Group(); grp.position.set(lx, lh, lz);
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.2, 38, 14), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 })); tower.position.y = 19; tower.castShadow = true; grp.add(tower);
        const gal = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.6, 14), new THREE.MeshStandardMaterial({ color: 0x333a44 })); gal.position.y = 38.3; grp.add(gal);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 3, 12), new THREE.MeshBasicMaterial({ color: 0xfff1a8 })); lamp.position.y = 40; grp.add(lamp);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.8, 12), new THREE.MeshStandardMaterial({ color: 0xd9302a })); roof.position.y = 42.9; grp.add(roof);
        scene.add(grp);
        occupied.push({ x: lx, z: lz, r: 10 });
      }
    }

    /* --- 雪岭盘山:飘雪(跟随相机的粒子盒) --- */
    if (D.snowfall) {
      const N = 900, pos = new Float32Array(N * 3), vel = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 140; pos[i * 3 + 1] = rnd() * 60; pos[i * 3 + 2] = (rnd() - 0.5) * 140; vel[i * 2] = 2.2 + rnd() * 2.6; vel[i * 2 + 1] = rnd() * 6.28; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true, fog: false }));
      snow.frustumCulled = false; snow.renderOrder = 12; scene.add(snow);
      world.updaters.push((dt, t) => {
        const cam = world.camera; if (!cam) return;
        const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
        for (let i = 0; i < N; i++) {
          const k = i * 3;
          pos[k + 1] -= vel[i * 2] * dt;
          pos[k] += (Math.sin(t * 0.7 + vel[i * 2 + 1]) * 0.9 + 1.2) * dt;
          pos[k + 2] += Math.cos(t * 0.5 + vel[i * 2 + 1]) * 0.5 * dt;
          if (pos[k + 1] < cy - 14) pos[k + 1] += 62;
          if (pos[k + 1] > cy + 48) pos[k + 1] -= 62;
          if (pos[k] - cx > 70) pos[k] -= 140; else if (pos[k] - cx < -70) pos[k] += 140;
          if (pos[k + 2] - cz > 70) pos[k + 2] -= 140; else if (pos[k + 2] - cz < -70) pos[k + 2] += 140;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }

    /* --- 热带雨林:细雨斜线 --- */
    if (D.rainfall) {
      const N = 650, pos = new Float32Array(N * 6), spd = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const x = (rnd() - 0.5) * 110, y = rnd() * 55, z = (rnd() - 0.5) * 110;
        pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x + 0.16; pos[i * 6 + 4] = y + 1.35; pos[i * 6 + 5] = z + 0.08;
        spd[i] = 36 + rnd() * 16;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xd0ecff, transparent: true, opacity: 0.42, depthWrite: false, fog: false }));
      rain.frustumCulled = false; rain.renderOrder = 12; scene.add(rain);
      world.updaters.push((dt) => {
        const cam = world.camera; if (!cam) return;
        const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
        for (let i = 0; i < N; i++) {
          const k = i * 6, vy = spd[i] * dt, vx = vy * 0.11, vz = vy * 0.05;
          pos[k] -= vx; pos[k + 1] -= vy; pos[k + 2] -= vz;
          if (pos[k + 1] < cy - 10) pos[k + 1] += 55;
          if (pos[k + 1] > cy + 45) pos[k + 1] -= 55;
          if (pos[k] - cx > 55) pos[k] -= 110; else if (pos[k] - cx < -55) pos[k] += 110;
          if (pos[k + 2] - cz > 55) pos[k + 2] -= 110; else if (pos[k + 2] - cz < -55) pos[k + 2] += 110;
          pos[k + 3] = pos[k] + 0.16; pos[k + 4] = pos[k + 1] + 1.35; pos[k + 5] = pos[k + 2] + 0.08;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }

    /* --- 枫叶山谷:飘落红叶 --- */
    if (D.leafFall) {
      const N = 420, pos = new Float32Array(N * 3), vel = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 140; pos[i * 3 + 1] = rnd() * 54; pos[i * 3 + 2] = (rnd() - 0.5) * 140; vel[i * 2] = 1.6 + rnd() * 1.8; vel[i * 2 + 1] = rnd() * 6.28; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const leaves = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff8a2b, size: 0.65, transparent: true, opacity: 0.92, depthWrite: false, sizeAttenuation: true, fog: false }));
      leaves.frustumCulled = false; leaves.renderOrder = 12; scene.add(leaves);
      world.updaters.push((dt, t) => {
        const cam = world.camera; if (!cam) return;
        const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
        for (let i = 0; i < N; i++) {
          const k = i * 3, ph = vel[i * 2 + 1];
          pos[k + 1] -= vel[i * 2] * dt;
          pos[k] += (Math.sin(t * 1.1 + ph) * 1.8 + 0.7) * dt;
          pos[k + 2] += Math.cos(t * 0.8 + ph) * 1.3 * dt;
          if (pos[k + 1] < cy - 12) pos[k + 1] += 56;
          if (pos[k + 1] > cy + 44) pos[k + 1] -= 56;
          if (pos[k] - cx > 70) pos[k] -= 140; else if (pos[k] - cx < -70) pos[k] += 140;
          if (pos[k + 2] - cz > 70) pos[k + 2] -= 140; else if (pos[k + 2] - cz < -70) pos[k + 2] += 140;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }

    /* --- 熔岩火山:上升火星余烬 --- */
    if (D.embers) {
      const N = 380, pos = new Float32Array(N * 3), vel = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { pos[i * 3] = (rnd() - 0.5) * 130; pos[i * 3 + 1] = rnd() * 52; pos[i * 3 + 2] = (rnd() - 0.5) * 130; vel[i * 2] = 2.4 + rnd() * 3.0; vel[i * 2 + 1] = rnd() * 6.28; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const embers = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff6a1a, size: 0.52, transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true, fog: false }));
      embers.frustumCulled = false; embers.renderOrder = 12; scene.add(embers);
      world.updaters.push((dt, t) => {
        const cam = world.camera; if (!cam) return;
        const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
        for (let i = 0; i < N; i++) {
          const k = i * 3, ph = vel[i * 2 + 1];
          pos[k + 1] += vel[i * 2] * dt;
          pos[k] += Math.sin(t * 1.7 + ph) * 1.5 * dt;
          pos[k + 2] += Math.cos(t * 1.4 + ph) * 1.4 * dt;
          if (pos[k + 1] > cy + 44) pos[k + 1] -= 56;
          if (pos[k + 1] < cy - 12) pos[k + 1] += 56;
          if (pos[k] - cx > 65) pos[k] -= 130; else if (pos[k] - cx < -65) pos[k] += 130;
          if (pos[k + 2] - cz > 65) pos[k + 2] -= 130; else if (pos[k + 2] - cz < -65) pos[k + 2] += 130;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }

    for (const c of chunks) c.finish(scene);
    world.decorTime = performance.now() - t0;

    // 距离裁剪(每 0.3s)
    let acc = 0;
    const meshesAll = [];
    for (const c of chunks) for (const m of c.meshes) meshesAll.push([m, c.maxDist]);
    world.decorMeshes = meshesAll.length;
    /** 后视镜等小画面:临时隐藏离 pos 超过 range 的装饰区块,fn() 渲染完再恢复(镜子里远处的树木细节看不清,却占大量 draw call) */
    world.withDecorRange = function (pos, range, fn) {
      const hidden = [];
      for (const [m] of meshesAll) {
        if (!m.visible) continue;
        const bs = m.boundingSphere; if (!bs) continue;
        const dx = bs.center.x - pos.x, dz = bs.center.z - pos.z;
        if (Math.sqrt(dx * dx + dz * dz) - bs.radius > range) { m.visible = false; hidden.push(m); }
      }
      try { fn(); } finally { for (const m of hidden) m.visible = true; }
    };
    world.updaters.push((dt, t) => {
      acc += dt; if (acc < 0.3 && !world._forceCull) return; acc = 0; world._forceCull = false;
      const cam = world.camera; if (!cam) return;
      const cp = cam.position;
      for (const [m, md] of meshesAll) {
        const bs = m.boundingSphere; if (!bs) continue;
        const dx = bs.center.x - cp.x, dz = bs.center.z - cp.z;
        const dd = Math.sqrt(dx * dx + dz * dz) - bs.radius;
        m.visible = dd < md * (world.decorScale || 1);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
