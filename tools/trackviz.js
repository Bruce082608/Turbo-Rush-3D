// 赛道可视化与指标分析:node tools/trackviz.js [输出png]
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
globalThis.THREE = require('../js/three.min.js');
require('../js/track.js');
require('../js/maps.js');
const MI = parseInt(process.argv[2] || '0', 10);
const T = globalThis.G.Maps.buildTrack(MI);
console.log('地图', MI, globalThis.G.Maps.list[MI].name);

// ---- 指标 ----
let minR = 1e9, minRi = 0;
for (let i = 0; i < T.n; i++) {
  const r = 1 / Math.max(1e-6, Math.abs(T.kappa[i]));
  if (r < minR) { minR = r; minRi = i; }
}
console.log('长度 L =', T.L.toFixed(0), 'm, 采样点', T.n);
console.log('最小曲率半径 =', minR.toFixed(1), 'm @ s=', T.s[minRi].toFixed(0), `(${T.px[minRi].toFixed(0)},${T.pz[minRi].toFixed(0)})`);
// 弯道列表
const corners = [];
let cur = null;
for (let i = 0; i < T.n; i++) {
  const k = T.kappa[i];
  const on = Math.abs(k) > 1 / 130;
  if (on) {
    if (!cur) cur = { s0: T.s[i], i0: i, sign: Math.sign(k), kmax: 0, ang: 0 };
    cur.kmax = Math.max(cur.kmax, Math.abs(k));
    cur.ang += k * T.ds;
    cur.s1 = T.s[i];
  } else if (cur) { corners.push(cur); cur = null; }
}
if (cur) corners.push(cur);
console.log('弯道数(R<130m):', corners.length);
corners.forEach((c, i) => console.log(` #${i + 1} s=${c.s0.toFixed(0)}-${c.s1.toFixed(0)} ${c.sign > 0 ? '左' : '右'} 角度=${(c.ang * 180 / Math.PI).toFixed(0)}° 最小R=${(1 / c.kmax).toFixed(0)}m`));
// 自交/过近检查:不同圈段(弧长差>150m)的最小间距
let minSep = 1e9, ms = [0, 0];
for (let i = 0; i < T.n; i += 2) {
  for (let j = i + 1; j < T.n; j += 2) {
    let ds = Math.abs(T.s[j] - T.s[i]); ds = Math.min(ds, T.L - ds);
    if (ds < 150) continue;
    const d = Math.hypot(T.px[i] - T.px[j], T.pz[i] - T.pz[j]);
    if (d < minSep) { minSep = d; ms = [i, j]; }
  }
}
console.log('不同路段最小间距 =', minSep.toFixed(1), 'm @', `(${T.px[ms[0]].toFixed(0)},${T.pz[ms[0]].toFixed(0)}) vs (${T.px[ms[1]].toFixed(0)},${T.pz[ms[1]].toFixed(0)})`, '(需 > 2*21+8=50)');
console.log('包围盒', JSON.stringify(T.bounds));

// ---- PNG ----
const W = 900, H = 820, ox = 30, oz = 20;
const img = Buffer.alloc(W * H * 3, 235);
function px(x, y, r, g, b) { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 3; img[o] = r; img[o + 1] = g; img[o + 2] = b; }
function disc(cx, cy, rad, r, g, b) {
  for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) px(Math.round(cx + x), Math.round(cy + y), r, g, b);
}
// 路面
for (let i = 0; i < T.n; i++) {
  for (let f = 0; f < 3; f++) disc(T.px[i] + ox, T.pz[i] + oz, 13, 120, 120, 128);
}
// 护栏线(两侧 21m)
for (let i = 0; i < T.n; i++) {
  for (const sgn of [-1, 1]) disc(T.px[i] + T.nx[i] * 21 * sgn + ox, T.pz[i] + T.nz[i] * 21 * sgn + oz, 1, 30, 120, 220);
}
// 中心线按进度着色
for (let i = 0; i < T.n; i++) {
  const t = i / T.n;
  const k = Math.min(1, Math.abs(T.kappa[i]) * 40);
  disc(T.px[i] + ox, T.pz[i] + oz, 2, Math.round(255 * t), Math.round(200 * (1 - t) + 55 * k), Math.round(255 * (1 - t)));
}
// 起点
disc(T.px[0] + ox, T.pz[0] + oz, 7, 0, 200, 0);
// 每 250m 一个方向标
for (let sv = 0; sv < T.L; sv += 250) {
  const p = require('../js/track.js') && globalThis.G.Track.sample(sv);
  disc(p.x + ox + p.tx * 6, p.z + oz + p.tz * 6, 3, 255, 255, 0);
}
// 编码
function crc32(buf) { return zlib.crc32 ? zlib.crc32(buf) : 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; img.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
const out = process.argv[3] || path.join(__dirname, 'track' + MI + '.png');
fs.writeFileSync(out, png);
console.log('已输出', out);
