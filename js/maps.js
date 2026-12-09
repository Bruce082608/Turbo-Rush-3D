/* ============================================================
 *  地图库:8 张日间地图(前 4 张经典平面赛道 + 后 4 张全新 3D 起伏山地/峡谷/火山赛道)
 *  坐标系:x 向东,z 向南,y 向上。控制点 [x, z] 或 [x, z, y],赛道为闭合样条。
 *  arc(cx, cz, r, a0, a1, step, y0, y1):圆弧辅助(角度制)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const arc = (...a) => G.Track.arc(...a);

  /* ---------- 0. 翠谷公园(森林湖泊,顺时针,3.1km) ---------- */
  const ctrl0 = () => [].concat(
    [[340, 60], [480, 60], [600, 66]],
    [[690, 108], [722, 188], [694, 282], [738, 372], [692, 462]],
    [[684, 528], [646, 558], [610, 560]],
    arc(570, 600, 40, -90, -270, 22.5),
    [[600, 640], [630, 640]],
    arc(650, 680, 40, -90, 90, 22.5),
    [[610, 720], [560, 722], [500, 704], [440, 730], [380, 708], [320, 724], [272, 714]],
    arc(240, 662, 50, 90, 180, 22.5),
    [[190, 620], [184, 572]],
    arc(235, 520, 45, 180, 270, 22.5),
    [[290, 476], [350, 468], [400, 478]],
    arc(440, 435, 40, 90, -90, 22.5),
    [[390, 394], [340, 404], [285, 396]],
    arc(230, 345, 50, 90, 180, 22.5),
    [[176, 300], [140, 250], [150, 190], [150, 150]],
    arc(210, 120, 60, 180, 270, 22.5)
  );

  /* ---------- 1. 赤岩峡谷(红岩沙漠,逆时针):长直道 + 高速弯 + 峡谷 S 弯 + 双发卡 ---------- */
  const ctrl1 = () => [].concat(
    [[300, 700], [390, 688], [480, 712], [580, 700], [680, 700]],
    arc(760, 540, 160, 90, 0, 15),
    [[952, 465], [920, 390], [888, 315], [920, 245]],
    arc(870, 215, 50, 0, -180, 22.5),
    [[820, 285]],
    arc(770, 330, 50, 0, 180, 22.5),
    [[720, 250]],
    arc(660, 170, 60, 0, -90, 22.5),
    [[540, 100], [440, 120], [360, 104], [290, 108]],
    arc(220, 175, 65, -90, -180, 22.5),
    [[155, 240], [188, 310], [155, 380], [122, 450], [155, 520], [152, 575]],
    arc(215, 635, 65, 180, 90, 22.5)
  );

  /* ---------- 2. 雪岭盘山(雪山,逆时针):发卡蛇形 + 环山外圈 ---------- */
  const ctrl2 = () => [].concat(
    [[120, 160], [130, 250], [114, 340], [120, 420]],
    arc(160, 480, 40, 180, 0, 22.5),
    [[200, 400], [190, 300], [208, 210]],
    arc(240, 140, 40, 180, 360, 22.5),
    [[280, 220], [292, 320], [270, 420]],
    arc(340, 500, 60, 180, 90, 22.5),
    [[420, 574], [500, 548], [580, 572], [640, 556]],
    arc(700, 500, 60, 90, 0, 22.5),
    [[772, 420], [744, 340], [776, 250], [756, 180]],
    arc(700, 110, 60, 0, -90, 22.5),
    [[620, 40], [530, 22], [440, 44], [350, 24], [260, 40]],
    arc(160, 70, 40, -90, -180, 22.5)
  );

  /* ---------- 3. 蔚蓝海岸(海滨,顺时针):山间蛇形发卡 + 沿海长直道 ---------- */
  const ctrl3 = () => [].concat(
    [[220, 100], [330, 116], [440, 104], [540, 110]],
    arc(560, 155, 45, -90, 90, 22.5),
    [[480, 200], [400, 188], [320, 208]],
    arc(250, 245, 45, -90, -270, 22.5),
    [[320, 290], [420, 302], [520, 284], [580, 290]],
    arc(580, 360, 70, -90, 0, 22.5),
    [[662, 410], [650, 460], [640, 505]],
    arc(580, 540, 60, 0, 90, 22.5),
    [[500, 598], [420, 584], [340, 604], [250, 590], [160, 600]],
    arc(140, 540, 60, 90, 180, 22.5),
    [[80, 470], [64, 380], [84, 290], [64, 200]],
    arc(110, 155, 45, 180, 270, 22.5)
  );

  /* ---------- 4. 山区拉力(真·环绕雪顶高山盘山路,顺时针,海拔 22m~106m) ----------
   * 赛道环绕中央主峰(480,450, 峰高178m)盘旋攀升:
   * 南麓发车台地(22m) -> 西侧山腰蛇形爬坡(28m->88m) -> 北崖全景悬空盘山道(98m->106m,俯瞰山外-18m山谷湖泊与村庄)
   * -> 东北双阶发卡下坡(94m->44m) -> 东南冲刺回山脚(36m->22m) */
  const ctrl4 = () => [].concat(
    [[560, 780, 22], [440, 780, 22], [320, 775, 24]],
    arc(220, 680, 95, 90, 180, 22.5, 27, 42),
    [[118, 590, 50], [156, 500, 60], [102, 395, 73], [148, 290, 86]],
    arc(195, 195, 95, 175, 270, 22.5, 90, 98),
    [[295, 96, 102], [420, 118, 106], [560, 96, 102], [685, 118, 94]],
    arc(765, 190, 80, -90, 0, 22.5, 90, 80),
    [[855, 280, 73], [782, 368, 63], [790, 448, 55], [898, 495, 47], [888, 585, 38]],
    [[825, 675, 31], [735, 745, 25], [645, 776, 22]]
  );

  /* ---------- 5. 热带雨林(全新双高地雨林泻湖赛道,逆时针,海拔 6m~50m) ----------
   * 环抱翡翠泻湖(440,420): 南岸湖滨长堤(6m) -> 东侧盘升雨林树冠高台(16m->50m)
   * -> 北侧深林急降S弯(42m->10m) -> 西侧瀑布台地(16m->26m->6m) */
  const ctrl5 = () => [].concat(
    [[220, 645, 6], [360, 645, 6], [495, 638, 8]],
    [[625, 610, 16], [740, 520, 30], [792, 395, 44]],
    arc(715, 245, 95, 30, -105, 22.5, 46, 50),
    [[550, 130, 42], [435, 200, 32], [340, 128, 24], [215, 112, 16]],
    arc(145, 185, 72, -90, -180, 22.5, 14, 10),
    [[72, 295, 16], [136, 385, 26], [84, 485, 18]],
    arc(185, 580, 65, 180, 90, 22.5, 11, 6)
  );

  /* ---------- 6. 枫叶山谷(全新双岭峠道山路,逆时针,海拔 10m~60m) ----------
   * 山脚谷地出发(10m) -> 东岭红枫攀升(24m->60m) -> 北麓连环下坡漂移S弯(52m->16m)
   * -> 西岭金秋脊线翻越(20m->46m->16m) */
  const ctrl6 = () => [].concat(
    [[245, 692, 10], [400, 696, 10], [560, 686, 12]],
    [[710, 632, 24], [796, 502, 44], [770, 360, 60]],
    arc(685, 240, 90, 15, -100, 22.5, 60, 52),
    [[515, 115, 42], [430, 174, 30], [340, 115, 22], [205, 138, 16]],
    [[108, 212, 20], [88, 340, 36], [142, 445, 46], [82, 555, 30], [135, 646, 16]]
  );

  /* ---------- 7. 熔岩火山(全新火山口环崖赛道,逆时针,海拔 14m~74m) ----------
   * 南部玄武岩裂口起步(14m) -> 东翼攀登火山口高崖(32m->74m,俯瞰深陷10m熔岩湖)
   * -> 北环火山脊线起伏高速弯(72m->56m->64m) -> 西侧黑曜石之字下坡(56m->14m) */
  const ctrl7 = () => [].concat(
    [[300, 740, 14], [460, 742, 14], [610, 724, 18]],
    [[755, 648, 32], [842, 515, 52], [792, 390, 66], [835, 265, 74]],
    [[745, 165, 72], [615, 102, 64], [490, 152, 56], [355, 98, 62], [225, 128, 64]],
    [[125, 205, 54], [96, 310, 44], [154, 405, 34], [96, 505, 24], [148, 632, 16]]
  );

  const THEMES = {};

  THEMES.forest = {
    id: 'forest', dust: [0.55, 0.62, 0.35],
    sky: { zenith: [0.14, 0.40, 0.80], mid: [0.36, 0.66, 0.94], horizon: [0.80, 0.91, 0.98], ground: [0.34, 0.52, 0.25], haze: [1.0, 0.97, 0.88] },
    sunDir: [-0.50, 0.58, 0.64], fog: 0xcce8fa, fogDensity: 0.0005,
    hemi: [0xbcdcff, 0x7fa75a, 1.15], sun: [0xfff0d8, 3.1],
    ground: { base: '#63a63a', blades: ['#4e9a30', '#7bbd45', '#3f8a2c', '#8ac94f', '#5aa535', '#2f7a28'], blobs: ['rgba(110,170,50,0.18)', 'rgba(30,100,35,0.15)'], stripeL: '140,205,70', stripeD: '40,115,40' },
    terrain: { colA: 0x66ad3a, colB: 0x4f9a30, colDry: 0x9aa84e, colRock: 0x8d8a78, colSand: 0xe0cf93, dry: 0.55, hill: 150, hillBias: 0.34, rockLo: 40, rockHi: 75, seed: 2024 },
    water: { type: 'lake', dx: 14, dz: -150, r: 92, color: 0x2f9bdc, opacity: 0.9 },
    mountains: { cGreen: 0x5e8f4a, cDark: 0x4b7a3f, cRock: 0x8b8c88, cSnow: 0xf4f7fb, rockLo: 90, rockHi: 230, snowLo: 300, snowHi: 390, hMul: 1 },
    road: '#3d4047', rail: ['#e7e7e3', '#d9302a', '#e7e7e3', '#1f5fbf'],
    decor: {
      seed: 90210, treeP: 0.22,
      trees: [['pine', 0.46], ['broad', 0.40], ['autumn', 0.07], ['cherry', 0.07]],
      bushes: 2600, rocks: 700, rockScale: 1, rockColor: 0x8f8f8a, flowers: true,
      houses: { walls: [0xf4ead2, 0xf6d9a0, 0xe8cfc0, 0xf0f0ea, 0xcfe4f2], roofs: [0xc0392b, 0xa9442f, 0x8e3b2f, 0x3b6ea5, 0x7a4a2b], villages: 4 },
      turbines: 5, balloons: 2
    }
  };

  THEMES.canyon = {
    id: 'canyon', dust: [0.84, 0.62, 0.40],
    sky: { zenith: [0.16, 0.42, 0.80], mid: [0.46, 0.70, 0.93], horizon: [0.97, 0.90, 0.76], ground: [0.62, 0.42, 0.25], haze: [1.0, 0.86, 0.62] },
    sunDir: [-0.42, 0.66, 0.62], fog: 0xf0dcc0, fogDensity: 0.00058,
    hemi: [0xcfe2ff, 0xc08a58, 1.12], sun: [0xffe0b0, 3.35],
    ground: { base: '#c98f55', blades: ['#b97a43', '#d9a066', '#a86a38', '#e0b077', '#c4884e', '#9c6234'], blobs: ['rgba(235,180,110,0.20)', 'rgba(150,80,40,0.16)'], stripeL: '236,192,132', stripeD: '168,104,58' },
    terrain: { colA: 0xd8a066, colB: 0xc78850, colDry: 0xe8c58a, colRock: 0xa4502f, colSand: 0xeed6a2, dry: 0.5, hill: 200, hillBias: 0.30, rockLo: 22, rockHi: 62, seed: 777 },
    water: { type: 'none' },
    mountains: { cGreen: 0xc27a45, cDark: 0x9a5430, cRock: 0xcf6a40, cSnow: 0xe9bf90, rockLo: 60, rockHi: 200, snowLo: 99999, snowHi: 100000, hMul: 0.85 },
    road: '#47454a', rail: ['#efe9df', '#e8742a', '#efe9df', '#2a6fb3'],
    decor: {
      seed: 4242, treeP: 0.10, density: 0.55,
      trees: [['cactus', 0.46], ['dry', 0.34], ['palm', 0.05], ['bare', 0.15]],
      bushes: 2400, rocks: 1000, rockScale: 1.4, rockColor: 0xb36a43, flowers: false, buttes: 26,
      houses: { walls: [0xe6c590, 0xd9b27c, 0xeed3a4, 0xcf9f6c], roofs: [0xb4572f, 0x9c4a2a, 0xc2653a], villages: 3 },
      turbines: 0, balloons: 3
    }
  };

  THEMES.snow = {
    id: 'snow', dust: [0.95, 0.97, 1.0],
    sky: { zenith: [0.24, 0.46, 0.82], mid: [0.56, 0.75, 0.96], horizon: [0.90, 0.95, 1.0], ground: [0.84, 0.90, 0.96], haze: [1.0, 0.98, 0.94] },
    sunDir: [-0.46, 0.52, 0.72], fog: 0xe3edf8, fogDensity: 0.00072,
    hemi: [0xcfe0ff, 0xe3ecf6, 1.3], sun: [0xfff4e4, 2.85],
    ground: { base: '#e8eef5', blades: ['#dbe5f0', '#f5f9fd', '#cdd9e7', '#ffffff', '#e1eaf4', '#c3d1e2'], blobs: ['rgba(205,225,245,0.22)', 'rgba(150,176,208,0.18)'], stripeL: '255,255,255', stripeD: '165,192,224' },
    terrain: { colA: 0xf4f8fc, colB: 0xe1ebf5, colDry: 0xc8d6e6, colRock: 0x8d97a3, colSand: 0xcfe6f5, dry: 0.5, hill: 170, hillBias: 0.34, rockLo: 55, rockHi: 95, seed: 313 },
    water: { type: 'lake', dx: 40, dz: 20, r: 80, color: 0xaadcf0, opacity: 0.96, frozen: true },
    mountains: { cGreen: 0xa9bccf, cDark: 0x8398ae, cRock: 0x7f8893, cSnow: 0xffffff, rockLo: 80, rockHi: 200, snowLo: 110, snowHi: 200, hMul: 1.1 },
    road: '#3b3f47', rail: ['#e7edf3', '#2a6fb3', '#e7edf3', '#d9302a'],
    decor: {
      seed: 8128, treeP: 0.22,
      trees: [['snowpine', 0.58], ['bare', 0.22], ['pine', 0.14], ['snowbroad', 0.06]],
      bushes: 1500, rocks: 700, rockScale: 1, rockColor: 0xdfe6ee, flowers: false, snowfall: true,
      houses: { walls: [0xa8795a, 0x946a4a, 0xb88a66, 0x8a6244], roofs: [0xf4f7fb, 0xe4ecf4, 0xffffff], villages: 3 },
      turbines: 0, balloons: 1
    }
  };

  THEMES.coast = {
    id: 'coast', dust: [0.80, 0.76, 0.55],
    sky: { zenith: [0.10, 0.44, 0.90], mid: [0.34, 0.72, 0.99], horizon: [0.82, 0.94, 1.0], ground: [0.30, 0.56, 0.66], haze: [1.0, 0.97, 0.88] },
    sunDir: [-0.38, 0.62, 0.68], fog: 0xd0edfc, fogDensity: 0.00046,
    hemi: [0xc4e2ff, 0xd6cc9e, 1.2], sun: [0xfff4dc, 3.2],
    ground: { base: '#74b448', blades: ['#5fae3c', '#8cc957', '#4f9a35', '#9fd466', '#6bb540', '#3f9030'], blobs: ['rgba(130,190,60,0.20)', 'rgba(40,120,45,0.14)'], stripeL: '150,215,80', stripeD: '45,125,48' },
    terrain: { colA: 0x74b848, colB: 0x62a83f, colDry: 0xbcc468, colRock: 0x9a9684, colSand: 0xf0dda6, dry: 0.5, hill: 85, hillBias: 0.36, rockLo: 30, rockHi: 60, seed: 4096 },
    water: { type: 'sea', z: 745, wobble: [[0.011, 22], [0.031, 8]], color: 0x1b9fe0, opacity: 0.93 },
    mountains: { cGreen: 0x6fa055, cDark: 0x58894a, cRock: 0x8e918b, cSnow: 0xf4f7fb, rockLo: 80, rockHi: 220, snowLo: 99999, snowHi: 100000, hMul: 0.55, northOnly: true },
    road: '#41444b', rail: ['#f2f2ee', '#1f6fd0', '#f2f2ee', '#e8553d'],
    decor: {
      seed: 5150, treeP: 0.18, density: 0.9,
      trees: [['palm', 0.50], ['broad', 0.30], ['pine', 0.08], ['cherry', 0.12]],
      bushes: 2200, rocks: 500, rockScale: 1, rockColor: 0xa6a396, flowers: true, coast: true,
      houses: { walls: [0xffffff, 0xf8f4ea, 0xfdf1dc, 0xeaf4fb], roofs: [0x2a74c7, 0x1f5fbf, 0xd9573a, 0x2a74c7], villages: 4 },
      turbines: 3, balloons: 2
    }
  };

  THEMES.mountain = {
    id: 'mountain', dust: [0.76, 0.65, 0.48], roadStyle: 'gravel', wallStyle: 'stone',
    sky: { zenith: [0.14, 0.42, 0.86], mid: [0.38, 0.68, 0.95], horizon: [0.84, 0.92, 0.98], ground: [0.38, 0.45, 0.32], haze: [1.0, 0.97, 0.90] },
    sunDir: [-0.48, 0.62, 0.62], fog: 0xd9e9f5, fogDensity: 0.00030,
    hemi: [0xcce4ff, 0x767858, 1.22], sun: [0xfff3dc, 3.2],
    ground: { base: '#5f7d3a', blades: ['#4f6d31', '#758e46', '#6b6a44', '#869a50', '#48602c', '#8a7e56'], blobs: ['rgba(120,130,70,0.20)', 'rgba(55,75,35,0.18)'], stripeL: '146,162,92', stripeD: '68,86,44' },
    terrain: {
      mode: 'alpinePeak', peakCenter: [480, 450], peakH: 178, peakR: 345, valleyY: -18, farY: -19,
      colA: 0x627e3d, colB: 0x526b36, colDry: 0xa2935e, colRock: 0x7c7b75, colSand: 0xd4c292, colSnow: 0xf4f7fb,
      dry: 0.58, hill: 42, hillBias: 0.40, rockLo: 58, rockHi: 115, snowLo: 138, snowHi: 168, seed: 3141
    },
    water: { type: 'lake', dx: 40, dz: -570, r: 145, y: -15.5, color: 0x2688c8, opacity: 0.92 },
    mountains: { cGreen: 0x526b42, cDark: 0x3d5234, cRock: 0x7c7e7b, cSnow: 0xf6f9fc, rockLo: 70, rockHi: 190, snowLo: 260, snowHi: 350, hMul: 1.45 },
    road: '#7c6a54', rail: ['#e8e4d8', '#f2a81d', '#24272c', '#f2a81d'],
    decor: {
      seed: 19840, treeP: 0.25, density: 1.0,
      trees: [['pine', 0.62], ['autumn', 0.16], ['bare', 0.12], ['broad', 0.10]],
      bushes: 2400, rocks: 1200, rockScale: 1.45, rockColor: 0x7e7d78, flowers: false,
      clearOuterRim: true, noCliffGrandstands: true,
      houses: { walls: [0xe6d2b0, 0xd4ba94, 0xf2e4ca], roofs: [0x8c4428, 0x623b26, 0xa8422a], villages: 5, minH: -17, maxH: 18 },
      turbines: 4, balloons: 2
    }
  };

  THEMES.rainforest = {
    id: 'rainforest', dust: [0.32, 0.45, 0.25], roadStyle: 'wet', wallStyle: 'stone',
    sky: { zenith: [0.16, 0.48, 0.62], mid: [0.42, 0.70, 0.74], horizon: [0.74, 0.88, 0.85], ground: [0.18, 0.40, 0.20], haze: [0.85, 0.96, 0.92] },
    sunDir: [-0.36, 0.68, 0.63], fog: 0xa9cfc6, fogDensity: 0.00056,
    hemi: [0xc4ede4, 0x3f7036, 1.25], sun: [0xfff6e0, 2.75],
    ground: { base: '#2c7830', blades: ['#1f6024', '#388e3a', '#1a5220', '#48a444', '#266d2a', '#16461b'], blobs: ['rgba(56,142,58,0.22)', 'rgba(18,74,24,0.20)'], stripeL: '68,158,64', stripeD: '20,76,28' },
    terrain: {
      mode: 'basin', baseY: 2, farY: 0,
      colA: 0x2d7b31, colB: 0x216426, colDry: 0x528d38, colRock: 0x5d6a5c, colSand: 0xbcae78,
      dry: 0.35, hill: 145, hillBias: 0.32, rockLo: 36, rockHi: 74, seed: 5512
    },
    water: { type: 'lake', dx: 10, dz: 35, r: 105, y: 0.2, color: 0x168f88, opacity: 0.92 },
    mountains: { cGreen: 0x2a6634, cDark: 0x1d4d27, cRock: 0x5e6b62, cSnow: 0x9ab5a8, rockLo: 110, rockHi: 260, snowLo: 99999, snowHi: 100000, hMul: 0.95 },
    road: '#2c3238', rail: ['#e8ece8', '#1f9d60', '#e8ece8', '#f2b824'],
    decor: {
      seed: 60606, treeP: 0.30, density: 1.25,
      trees: [['jungle', 0.50], ['palm', 0.34], ['broad', 0.16]],
      bushes: 3400, rocks: 650, rockScale: 1.15, rockColor: 0x5f6b5c, flowers: true, rainfall: true,
      houses: { walls: [0xb48a5c, 0xc9a272, 0x9c7448], roofs: [0x6e4f28, 0x8a6434], villages: 2, minH: 1, maxH: 38 },
      turbines: 0, balloons: 1
    }
  };

  THEMES.autumn = {
    id: 'autumn', dust: [0.78, 0.56, 0.30], wallStyle: 'stone',
    sky: { zenith: [0.18, 0.38, 0.72], mid: [0.54, 0.68, 0.88], horizon: [0.96, 0.84, 0.68], ground: [0.52, 0.42, 0.24], haze: [1.0, 0.85, 0.62] },
    sunDir: [-0.52, 0.48, 0.70], fog: 0xf0d9bd, fogDensity: 0.00046,
    hemi: [0xffdfc2, 0x8c6838, 1.18], sun: [0xffd599, 3.2],
    ground: { base: '#87833a', blades: ['#9c8e3a', '#b67d34', '#727430', '#cb983a', '#7e6c32', '#646628'], blobs: ['rgba(204,132,48,0.22)', 'rgba(98,82,34,0.18)'], stripeL: '192,158,68', stripeD: '104,88,36' },
    terrain: {
      mode: 'basin', baseY: 4, farY: 1,
      colA: 0x89843b, colB: 0x746f32, colDry: 0xc98a3b, colRock: 0x7c7468, colSand: 0xdec48a,
      dry: 0.68, hill: 165, hillBias: 0.33, rockLo: 38, rockHi: 74, seed: 8821
    },
    water: { type: 'lake', dx: 15, dz: 30, r: 92, y: 2.0, color: 0x3b84b8, opacity: 0.9 },
    mountains: { cGreen: 0x8b6838, cDark: 0x6a4b2c, cRock: 0x887d72, cSnow: 0xf4ece2, rockLo: 95, rockHi: 230, snowLo: 310, snowHi: 400, hMul: 1.05 },
    road: '#3e3d44', rail: ['#f4efe6', '#d94826', '#f4efe6', '#e69d24'],
    decor: {
      seed: 73109, treeP: 0.26, density: 1.1,
      trees: [['maple', 0.44], ['autumn', 0.38], ['pine', 0.18]],
      bushes: 2500, rocks: 680, rockScale: 1.05, rockColor: 0x847b70, flowers: false, leafFall: true,
      houses: { walls: [0xf0e0c6, 0xe4cca8, 0xd8b88c], roofs: [0xa63c28, 0x804224, 0xc45e28], villages: 3, minH: 3, maxH: 38 },
      turbines: 0, balloons: 2
    }
  };

  THEMES.volcano = {
    id: 'volcano', dust: [0.35, 0.30, 0.28], wallStyle: 'basalt',
    sky: { zenith: [0.18, 0.20, 0.34], mid: [0.46, 0.34, 0.38], horizon: [0.92, 0.58, 0.40], ground: [0.20, 0.14, 0.12], haze: [1.0, 0.56, 0.26] },
    sunDir: [-0.44, 0.46, 0.77], fog: 0xd99b76, fogDensity: 0.00055,
    hemi: [0xffcaa6, 0x463434, 1.12], sun: [0xffb478, 3.1],
    ground: { base: '#383437', blades: ['#474145', '#2a272a', '#56423d', '#3b3538', '#221f22', '#644438'], blobs: ['rgba(96,54,38,0.24)', 'rgba(20,18,22,0.26)'], stripeL: '92,72,62', stripeD: '34,30,34' },
    terrain: {
      mode: 'caldera', craterCenter: [460, 415], craterR: 155, craterY: -16, rimH: 98, farY: -2,
      colA: 0x3a3638, colB: 0x2b282b, colDry: 0x5c3e32, colRock: 0x1f1d20, colSand: 0x8a3418,
      dry: 0.5, hill: 90, hillBias: 0.35, rockLo: 24, rockHi: 68, seed: 6667
    },
    water: { type: 'lake', dx: -6, dz: -7, r: 138, y: -10.0, color: 0xff4500, emissive: 0xff3300, emissiveIntensity: 0.9, opacity: 0.98 },
    mountains: { cGreen: 0x3b3336, cDark: 0x272225, cRock: 0x211e22, cSnow: 0xff6224, rockLo: 40, rockHi: 150, snowLo: 99999, snowHi: 100000, hMul: 1.2 },
    road: '#2e3036', rail: ['#252528', '#ff5722', '#252528', '#ffb300'],
    decor: {
      seed: 99901, treeP: 0.09, density: 0.5,
      trees: [['bare', 0.72], ['dry', 0.28]],
      bushes: 1100, rocks: 1200, rockScale: 1.5, rockColor: 0x3c383d, flowers: false, embers: true,
      buttes: 18, butteColors: [0x2a272b, 0x39343a, 0x222024, 0x4b3834, 0x2e2a2f, 0x1c1a1e],
      houses: { walls: [0x4a4448], roofs: [0x2b2628], villages: 0 },
      turbines: 0, balloons: 0
    }
  };

  const list = [
    { id: 'forest', name: '翠谷公园', en: 'GREEN VALLEY', desc: '森林、湖泊与樱花,经典混合赛道', ctrl: ctrl0, start: [340, 60], theme: THEMES.forest, tag: '均衡' },
    { id: 'canyon', name: '赤岩峡谷', en: 'RED CANYON', desc: '红岩沙漠,高速长弯加双发卡', ctrl: ctrl1, start: [340, 700], theme: THEMES.canyon, tag: '高速' },
    { id: 'snow', name: '雪岭盘山', en: 'SNOW PASS', desc: '雪山盘道,连环发卡考验刹车', ctrl: ctrl2, start: [120, 270], theme: THEMES.snow, tag: '技术' },
    { id: 'coast', name: '蔚蓝海岸', en: 'AZURE COAST', desc: '山海之间,蛇形弯与沿海长直道', ctrl: ctrl3, start: [260, 108], theme: THEMES.coast, tag: '风景' },
    { id: 'mountain', name: '山区拉力', en: 'ALPINE RALLY', desc: '真3D环山砂石盘道!攀登百米悬崖公路俯瞰山外湖谷风光', ctrl: ctrl4, start: [480, 780], theme: THEMES.mountain, tag: '环山3D' },
    { id: 'rainforest', name: '热带雨林', en: 'RAINFOREST', desc: '立体双高台湿滑雨林赛道,纵贯翡翠泻湖长堤与密林S弯', ctrl: ctrl5, start: [280, 645], theme: THEMES.rainforest, tag: '雨林3D' },
    { id: 'autumn', name: '枫叶山谷', en: 'AUTUMN PASS', desc: '双岭秋山峠道,红枫落叶中飞驰连续下坡漂移发卡弯', ctrl: ctrl6, start: [310, 695], theme: THEMES.autumn, tag: '秋山3D' },
    { id: 'volcano', name: '熔岩火山', en: 'VOLCANO RIDGE', desc: '74米高火山口环崖赛道,俯瞰百米下沉炙热熔岩湖与黑曜石弯', ctrl: ctrl7, start: [360, 740], theme: THEMES.volcano, tag: '火山3D' }
  ];

  const Maps = {
    list, THEMES, current: 0,
    buildTrack(idx) {
      const m = list[idx];
      Maps.current = idx;
      return G.Track.build(m.ctrl(), m.start);
    }
  };
  G.Maps = Maps;
})(typeof window !== 'undefined' ? window : globalThis);
