/* ============================================================
 *  赛道:控制点 -> 闭合样条(支持3D海拔py与坡度slope) -> 等距采样 + 曲率 + 最近点查询
 *  坐标系:x 向东,z 向南,y 向上;车头朝向 θ 时前进方向 = (sinθ, cosθ),
 *  θ 增大 = 向左转。左法线 = (tz, -tx)。
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};

  const CFG = {
    HALF_W: 13,    // 路面半宽(整条路 26m)
    KERB_W: 1.7,   // 路缘石宽度
    WALL: 21,      // 护栏距中心线
    SPACING: 3     // 采样间距(m)
  };

  // 圆弧辅助:角度单位为度,x = cx + r*cos a, z = cz + r*sin a, 可选起止海拔 y0..y1
  function arc(cx, cz, r, a0, a1, step, y0, y1) {
    const n = Math.max(2, Math.round(Math.abs(a1 - a0) / step)), out = [];
    const hasY = y0 != null;
    const yy1 = y1 != null ? y1 : (y0 || 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = (a0 + (a1 - a0) * t) * Math.PI / 180;
      if (hasY) out.push([cx + r * Math.cos(a), cz + r * Math.sin(a), y0 + (yy1 - y0) * t]);
      else out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
    }
    return out;
  }

  function wrapAngle(a) {
    const TP = Math.PI * 2;
    while (a > Math.PI) a -= TP;
    while (a < -Math.PI) a += TP;
    return a;
  }

  function smoothLoop(src, radius, passes) {
    const n = src.length;
    let a = Float64Array.from(src), b = new Float64Array(n);
    for (let p = 0; p < passes; p++) {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += a[(i + k + n * 4) % n];
        b[i] = sum / (2 * radius + 1);
      }
      const t = a; a = b; b = t;
    }
    return a;
  }

  const Track = { CFG, ready: false, arc };

  Track.build = function (ctrlRaw, startHint) {
    const START_HINT = startHint || ctrlRaw[0];
    // 去掉平面距离过近的重复控制点
    const ctrl = ctrlRaw.filter((p, i, arr) => i === 0 || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 1);
    const pts = ctrl.map(p => new THREE.Vector3(p[0], p[2] || 0, p[1]));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    curve.arcLengthDivisions = 8000;
    const len0 = curve.getLength();
    const n = Math.round(len0 / CFG.SPACING);

    let px = new Float64Array(n), pz = new Float64Array(n), py = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = curve.getPointAt(i / n);
      px[i] = p.x; py[i] = p.y; pz[i] = p.z;
    }
    // 旋转使索引 0 靠近起跑线
    let k0 = 0, bd = 1e18;
    for (let i = 0; i < n; i++) {
      const d = (px[i] - START_HINT[0]) ** 2 + (pz[i] - START_HINT[1]) ** 2;
      if (d < bd) { bd = d; k0 = i; }
    }
    const rx = new Float64Array(n), rz = new Float64Array(n), ry = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const idx = (i + k0) % n;
      rx[i] = px[idx]; rz[i] = pz[idx]; ry[i] = py[idx];
    }
    px = rx; pz = rz; py = ry;

    let minY = 1e9, maxY = -1e9;
    for (let i = 0; i < n; i++) {
      if (py[i] < minY) minY = py[i];
      if (py[i] > maxY) maxY = py[i];
    }
    const hasElevation = (maxY - minY) > 0.5;
    if (hasElevation) {
      py = smoothLoop(py, 3, 2);
      minY = 1e9; maxY = -1e9;
      for (let i = 0; i < n; i++) {
        if (py[i] < minY) minY = py[i];
        if (py[i] > maxY) maxY = py[i];
      }
    }

    const tx = new Float64Array(n), tz = new Float64Array(n), th = new Float64Array(n);
    const nx = new Float64Array(n), nz = new Float64Array(n);
    const slopeRaw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, h = (i - 1 + n) % n;
      const dx = px[j] - px[h], dz = pz[j] - pz[h];
      const l = Math.hypot(dx, dz) || 1;
      tx[i] = dx / l; tz[i] = dz / l;
      th[i] = Math.atan2(tx[i], tz[i]);
      nx[i] = tz[i]; nz[i] = -tx[i];
      slopeRaw[i] = (py[j] - py[h]) / l;
    }
    const slope = hasElevation ? smoothLoop(slopeRaw, 2, 2) : slopeRaw;

    const s = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) {
      const a = i - 1, b = i % n;
      s[i] = s[i - 1] + Math.hypot(px[b] - px[a], pz[b] - pz[a]);
    }
    const L = s[n];
    const ds = L / n;

    // 曲率 κ = dθ/ds,正 = 左转
    const kraw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, h = (i - 1 + n) % n;
      const d = Math.hypot(px[j] - px[h], pz[j] - pz[h]) || 1;
      kraw[i] = wrapAngle(th[j] - th[h]) / d;
    }
    const kappa = smoothLoop(kraw, 1, 2);
    const kSmooth = smoothLoop(kappa, 10, 2);   // 更平滑的曲率,用于赛车线
    const lineOff = new Float64Array(n);
    for (let i = 0; i < n; i++) lineOff[i] = Math.max(-6.5, Math.min(6.5, kSmooth[i] * 190));

    Object.assign(Track, {
      n, L, ds, px, pz, py, tx, tz, th, nx, nz, s, slope, kappa, kSmooth, lineOff,
      minY, maxY, hasElevation, _lastY: py[0], _lastSide: 0, ready: true
    });
    // 供最近距离(地形/装饰布置)使用的抽样点
    const step = hasElevation ? 1 : 2, m = Math.ceil(n / step);
    const qx = new Float32Array(m), qz = new Float32Array(m), qy = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const idx = i * step;
      qx[i] = px[idx]; qz[i] = pz[idx]; qy[i] = py[idx];
    }
    Track._qx = qx; Track._qz = qz; Track._qy = qy; Track._qm = m; Track._qstep = step;
    // 包围盒
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, px[i]); maxX = Math.max(maxX, px[i]);
      minZ = Math.min(minZ, pz[i]); maxZ = Math.max(maxZ, pz[i]);
    }
    Track.bounds = { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
    return Track;
  };

  Track.wrapIndex = function (i) { const n = Track.n; return ((i % n) + n) % n; };
  Track.wrapS = function (v) { const L = Track.L; return ((v % L) + L) % L; };

  /** 在弧长 sv 处取样(线性插值),返回 out={x,y,z,tx,tz,nx,nz,th,k,slope,i} */
  Track.sample = function (sv, out) {
    out = out || {};
    const L = Track.L, n = Track.n, s = Track.s;
    sv = ((sv % L) + L) % L;
    let i = Math.floor(sv / Track.ds);
    if (i >= n) i = n - 1;
    while (i < n - 1 && s[i + 1] <= sv) i++;
    while (i > 0 && s[i] > sv) i--;
    const j = (i + 1) % n;
    const seg = (i === n - 1 ? L : s[i + 1]) - s[i] || 1;
    const t = (sv - s[i]) / seg;
    out.x = Track.px[i] + (Track.px[j] - Track.px[i]) * t;
    out.y = Track.py[i] + (Track.py[j] - Track.py[i]) * t;
    out.z = Track.pz[i] + (Track.pz[j] - Track.pz[i]) * t;
    let tx = Track.tx[i] + (Track.tx[j] - Track.tx[i]) * t;
    let tz = Track.tz[i] + (Track.tz[j] - Track.tz[i]) * t;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    out.tx = tx; out.tz = tz; out.nx = tz; out.nz = -tx;
    out.th = Math.atan2(tx, tz);
    out.k = Track.kappa[i] + (Track.kappa[j] - Track.kappa[i]) * t;
    out.slope = Track.slope[i] + (Track.slope[j] - Track.slope[i]) * t;
    out.i = i;
    return out;
  };

  /**
   * 投影:返回 (x,z) 在赛道中心线上的位置。
   * out: { i, t, s, d(左正), y, slope, qx, qz, tx, tz, nx, nz }
   * hint = 上次的索引(窗口搜索),<0 则全局搜索
   */
  Track.project = function (x, z, hint, out) {
    const n = Track.n, px = Track.px, pz = Track.pz;
    let best = -1, bd = 1e18;
    if (hint >= 0) {
      for (let k = -8; k <= 14; k++) {
        const i = (hint + k + n) % n;
        const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      if (bd > 55 * 55) best = -1;
    }
    if (best < 0) {
      bd = 1e18;
      for (let i = 0; i < n; i++) {
        const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    // 在 (best-1,best) 与 (best,best+1) 两段上精确投影
    let bestSeg = best, bestT = 0, bestD2 = 1e18;
    for (let q = 0; q < 2; q++) {
      const a = q === 0 ? (best - 1 + n) % n : best;
      const b = (a + 1) % n;
      const ex = px[b] - px[a], ez = pz[b] - pz[a];
      const el = ex * ex + ez * ez || 1;
      let t = ((x - px[a]) * ex + (z - pz[a]) * ez) / el;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px[a] + ex * t, qz = pz[a] + ez * t;
      const d2 = (qx - x) ** 2 + (qz - z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestSeg = a; bestT = t; }
    }
    const a = bestSeg, b = (a + 1) % n, t = bestT;
    const qx = px[a] + (px[b] - px[a]) * t, qz = pz[a] + (pz[b] - pz[a]) * t;
    let tx = Track.tx[a] + (Track.tx[b] - Track.tx[a]) * t;
    let tz = Track.tz[a] + (Track.tz[b] - Track.tz[a]) * t;
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = tz, nz = -tx;
    out.i = a; out.t = t;
    const segLen = (a === n - 1 ? Track.L : Track.s[a + 1]) - Track.s[a];
    out.s = Track.s[a] + segLen * t;
    out.d = (x - qx) * nx + (z - qz) * nz;
    out.y = Track.py[a] + (Track.py[b] - Track.py[a]) * t;
    out.slope = Track.slope[a] + (Track.slope[b] - Track.slope[a]) * t;
    out.qx = qx; out.qz = qz; out.tx = tx; out.tz = tz; out.nx = nx; out.nz = nz;
    return out;
  };

  /** 到中心线的最近距离(用于地形与装饰布置)。同时记录最近点索引、海拔 Track._lastY 与侧向偏移 Track._lastSide */
  Track.distTo = function (x, z) {
    const qx = Track._qx, qz = Track._qz, m = Track._qm;
    let bd = 1e18, bi = 0;
    for (let i = 0; i < m; i++) {
      const dx = qx[i] - x, dz = qz[i] - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; bi = i; }
    }
    const idx = bi * Track._qstep;
    Track._lastI = idx;
    if (Track.hasElevation && bd < 80 * 80) {
      const n = Track.n, px = Track.px, pz = Track.pz, py = Track.py;
      let bestD2 = bd, bestY = py[idx], bestSide = 0;
      for (let q = 0; q < 2; q++) {
        const a = q === 0 ? (idx - 1 + n) % n : idx;
        const b = (a + 1) % n;
        const ex = px[b] - px[a], ez = pz[b] - pz[a];
        const el = ex * ex + ez * ez || 1;
        let t = ((x - px[a]) * ex + (z - pz[a]) * ez) / el;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = px[a] + ex * t, cz = pz[a] + ez * t;
        const d2 = (cx - x) ** 2 + (cz - z) ** 2;
        if (d2 <= bestD2) {
          bestD2 = d2;
          bestY = py[a] + (py[b] - py[a]) * t;
          bestSide = (x - cx) * Track.nx[a] + (z - cz) * Track.nz[a];
        }
      }
      Track._lastY = bestY;
      Track._lastSide = bestSide;
      return Math.sqrt(bestD2);
    }
    Track._lastY = Track.py ? Track.py[idx] : 0;
    Track._lastSide = (x - qx[bi]) * Track.nx[idx] + (z - qz[bi]) * Track.nz[idx];
    return Math.sqrt(bd);
  };

  G.Track = Track;
  G.wrapAngle = wrapAngle;
})(typeof window !== 'undefined' ? window : globalThis);
