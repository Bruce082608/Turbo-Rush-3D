// 高水平“玩家机器人”:会漂移、会用氮气,用来衡量 AI 难度是否足够。
// 用法:node tools/racebot.js [map序号] [难度序号] [圈数]      (单人圈速对比 + 整场比赛)
globalThis.THREE = require('../js/three.min.js');
require('../js/track.js');
require('../js/physics.js');
require('../js/maps.js');
const G = globalThis.G, Ph = G.Phys, P = Ph.P;

function makeBot(Track, opt) {
  opt = Object.assign({ cornerF: 0.97, brake: 40, driftOn: 0.92, driftOff: 0.55, nitroMin: 0.12, look: 0.2, skill: 1 }, opt || {});
  const n = Track.n, ds = Track.ds;
  const RL = Ph.raceLine(Track), KL = opt.line === false ? Track.kappa : RL.k;
  // 玩家能力:正常抓地 / 漂移取较大者
  const yawN = v => P.YAW_MAX / (1 + v / P.YAW_SPEED_K);
  const yawD = v => P.YAW_DRIFT * (1 - 0.18 * Math.min(1, v / 70));
  function cornerV(k) {
    k = Math.abs(k); if (k < 1e-5) return 1e3;
    // 二分求 k*v = max(yawN, yawD)
    let lo = 5, hi = 140;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (k * m > Math.max(yawN(m), yawD(m))) hi = m; else lo = m; }
    return lo;
  }
  const prof = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let km = 0; for (let k = -3; k <= 6; k++) km = Math.max(km, Math.abs(KL[(i + k + n) % n]));
    prof[i] = Math.min(P.MAX_SPEED, cornerV(km) * opt.cornerF);
  }
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) {
    const j = (i + 1) % n, lim = Math.sqrt(prof[j] * prof[j] + 2 * opt.brake * ds);
    if (lim < prof[i]) prof[i] = lim;
  }
  const q = {};
  return function control(c, dt) {
    const inp = c.inp, spd = Math.max(c.speed, 6), i0 = c.idx < 0 ? 0 : c.idx;
    const look = 6 + spd * opt.look;
    const jl = (i0 + Math.round(look / ds)) % n;
    const off = opt.line === false ? Track.lineOff[jl] * 0.95 : RL.off[jl];
    Track.sample(Track.s[jl], q);
    const tx = q.x + q.nx * off, tz = q.z + q.nz * off;
    const err = Ph.wrapAngle(Math.atan2(tx - c.x, tz - c.z) - c.heading);
    // 前方曲率
    const jf = (i0 + Math.round((2 + spd * 0.18) / ds)) % n;
    const kf = KL[jf];
    const need = Math.abs(kf) * spd;                       // 所需偏航率
    const nMax = yawN(spd);
    // 漂移开关(带迟滞)
    if (!c.drift) { if (need > nMax * opt.driftOn && spd > 24) c.botDrift = true; }
    else if (need < nMax * opt.driftOff) c.botDrift = false;
    if (spd < 20) c.botDrift = false;
    const yMax = c.botDrift ? Math.max(nMax, yawD(spd)) : nMax;
    const ff = -kf * spd / yMax;
    let steer = Math.max(-1, Math.min(1, ff * 0.9 - err * 1.9));
    // 速度控制
    const ia = (i0 + Math.round(spd * 0.22 / ds)) % n;
    const vt = prof[ia] * (c.botDrift ? 1.0 : 1.0);
    const e = vt - c.vf;
    let throttle = 0, brake = 0;
    if (e > 0.5) throttle = 1; else if (e < -1.2) brake = Math.min(1, (-e - 0.8) / 5); else throttle = 0.2;
    // 氮气:直道 / 弯心之外
    const straight = Math.abs(kf) < 0.004;
    inp.nitro = straight && c.nitro > opt.nitroMin && spd > 28 && Math.abs(err) < 0.1;
    inp.throttle = throttle; inp.brake = brake; inp.steer = steer; inp.drift = !!c.botDrift;
  };
}

function lapSolo(Track, opt, laps) {
  const c = Ph.createCar({ name: 'BOT', isPlayer: true });
  Ph.placeOnGrid(c, 0);
  const ctl = makeBot(Track, opt);
  const dt = 1 / 120; let t = 0, last = 0, lastT = 0, wall = 0, grass = 0, drift = 0;
  const lt = [];
  while (t < 400 && lt.length < laps) {
    ctl(c, dt); Ph.stepCar(c, dt, false); Ph.trackUpdate(c, dt);
    if (c.wallHit > 0) { wall++; c.wallHit = 0; }
    if (c.onGrass) grass += dt; if (c.drift) drift += dt;
    t += dt;
    const lap = Math.floor(c.total / Track.L);
    if (lap > last) { lt.push(t - lastT); lastT = t; last = lap; }
  }
  return { lt, wall, grass, drift, t };
}

module.exports = { makeBot, lapSolo };

if (require.main === module) {
  const mapIdx = parseInt(process.argv[2] || '0', 10);
  const Track = G.Maps.buildTrack(mapIdx);
  console.log('--- 地图', mapIdx, G.Maps.list[mapIdx].name, ' 长度', Track.L.toFixed(0), 'm ---');
  for (const o of [{ cornerF: 0.90 }, { cornerF: 0.95 }, { cornerF: 1.0 }, { cornerF: 1.05 }]) {
    const r = lapSolo(Track, o, 2);
    console.log('机器人', JSON.stringify(o), '圈速', r.lt.map(x => x.toFixed(1)).join('/'), 's 撞墙', r.wall, '出界', r.grass.toFixed(1), 's 漂移', r.drift.toFixed(1), 's');
  }
}
