// 无头物理/AI 测试:node tools/simtest.js [map序号]
globalThis.THREE = require('../js/three.min.js');
require('../js/track.js');
require('../js/physics.js');
let maps = null;
try { require('../js/maps.js'); maps = globalThis.G.Maps; } catch (e) { /* maps.js 尚未创建 */ }
const G = globalThis.G, Ph = G.Phys;
const mapIdx = parseInt(process.argv[2] || '0', 10);
const Track = maps ? maps.buildTrack(mapIdx) : G.Track.build();

function runLaps(skill, diff, laps, withNitro, rubberGap) {
  const c = Ph.createCar({ name: 'AI' });
  Ph.placeOnGrid(c, 0);
  Ph.makeAI(c, skill, diff);
  const dt = 1 / 120;
  let t = 0, wall = 0, maxD = 0, grass = 0;
  const ctx = { cars: [c], player: c, rubber: 0, locked: false };
  if (rubberGap) ctx.player = { get total() { return c.total + rubberGap; } };   // 假想玩家在前方 rubberGap 米,触发追赶加成
  const lapTimes = [];
  let lastLapT = 0, lastLap = 0;
  let maxSpeed = 0;
  while (t < 60 * 6 && lapTimes.length < laps) {
    Ph.aiControl(c, dt, ctx);
    if (!withNitro) c.inp.nitro = false;
    Ph.stepCar(c, dt, false);
    Ph.trackUpdate(c, dt);
    if (c.wallHit > 0) { wall++; c.wallHit = 0; }
    if (c.onGrass) grass += dt;
    maxD = Math.max(maxD, Math.abs(c.d));
    maxSpeed = Math.max(maxSpeed, c.speed);
    t += dt;
    const lap = Math.floor(c.total / Track.L);
    if (lap > lastLap) { lapTimes.push(t - lastLapT); lastLapT = t; lastLap = lap; }
  }
  return { lapTimes, wall, maxD, grass, maxSpeed };
}

console.log('--- 地图', mapIdx, maps ? maps.list[mapIdx].name : '', ' 长度', Track.L.toFixed(0), 'm ---');
const names = Ph.DIFFS.map(d => d.name);
for (let di = 0; di < Ph.DIFFS.length; di++) {
  const D = Ph.DIFFS[di];
  for (const sk of [1.0, 0.76]) {
    const b = runLaps(sk, D, 2, true);
    const r = di >= 2 ? runLaps(sk, D, 2, true, 300) : null;
    console.log(`[${names[di]}] 车手水平 ${sk.toFixed(2)}  圈速 ${b.lapTimes.map(x => x.toFixed(1)).join('/')}s  撞墙${b.wall} 出界${b.grass.toFixed(1)}s  最大偏移${b.maxD.toFixed(1)}m  Vmax=${(b.maxSpeed * 3.6).toFixed(0)}km/h` + (r ? `  | 追赶(落后300m): ${r.lapTimes.map(x => x.toFixed(1)).join('/')}s 撞墙${r.wall} Vmax=${(r.maxSpeed * 3.6).toFixed(0)}` : ''));
  }
}
