/* ============================================================
 *  道具系统(逻辑层,不依赖 DOM / WebGL):道具箱、加速带、油渍、追踪导弹、闪电、护盾
 *  可视化见 itemvis.js;事件(拾取/使用/命中)写入 Items.events,由 main.js 取走播放音效与特效
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  const INFO = {
    nitro: { name: '氮气瓶', icon: '🧪', desc: '补充 60% 氮气' },
    turbo: { name: '涡轮冲刺', icon: '⚡', desc: '2.4 秒强力加速' },
    shield: { name: '护盾', icon: '🛡️', desc: '8 秒内抵挡一次攻击' },
    oil: { name: '油渍', icon: '🛢️', desc: '丢在身后,碾上去的人会打滑' },
    missile: { name: '追踪导弹', icon: '🚀', desc: '自动锁定前方车辆' },
    lightning: { name: '闪电', icon: '🌩️', desc: '让前面所有人减速 3 秒' }
  };
  const TYPES = Object.keys(INFO);

  const Items = {
    INFO, TYPES, enabled: true, time: 0,
    boxes: [], pads: [], oils: [], missiles: [], events: []
  };

  /* ---------------- 摆放:道具箱 / 加速带 ---------------- */
  Items.build = function (rnd) {
    rnd = rnd || Math.random;
    const T = G.Track, L = T.L, n = T.n;
    Items.boxes.length = 0; Items.pads.length = 0; Items.oils.length = 0; Items.missiles.length = 0; Items.events.length = 0;
    const kAt = (s) => {
      const i = Math.round(T.wrapS(s) / T.ds) % n; let k = 0;
      for (let j = -14; j <= 14; j += 4) k = Math.max(k, Math.abs(T.kappa[(i + j + n) % n]));
      return k;
    };
    const straightNear = (s0, range) => {
      let best = s0, bk = 1e9;
      for (let ds = -range; ds <= range; ds += 6) { const k = kAt(s0 + ds) + Math.abs(ds) * 1e-5; if (k < bk) { bk = k; best = T.wrapS(s0 + ds); } }
      return best;
    };
    const farFromStart = (s) => Math.min(s, L - s) > 80;
    const sepFrom = (list, s, min) => list.every(o => { let d = Math.abs(o.s - s); d = Math.min(d, L - d); return d > min; });

    const clusters = Math.max(4, Math.round(L / 460));
    const cl = [];
    for (let k = 0; k < clusters; k++) {
      const s0 = (k + 0.5) * L / clusters + (rnd() - 0.5) * 30;
      let s = straightNear(s0, 90);
      if (!farFromStart(s)) s = T.wrapS(s + 110);
      cl.push({ s });
      const q = T.sample(s, {});
      [-7.5, 0, 7.5].forEach((d, j) => {
        Items.boxes.push({ id: Items.boxes.length, cluster: k, s, d, x: q.x + q.nx * d, y: q.y || 0, z: q.z + q.nz * d, active: true, respT: 0, spin: rnd() * 6 });
      });
    }
    const nPad = Math.max(3, Math.round(L / 640));
    for (let k = 0; k < nPad; k++) {
      let s = straightNear((k + 0.25 + rnd() * 0.3) * L / nPad, 90);
      for (let tries = 0; tries < 12 && (!farFromStart(s) || !sepFrom(cl, s, 60) || !sepFrom(Items.pads, s, 150)); tries++) s = straightNear(T.wrapS(s + 40), 70);
      const q = T.sample(s, {});
      const y0 = T.sample(s - 5.5, {}).y || 0, y1 = T.sample(s + 5.5, {}).y || 0;
      const d = [-5.5, 5.5, 0][k % 3];
      Items.pads.push({ id: k, s, d, len: 11, halfW: 4.0, x: q.x + q.nx * d, y: q.y || 0, y0, y1, z: q.z + q.nz * d, tx: q.tx, tz: q.tz, nx: q.nx, nz: q.nz, th: q.th });
    }
  };

  Items.reset = function () {
    Items.oils.length = 0; Items.missiles.length = 0; Items.events.length = 0; Items.time = 0;
    for (const b of Items.boxes) { b.active = true; b.respT = 0; }
  };

  /* ---------------- 工具 ---------------- */
  function alive(cars) { return cars.filter(c => !c.out); }
  function pickType(c, list) {
    const sorted = list.slice().sort((a, b) => b.total - a.total);
    const r = Math.max(0, sorted.indexOf(c)), f = list.length > 1 ? r / (list.length - 1) : 0;   // 0 = 领先 … 1 = 垫底
    const w = {
      nitro: lerp(3, 2, f), turbo: lerp(2, 3, f), shield: lerp(3, 1, f), oil: lerp(3, 1, f),
      missile: lerp(1, 3.2, f), lightning: f < 0.34 ? 0 : lerp(0, 3, (f - 0.34) / 0.66)
    };
    let sum = 0; for (const t of TYPES) sum += w[t];
    let a = Math.random() * sum;
    for (const t of TYPES) { if (a < w[t]) return t; a -= w[t]; }
    return 'nitro';
  }
  Items.give = function (c, type, list) {
    c.item = type || pickType(c, list || [c]);
    c.itemReady = Items.time + 0.85;                     // 抽奖动画时间
    c.itemDelay = 0.4 + Math.random() * 2.2;
    c.itemWait = 0;
    return c.item;
  };

  function nearestAhead(c, list, maxGap) {
    let best = null, bg = maxGap || 400;
    for (const o of list) { if (o === c) continue; const g = o.total - c.total; if (g > 1 && g < bg) { bg = g; best = o; } }
    return best;
  }

  /* ---------------- 命中判定 ---------------- */
  function hit(c, kind, src) {
    if (c.shieldT > 0) { c.shieldT = 0; Items.events.push({ type: 'blocked', car: c }); return false; }
    const missile = kind === 'missile';
    c.stunT = c.stunDur = missile ? 1.5 : 1.05;
    c.spinMag = missile ? 8.5 : 6; c.spinDir = Math.random() < 0.5 ? -1 : 1;
    c.nitroOn = false; c.drift = false; c.boostT = 0; c.turboT = 0;
    if (missile) { c.vx *= 0.6; c.vz *= 0.6; }
    c.hitBy = src || null;
    Items.events.push({ type: 'hit', car: c, kind, src });
    return true;
  }

  /* ---------------- 使用道具 ---------------- */
  Items.use = function (c, cars) {
    if (!c.item || Items.time < c.itemReady) return false;
    const t = c.item; c.item = null;
    const list = alive(cars);
    const T = G.Track;
    switch (t) {
      case 'nitro': c.nitro = Math.min(1, c.nitro + 0.6); c.nitroLock = false; break;
      case 'turbo': c.turboT = 2.4; break;
      case 'shield': c.shieldT = 8; break;
      case 'oil': {
        const sH = Math.sin(c.heading), cH = Math.cos(c.heading);
        Items.oils.push({ x: c.x - sH * 3.6, y: c.y || 0, z: c.z - cH * 3.6, pitch: Math.atan(c.slope || 0), r: 2.9, t: 24, arm: 0.9, owner: c, rot: Math.random() * 6.28 });
        break;
      }
      case 'missile': {
        const tgt = nearestAhead(c, list, 420);
        Items.missiles.push({ s: c.trk.s + 3.5, d: clamp(c.d, -15, 15), spd: Math.max(c.speed + 42, 104), owner: c, target: tgt, t: 0, x: c.x, y: c.y || 0, z: c.z, pitch: Math.atan(c.slope || 0), dirx: Math.sin(c.heading), dirz: Math.cos(c.heading) });
        break;
      }
      case 'lightning': {
        const victims = [];
        for (const o of list) if (o !== c && o.total > c.total + 0.5) {
          if (o.shieldT > 0) { o.shieldT = 0; Items.events.push({ type: 'blocked', car: o }); }
          else { o.slowT = 3.2; victims.push(o); }
        }
        Items.events.push({ type: 'zap', car: c, victims });
        break;
      }
    }
    Items.events.push({ type: 'use', car: c, item: t });
    return true;
  };

  /* ---------------- AI 使用道具 ---------------- */
  function aiUse(c, dt, cars, list) {
    if (!c.item || Items.time < c.itemReady) return;
    c.itemWait += dt;
    if (c.itemWait < c.itemDelay) return;
    const T = G.Track, n = T.n;
    const sk = (c.ai && c.ai.itemSkill) || 0.7;
    let want = false;
    switch (c.item) {
      case 'nitro': want = !c.nitroOn && c.nitro < 0.75; break;
      case 'turbo': want = Math.abs(T.kappa[(Math.max(0, c.idx) + 22) % n]) < 0.0055; break;
      case 'shield': {
        for (const o of list) { if (o === c) continue; const g = o.total - c.total; if (g < 0 && g > -55) { want = true; break; } }
        if (c.itemWait > 7) want = true; break;
      }
      case 'oil': {
        for (const o of list) { if (o === c) continue; const g = c.total - o.total; if (g > 7 && g < 36 && Math.abs(o.d - c.d) < 8) { want = true; break; } }
        break;
      }
      case 'missile': {
        const o = nearestAhead(c, list, 170); want = !!o && (o.total - c.total) > 10; break;
      }
      case 'lightning': {
        let ahead = 0; for (const o of list) if (o !== c && o.total > c.total + 0.5) ahead++;
        want = ahead >= 1 && (c.itemWait > 1.2 || ahead >= 3); break;
      }
    }
    if (want && Math.random() < Math.min(1, dt * 3.5 * sk)) Items.use(c, cars);
  }

  /** AI 走位提示:前方 8~75m 内有未被拾取的道具箱 → 返回想去的横向偏移 */
  Items.laneHint = function (c) {
    if (!Items.enabled || c.item) return null;
    const L = G.Track.L; let best = null, bd = 1e9;
    for (const b of Items.boxes) {
      if (!b.active) continue;
      let ds = b.s - c.trk.s; if (ds < -L / 2) ds += L; else if (ds > L / 2) ds -= L;
      if (ds < 8 || ds > 75) continue;
      const dd = Math.abs(b.d - c.d);
      if (dd < bd) { bd = dd; best = b; }
    }
    return best && bd < 12 ? best.d : null;
  };

  /* ---------------- 每帧更新 ---------------- */
  const _q = {};
  Items.update = function (dt, cars) {
    Items.time += dt;
    if (!Items.enabled) return;
    const T = G.Track, L = T.L, n = T.n;
    const list = alive(cars);

    for (const b of Items.boxes) if (!b.active) { b.respT -= dt; if (b.respT <= 0) b.active = true; }

    for (const c of list) {
      if (c.padCd > 0) c.padCd -= dt;
      // 加速带
      if (!(c.padCd > 0) && c.speed > 3) {
        for (const p of Items.pads) {
          let ds = c.trk.s - p.s; if (ds < -L / 2) ds += L; else if (ds > L / 2) ds -= L;
          if (Math.abs(ds) < p.len / 2 + 1.2 && Math.abs(c.d - p.d) < p.halfW + 0.9) {
            c.turboT = Math.max(c.turboT, 1.35); c.padCd = 1.0;
            Items.events.push({ type: 'pad', car: c, pad: p });
            break;
          }
        }
      }
      // 拾取道具箱
      if (!c.item) {
        for (const b of Items.boxes) {
          if (!b.active) continue;
          const dx = c.x - b.x, dz = c.z - b.z;
          if (dx * dx + dz * dz < 2.9 * 2.9) {
            b.active = false; b.respT = 6.5;
            Items.give(c, null, list);
            Items.events.push({ type: 'pickup', car: c, item: c.item, box: b });
            break;
          }
        }
      }
      // AI 用道具
      if (!c.isPlayer || c.autoItem) aiUse(c, dt, cars, list);
    }

    // 油渍
    for (let i = Items.oils.length - 1; i >= 0; i--) {
      const o = Items.oils[i];
      o.t -= dt; o.arm -= dt;
      if (o.t <= 0) { Items.oils.splice(i, 1); continue; }
      for (const c of list) {
        if (o.arm > 0 && c === o.owner) continue;
        if (c.stunT > 0) continue;
        const dx = c.x - o.x, dz = c.z - o.z;
        if (dx * dx + dz * dz < (o.r + 0.6) * (o.r + 0.6)) {
          const hitOk = hit(c, 'oil', o.owner);
          Items.oils.splice(i, 1);
          if (!hitOk) { /* 被护盾挡下,油渍消失 */ }
          break;
        }
      }
    }

    // 导弹(分两步积分,避免高速穿透)
    for (let i = Items.missiles.length - 1; i >= 0; i--) {
      const m = Items.missiles[i];
      let done = false;
      for (let sub = 0; sub < 2 && !done; sub++) {
        const h = dt / 2;
        m.t += h; m.s += m.spd * h;
        if (m.target && !m.target.out) m.d += clamp(m.target.d - m.d, -16 * h, 16 * h);
        m.d = clamp(m.d, -16.5, 16.5);
        const q = T.sample(m.s, _q);
        const nx = q.x + q.nx * m.d, nz = q.z + q.nz * m.d;
        m.dirx = nx - m.x; m.dirz = nz - m.z; m.x = nx; m.y = q.y || 0; m.z = nz; m.pitch = Math.atan(q.slope || 0);
        for (const c of list) {
          if (c === m.owner) continue;
          const dx = c.x - m.x, dz = c.z - m.z;
          if (dx * dx + dz * dz < 2.7 * 2.7) {
            hit(c, 'missile', m.owner);
            Items.events.push({ type: 'explode', x: m.x, y: m.y, z: m.z });
            done = true; break;
          }
        }
        if (m.t > 5.5) { done = true; Items.events.push({ type: 'fizzle', x: m.x, y: m.y, z: m.z }); }
      }
      if (done) Items.missiles.splice(i, 1);
    }
  };

  G.Items = Items;
})(typeof window !== 'undefined' ? window : globalThis);
