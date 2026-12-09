/* ============================================================
 *  赛车物理 + 电脑对手 AI(不依赖 DOM / WebGL,可在 node 中做无头测试)
 *  车体坐标:前向 = (sinθ, cosθ),左向 = (cosθ, -sinθ);steer>0 = 右转 = θ 减小
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const Track = () => G.Track;

  const P = {
    MAX_SPEED: 68.9,      // m/s  (≈ 248 km/h)
    ACCEL: 23,            // m/s²  低速加速度
    BRAKE: 46,
    REVERSE_MAX: 13,
    REVERSE_ACC: 14,
    COAST: 3.2,
    NITRO_VMAX: 1.30,     // 氮气:最高速倍率
    NITRO_ACC: 1.9,       // 氮气:加速度倍率
    NITRO_USE: 0.30,      // 每秒消耗
    NITRO_DRIFT: 0.15,    // 漂移每秒充能
    TURBO_VMAX: 1.20,     // 涡轮(道具/加速带)最高速倍率
    TURBO_ACC: 2.3,       // 涡轮加速度倍率
    SLOW_MUL: 0.60,       // 被闪电击中:最高速倍率
    GRIP: 9.5,            // 正常横向抓地(1/s)
    GRIP_DRIFT: 2.3,      // 漂移横向抓地
    YAW_MAX: 2.35,        // 低速最大偏航率(rad/s)
    YAW_SPEED_K: 32,      // 偏航率随速度衰减
    YAW_DRIFT: 1.55,      // 漂移时最大偏航率
    SCRUB: 0.07,          // 抓地转向的速度损失
    SCRUB_DRIFT: 0.22,    // 漂移的速度损失
    CAR_R: 1.05,
    CAR_HALF_LEN: 1.4,
    GEAR_TOP: [16, 27, 38, 48, 57, 73] // 1..6 档在红线 7000RPM 对应的车速 (m/s)
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------------- 创建赛车 ---------------- */
  function createCar(opts) {
    return Object.assign({
      id: 0, name: 'CAR', color: 0xff3333, isPlayer: false,
      x: 0, y: 0, z: 0, heading: 0, slope: 0, vx: 0, vz: 0, yawRate: 0, steer: 0,
      vf: 0, vl: 0, speed: 0, slip: 0,
      grip: P.GRIP, drift: false, driftTime: 0, driftPrev: false, boostT: 0,
      nitro: 0.35, nitroOn: false, nitroLock: false, infiniteNitro: false,
      topFactor: 1, accFactor: 1, yawFactor: 1, speedCapMs: 0,
      manual: false, gear: 1, shiftCutT: 0, shiftDir: 0, shiftSeq: 0, rpm: 1000,
      // 道具状态:打滑(stunT)、减速(slowT)、涡轮(turboT)、护盾(shieldT)、回正(recoverT)
      stunT: 0, stunDur: 1, spinDir: 1, spinMag: 7, slowT: 0, turboT: 0, shieldT: 0, recoverT: 0,
      item: null, out: false,
      onGrass: false, hit: 0, wallHit: 0, wallContact: false,
      inp: { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false },
      trk: { i: 0, t: 0, s: 0, d: 0 }, idx: -1, d: 0, sLast: 0, total: 0,
      lap: 1, lapStart: 0, finished: false, finishTime: 0, lapTimes: [], bestLap: 0,
      brakeLight: 0, wheelSpin: 0, ai: null, reverseTimer: 0, stuckTimer: 0
    }, opts || {});
  }

  /** 拉力序列式换挡: R(-1) - N(0) - 1 - 2 - 3 - 4 - 5 - 6; dir=+1 升档, -1 退档 */
  function shiftGear(c, dir) {
    if (!c || !c.manual) return { ok: false, reason: 'auto', gear: c ? c.gear : 1 };
    const d = dir > 0 ? 1 : -1;
    const ng = clamp(c.gear + d, -1, 6);
    if (ng === c.gear) return { ok: false, reason: 'limit', gear: c.gear };
    if (d < 0 && ng === 0 && c.vf > 6.0) return { ok: false, reason: 'speed', gear: c.gear };
    if (d < 0 && ng === -1 && c.vf > 2.5) return { ok: false, reason: 'speed', gear: c.gear };
    if (d < 0 && ng >= 1) {
      const nextRpm = (Math.max(0, c.vf) / P.GEAR_TOP[ng - 1]) * 7000;
      if (nextRpm > 7900) return { ok: false, reason: 'overrev', gear: c.gear };
    }
    c.gear = ng;
    c.shiftDir = d;
    c.shiftSeq = (c.shiftSeq || 0) + 1;
    c.shiftCutT = d > 0 ? 0.08 : 0.11;
    return { ok: true, gear: ng };
  }

  /* ---------------- 单步动力学 ---------------- */
  function stepCar(c, dt, locked) {
    const inp = c.inp;
    const stunned = c.stunT > 0;
    let throttle = (locked || stunned) ? 0 : inp.throttle, brake = (locked || stunned) ? 0 : inp.brake;
    let steerIn = (locked || stunned) ? 0 : inp.steer;
    if (c.slowT > 0) c.slowT -= dt;
    if (c.turboT > 0) c.turboT -= dt;
    if (c.shieldT > 0) c.shieldT -= dt;
    if (c.shiftCutT > 0) c.shiftCutT = Math.max(0, c.shiftCutT - dt);
    if (stunned) { c.stunT -= dt; if (c.stunT <= 0) { c.stunT = 0; c.recoverT = 0.5; } }

    // 转向平滑
    const sRate = Math.abs(steerIn) > Math.abs(c.steer) ? 9 : 14;
    c.steer += (steerIn - c.steer) * Math.min(1, sRate * dt);

    let sinH = Math.sin(c.heading), cosH = Math.cos(c.heading);
    let vf = c.vx * sinH + c.vz * cosH;
    let vl = c.vx * cosH - c.vz * sinH;
    const spd = Math.abs(vf);

    // ---- 漂移状态 ----
    const wantDrift = !locked && !stunned && inp.drift && spd > 13;
    if (wantDrift && !c.drift) {
      // 起漂:给一个横摆冲量,让车尾甩出去
      c.drift = true; c.driftTime = 0;
      if (Math.abs(c.steer) > 0.12) c.yawRate += -Math.sign(c.steer) * Math.min(1.1, 0.5 + spd * 0.01);
    } else if (!wantDrift && c.drift) {
      c.drift = false;
      if (c.driftTime > 0.9) c.boostT = Math.min(1.1, 0.45 + c.driftTime * 0.16);   // 出弯小喷
      c.driftEndTime = c.driftTime;
      c.driftTime = 0;
    }
    c.driftPrev = c.drift;
    const gripTarget = stunned ? P.GRIP_DRIFT * 0.55 : (c.drift ? P.GRIP_DRIFT : P.GRIP);
    c.grip += (gripTarget - c.grip) * Math.min(1, (c.drift || stunned ? 16 : 7) * dt);

    // ---- 偏航 ----
    const dir = vf >= -0.5 ? 1 : -1;
    let yawMax = P.YAW_MAX * c.yawFactor / (1 + spd / P.YAW_SPEED_K);
    if (c.drift) yawMax = Math.max(yawMax, P.YAW_DRIFT * (1 - 0.18 * Math.min(1, spd / 70)));
    const lowSpd = Math.min(1, spd / 5);
    let yawTarget = -c.steer * yawMax * dir * lowSpd;
    if (stunned) yawTarget = c.spinDir * c.spinMag * Math.max(0, c.stunT / c.stunDur);
    c.yawRate += (yawTarget - c.yawRate) * Math.min(1, (stunned ? 8 : c.drift ? 6.5 : 11) * dt);
    c.heading += c.yawRate * dt;
    if (c.recoverT > 0) {                  // 打滑结束后:车头快速回正到行进方向
      c.recoverT -= dt;
      const va = Math.hypot(c.vx, c.vz) > 3 ? Math.atan2(c.vx, c.vz) : c.heading;
      c.heading += wrapAngle(va - c.heading) * Math.min(1, 7 * dt);
      c.yawRate *= Math.max(0, 1 - 8 * dt);
    }
    sinH = Math.sin(c.heading); cosH = Math.cos(c.heading);
    vf = c.vx * sinH + c.vz * cosH;
    vl = c.vx * cosH - c.vz * sinH;

    // ---- 氮气 ----
    if (c.infiniteNitro) {
      c.nitro = 1;
      c.nitroLock = false;
    }
    const wantN = !locked && !stunned && inp.nitro && c.nitro > 0 && !c.nitroLock && vf > 2;
    if (!inp.nitro) c.nitroLock = false;
    c.nitroOn = wantN;
    if (c.nitroOn && !c.infiniteNitro) {
      c.nitro -= P.NITRO_USE * dt;
      if (c.nitro <= 0) { c.nitro = 0; c.nitroOn = false; c.nitroLock = true; }
    }
    if (c.boostT > 0) c.boostT -= dt;

    // ---- 纵向力 ----(氮气 / 涡轮 / 出弯小喷 取最大,不叠加)
    let vmaxMul = 1, accMul = 1;
    if (c.nitroOn) { vmaxMul = P.NITRO_VMAX; accMul = P.NITRO_ACC; }
    if (c.turboT > 0) { vmaxMul = Math.max(vmaxMul, P.TURBO_VMAX); accMul = Math.max(accMul, P.TURBO_ACC); }
    if (c.boostT > 0) { vmaxMul = Math.max(vmaxMul, 1.10); accMul = Math.max(accMul, 1.5); }
    let vmax = P.MAX_SPEED * c.topFactor * vmaxMul;
    if (c.speedCapMs > 0) vmax = Math.min(vmax, c.speedCapMs);
    if (c.slowT > 0) vmax *= P.SLOW_MUL;
    if (c.onGrass) vmax *= 0.6;
    let acc = P.ACCEL * c.accFactor * (c.drift ? 0.6 : 1) * accMul;

    if (!c.manual) {
      if (brake > 0.01) {
        if (vf > 0.6) { vf = Math.max(0, vf - P.BRAKE * brake * dt); }
        else { vf = Math.max(-P.REVERSE_MAX, vf - P.REVERSE_ACC * brake * dt); }
      } else if (throttle > 0.01) {
        if (vf < 0) vf = Math.min(0, vf + P.BRAKE * dt);        // 倒车时踩油门先刹停
        else if (vf < vmax) {
          const effTarget = c.speedCapMs > 0 ? vmax * 1.08 : vmax;
          vf = Math.min(vmax, vf + acc * throttle * Math.max(0, 1 - vf / effTarget) * dt);
        }
      } else {
        const c0 = P.COAST + vf * 0.05;
        if (vf > 0) vf = Math.max(0, vf - c0 * dt); else if (vf < 0) vf = Math.min(0, vf + c0 * dt);
      }
    } else {
      const g = c.gear;
      if (g === 0) {
        // 空挡 N: 自由滑行 + 空踩轰油
        if (brake > 0.01) {
          if (vf > 0) vf = Math.max(0, vf - P.BRAKE * brake * dt);
          else if (vf < 0) vf = Math.min(0, vf + P.BRAKE * brake * dt);
        } else {
          const c0 = P.COAST + Math.abs(vf) * 0.05;
          if (vf > 0) vf = Math.max(0, vf - c0 * dt); else if (vf < 0) vf = Math.min(0, vf + c0 * dt);
        }
        const freeTarget = 1000 + throttle * 5900;
        c.rpm += (freeTarget - c.rpm) * Math.min(1, dt * 14);
      } else if (g === -1) {
        // 倒挡 R: 油门向后加速, 刹车刹停
        if (brake > 0.01) {
          if (vf > 0) vf = Math.max(0, vf - P.BRAKE * brake * dt);
          else if (vf < 0) vf = Math.min(0, vf + P.BRAKE * brake * dt);
        } else if (throttle > 0.01) {
          if (vf > 0.2) vf = Math.max(0, vf - P.BRAKE * dt);
          else vf = Math.max(-P.REVERSE_MAX, vf - P.REVERSE_ACC * throttle * dt);
        } else {
          const c0 = P.COAST + Math.abs(vf) * 0.06;
          if (vf > 0) vf = Math.max(0, vf - c0 * dt); else if (vf < 0) vf = Math.min(0, vf + c0 * dt);
        }
        c.rpm = clamp(1000 + (Math.abs(vf) / 16) * 6000, 1000, 7000);
      } else {
        // 前进挡 1..6: 序列式扭矩曲线 + 换挡断油 + 引擎制动 + 红线限速
        const gearTop = P.GEAR_TOP[clamp(g - 1, 0, 5)];
        const effTop = g === 6 ? Math.max(gearTop, vmax) : gearTop * (vmaxMul > 1 ? 1.03 : 1.0);
        const rpmRef = g === 6 ? Math.max(gearTop, vmax * 1.02) : gearTop;
        const rpmW = (Math.max(0, vf) / rpmRef) * 7000;
        const slip = g === 1 ? clamp(1 - Math.max(0, vf) / 10, 0, 1) : 0;
        const rpmT = clamp(Math.max(rpmW, 1000 + throttle * 3800 * slip), 1000, 7200);
        c.rpm += (rpmT - c.rpm) * Math.min(1, dt * 18);
        const rpmN = c.rpm / 7000;
        let torqueMul = 1.0;
        if (g === 1 && vf < 10) torqueMul = 1.12;
        else if (rpmN < 0.36) torqueMul = 0.42 + (rpmN / 0.36) * 0.40;
        else if (rpmN < 0.62) torqueMul = 0.82 + ((rpmN - 0.36) / 0.26) * 0.24;
        else if (rpmN <= 0.985) torqueMul = 1.06;
        else torqueMul = Math.max(0, 1.06 * (1 - (rpmN - 0.985) / 0.025));

        if (brake > 0.01) {
          if (vf > 0) vf = Math.max(0, vf - P.BRAKE * brake * dt);
          else if (vf < 0) vf = Math.min(0, vf + P.BRAKE * brake * dt);
        } else if (throttle > 0.01) {
          if (vf < 0) vf = Math.min(0, vf + P.BRAKE * dt);
          else if (c.shiftCutT <= 0 && vf < Math.min(vmax, effTop * 1.005)) {
            const nextVf = vf + acc * torqueMul * throttle * Math.max(0.18, 1 - vf / (vmax * 1.15)) * dt;
            vf = c.speedCapMs > 0 ? Math.min(vmax, nextVf) : nextVf;
          }
        } else {
          const c0 = P.COAST + vf * 0.05;
          if (vf > 0) vf = Math.max(0, vf - c0 * dt); else if (vf < 0) vf = Math.min(0, vf + c0 * dt);
          if (vf > 2 && rpmN > 0.55) {
            vf = Math.max(0, vf - (2.5 + (rpmN - 0.55) * 14.0) * dt);
          }
        }
        if (vf > effTop) vf -= (vf - effTop) * Math.min(1, 4.5 * dt);
      }
    }
    if (c.slope && !locked && !stunned) {
      const fwdSlope = c.slope * (sinH * (c.trk.tx || 0) + cosH * (c.trk.tz || 1));
      vf -= fwdSlope * 8.5 * dt;
    }
    if (vf > vmax) vf -= (vf - vmax) * Math.min(1, (c.slowT > 0 ? 2.4 : c.speedCapMs > 0 ? 3.5 : 1.6) * dt);
    if (c.onGrass) vf -= vf * 0.75 * dt;
    if (stunned) vf -= vf * 0.85 * dt;
    c.brakeLight = brake > 0.05 && vf > 0.5 ? 1 : 0;

    // ---- 横向抓地(保持速率,仅少量损失) ----
    const g = c.grip * (c.onGrass ? 0.8 : 1);
    const vl2 = vl * Math.exp(-g * dt);
    const e = vf * vf + vl * vl - vl2 * vl2;
    let vfm = Math.sqrt(Math.max(0, e)) * (vf >= 0 ? 1 : -1);
    const scrub = (c.drift ? P.SCRUB_DRIFT : P.SCRUB) * Math.abs(vl - vl2);
    vfm -= Math.sign(vfm) * Math.min(Math.abs(vfm), scrub);
    vf = vfm; vl = vl2;

    c.vx = vf * sinH + vl * cosH;
    c.vz = vf * cosH - vl * sinH;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.vf = vf; c.vl = vl;
    c.speed = Math.hypot(c.vx, c.vz);
    c.slip = Math.atan2(vl, Math.max(1, Math.abs(vf))) * (vf >= 0 ? 1 : -1);
    c.wheelSpin += vf * dt / 0.38;

    // 漂移充能 + 计时
    if (c.drift && spd > 12 && Math.abs(c.slip) > 0.15) {
      c.driftTime += dt;
      c.nitro = Math.min(1, c.nitro + P.NITRO_DRIFT * dt * (0.5 + Math.min(1, Math.abs(c.slip) * 1.6)));
    } else if (c.drift) {
      c.driftTime = Math.max(0, c.driftTime - dt * 0.5);
    }
  }

  /* ---------------- 赛道关系:护栏、草地、圈数 ---------------- */
  const _tmp = { i: 0, t: 0, s: 0, d: 0 };
  function trackUpdate(c, dt) {
    const T = Track();
    const CF = T.CFG;
    const pr = T.project(c.x, c.z, c.idx, c.trk);
    c.idx = pr.i;
    c.d = pr.d;
    c.y = pr.y || 0;
    c.slope = pr.slope || 0;
    // 圈程累计
    let ds = pr.s - c.sLast;
    if (ds < -T.L / 2) ds += T.L; else if (ds > T.L / 2) ds -= T.L;
    c.total += ds; c.sLast = pr.s;
    c.onGrass = Math.abs(pr.d) > CF.HALF_W + CF.KERB_W + 0.8;

    // 护栏碰撞(前/后两个圆)
    const lim = CF.WALL - 1.1;
    c.wallContact = false;
    const sinH = Math.sin(c.heading), cosH = Math.cos(c.heading);
    for (let k = -1; k <= 1; k += 2) {
      const fx = c.x + sinH * P.CAR_HALF_LEN * k, fz = c.z + cosH * P.CAR_HALF_LEN * k;
      const q = T.project(fx, fz, c.idx, _tmp);
      const over = Math.abs(q.d) - lim;
      if (over > 0) {
        const sg = Math.sign(q.d);               // 所在一侧(+左)
        const nx = q.nx * sg, nz = q.nz * sg;     // 指向护栏的法线
        c.x -= nx * over; c.z -= nz * over;
        const vn = c.vx * nx + c.vz * nz;         // 朝护栏的速度分量
        if (vn > 0) {
          c.vx -= 1.35 * vn * nx; c.vz -= 1.35 * vn * nz;
          const sp = Math.hypot(c.vx, c.vz);
          const f = 1 - 0.18 * clamp(vn / 25, 0, 1) - 0.03;
          c.vx *= f; c.vz *= f;
          c.wallHit = Math.max(c.wallHit, vn);
          // 把车头往赛道方向掰(刮擦护栏的手感)
          const hd = Math.atan2(q.tx, q.tz);
          const he = wrapAngle(hd - c.heading);
          c.heading += he * 0.28;
          c.yawRate *= 0.5;
        }
        c.wallContact = true;
      }
    }
    if (c.wallContact) {
      c.vx *= 1 - 0.55 * dt; c.vz *= 1 - 0.55 * dt;
    }
  }

  /* ---------------- 车与车碰撞 ---------------- */
  function carCollisions(cars) {
    const R2 = 1.95;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (Math.abs(a.x - b.x) > 7 || Math.abs(a.z - b.z) > 7) continue;
        const sa = Math.sin(a.heading), ca = Math.cos(a.heading), sb = Math.sin(b.heading), cb = Math.cos(b.heading);
        for (let u = -1; u <= 1; u++) {
          for (let v = -1; v <= 1; v++) {
            const ax = a.x + sa * 1.55 * u, az = a.z + ca * 1.55 * u;
            const bx = b.x + sb * 1.55 * v, bz = b.z + cb * 1.55 * v;
            let dx = bx - ax, dz = bz - az;
            let dist = Math.hypot(dx, dz);
            if (dist >= R2 || dist < 1e-4) continue;
            dx /= dist; dz /= dist;
            const pen = R2 - dist;
            a.x -= dx * pen * 0.5; a.z -= dz * pen * 0.5;
            b.x += dx * pen * 0.5; b.z += dz * pen * 0.5;
            const rvn = (b.vx - a.vx) * dx + (b.vz - a.vz) * dz;
            if (rvn < 0) {
              const jn = -(1 + 0.3) * rvn * 0.5;
              a.vx -= jn * dx; a.vz -= jn * dz;
              b.vx += jn * dx; b.vz += jn * dz;
              a.hit = Math.max(a.hit, -rvn); b.hit = Math.max(b.hit, -rvn);
              // 轻微的横摆扰动,更有碰撞质感
              const cr = (dx * Math.cos(a.heading) - dz * Math.sin(a.heading));
              a.yawRate += cr * 0.04 * -rvn; b.yawRate -= cr * 0.04 * -rvn;
            }
          }
        }
      }
    }
  }

  /* ---------------- AI ---------------- */
  // 难度档:mul=技术倍率,yawF=转向极限倍率(模拟漂移过弯),rubber*=追赶/放水,nitroAgg=氮气积极性,
  // mistakeMul=失误间隔倍率,defend=卡位防守概率,driftBoost=出弯小喷概率,itemSkill=道具使用积极性
  // compress=把各车手水平向最强者拉齐的比例(高难度下“个个都是高手”);cornerCap/topCap=过弯/极速系数上限;
  // accBonus/brakeBonus=加速度/刹车附加;yawF 在高档位≈玩家漂移时的转向能力(漂移偏航率 1.55 rad/s)
  const DIFFS = [
    { name: '休闲', line: 0.0, mul: 0.90, yawF: 1.00, compress: 0.0, rubberUp: 0.05, rubberDn: 0.035, rubberDist: 150, nitroAgg: 0.7, mistakeMul: 0.7, defend: 0.0, driftBoost: 0.0, itemSkill: 0.5 },
    { name: '标准', line: 0.3, mul: 1.00, yawF: 1.06, compress: 0.10, rubberUp: 0.08, rubberDn: 0.015, rubberDist: 170, nitroAgg: 1.0, mistakeMul: 1.0, defend: 0.3, driftBoost: 0.4, itemSkill: 0.75 },
    { name: '高手', line: 0.8, mul: 1.10, yawF: 1.28, compress: 0.50, cornerCap: 0.97, topCap: 1.03, accBonus: 0.06, brakeBonus: 3, rubberUp: 0.14, rubberDn: 0.0, rubberDist: 220, nitroAgg: 1.5, mistakeMul: 2.5, defend: 0.8, driftBoost: 0.9, itemSkill: 1.0 },
    { name: '极限', line: 1.0, mul: 1.20, yawF: 1.50, compress: 0.85, cornerCap: 0.95, topCap: 1.06, accBonus: 0.14, brakeBonus: 6, rubberUp: 0.17, rubberDn: 0.0, rubberDist: 260, nitroAgg: 2.0, mistakeMul: 5.0, defend: 1.0, driftBoost: 1.0, itemSkill: 1.0 },
    { name: '地狱', line: 1.0, mul: 1.35, yawF: 1.62, compress: 1.0, cornerCap: 0.975, topCap: 1.12, accBonus: 0.22, brakeBonus: 10, rubberUp: 0.23, rubberDn: 0.0, rubberDist: 320, nitroAgg: 2.8, mistakeMul: 30.0, defend: 1.0, driftBoost: 1.0, itemSkill: 1.0 }
  ];

  /* ---------- 最小曲率赛车线:用满整条路宽(外-内-外),走线比中心线顺得多,过弯速度因此大幅提高 ----------
   * 对每个采样点求横向偏移 o[i]∈[-W,W],让路径 P=C+o·N 尽量平直(弹性带 + 双调和平滑,Gauss-Seidel 迭代);
   * 同时给出该路径的真实曲率 k[i](AI 的前馈转向和过弯速度表都用它)。结果缓存在赛道对象上。 */
  function raceLine(T) {
    if (T._rl && T._rlKey === T.kappa) return T._rl;
    const n = T.n, CF = T.CFG;
    const W = CF.HALF_W - 1.2;                       // 可用半宽(含路缘石的一部分)
    const o = new Float64Array(n);
    const X = new Float64Array(n), Z = new Float64Array(n);
    for (let i = 0; i < n; i++) { X[i] = T.px[i]; Z[i] = T.pz[i]; }
    const at = (i) => (i + n) % n;
    // 三点外接圆曲率(与点距无关,没有“靠内侧点距变短→偏好内切”的偏差)
    const menger = (a, b, c) => {
      const abx = X[b] - X[a], abz = Z[b] - Z[a], bcx = X[c] - X[b], bcz = Z[c] - Z[b];
      const cr = abx * bcz - abz * bcx;
      const l1 = Math.hypot(abx, abz), l2 = Math.hypot(bcx, bcz), l3 = Math.hypot(X[c] - X[a], Z[c] - Z[a]);
      return { k: -2 * cr / (l1 * l2 * l3 + 1e-9), ds: (l1 + l2) / 2 };
    };
    // 点 i(步长 st)改变时,受影响的是 i-st、i、i+st 三处的 κ²·ds
    const local = (i, st) => {
      let e = 0;
      for (let q = -1; q <= 1; q++) {
        const j = at(i + q * st), r = menger(at(j - st), j, at(j + st));
        e += r.k * r.k * r.ds;
      }
      return e;
    };
    // 多分辨率坐标下降:先在稀疏点求全局形状(长弯“外-内-外”),再逐级加密
    for (const st of [32, 16, 8, 4, 2, 1]) {
      if (st < 32) {                                 // 上一级的偏移线性插值到本级
        const st2 = st * 2;
        for (let i = st; i < n; i += st2) {
          const l = o[i - st], r = o[at(i + st)];
          o[i] = (l + r) / 2; X[i] = T.px[i] + T.nx[i] * o[i]; Z[i] = T.pz[i] + T.nz[i] * o[i];
        }
      }
      const sweeps = st >= 8 ? 90 : st >= 2 ? 60 : 36;
      let delta = st >= 8 ? 3.0 : 1.2;
      for (let sw = 0; sw < sweeps; sw++) {
        for (let i = 0; i < n; i += st) {
          const o0 = o[i];
          let bestO = o0, bestE = local(i, st);
          for (let sgn = -1; sgn <= 1; sgn += 2) {
            let no = o0 + sgn * delta; if (no > W) no = W; else if (no < -W) no = -W;
            if (no === o0) continue;
            X[i] = T.px[i] + T.nx[i] * no; Z[i] = T.pz[i] + T.nz[i] * no;
            const e = local(i, st);
            if (e < bestE - 1e-12) { bestE = e; bestO = no; }
          }
          o[i] = bestO; X[i] = T.px[i] + T.nx[i] * bestO; Z[i] = T.pz[i] + T.nz[i] * bestO;
        }
        delta = Math.max(0.03, delta * 0.93);
      }
      if (st > 1) { /* 下一级会重新插值 */ }
    }
    // 偏移再轻微平滑,避免锯齿
    const os = new Float64Array(n);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) os[i] = (o[at(i - 1)] + 2 * o[i] + o[at(i + 1)]) / 4;
      o.set(os);
    }
    for (let i = 0; i < n; i++) { X[i] = T.px[i] + T.nx[i] * o[i]; Z[i] = T.pz[i] + T.nz[i] * o[i]; }
    // 路径曲率 k = dθ/ds(与 Track.kappa 同号:正 = 左转)
    const th = new Float64Array(n), k = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = at(i - 1), b = at(i + 1); th[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
    for (let i = 0; i < n; i++) {
      const a = at(i - 2), b = at(i + 2);
      const dd = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1;
      k[i] = wrapAngle(th[b] - th[a]) / dd;
    }
    const ks = new Float64Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) ks[i] = (k[at(i - 1)] + 2 * k[i] + k[at(i + 1)]) / 4;
      k.set(ks);
    }
    T._rlKey = T.kappa;
    return (T._rl = { off: o, k, W });
  }

  // 赛道上某曲率下的抓地极限速度
  function cornerSpeed(k, yawF) {
    k = Math.abs(k);
    if (k < 1e-5) return 1e3;
    const Y = P.YAW_SPEED_K, A = P.YAW_MAX * (yawF || 1);
    return (-Y + Math.sqrt(Y * Y + 4 * A * Y / k)) / 2;
  }

  function speedProfile(cornerFactor, topSpeed, brakeDecel, yawF, kArr) {
    const T = Track(), n = T.n;
    const v = new Float32Array(n);
    const K = kArr || T.kappa;
    // 用稍微平滑的曲率,取前方一小段内的最大曲率(提前入弯)
    for (let i = 0; i < n; i++) {
      let kmax = 0;
      for (let k = -3; k <= 6; k++) kmax = Math.max(kmax, Math.abs(K[(i + k + n) % n]));
      v[i] = Math.min(topSpeed, cornerSpeed(kmax, yawF) * cornerFactor);
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + 1) % n;
        const lim = Math.sqrt(v[j] * v[j] + 2 * brakeDecel * T.ds);
        if (lim < v[i]) v[i] = lim;
      }
    }
    return v;
  }

  /** skill ∈ [0.6, 1.1],diff 为难度档对象(或数字倍率) */
  function makeAI(c, skill, diff) {
    const D = typeof diff === 'number' ? { mul: diff } : (diff || {});
    const skE = skill + (1 - skill) * (D.compress || 0);          // 高难度:水平差距被压缩
    const sk = clamp(skE * (D.mul != null ? D.mul : 1), 0.6, 1.4);
    const yawF = D.yawF || 1;
    const ai = {
      skill: sk, yawF,
      cornerFactor: clamp(0.70 + (sk - 0.7) * 0.62, 0.62, D.cornerCap || 0.985),
      topFactor: clamp(0.80 + (sk - 0.7) * 0.62, 0.78, D.topCap || 1.0),
      brakeDecel: Math.min(42, 20 + 16 * clamp((sk - 0.7) / 0.35, 0, 1.28) + (D.brakeBonus || 0)),   // 不能超过车辆真实刹车能力(46)
      laneBias: rand(-3.2, 3.2),
      noiseAmp: (1.1 - clamp(sk, 0.7, 1.05)) * 0.35,
      noiseP: [rand(0, 6.28), rand(0, 6.28), rand(0, 6.28)],
      mistakeMul: D.mistakeMul || 1,
      mistakeTimer: rand(10, 30) * (0.5 + sk) * (D.mistakeMul || 1),
      mistake: 0, mistakeSteer: 0,
      avoid: 0, avoidSmooth: 0,
      rubberUp: D.rubberUp != null ? D.rubberUp : 0.07, rubberDn: D.rubberDn != null ? D.rubberDn : 0.02, rubberDist: D.rubberDist || 160,
      nitroAgg: D.nitroAgg || 1, defend: D.defend || 0, driftBoost: D.driftBoost || 0, itemSkill: D.itemSkill != null ? D.itemSkill : 0.8,
      nitroWant: false, nitroCool: rand(0, 4),
      cover: 0, coverT: 0, coverOn: false,
      cornerT: 0,
      startDelay: rand(0.03, 0.28) + (1.1 - clamp(sk, 0.7, 1.05)) * 0.45,
      time: 0, prof: null
    };
    // 赛车线:line=0 沿中间走(旧行为),line=1 用满路宽的最小曲率线;曲率与速度表按同比例混合
    ai.line = clamp(D.line != null ? D.line : 0, 0, 1);
    const RL = raceLine(Track());
    ai.rl = RL;
    const Tn = Track().n, kB = new Float64Array(Tn);
    for (let i = 0; i < Tn; i++) kB[i] = Track().kappa[i] * (1 - ai.line) + RL.k[i] * ai.line;
    ai.kLine = kB;
    // 速度表按“当前最高速档”各算一份:普通 / 出弯小喷 1.10 / 涡轮 1.20 / 氮气 1.30(AI 开氮气时真的能冲到更高极速,并按这个速度提前刹车)
    // 另外还有 1.4 / 1.5 / 1.6 档:追赶加成 × 氮气叠加时的最高速,保证“冲得越快、刹得越早”,不会冲出弯道
    ai.profs = [1.0, 1.10, 1.20, 1.30, 1.40, 1.50, 1.60].map(m => speedProfile(ai.cornerFactor, P.MAX_SPEED * ai.topFactor * m, ai.brakeDecel, yawF, kB));
    ai.prof = ai.profs[0];
    c.topFactor = ai.topFactor;
    c.yawFactor = yawF;
    c.accFactor = 0.9 + 0.12 * clamp((sk - 0.7) / 0.35, 0, 1.28) + (D.accBonus || 0);
    ai.accBase = c.accFactor;
    c.ai = ai;
    return ai;
  }

  const _s = {};
  function aiControl(c, dt, ctx) {
    const T = Track(), ai = c.ai, inp = c.inp;
    ai.time += dt;
    const n = T.n, ds = T.ds;
    const spd = Math.max(c.speed, 6);
    const i0 = c.idx < 0 ? 0 : c.idx;

    // 前方弯道曲率(用于氮气 / 防守判断)
    let kAhead = 0;
    for (let k = 0; k < 28; k += 4) kAhead = Math.max(kAhead, Math.abs(T.kappa[(i0 + k * 3) % n]));
    const straight = kAhead < 0.0045;

    // 赛车线 + 避让
    const look = 6 + spd * 0.22;
    const jl = (i0 + Math.round(look / ds)) % n;
    let off = (T.lineOff[jl] * 0.8 * (1 - ai.line) + ai.rl.off[jl] * ai.line) + ai.laneBias * (1 - 0.75 * ai.line);
    if (ctx && ctx.laneHint) { const h = ctx.laneHint(c); if (h != null) off = off * 0.3 + h * 0.7; }   // 去捡前方的道具箱

    // 前方阻挡 / 后方追兵检测
    let block = null, chaser = null;
    if (ctx && ctx.cars) {
      for (const o of ctx.cars) {
        if (o === c || o.out) continue;
        const gap = o.total - c.total;
        if (gap > 0 && gap < 24) {
          const lat = o.d - c.d;
          if (Math.abs(lat) < 3.6 && (!block || gap < block.gap)) block = { o, gap, lat };
        } else if (gap < 0 && gap > -26 && Math.abs(o.d - c.d) < 7.5 && (!chaser || gap > chaser.gap)) {
          chaser = { o, gap: gap };
        }
      }
    }
    if (block) {
      const dirAway = block.lat > 0 ? -1 : 1;
      let target = dirAway * 4.2;
      // 靠近边缘就往另一边让
      if (c.d + target > 8.5) target = -4.2; else if (c.d + target < -8.5) target = 4.2;
      ai.avoid = target;
    } else ai.avoid *= Math.max(0, 1 - 1.5 * dt);
    ai.avoidSmooth += (ai.avoid - ai.avoidSmooth) * Math.min(1, 2.2 * dt);
    off = clamp(off + ai.avoidSmooth, -ai.rl.W, ai.rl.W);

    // 防守卡位:直道上有人从后面贴上来,就挪到他的前方挡住(每 1.4s 才重新决策一次,不会来回乱晃)
    ai.coverT -= dt;
    if (ai.defend > 0 && chaser && straight && c.speed > 28 && !c.finished) {
      if (ai.coverT <= 0) {
        ai.coverT = 1.4;
        ai.coverOn = Math.random() < ai.defend;
        ai.cover = clamp(chaser.o.d + (Math.random() - 0.5) * 1.5, -8.2, 8.2);
      }
    } else if (!chaser || !straight) { ai.coverOn = false; }
    if (ai.coverOn && !block) off = off + (ai.cover - off) * 0.92;

    const q = T.sample(T.s[jl], _s);
    const tx = q.x + q.nx * off, tz = q.z + q.nz * off;
    let desired = Math.atan2(tx - c.x, tz - c.z);
    let err = wrapAngle(desired - c.heading);

    // 低频抖动(技术差 = 走线不稳)
    const nz = Math.sin(ai.time * 0.9 + ai.noiseP[0]) * 0.5 + Math.sin(ai.time * 1.7 + ai.noiseP[1]) * 0.3 + Math.sin(ai.time * 0.37 + ai.noiseP[2]) * 0.2;
    err += nz * ai.noiseAmp * 0.25;

    // 失误
    ai.mistakeTimer -= dt;
    if (ai.mistakeTimer <= 0 && c.speed > 25) {
      ai.mistake = rand(0.5, 1.1);
      ai.mistakeSteer = rand(-0.18, 0.18);
      ai.mistakeTimer = rand(18, 48) * (0.4 + (ai.skill - 0.6) * 1.6) * ai.mistakeMul;
    }
    let throttleCut = false;
    if (ai.mistake > 0) { ai.mistake -= dt; err += ai.mistakeSteer; throttleCut = true; }

    // 前馈(按前方曲率给出所需转向)+ 反馈(对准赛车线)
    const jf = (i0 + Math.round((2 + spd * 0.18) / ds)) % n;
    const yawMaxNow = P.YAW_MAX * ai.yawF / (1 + spd / P.YAW_SPEED_K);
    const ff = -ai.kLine[jf] * spd / yawMaxNow;
    let steer = clamp(ff * 0.92 - err * 1.7, -1, 1);

    // 速度控制
    const ia = (i0 + Math.round(spd * 0.22 / ds)) % n;
    let rubber = 1;
    if (ctx && ctx.player && !c.isPlayer) {
      const gap = ctx.player.total - c.total;     // >0 : AI 落后玩家
      if (gap > 0) { const u = clamp(gap / ai.rubberDist, 0, 1); rubber = 1 + ai.rubberUp * (u * (2 - u)); }
      else rubber = 1 - ai.rubberDn * clamp(-gap / 45, 0, 1);
      if (ctx.rubberScale != null) rubber = 1 + (rubber - 1) * ctx.rubberScale;
    }
    // 追赶加成:真正抬高车的极速和加速度;目标速度从“与当前最高速对应的那份速度表”里取(并在相邻两档之间插值),
    // 这样跑得越快刹车点就越早(速度表自带反向刹车推导),不会因为加成而冲出弯道
    const topS = P.MAX_SPEED * ai.topFactor;
    const capMul = c.nitroOn ? P.NITRO_VMAX : c.turboT > 0 ? 1.2 : c.boostT > 0 ? 1.1 : 1;
    const rTop = 1 + (rubber - 1) * 0.85;
    c.topFactor = ai.topFactor * rTop;
    c.accFactor = (ai.accBase || 1) * (1 + (rubber - 1) * 1.6);
    const fk = clamp((capMul * rTop - 1) / 0.1, 0, 5.999), k0 = Math.floor(fk), kf = fk - k0;
    const vt0 = ai.profs[k0][ia];
    let vt = vt0 + (ai.profs[k0 + 1][ia] - vt0) * kf;
    if (c.finished) vt = Math.min(vt, 38);
    if (block && block.gap < 14 && Math.abs(block.lat) < 2.4) vt = Math.min(vt, Math.max(8, block.o.speed * 0.97));
    const offTrack = Math.abs(c.d) > T.CFG.HALF_W + 0.9;
    if (offTrack) vt = Math.min(vt, 28);
    const vf = c.vf;
    let throttle = 0, brake = 0;
    const e = vt - vf;
    if (e > 0.5) throttle = clamp(0.35 + e / 4, 0, 1);
    else if (e < -1.5) brake = clamp((-e - 1.0) / 6, 0, 1);
    else throttle = 0.15;
    if (throttleCut) { throttle = 0; brake = Math.max(brake, 0.15); }

    // 氮气:直道上使用(积极程度随难度)
    ai.nitroCool -= dt;
    let minAhead = 1e9;
    for (let k = 0; k <= 36; k += 4) { const pv = ai.prof[(i0 + Math.round(k * 2.6 / ds)) % n]; if (pv < minAhead) minAhead = pv; }
    const nStraight = (straight || minAhead > 0.93 * topS) && !throttleCut && minAhead > 0.85 * topS;
    if (!ai.nitroWant) {
      if (nStraight && c.nitro > 0.5 - 0.18 * (ai.nitroAgg - 1) && c.speed > 30 && ai.nitroCool <= 0 && Math.random() < dt * 1.2 * ai.skill * ai.nitroAgg) ai.nitroWant = true;
    } else if (c.nitro < 0.06 || !nStraight) {
      ai.nitroWant = false; ai.nitroCool = rand(1, 5) / ai.nitroAgg;
    }
    // AI 不漂移,模拟充能:弯道里按曲率回复
    if (!c.nitroOn) {
      const kk = Math.abs(T.kappa[i0]);
      c.nitro = Math.min(1, c.nitro + dt * (0.035 + (kk > 0.012 ? 0.14 : 0) * ai.skill) * (0.6 + 0.4 * ai.nitroAgg));
    }
    // 模拟漂移出弯小喷:持续过弯超过 1.2s,出弯时获得一小段加速
    if (Math.abs(T.kappa[i0]) > 0.011 && c.speed > 20) ai.cornerT += dt;
    else if (ai.cornerT > 0) {
      if (ai.cornerT > 1.2 && Math.abs(T.kappa[i0]) < 0.007 && Math.random() < ai.driftBoost) c.boostT = Math.min(1.1, 0.45 + ai.cornerT * 0.16);
      if (Math.abs(T.kappa[i0]) < 0.007) ai.cornerT = 0;
    }

    // 发车延迟
    if (ctx && ctx.locked) { throttle = 0; brake = 0; }
    inp.throttle = throttle; inp.brake = brake; inp.steer = steer; inp.nitro = ai.nitroWant; inp.drift = false;

    // 卡住保护
    if (c.speed < 2.5 && ai.time > 3 && !(ctx && ctx.locked) && !(c.stunT > 0)) {
      c.stuckTimer += dt;
      if (c.stuckTimer > 2.5) { resetOnTrack(c); c.stuckTimer = 0; }
    } else c.stuckTimer = 0;
  }

  /** 放回赛道中心线(用于卡住/重置),保持当前进度 */
  function resetOnTrack(c, lateral) {
    const T = Track();
    const pr = T.project(c.x, c.z, -1, {});
    const q = T.sample(pr.s, {});
    const off = lateral || 0;
    c.x = q.x + q.nx * off; c.z = q.z + q.nz * off;
    c.y = q.y || 0; c.slope = q.slope || 0;
    c.heading = q.th; c.vx = 0; c.vz = 0; c.yawRate = 0; c.steer = 0; c.vf = 0; c.vl = 0; c.speed = 0;
    c.drift = false; c.grip = P.GRIP; c.nitroOn = false; c.boostT = 0;
    c.gear = 1; c.shiftCutT = 0; c.shiftDir = 0;
    c.idx = -1;
  }

  /** 摆到起跑线后方的发车格:slot=0..N-1 */
  function placeOnGrid(c, slot) {
    const T = Track();
    const row = Math.floor(slot / 2), col = slot % 2;
    const sv = T.L - 9 - row * 10 - (col ? 0 : 5);
    const q = T.sample(sv, {});
    const off = col ? -5 : 5;
    c.x = q.x + q.nx * off; c.z = q.z + q.nz * off;
    c.y = q.y || 0; c.slope = q.slope || 0;
    c.heading = q.th; c.vx = c.vz = 0; c.yawRate = 0; c.steer = 0; c.vf = c.vl = c.speed = 0;
    c.idx = -1;
    const pr = T.project(c.x, c.z, -1, c.trk);
    c.idx = pr.i; c.sLast = pr.s; c.d = pr.d;
    c.total = pr.s - T.L;          // 起跑线后方为负
    c.lap = 1; c.lapStart = 0; c.finished = false; c.lapTimes = []; c.bestLap = 0;
    c.nitro = 0.35; c.nitroOn = false; c.drift = false; c.boostT = 0; c.grip = P.GRIP;
    c.gear = 1; c.shiftCutT = 0; c.shiftDir = 0;
  }

  G.Phys = { P, DIFFS, raceLine, createCar, stepCar, trackUpdate, carCollisions, makeAI, aiControl, speedProfile, cornerSpeed, resetOnTrack, placeOnGrid, shiftGear, clamp, wrapAngle, rand };
})(typeof window !== 'undefined' ? window : globalThis);
