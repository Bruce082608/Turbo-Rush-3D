/* ============================================================
 *  主程序:渲染循环、输入、比赛流程(竞速赛 / 淘汰赛)、地图切换、道具、相机、HUD、特效联动
 * ============================================================ */
(function () {
  'use strict';
  const G = window.G, Ph = G.Phys, P = Ph.P, U = G.Utils, Track = G.Track, Audio = G.Audio, Radio = G.Radio, Items = G.Items, Maps = G.Maps;
  const $ = (id) => document.getElementById(id);
  const clamp = U.clamp, wrapAngle = Ph.wrapAngle;

  const ROSTER = [
    { name: '闪电·雷', color: 0x1e88e5, skill: 1.00, num: 7,  model: 'f1' },
    { name: '魔王·凯', color: 0x8e24aa, skill: 0.96, num: 13, model: 'lmp' },
    { name: '影子',    color: 0x00897b, skill: 0.93, num: 9,  model: 'gt3' },
    { name: '黑豹',    color: 0x37474f, skill: 0.91, num: 27, model: 'f1' },
    { name: '小雨',    color: 0xfdd835, skill: 0.89, num: 22, model: 'rally' },
    { name: '红狐',    color: 0xff7043, skill: 0.86, num: 31, model: 'muscle' },
    { name: '极光',    color: 0x26c6da, skill: 0.84, num: 55, model: 'lmp' },
    { name: '老K',     color: 0x2fa84f, skill: 0.83, num: 5,  model: 'gt3' },
    { name: '阿飞',    color: 0xfb8c00, skill: 0.79, num: 88, model: 'f1' },
    { name: '烈马',    color: 0xd84315, skill: 0.78, num: 66, model: 'muscle' },
    { name: '米娜',    color: 0x00acc1, skill: 0.76, num: 17, model: 'lmp' },
    { name: '大熊',    color: 0x6d4c41, skill: 0.73, num: 44, model: 'muscle' },
    { name: '风行者',  color: 0x7cb342, skill: 0.71, num: 11, model: 'rally' },
    { name: '小白',    color: 0xcfd8dc, skill: 0.70, num: 2,  model: 'rally' },
    { name: '菜鸟·豆', color: 0xf06292, skill: 0.67, num: 99, model: 'gt3' }
  ];
  // 自定义对手名字:rid = 名单序号,defName = 默认名;自定义名保存在 localStorage(空字符串 = 使用默认名)
  ROSTER.forEach((r, i) => { r.rid = i; r.defName = r.name; });
  const RIVAL_KEY = 'turborush_rival_names', RIVAL_NAME_MAX = 8;
  const cleanRivalName = (v) => String(v || '').replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, RIVAL_NAME_MAX);
  (function loadRivalNames() {
    try {
      const a = JSON.parse(localStorage.getItem(RIVAL_KEY) || 'null');
      if (Array.isArray(a)) a.forEach((n, i) => { const v = cleanRivalName(n); if (ROSTER[i] && v) ROSTER[i].name = v; });
    } catch (e) { /* ignore */ }
  })();
  const RACE_IDX = [0, 1, 2, 4, 7, 10, 13];           // 竞速赛:7 名对手(强弱分布均匀)
  const ELIM_IDX = [0, 1, 2, 4, 5, 7, 8, 10, 11, 13, 14]; // 淘汰赛:11 名对手 (12 人同场)
  const PLAYER_COLORS = [0xe8261c, 0xf2f2f2, 0x20242c, 0xff5fa2, 0x13c4b5, 0xffb020];
  const PLAYER_COLOR_NAMES = ['竞速红', '珍珠白', '曜石黑', '樱花粉', '碧波青', '琥珀金'];
  const DIFF_NAMES = ['休闲', '标准', '高手', '极限', '地狱'];
  const ALT_AI_COLORS = [0x3949ab, 0x7cb342, 0x5d4037, 0x00bcd4, 0xab47bc];
  const DIFFS = Ph.DIFFS;
  const ELIM = { first: 26, interval: 15, intervalLate: 12, keep: 3 };

  const state = {
    mode: 'boot',           // boot | menu | countdown | racing | finished
    menuTab: 'lobby',       // lobby | tracks | race | garage | guide
    garageCam: 'orbit',     // orbit | front | side | rear
    raceMode: 'race',       // race 竞速赛 | elim 淘汰赛 | qual 晋级赛
    transmission: 'at',     // at 自动挡 | mt 手动挡
    map: 0, randomMap: true, setupFlow: false, lastRandMap: null, laps: 3, diff: 2, colorIdx: 0, carModel: 'gt3', items: true,
    cheatInfNitro: false, cheatSpeedCapOn: false, cheatSpeedCapKmh: 300,
    time: 0, raceTime: 0, cd: 0, paused: false, cam: 0,
    finishedAt: 0, resultsShown: false, showFps: false, spectate: false, spectateId: -1,
    lapsEff: 3, loading: false,
    elim: { timer: 0, count: 0, sprint: false, order: [] },
    qual: { round: 1, cut: 8, roster: null, nextRoster: null, usedMaps: [] }
  };

  let renderer, scene, camera, world, itemVis, cars = [], player = null, controls = null;
  let smoke, fire, sparks, skid, speedLines, cockpit = null, ckHidden = null, ckColor = -1, hudGauge = null;
  let hudCache = {};
  const keys = { up: false, down: false, left: false, right: false, drift: false, nitro: false, lookLeft: false, lookRight: false, lookBack: false };
  function clearDrivingKeys() {
    for (const k in keys) keys[k] = false;
    if (controls) controls.clearTouch();
  }
  const touch = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false, lookBack: false, steerVal: 0 };
  const headLook = { yaw: 0 };
  const cam = { yaw: 0, off: new THREE.Vector3(), fov: 60, shake: 0, orbit: 0, pos: new THREE.Vector3() };
  const mouseCam = {
    down: false, pointerId: -1, lastX: 0, lastY: 0,
    yaw: 0, pitch: 0, yawT: 0, pitchT: 0,
    zoom: 1, zoomT: 1, idle: 9, blend: 0,
    menuPitch: 0, menuPitchT: 0, menuZoom: 1, menuZoomT: 1
  };
  function resetMouseCam(snap) {
    mouseCam.yawT = 0; mouseCam.pitchT = 0; mouseCam.zoomT = 1; mouseCam.idle = 9;
    if (snap) { mouseCam.yaw = 0; mouseCam.pitch = 0; mouseCam.zoom = 1; mouseCam.blend = 0; }
  }
  const CHEAT_KEY = 'turborush_cheats';
  (function loadCheats() {
    try {
      const d = JSON.parse(localStorage.getItem(CHEAT_KEY) || 'null');
      if (d && typeof d === 'object') {
        state.cheatInfNitro = Boolean(d.infNitro);
        state.cheatSpeedCapOn = Boolean(d.speedCapOn);
        const kmh = Math.round(Number(d.speedCapKmh));
        if (isFinite(kmh)) state.cheatSpeedCapKmh = clamp(kmh, 100, 300);
      }
    } catch (e) { /* ignore */ }
  })();
  function saveCheats() {
    try {
      localStorage.setItem(CHEAT_KEY, JSON.stringify({
        infNitro: Boolean(state.cheatInfNitro),
        speedCapOn: Boolean(state.cheatSpeedCapOn),
        speedCapKmh: clamp(Math.round(Number(state.cheatSpeedCapKmh) || 300), 100, 300)
      }));
    } catch (e) { /* ignore */ }
  }
  function applyPlayerCheats(c) {
    const tgt = c || player;
    if (!tgt || !tgt.isPlayer) return;
    tgt.infiniteNitro = Boolean(state.cheatInfNitro);
    if (tgt.infiniteNitro) { tgt.nitro = 1; tgt.nitroLock = false; }
    if (state.cheatSpeedCapOn) {
      const capKmh = clamp(Math.round(Number(state.cheatSpeedCapKmh) || 300), 100, 300);
      const capMs = capKmh / 3.6;
      tgt.speedCapMs = capMs;
      tgt.topFactor = capMs / P.MAX_SPEED;
      tgt.accFactor = capKmh > 248 ? 1 + ((capKmh - 248) / 248) * 0.85 : 1;
    } else {
      tgt.speedCapMs = 0;
      tgt.topFactor = 1;
      tgt.accFactor = 1;
    }
  }

  let bestLapAll = 0;
  const bestKey = () => 'turborush_best_' + Maps.list[state.map].id;
  function loadBest() { bestLapAll = 0; try { bestLapAll = parseFloat(localStorage.getItem(bestKey()) || '0') || 0; } catch (e) { /* ignore */ } }

  /* ---------------- 初始化 ---------------- */
  function init() {
    const canvas = $('game');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(60, 1, 0.4, 4500);
    scene.add(camera);

    smoke = new G.Particles(scene, 520, false, false);
    fire = new G.Particles(scene, 460, true, true);
    sparks = new G.Particles(scene, 360, true, true);
    skid = new G.SkidMarks(scene, 2600);
    speedLines = new G.SpeedLines($('fx'));
    cockpit = G.buildCockpit();

    controls = G.Controls ? G.Controls.create({
      state,
      touch,
      getPlayer: () => player,
      showMsg,
      onAction: (act) => {
        if (act === 'audioInit') { Audio.init && Audio.init(); return; }
        if (act === 'item') { usePlayerItem(); return; }
        if (act === 'shiftDown') { doManualShift(-1); return; }
        if (act === 'shiftUp') { doManualShift(1); return; }
        if (act === 'cam') {
          state.cam = (state.cam + 1) % 3;
          resetMouseCam(true);
          showMsg(['追尾视角', '远景视角', '驾驶舱视角'][state.cam], 'info', 900);
          return;
        }
        if (act === 'reset') { if (player && state.mode === 'racing' && !player.out) resetPlayer(); return; }
        if (act === 'pause') {
          if (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished') setPause(!state.paused);
          return;
        }
        if (act === 'editorOpen' || act === 'kbModalOpen') {
          if (state.mode === 'menu') $('menu').classList.add('hidden');
          if (state.paused) $('pause').classList.add('hidden');
          return;
        }
        if (act === 'editorClose' || act === 'kbModalClose') {
          if (state.mode === 'menu') $('menu').classList.remove('hidden');
          if (state.paused) $('pause').classList.remove('hidden');
          return;
        }
        if (act === 'keybindsChanged') { syncControlHints(); return; }
      }
    }) : null;
    if (controls && controls.isMobileDevice()) Q.level = 2;

    buildUI();
    if (Radio) {
      Radio.init();
      Radio.onChange(onRadioChange);
    }
    Audio.init && Audio.init();
    syncAudioUI();
    if (controls) controls.init();
    onResize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
    bindInput();
    const initIdx = Math.floor(Math.random() * Maps.list.length);
    loadMap(initIdx, true);
    enterMenu();
    $('loading').classList.add('hidden');
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (cockpit) { cockpit.camera.aspect = w / h; cockpit.camera.updateProjectionMatrix(); }
    speedLines.resize(w, h);
    if (controls) controls.onResize();
  }

  /* ---------------- 地图加载(整体释放旧场景再生成新场景) ---------------- */
  function loadMap(idx, first) {
    state.loading = true;
    for (const c of cars) { scene.remove(c.model.group); c.model.dispose(); }
    cars = []; player = null; ckHidden = null;
    if (world) { world.dispose(); world = null; }
    Maps.buildTrack(idx);
    state.map = idx;
    const theme = Maps.list[idx].theme;
    world = G.buildWorld(scene, renderer, theme);
    world.camera = camera;
    if (cockpit) cockpit.setEnv(world.envMap);
    G.buildDecor(scene, renderer, world, theme);
    Items.build(U.RNG(1000 + idx * 17));
    Items.enabled = state.items;
    itemVis = G.ItemVis(world, Items, world.envMap);
    itemVis.group.visible = state.items;
    buildMinimap();
    skid.clear();
    loadBest();
    createCars();
    if (!first) applyQuality();
    if ((state.mode === 'boot' || state.mode === 'menu') && player) {
      menuCamera(0);
      syncModels(0, true);
    }
    freezeStatic(world.root, itemVis.group);
    world._forceCull = true;
    state.loading = false;
    warmupRenderer();
  }

  /** 静态物体冻结本地矩阵:赛道 / 地形 / 装饰大多永远不动,无需每次渲染重算 compose()。
   *  会被动画的物体在创建处标记 userData.dyn = true(天空/云/太阳/旗帜/风车/热气球/船),道具可视化整组跳过。
   *  动态父节点下的静态子节点仍会随父级更新 matrixWorld,只是不再重算自身局部矩阵。 */
  function freezeStatic(root, skip) {
    root.updateMatrixWorld(true);
    (function walk(o) {
      if (o === skip) return;
      if (!o.userData.dyn && !o.isLight && !o.isCamera) { o.updateMatrix(); o.matrixAutoUpdate = false; }
      for (const c of o.children) walk(c);
    })(root);
  }

  /** 预热渲染器:异步预编译当前地图的全部材质(包括暂时不可见的氮气火焰 / 护盾 / 道具等),
   *  以及驾驶舱场景的着色器、贴图与后视镜渲染目标。利用 KHR_parallel_shader_compile 在后台并行编译,不阻塞主线程。 */
  let warmGen = 0;
  function warmupRenderer() {
    const gen = ++warmGen;
    try {
      const jobs = [];
      if (renderer.compileAsync) jobs.push(renderer.compileAsync(scene, camera)); else renderer.compile(scene, camera);
      if (cockpit) jobs.push(cockpit.warmup(renderer));
      return Promise.all(jobs).then(() => primePrograms(gen)).catch((e) => console.warn('warmup', e));
    } catch (e) { console.warn('warmup', e); return Promise.resolve(); }
  }

  /** compileAsync 只保证着色器“编译 / 链接完成”;three.js 在每个程序第一次被使用时还要同步做
   *  getProgramInfoLog / getShaderInfoLog 检查 + uniform / attribute 反射,Chrome 上每个程序要阻塞 4~6ms。
   *  以前这些开销全部堆在“比赛第一帧(约 30 个程序)”和“第一次切到驾驶舱(约 10 个程序)”那一帧,造成明显卡顿。
   *  这里在编译完成后,利用空闲时间分片(每片 ≤ 6ms)提前完成首次使用,最后再离屏预渲染一次驾驶舱。 */
  function primePrograms(gen) {
    const list = renderer.info.programs.slice();
    let i = 0;
    const step = () => {
      if (gen !== warmGen) return;                                   // 期间切换了地图:由新一轮预热接手
      const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < 6) {
        const p = list[i++];
        if (p.program && !p.__primed) { p.getUniforms(); p.getAttributes(); p.__primed = true; }
      }
      if (i < list.length) { setTimeout(step, 16); return; }
      if (cockpit && !cockpit.active) {
        try {
          // 后视镜视角:从玩家发车位向后看渲染一次世界,提前上传车后方物体的几何体(否则第一次切到驾驶舱时集中上传)
          if (player) { cockpit.mirror.tick = 0; renderMirror(player); }
          cockpit.prerender(renderer);
        } catch (e) { console.warn('cockpit prerender', e); }
      }
    };
    setTimeout(step, 16);
  }

  /** 带加载提示的异步切换(给浏览器一帧时间先把提示画出来) */
  function switchMap(idx) {
    if (state.loading || idx === state.map) return;
    const t = $('loadTxt'); t.textContent = `正在生成「${Maps.list[idx].name}」…`; t.style.color = '';
    $('loading').classList.remove('hidden');
    state.loading = true;
    requestAnimationFrame(() => setTimeout(() => {
      try { loadMap(idx); enterMenu(true); } catch (e) { console.error(e); t.textContent = '地图生成失败:' + e.message; t.style.color = '#ff8a8a'; return; }
      $('loading').classList.add('hidden');
      refreshMapCards();
    }, 40));
  }

  /* ---------------- 赛车创建 & 晋级赛工具 ---------------- */
  function qualCut(n) { return n <= 2 ? 1 : Math.floor(n / 2); }
  function qualStageName(n, round) {
    if (n <= 2) return '1v1 冠军决赛';
    if (n === 4) return '半决赛 · 4 进 2';
    return `第 ${round} 场 · ${n} 进 ${qualCut(n)}`;
  }
  function resetQualTournament() {
    state.qual = { round: 1, cut: 8, roster: null, nextRoster: null, usedMaps: [] };
  }
  function carsKey() {
    return `${state.raceMode}:${state.colorIdx}:${state.carModel}:${state.map}:${state.raceMode === 'qual' ? state.qual.round : 0}`;
  }
  function carCount() { return state.raceMode === 'qual' ? 16 : state.raceMode === 'elim' ? 12 : 8; }
  function createCars() {
    for (const c of cars) { scene.remove(c.model.group); c.model.dispose(); }
    cars = []; ckHidden = null;
    const pcol = PLAYER_COLORS[state.colorIdx];
    let order;
    if (state.raceMode === 'qual' && state.qual.roster && state.qual.roster.length >= 2) {
      order = state.qual.roster.map(r => r.isPlayer ? 'P' : Object.assign({}, r));
      state.qual.cut = qualCut(order.length);
    } else {
      const idxs = state.raceMode === 'qual' ? ROSTER.map((_, i) => i) : state.raceMode === 'elim' ? ELIM_IDX : RACE_IDX;
      const ai = idxs.map(i => Object.assign({}, ROSTER[i])).sort((a, b) => b.skill - a.skill);
      const near = (a, b) => { const ca = new THREE.Color(a), cb = new THREE.Color(b); return Math.hypot(ca.r - cb.r, ca.g - cb.g, ca.b - cb.b) < 0.28; };
      let alt = 0;
      for (const r of ai) if (near(r.color, pcol)) r.color = ALT_AI_COLORS[alt++ % ALT_AI_COLORS.length];
      // 发车顺序:水平高的靠前,玩家在中后段
      const pSlot = state.raceMode === 'qual' ? 10 : state.raceMode === 'elim' ? 7 : 5;
      order = ai.slice(); order.splice(pSlot, 0, 'P');
      if (state.raceMode === 'qual') { state.qual.round = 1; state.qual.cut = qualCut(order.length); }
    }
    order.forEach((r, slot) => {
      let c;
      if (r === 'P') {
        c = Ph.createCar({ id: slot, name: '你', color: pcol, isPlayer: true, num: 1, carModel: state.carModel });
        player = c;
      } else {
        c = Ph.createCar({ id: slot, name: r.name, color: r.color, num: r.num, carModel: r.model || 'gt3' });
        c.rosterSkill = r.skill; c.rid = r.rid;
      }
      c.model = G.buildCarModel(c.color, c.num || 1, world.envMap, c.carModel);
      c.skin = { smokeAcc: 0, driftAcc: 0, flameAcc: 0, rollS: 0, pitchS: 0, vfPrev: 0, steerVis: 0, stunAcc: 0 };
      scene.add(c.model.group);
      cars.push(c);
    });
    state.carsKey = carsKey();
    resetRace();
    syncModels(0, true);
  }

  function activeCars() { return cars.filter(c => !c.out); }

  function resetRace() {
    const diff = DIFFS[state.diff];
    cars.forEach((c, slot) => {
      Ph.placeOnGrid(c, slot);
      c.hit = 0; c.wallHit = 0; c.finished = false; c.crossed = false; c.rank = slot + 1;
      c.nitro = c.isPlayer ? 0.4 : 0.35;
      c.out = false; c.outRound = 0; c.item = null; c.itemReady = 0; c.itemDelay = 0; c.itemWait = 0;
      c.stunT = c.slowT = c.turboT = c.shieldT = c.recoverT = 0; c.padCd = 0; c.hitBy = null;
      if (c.model) c.model.group.visible = true;
      c.ai = null; c.yawFactor = 1; c.topFactor = 1; c.accFactor = 1;
      c.manual = Boolean(c.isPlayer && state.transmission === 'mt');
      c.gear = 1; c.shiftCutT = 0; c.shiftDir = 0; c.shiftSeq = 0; c._pendingShiftEvt = 0; c._neutralHintAt = 0;
      if (c.isPlayer) applyPlayerCheats(c);
      else Ph.makeAI(c, c.rosterSkill, diff);
    });
    headLook.yaw = 0;
    Audio.resetBox && Audio.resetBox();
    state.raceTime = 0; state.finishedAt = 0; state.resultsShown = false; state.spectate = false; state.spectateId = -1;
    state.lapsEff = state.raceMode === 'elim' ? 999 : state.laps;
    state.elim = { timer: ELIM.first, count: 0, sprint: false, order: [], total: cars.length };
    Items.reset();
    if (skid) skid.clear();
    $('outbox').classList.add('hidden');
    $('hud').classList.remove('spec');
  }

  /* ---------------- UI ---------------- */
  const mapMeta = [];
  function buildMapMeta() {
    mapMeta.length = 0;
    for (const m of Maps.list) {
      const raw = m.ctrl();
      const ctrl = raw.filter((p, i, arr) => i === 0 || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 1);
      const curve = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(p[0], p[2] || 0, p[1])), true, 'centripetal');
      curve.arcLengthDivisions = 4000;
      const lengthKm = (curve.getLength() / 1000).toFixed(2);
      const N = 96;
      const pts = [];
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      for (let i = 0; i < N; i++) {
        const p = curve.getPointAt(i / N);
        pts.push(p);
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
      }
      const W = 180, H = 120, pad = 14;
      const spanX = Math.max(1, maxX - minX), spanZ = Math.max(1, maxZ - minZ);
      const sc = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
      const ox = (W - spanX * sc) / 2 - minX * sc, oz = (H - spanZ * sc) / 2 - minZ * sc;
      const d = pts.map((p, i) => (i ? 'L' : 'M') + (p.x * sc + ox).toFixed(1) + ',' + (p.z * sc + oz).toFixed(1)).join(' ') + ' Z';
      // 寻找最接近 m.start 的采样点作为起跑点标记
      let sp = pts[0], bd = 1e18;
      if (m.start) {
        for (const p of pts) {
          const dd = (p.x - m.start[0]) ** 2 + (p.z - m.start[1]) ** 2;
          if (dd < bd) { bd = dd; sp = p; }
        }
      }
      mapMeta.push({
        lengthKm,
        svgPath: d,
        startPt: { x: (sp.x * sc + ox).toFixed(1), y: (sp.z * sc + oz).toFixed(1) }
      });
    }
  }

  function getMapPreview(id) {
    return (G.MAP_PREVIEWS && G.MAP_PREVIEWS[id]) || '';
  }

  const MENU_TABS = ['lobby', 'tracks', 'race', 'garage', 'guide'];
  function activeUiOverlay() {
    if ($('results') && !$('results').classList.contains('hidden')) return 'results';
    if ($('outbox') && !$('outbox').classList.contains('hidden')) return 'outbox';
    if (state.paused) return 'pause';
    if (state.mode === 'menu') return 'menu';
    return null;
  }
  function getNavItems(ui) {
    let root = null;
    if (ui === 'results') root = $('results');
    else if (ui === 'outbox') root = $('outbox');
    else if (ui === 'pause') root = $('pause');
    else if (ui === 'menu') root = $('menu');
    if (!root) return [];
    const sel = ui === 'menu'
      ? '.m-topbar button:not(.hidden), .m-view.active button:not(.hidden), .m-view.active .mcard'
      : 'button:not(.hidden)';
    return [...root.querySelectorAll(sel)].filter((el) => {
      if (el.disabled || el.closest('.hidden')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }
  function focusDefaultUi(ui, showRing) {
    let target = null;
    if (ui === 'results') {
      const nb = $('nextRoundBtn');
      target = (nb && !nb.classList.contains('hidden')) ? nb : $('againBtn');
    } else if (ui === 'outbox') {
      target = $('outWatch');
    } else if (ui === 'pause') {
      target = $('resumeBtn');
    } else if (ui === 'menu') {
      const tab = state.menuTab || 'lobby';
      if (tab === 'lobby') target = $('startBtn');
      else if (tab === 'tracks') target = (state.setupFlow || state.randomMap) ? $('tracksNextBtn') : (document.querySelector('#mapCards .mcard.sel') || $('tracksNextBtn'));
      else if (tab === 'race') target = state.setupFlow ? $('raceNextBtn') : document.querySelector('#segMode button.sel');
      else if (tab === 'garage') target = state.setupFlow ? $('garageStartBtn') : document.querySelector('#modelCards .mcar.sel');
      else if (tab === 'guide') target = document.querySelector('.m-view[data-view="guide"] .m-back-lobby');
    }
    if (!target || target.closest('.hidden')) target = getNavItems(ui)[0] || null;
    if (showRing) document.body.classList.add('kb-nav');
    if (target) target.focus({ preventScroll: true });
    return target;
  }
  function moveMenuFocus(ui, dx, dy) {
    const items = getNavItems(ui);
    if (!items.length) return;
    document.body.classList.add('kb-nav');
    const cur = document.activeElement;
    const curIdx = items.indexOf(cur);
    if (curIdx === -1) { focusDefaultUi(ui, true); return; }
    if (ui !== 'menu' && dx !== 0) {
      const next = items[(curIdx + (dx > 0 ? 1 : -1) + items.length) % items.length];
      next.focus({ preventScroll: true });
      return;
    }
    const cr = cur.getBoundingClientRect();
    const cx = cr.left + cr.width * 0.5, cy = cr.top + cr.height * 0.5;
    let best = null, bestScore = 1e18;
    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      const ex = r.left + r.width * 0.5, ey = r.top + r.height * 0.5;
      const vx = ex - cx, vy = ey - cy;
      if (dx && vx * dx <= 4) continue;
      if (dy && vy * dy <= 4) continue;
      const primary = dx ? Math.abs(vx) : Math.abs(vy);
      const perp = dx ? Math.abs(vy) : Math.abs(vx);
      const score = primary + perp * 2.6;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) {
      best.focus({ preventScroll: true });
      if (best.scrollIntoView) best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function setMenuTab(tab) {
    state.menuTab = tab;
    const menuEl = $('menu');
    if (menuEl) menuEl.classList.toggle('menu--panel', tab === 'tracks' || tab === 'race' || tab === 'guide');
    document.querySelectorAll('.m-tabs button[data-tab]').forEach((b) => {
      b.classList.toggle('sel', b.dataset.tab === tab);
    });
    document.querySelectorAll('.m-view[data-view]').forEach((v) => {
      v.classList.toggle('active', v.dataset.view === tab);
    });
    if (tab === 'garage') {
      mouseCam.menuZoomT = 0.94;
      mouseCam.menuPitchT = 0.14;
      setGarageCam(state.garageCam || 'orbit', true);
    } else if (tab === 'lobby') {
      state.setupFlow = false;
      state.garageCam = 'orbit';
      mouseCam.menuZoomT = 1.0;
      mouseCam.menuPitchT = 0;
    }
    refreshLobbySummary();
    if (state.mode === 'menu') {
      const keepRing = document.body.classList.contains('kb-nav');
      requestAnimationFrame(() => focusDefaultUi('menu', keepRing));
    }
  }

  function setGarageCam(preset, keepZoom) {
    state.garageCam = preset;
    const wrap = $('garageCams');
    if (wrap) {
      wrap.querySelectorAll('button[data-gcam]').forEach((b) => b.classList.toggle('sel', b.dataset.gcam === preset));
    }
    if (!player) return;
    const base = player.heading - 0.8;
    if (preset === 'front') {
      cam.orbit = base;
      mouseCam.menuPitchT = 0.12;
      mouseCam.menuZoomT = 0.88;
    } else if (preset === 'side') {
      cam.orbit = base + Math.PI * 0.5;
      mouseCam.menuPitchT = 0.10;
      mouseCam.menuZoomT = 0.94;
    } else if (preset === 'rear') {
      cam.orbit = base + Math.PI;
      mouseCam.menuPitchT = 0.16;
      mouseCam.menuZoomT = 0.90;
    } else {
      mouseCam.idle = 3;
      if (!keepZoom) { mouseCam.menuZoomT = 0.94; mouseCam.menuPitchT = 0.14; }
    }
  }

  function syncAudioUI() {
    const muteBtn = $('menuMuteBtn'), musicBtn = $('menuMusicBtn');
    if (muteBtn) {
      muteBtn.textContent = Audio.muted ? '🔇 已静音' : '🔊 音效';
      muteBtn.classList.toggle('off', !!Audio.muted);
    }
    if (musicBtn) {
      const st = Radio ? Radio.getStation() : null;
      musicBtn.textContent = (!Audio.musicOn || Audio.muted) ? '📻 电台(关)' : `📻 ${st ? st.name : '电台'}`;
      musicBtn.classList.toggle('off', !Audio.musicOn);
    }
    if (Radio) syncRadioUI(Radio.getState());
  }

  /* ---------------- 极速音乐电台 UI ---------------- */
  let radioToastTimer = 0, radioOpenedFromPause = false, lastRadioTrackKey = '';
  function radioOpen() { const el = $('radioModal'); return Boolean(el && !el.classList.contains('hidden')); }
  function openRadioModal() {
    if (!$('radioModal')) return;
    radioOpenedFromPause = Boolean(state.paused && $('pause') && !$('pause').classList.contains('hidden'));
    if (radioOpenedFromPause) $('pause').classList.add('hidden');
    if ($('radioToast')) $('radioToast').classList.remove('show');
    $('radioModal').classList.remove('hidden');
    Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
    if (Radio) syncRadioUI(Radio.getState());
    const btn = $('radDoneBtn');
    if (btn && document.body.classList.contains('kb-nav')) btn.focus({ preventScroll: true });
  }
  function closeRadioModal() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if ($('radioModal')) $('radioModal').classList.add('hidden');
    if (radioOpenedFromPause && state.paused && $('pause')) {
      $('pause').classList.remove('hidden');
      radioOpenedFromPause = false;
      requestAnimationFrame(() => focusDefaultUi('pause', document.body.classList.contains('kb-nav')));
      return;
    }
    radioOpenedFromPause = false;
    const b = $('menuMusicBtn');
    if (state.mode === 'menu' && b && document.body.classList.contains('kb-nav')) b.focus({ preventScroll: true });
  }
  function buildRadioUI() {
    if (!Radio) return;
    const stWrap = $('radStations');
    if (stWrap) {
      stWrap.innerHTML = '';
      for (const st of Radio.STATIONS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'rad-st-card';
        b.dataset.station = st.id;
        b.innerHTML = `<span class="ico">${st.icon}</span><b>${st.name}</b><small>${st.en}</small><em>${st.tag}</em>`;
        b.onclick = () => {
          Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
          if (!Audio.musicOn) Audio.setMusic(true);
          Radio.setStation(st.id);
          syncAudioUI();
        };
        stWrap.appendChild(b);
      }
    }
    if ($('radDoneBtn')) $('radDoneBtn').onclick = closeRadioModal;
    if ($('radioModal')) $('radioModal').addEventListener('pointerdown', (e) => { if (e.target === $('radioModal')) closeRadioModal(); });
    if ($('radMusicToggle')) $('radMusicToggle').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); Audio.toggleMusic(); syncAudioUI(); };
    if ($('radShuffleToggle')) $('radShuffleToggle').onclick = () => { Radio.toggleShuffle(); };
    if ($('radPrevBtn')) $('radPrevBtn').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); if (!Audio.musicOn) Audio.setMusic(true); Radio.prev(); syncAudioUI(); };
    if ($('radPlayBtn')) $('radPlayBtn').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); Audio.toggleMusic(); syncAudioUI(); };
    if ($('radNextBtn')) $('radNextBtn').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); if (!Audio.musicOn) Audio.setMusic(true); Radio.next(false); syncAudioUI(); };
    if ($('radVol')) $('radVol').addEventListener('input', (e) => { Radio.setVolume(parseInt(e.target.value, 10) / 100); });
    if ($('rpMetaBtn')) $('rpMetaBtn').onclick = openRadioModal;
    if ($('rpOpen')) $('rpOpen').onclick = openRadioModal;
    if ($('rpPrev')) $('rpPrev').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); if (!Audio.musicOn) Audio.setMusic(true); Radio.prev(); syncAudioUI(); };
    if ($('rpNext')) $('rpNext').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); if (!Audio.musicOn) Audio.setMusic(true); Radio.next(false); syncAudioUI(); };
    if ($('rpToggle')) $('rpToggle').onclick = () => { Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); const on = Audio.toggleMusic(); syncAudioUI(); showMsg(on ? '音乐开启' : '音乐关闭', 'info', 700); };
    if ($('rtNext')) $('rtNext').onclick = (e) => { e.currentTarget.blur(); Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init()); Radio.next(false); };
    if ($('rtOpen')) $('rtOpen').onclick = (e) => { e.currentTarget.blur(); if (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished') setPause(true); openRadioModal(); };
    if ($('pauseRadioBtn')) $('pauseRadioBtn').onclick = openRadioModal;
  }
  function showRadioToast() {
    const toast = $('radioToast');
    if (!toast || !Radio) return;
    const info = Radio.getState();
    if (!info.musicOn || radioOpen()) return;
    if ($('rtEq')) $('rtEq').classList.toggle('on', info.status === 'playing' || info.status === 'synth' || info.status === 'offline');
    if ($('rtStation')) $('rtStation').textContent = `${info.station.icon} ${info.station.name} · ${info.station.en}`;
    const title = info.track ? info.track.title : (info.status === 'offline' ? '合成器离线电台 (Offline Synth)' : 'Turbo Synthwave');
    const artist = info.track ? info.track.artist : (info.status === 'offline' ? '网络连接受限 · 已自动切换离线合成' : 'WebAudio Live Synthesizer');
    if ($('rtTitle')) $('rtTitle').textContent = title;
    if ($('rtArtist')) $('rtArtist').textContent = artist;
    toast.style.borderLeftColor = info.station.color || '#18c6ff';
    toast.classList.add('show');
    clearTimeout(radioToastTimer);
    radioToastTimer = setTimeout(() => toast.classList.remove('show'), 4200);
  }
  function syncRadioUI(info) {
    if (!info && Radio) info = Radio.getState();
    if (!info) return;
    const st = info.station;
    const tr = info.track;
    const isLive = info.musicOn && (info.status === 'playing' || info.status === 'synth' || info.status === 'offline');
    const statusTxt = !info.musicOn ? (info.muted ? '已静音' : '已关闭')
      : info.status === 'loading' ? '缓冲中…'
      : info.status === 'waiting' ? '点击页面即播'
      : info.status === 'offline' ? '离线合成中'
      : info.status === 'synth' ? '实时合成中'
      : info.status === 'playing' ? '播放中' : '就绪';
    const songLabel = !info.musicOn ? '背景音乐已关闭'
      : tr ? `${tr.title} - ${tr.artist}`
      : (info.status === 'offline' ? '合成器兜底播放中' : 'Turbo Synthwave (离线)');

    const mb = $('menuMusicBtn');
    if (mb) {
      mb.textContent = (!Audio.musicOn || Audio.muted) ? '📻 电台(关)' : `📻 ${st.name}`;
      mb.classList.toggle('off', !Audio.musicOn);
    }
    if ($('rpEq')) $('rpEq').classList.toggle('on', isLive);
    if ($('rpStation')) $('rpStation').textContent = `${st.icon} ${st.name} · ${statusTxt}`;
    if ($('rpTrack')) $('rpTrack').textContent = songLabel;
    if ($('rpToggle')) {
      $('rpToggle').textContent = (Audio.musicOn && !Audio.muted) ? '🔊' : '🔇';
      $('rpToggle').classList.toggle('off', !Audio.musicOn || Audio.muted);
    }
    if ($('pauseRadioNow')) {
      $('pauseRadioNow').textContent = `${st.icon} ${st.name} · ${tr ? tr.title + ' - ' + tr.artist : songLabel}`;
    }

    if ($('radEq')) $('radEq').classList.toggle('on', isLive);
    if ($('radNowStation')) {
      $('radNowStation').textContent = `${st.icon} ${st.en}`;
      $('radNowStation').style.borderColor = st.color;
    }
    if ($('radNowStatus')) $('radNowStatus').textContent = statusTxt;
    if ($('radNowTitle')) $('radNowTitle').textContent = tr ? tr.title : (st.type === 'synth' ? 'Turbo Synthwave' : 'Offline Synth Fallback');
    if ($('radNowArtist')) $('radNowArtist').textContent = tr ? tr.artist : (info.status === 'offline' ? '网络受限，已自动启用内置合成器' : '内置实时程序合成节拍');
    if ($('radPlayBtn')) $('radPlayBtn').textContent = (Audio.musicOn && !Audio.muted) ? '⏸' : '▶';
    if ($('radMusicToggle')) {
      $('radMusicToggle').textContent = Audio.musicOn ? '🔊 音乐：开' : '🔇 音乐：关';
      $('radMusicToggle').classList.toggle('sel', Audio.musicOn);
    }
    if ($('radShuffleToggle')) {
      $('radShuffleToggle').textContent = info.shuffle ? '🔀 随机播放：开' : '🔁 顺序播放';
    }
    const volPct = Math.round(info.volume * 100);
    if ($('radVol') && document.activeElement !== $('radVol')) $('radVol').value = String(volPct);
    if ($('radVolVal')) $('radVolVal').textContent = volPct + '%';

    const stWrap = $('radStations');
    if (stWrap) {
      stWrap.querySelectorAll('.rad-st-card').forEach((c) => {
        const sel = c.dataset.station === st.id;
        c.classList.toggle('sel', sel);
        c.style.borderColor = sel ? st.color : '';
      });
    }
    const trHead = $('radTrackHead'), trList = $('radTracks');
    const trackKey = `${st.id}:${tr ? tr.id : ''}:${info.status}`;
    if (trList && trHead && (radioOpen() || trackKey !== lastRadioTrackKey)) {
      lastRadioTrackKey = trackKey;
      const list = info.tracks || [];
      if (st.type === 'synth') {
        trHead.textContent = '实时合成器频道 LIVE SYNTH';
        trList.innerHTML = '<div class="rad-empty">🎹 无需网络，由 WebAudio 实时合成 Am-F-C-G 动感电子节拍，适合离线或纯享电子律动时收听。</div>';
      } else {
        trHead.textContent = `${st.name} 歌单 · 共 ${list.length} 首（点击立即播放）`;
        trList.innerHTML = '';
        list.forEach((item, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          const cur = tr && tr.id === item.id;
          btn.className = 'rad-trk' + (cur ? ' playing' : '');
          btn.innerHTML = `<i>${cur ? '▶' : idx + 1}</i><span class="tmain"><span class="ttitle">${item.title}</span><span class="tart">${item.artist}</span></span><span class="tgen">${item.genre}</span>`;
          btn.onclick = () => {
            Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
            Radio.playTrack(item.id);
            syncAudioUI();
          };
          trList.appendChild(btn);
        });
      }
    }
  }
  function onRadioChange(info, opts) {
    syncRadioUI(info);
    if (opts && opts.toast && info.musicOn && (state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished')) {
      showRadioToast();
    }
  }

  /* ---------------- 对手阵容:自定义对手名字 ---------------- */
  const rivalTier = (sk) => sk >= 0.9 ? '王牌' : sk >= 0.8 ? '高手' : sk >= 0.72 ? '中坚' : '新秀';
  function rivalsOpen() { const el = $('rivals'); return Boolean(el && !el.classList.contains('hidden')); }
  function saveRivalNames() {
    try { localStorage.setItem(RIVAL_KEY, JSON.stringify(ROSTER.map(r => (r.name === r.defName ? '' : r.name)))); } catch (e) { /* ignore */ }
  }
  /** 改名立即生效:名单 + 已生成的赛车 + 晋级赛名单(赛车按 rid 对应名单序号) */
  function setRivalName(i, raw) {
    const r = ROSTER[i];
    const v = cleanRivalName(raw) || r.defName;
    r.name = v;
    for (const c of cars) if (c.rid === i) c.name = v;
    for (const list of [state.qual.roster, state.qual.nextRoster]) if (list) for (const e of list) if (e.rid === i) e.name = v;
  }
  function buildRivalsUI() {
    const list = $('rivalList'); if (!list) return;
    const models = {}; for (const m of G.CAR_MODELS) models[m.id] = m.name;
    list.innerHTML = '';
    ROSTER.forEach((r, i) => {
      const row = document.createElement('label'); row.className = 'rv-row';
      row.innerHTML = `<span class="rv-num" style="background:${U.hex(r.color)}">${r.num}</span>`
        + `<span class="rv-meta"><b>${rivalTier(r.skill)}</b><small>${models[r.model] || ''}</small></span>`;
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = RIVAL_NAME_MAX; inp.placeholder = r.defName; inp.value = r.name;
      inp.spellcheck = false; inp.autocomplete = 'off'; inp.dataset.rid = String(i);
      inp.addEventListener('input', () => { setRivalName(i, inp.value); saveRivalNames(); refreshRivalChip(); });
      inp.addEventListener('blur', () => { inp.value = ROSTER[i].name; });
      row.appendChild(inp); list.appendChild(row);
    });
  }
  function syncRivalInputs() {
    document.querySelectorAll('#rivalList input').forEach((inp) => { inp.value = ROSTER[+inp.dataset.rid].name; });
  }
  function openRivals() {
    syncRivalInputs();
    $('rivals').classList.remove('hidden');
    const first = document.querySelector('#rivalList input');
    if (first) { first.focus(); first.select(); }
  }
  function closeRivals() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    $('rivals').classList.add('hidden');
    refreshLobbySummary();
    const b = $('lobbyRivalBtn'); if (b && document.body.classList.contains('kb-nav')) b.focus();
  }
  function resetRivalNames() {
    ROSTER.forEach((r, i) => setRivalName(i, ''));
    saveRivalNames(); syncRivalInputs(); refreshRivalChip();
  }
  function refreshRivalChip() {
    const n = ROSTER.filter(r => r.name !== r.defName).length;
    const val = $('lobbyRivalVal'), sub = $('lobbyRivalSub');
    if (val) val.textContent = `本场 ${carCount() - 1} 名对手`;
    if (sub) sub.textContent = n ? `已自定义 ${n} 位 · 修改名字 ›` : '自定义对手名字 ›';
  }

  /* ---------------- 作弊选项:无限氮气 & 自调速度上限 ---------------- */
  function cheatsOpen() { const el = $('cheatModal'); return Boolean(el && !el.classList.contains('hidden')); }
  function refreshCheatChip() {
    const btn = $('lobbyCheatBtn'), val = $('lobbyCheatVal'), sub = $('lobbyCheatSub');
    if (!btn || !val || !sub) return;
    const inf = Boolean(state.cheatInfNitro);
    const spdOn = Boolean(state.cheatSpeedCapOn);
    const spd = clamp(Math.round(Number(state.cheatSpeedCapKmh) || 300), 100, 300);
    btn.classList.toggle('active', inf || spdOn);
    if (!inf && !spdOn) {
      val.textContent = '未开启';
      sub.textContent = '无限氮气 / 速度上限 ›';
    } else if (inf && spdOn) {
      val.textContent = `无限氮气 · ${spd} km/h`;
      sub.textContent = '两项作弊已激活 ›';
    } else if (inf) {
      val.textContent = '无限氮气 · 开';
      sub.textContent = '速度上限：原厂默认 ›';
    } else {
      val.textContent = `限速 ${spd} km/h`;
      sub.textContent = '无限氮气：关 · 点击调整 ›';
    }
  }
  function syncCheatUI() {
    const inf = Boolean(state.cheatInfNitro);
    const spdOn = Boolean(state.cheatSpeedCapOn);
    const spd = clamp(Math.round(Number(state.cheatSpeedCapKmh) || 300), 100, 300);
    if ($('cheatInfNitroCard')) $('cheatInfNitroCard').classList.toggle('on', inf);
    if ($('cheatInfNitroBtn')) {
      $('cheatInfNitroBtn').textContent = inf ? '已开启' : '已关闭';
      $('cheatInfNitroBtn').classList.toggle('on', inf);
    }
    if ($('cheatSpeedCapCard')) $('cheatSpeedCapCard').classList.toggle('on', spdOn);
    if ($('cheatSpeedCapBtn')) {
      $('cheatSpeedCapBtn').textContent = spdOn ? '已开启' : '原厂默认';
      $('cheatSpeedCapBtn').classList.toggle('on', spdOn);
    }
    if ($('cheatSpeedRange')) $('cheatSpeedRange').value = String(spd);
    if ($('cheatSpeedVal')) {
      $('cheatSpeedVal').textContent = spdOn ? `${spd} KM/H` : `默认 (${spd})`;
      $('cheatSpeedVal').classList.toggle('off', !spdOn);
    }
    const presets = $('cheatSpeedPresets');
    if (presets) {
      presets.querySelectorAll('button[data-spd]').forEach((b) => {
        b.classList.toggle('sel', spdOn && parseInt(b.dataset.spd, 10) === spd);
      });
    }
    refreshCheatChip();
  }
  function openCheatsModal() {
    if (!$('cheatModal')) return;
    syncCheatUI();
    $('cheatModal').classList.remove('hidden');
    const b = $('cheatInfNitroBtn');
    if (b && document.body.classList.contains('kb-nav')) b.focus({ preventScroll: true });
  }
  function closeCheatsModal() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if ($('cheatModal')) $('cheatModal').classList.add('hidden');
    refreshCheatChip();
    const b = $('lobbyCheatBtn');
    if (state.mode === 'menu' && b && document.body.classList.contains('kb-nav')) b.focus({ preventScroll: true });
  }
  function buildCheatsUI() {
    if ($('lobbyCheatBtn')) $('lobbyCheatBtn').onclick = openCheatsModal;
    if ($('cheatDoneBtn')) $('cheatDoneBtn').onclick = closeCheatsModal;
    if ($('cheatModal')) $('cheatModal').addEventListener('pointerdown', (e) => { if (e.target === $('cheatModal')) closeCheatsModal(); });
    if ($('cheatInfNitroBtn')) $('cheatInfNitroBtn').onclick = () => {
      state.cheatInfNitro = !state.cheatInfNitro;
      saveCheats(); applyPlayerCheats(player); syncCheatUI(); syncControlHints();
    };
    if ($('cheatSpeedCapBtn')) $('cheatSpeedCapBtn').onclick = () => {
      state.cheatSpeedCapOn = !state.cheatSpeedCapOn;
      saveCheats(); applyPlayerCheats(player); syncCheatUI();
    };
    if ($('cheatSpeedRange')) $('cheatSpeedRange').addEventListener('input', (e) => {
      state.cheatSpeedCapKmh = clamp(parseInt(e.target.value, 10) || 300, 100, 300);
      state.cheatSpeedCapOn = true;
      saveCheats(); applyPlayerCheats(player); syncCheatUI();
    });
    if ($('cheatSpeedPresets')) {
      $('cheatSpeedPresets').querySelectorAll('button[data-spd]').forEach((b) => {
        b.onclick = () => {
          state.cheatSpeedCapKmh = clamp(parseInt(b.dataset.spd, 10) || 300, 100, 300);
          state.cheatSpeedCapOn = true;
          saveCheats(); applyPlayerCheats(player); syncCheatUI();
        };
      });
    }
    if ($('cheatResetBtn')) $('cheatResetBtn').onclick = () => {
      state.cheatInfNitro = false; state.cheatSpeedCapOn = false; state.cheatSpeedCapKmh = 300;
      saveCheats(); applyPlayerCheats(player); syncCheatUI(); syncControlHints();
    };
    syncCheatUI();
  }

  function refreshLobbySummary() {
    refreshRivalChip();
    refreshCheatChip();
    const m = Maps.list[state.map];
    const meta = mapMeta[state.map] || { lengthKm: (Track.L / 1000).toFixed(2) };
    const imgEl = $('lobbyTrackImg');
    if (imgEl) {
      const src = getMapPreview(m.id);
      if (src) imgEl.src = src;
    }
    const tagEl = $('lobbyTrackTag'), nameEl = $('lobbyTrackName'), metaEl = $('lobbyTrackMeta');
    if (tagEl) tagEl.textContent = state.randomMap ? '随机' : m.tag;
    if (nameEl) nameEl.textContent = state.randomMap ? `随机赛道 (${Maps.list.length} 选 1)` : m.name;
    if (metaEl) metaEl.textContent = state.randomMap ? '每次开局随机抽取' : `${meta.lengthKm} km · ${m.en}`;

    const modeLbl = $('lobbyModeLabel'), modeSub = $('lobbyModeSub');
    if (modeLbl) modeLbl.textContent = state.raceMode === 'elim' ? '淘汰赛 · 12 人' : state.raceMode === 'qual' ? `晋级赛 · 16→1v1 (${state.laps} 圈)` : `竞速赛 · ${state.laps} 圈`;
    if (modeSub) modeSub.textContent = `${DIFF_NAMES[state.diff] || '高手'} · ${state.items ? '道具开启' : '纯净竞速'} · ${state.transmission === 'mt' ? '手动挡' : '自动挡'}`;

    const dot = $('lobbyPaintDot'), pName = $('lobbyPaintName'), mName = $('lobbyModelName');
    const modMeta = (G.CAR_MODELS || []).find(m => m.id === state.carModel) || (G.CAR_MODELS && G.CAR_MODELS[0]);
    if (dot) dot.style.background = U.hex(PLAYER_COLORS[state.colorIdx]);
    if (mName) mName.textContent = (modMeta && modMeta.name) || '雷霆 GT3';
    if (pName) pName.textContent = PLAYER_COLOR_NAMES[state.colorIdx] || '竞速红';
    const flowSum = $('raceFlowSummary');
    if (flowSum) flowSum.textContent = `已选赛道：${state.randomMap ? `随机赛道 (${Maps.list.length} 选 1)` : m.name} · 第 2/3 步`;
  }

  function buildMapCards() {
    const box = $('mapCards'); box.innerHTML = '';
    Maps.list.forEach((m, i) => {
      const d = document.createElement('div'); d.className = 'mcard' + (!state.randomMap && i === state.map ? ' sel' : '');
      d.tabIndex = 0;
      const src = getMapPreview(m.id);
      const len = mapMeta[i] ? mapMeta[i].lengthKm : '--';
      d.innerHTML = `<div class="thumb t-${m.id}">${src ? `<img src="${src}" alt="${m.name}" draggable="false">` : ''}</div><em>${m.tag}</em><span class="chk">✓</span><div class="meta"><div><b>${m.name}</b><small>${m.en}</small></div><span class="len">${len} km</span></div>`;
      d.title = m.desc;
      d.onclick = () => {
        state.randomMap = false;
        if (i === state.map) refreshMapCards();
        else switchMap(i);
      };
      box.appendChild(d);
    });
  }

  function refreshMapCards() {
    const rb = $('randMapBtn');
    if (rb) rb.classList.toggle('sel', state.randomMap);
    [...$('mapCards').children].forEach((e, i) => e.classList.toggle('sel', !state.randomMap && i === state.map));
    const m = Maps.list[state.map];
    const meta = mapMeta[state.map];
    const heroImg = $('heroImg'), heroTag = $('heroTag'), heroEn = $('heroEn'), heroName = $('heroName'), heroLen = $('heroLen'), heroBest = $('heroBest'), heroSvg = $('heroTrackSvg');
    if (heroImg) {
      const src = getMapPreview(m.id);
      if (src) heroImg.src = src;
    }
    if (state.randomMap) {
      if (heroTag) heroTag.textContent = '随机';
      if (heroEn) heroEn.textContent = 'RANDOM CIRCUIT';
      if (heroName) heroName.textContent = '随机抽选赛道';
      $('mapDesc').textContent = `随机模式已开启 · 每次开局与「再来一局」都将从 ${Maps.list.length} 条特色赛道中随机抽取（当前背景：${m.name}）`;
      if (heroLen) heroLen.textContent = `共 ${Maps.list.length} 条赛道`;
      if (heroBest) heroBest.textContent = '点击下方卡片可切换指定赛道';
    } else {
      if (heroTag) heroTag.textContent = m.tag;
      if (heroEn) heroEn.textContent = m.en;
      if (heroName) heroName.textContent = m.name;
      $('mapDesc').textContent = m.desc;
      if (heroLen) heroLen.textContent = `全长 ${meta ? meta.lengthKm : (Track.L / 1000).toFixed(2)} km`;
      let bestVal = 0;
      try { bestVal = parseFloat(localStorage.getItem('turborush_best_' + m.id) || '0') || 0; } catch (e) { /* ignore */ }
      if (heroBest) heroBest.textContent = bestVal > 0 ? `历史最快 ${fmt(bestVal)}` : '历史最快 暂无记录';
    }
    if (heroSvg && meta) {
      heroSvg.innerHTML =
        `<path d="${meta.svgPath}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="7" stroke-linejoin="round"/>` +
        `<path d="${meta.svgPath}" fill="none" stroke="#38d2ff" stroke-width="3" stroke-linejoin="round"/>` +
        `<circle cx="${meta.startPt.x}" cy="${meta.startPt.y}" r="5.5" fill="#ffb35a" stroke="#111" stroke-width="2"/>`;
    }
    refreshLobbySummary();
  }

  function setCarModel(id) {
    const models = G.CAR_MODELS || [];
    const meta = models.find(m => m.id === id) || models[0];
    if (!meta) return;
    state.carModel = meta.id;
    const mc = $('modelCards');
    if (mc) [...mc.children].forEach(el => el.classList.toggle('sel', el.dataset.model === meta.id));
    if ($('garageModelDesc')) $('garageModelDesc').textContent = meta.desc;
    createCars();
    refreshLobbySummary();
  }

  function buildUI() {
    buildMapMeta();
    const mc = $('modelCards');
    if (mc && G.CAR_MODELS) {
      G.CAR_MODELS.forEach((m) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mcar' + (m.id === state.carModel ? ' sel' : '');
        b.dataset.model = m.id;
        b.innerHTML = `<b>${m.name}</b><small>${m.en}</small><em>${m.tag}</em>`;
        b.onclick = () => setCarModel(m.id);
        mc.appendChild(b);
      });
      const initMeta = G.CAR_MODELS.find(m => m.id === state.carModel) || G.CAR_MODELS[0];
      if (initMeta && $('garageModelDesc')) $('garageModelDesc').textContent = initMeta.desc;
    }
    const sw = $('swatches');
    PLAYER_COLORS.forEach((c, i) => {
      const d = document.createElement('button');
      d.type = 'button';
      d.className = 'sw' + (i === state.colorIdx ? ' sel' : '');
      const cname = PLAYER_COLOR_NAMES[i] || `涂装 ${i + 1}`;
      d.innerHTML = `<i style="background:${U.hex(c)}"></i><span>${cname}</span>`;
      d.onclick = () => {
        state.colorIdx = i; [...sw.children].forEach((e, k) => e.classList.toggle('sel', k === i));
        createCars();
        refreshLobbySummary();
      };
      sw.appendChild(d);
    });
    function seg(id, cb) {
      const el = $(id);
      el.querySelectorAll('button').forEach(b => b.onclick = () => {
        el.querySelectorAll('button').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); cb(b.dataset.v);
        refreshLobbySummary();
      });
    }
    seg('segDiff', v => { state.diff = parseInt(v, 10); resetRace(); });
    seg('segLaps', v => { state.laps = parseInt(v, 10); });
    seg('segMode', v => {
      state.raceMode = v; $('lapsWrap').classList.toggle('hidden', v === 'elim');
      $('modeDesc').textContent = v === 'elim'
        ? '12 位车手同场,每隔一段时间淘汰最后一名,直到只剩前 3 名,再冲刺决出冠军!'
        : v === 'qual'
          ? '16 人同场竞速,每场仅前一半晋级下一轮 (16进8 → 8进4 → 4进2 → 1v1 决出总冠军)!'
          : '8 位车手完成规定圈数,先到终点者获胜。';
      resetQualTournament();
      createCars();
    });
    seg('segItems', v => {
      state.items = v === '1'; Items.enabled = state.items;
      if (itemVis) itemVis.group.visible = state.items;
      buildMinimap();
      if (controls) controls.syncVisibility();
    });
    seg('segTrans', v => {
      state.transmission = v;
      keys.lookLeft = false; keys.lookRight = false;
      if (player) player.manual = (v === 'mt');
      if (controls) controls.syncVisibility();
    });
    buildMapCards();
    $('randMapBtn').onclick = () => { state.randomMap = !state.randomMap; refreshMapCards(); };
    document.querySelectorAll('.m-tabs button[data-tab]').forEach((b) => {
      b.onclick = () => setMenuTab(b.dataset.tab);
    });
    if ($('lobbyTrackBtn')) $('lobbyTrackBtn').onclick = () => setMenuTab('tracks');
    if ($('lobbyRaceBtn')) $('lobbyRaceBtn').onclick = () => setMenuTab('race');
    if ($('lobbyPaintBtn')) $('lobbyPaintBtn').onclick = () => setMenuTab('garage');
    buildRivalsUI();
    if ($('lobbyRivalBtn')) $('lobbyRivalBtn').onclick = openRivals;
    if ($('rivalDoneBtn')) $('rivalDoneBtn').onclick = closeRivals;
    if ($('rivalResetBtn')) $('rivalResetBtn').onclick = resetRivalNames;
    if ($('rivals')) $('rivals').addEventListener('pointerdown', (e) => { if (e.target === $('rivals')) closeRivals(); });
    buildCheatsUI();
    document.querySelectorAll('.m-back-lobby').forEach((b) => { b.onclick = () => { state.setupFlow = false; setMenuTab('lobby'); }; });
    document.querySelectorAll('.m-step[data-tab]').forEach((b) => { b.onclick = () => setMenuTab(b.dataset.tab); });
    document.querySelectorAll('.m-step-prev[data-goto]').forEach((b) => { b.onclick = () => setMenuTab(b.dataset.goto); });
    if ($('tracksNextBtn')) $('tracksNextBtn').onclick = () => setMenuTab('race');
    if ($('raceNextBtn')) $('raceNextBtn').onclick = () => setMenuTab('garage');
    document.querySelectorAll('.m-start-trigger').forEach((b) => { b.onclick = () => { Audio.init(); state.setupFlow = false; startRace(); }; });
    if ($('garageCams')) {
      $('garageCams').querySelectorAll('button[data-gcam]').forEach((b) => {
        b.onclick = () => setGarageCam(b.dataset.gcam);
      });
    }
    if ($('menuMuteBtn')) $('menuMuteBtn').onclick = () => { Audio.init(); Audio.toggleMute(); syncAudioUI(); };
    if ($('menuMusicBtn')) $('menuMusicBtn').onclick = openRadioModal;
    buildRadioUI();
    if ($('menuControlsBtn')) $('menuControlsBtn').onclick = () => { if (controls) controls.openControlSettings(); };
    if ($('pauseControlsBtn')) $('pauseControlsBtn').onclick = () => { if (controls) controls.openControlSettings(); };
    syncAudioUI();

    $('startBtn').onclick = () => { Audio.init && Audio.init(); state.setupFlow = true; setMenuTab('tracks'); };
    if ($('nextRoundBtn')) $('nextRoundBtn').onclick = () => nextQualRound();
    $('againBtn').onclick = () => { $('results').classList.add('hidden'); startRace(false); };
    $('menuBtn').onclick = () => { $('results').classList.add('hidden'); enterMenu(); };
    if ($('resCamBtn')) $('resCamBtn').onclick = (e) => {
      e.currentTarget.blur();
      state.cam = (state.cam + 1) % 3; resetMouseCam(true);
      showMsg(['追尾视角', '远景视角', '驾驶舱视角'][state.cam], 'info', 900);
    };
    if ($('resCollapseBtn')) $('resCollapseBtn').onclick = (e) => {
      e.currentTarget.blur();
      $('results').classList.add('collapsed');
      $('hud').classList.remove('results-open');
      if ($('resExpandBtn')) $('resExpandBtn').classList.remove('hidden');
    };
    if ($('resExpandBtn')) $('resExpandBtn').onclick = (e) => {
      e.currentTarget.blur();
      $('results').classList.remove('collapsed');
      $('hud').classList.add('results-open');
      $('resExpandBtn').classList.add('hidden');
    };
    if ($('resBody')) $('resBody').onclick = (e) => {
      const tr = e.target.closest('tr[data-cid]');
      if (!tr) return;
      const cid = parseInt(tr.dataset.cid, 10);
      const car = cars.find(c => c.id === cid && !c.out);
      if (car) selectSpectate(car);
    };
    $('resumeBtn').onclick = () => setPause(false);
    $('quitBtn').onclick = () => { setPause(false); enterMenu(); };
    for (const id of ['fsBtn', 'menuFsBtn', 'pauseFsBtn']) {
      const btn = $(id);
      if (btn) btn.onclick = (e) => { e.currentTarget.blur(); toggleFullscreen(); };
    }
    syncFsUI();
    $('outWatch').onclick = () => {
      $('outbox').classList.add('hidden'); state.spectate = true; $('hud').classList.add('spec');
      if (controls) controls.syncVisibility();
      const t = camTarget(); showMsg('观战: ' + (t ? t.name : ''), 'info', 1200);
    };
    $('specPrev').onclick = (e) => { e.currentTarget.blur(); switchSpectate(-1); };
    $('specNext').onclick = (e) => { e.currentTarget.blur(); switchSpectate(1); };
    $('board').onclick = (e) => {
      if (!(player && (player.out || state.spectate))) return;
      const row = e.target.closest('.row[data-cid]');
      if (!row) return;
      const cid = parseInt(row.dataset.cid, 10);
      const car = cars.find(c => c.id === cid && !c.out);
      if (car) selectSpectate(car);
    };
    $('outAgain').onclick = () => { $('outbox').classList.add('hidden'); startRace(); };
    $('outMenu').onclick = () => { $('outbox').classList.add('hidden'); enterMenu(); };
    // 仪表盘
    hudGauge = G.Gauges.createHudCluster($('gaugeCanvas'));
  }

  function syncControlHints() {
    if (!controls) return;
    const lbl = (a) => controls.getKeyLabel(a, true);
    const first = (a) => lbl(a).split(' / ')[0];
    const itemKeyEl = document.querySelector('#itembox .key');
    if (itemKeyEl) itemKeyEl.textContent = first('item');
    const nHintEl = $('nHint');
    if (nHintEl) nHintEl.textContent = state.cheatInfNitro ? `无限氮气 ∞ · [${first('nitro')}] 喷射` : `漂移充能 · [${first('nitro')}] 喷射`;
    const resumeEl = $('resumeBtn');
    if (resumeEl) resumeEl.textContent = `继续 (${first('pause')})`;
    const muteBtn = $('menuMuteBtn');
    if (muteBtn) muteBtn.title = `音效开关 (${first('mute')})`;
    const musicBtn = $('menuMusicBtn');
    if (musicBtn) musicBtn.title = `极速音乐电台 · [${first('radioStation')}] 换台 / [${first('radioNext')}] 切歌 / [${first('music')}] 开关`;
    if ($('rpNext')) $('rpNext').title = `随机下一首 (${first('radioNext')})`;
    if ($('rtNext')) $('rtNext').title = `随机下一首 (${first('radioNext')})`;
    if ($('radNextBtn')) $('radNextBtn').title = `随机下一首 (${first('radioNext')})`;
    if ($('rtOpen')) $('rtOpen').title = `切换电台 (${first('radioStation')})`;
    if ($('rpToggle')) $('rpToggle').title = `背景音乐开关 (${first('music')})`;
    const hintsEl = $('hints');
    if (hintsEl) {
      const shiftTxt = state.transmission === 'mt'
        ? `<b>${lbl('shiftDown')}</b><b>${lbl('shiftUp')}</b> 退档/升档`
        : `<b>${lbl('shiftDown')}</b><b>${lbl('shiftUp')}</b> 左/右扭头`;
      hintsEl.innerHTML =
        `<b>${lbl('up')}</b> 油门 <b>${lbl('down')}</b> 刹车 <b>${lbl('lookBack')}</b> 后视镜 &nbsp;` +
        `<b>${lbl('left')}</b><b>${lbl('right')}</b> 转向 &nbsp;${shiftTxt} &nbsp;` +
        `<b>${lbl('drift')}</b> 漂移 &nbsp;<b>${lbl('nitro')}</b> 氮气 &nbsp;<b>鼠标拖动</b> 环绕视角 &nbsp;<b>双击</b> 回正<br>` +
        `<b>${lbl('item')}</b> 用道具 &nbsp;<b>${lbl('reset')}</b> 复位 &nbsp;<b>${lbl('cam')}</b> 视角 &nbsp;<b>${lbl('radioStation')}</b><b>${lbl('radioNext')}</b> 换台/切歌 &nbsp;<b>${lbl('mute')}</b> 静音 &nbsp;<b>${lbl('music')}</b> 音乐 &nbsp;<b>${lbl('pause')}</b> 暂停 &nbsp;<b>F11</b> 全屏`;
    }
  }

  function enterMenu(keepTab) {
    resetQualTournament();
    state.mode = 'menu'; state.paused = false;
    if (!keepTab) state.setupFlow = false;
    if (state.carsKey !== carsKey()) createCars(); else resetRace();
    clearDrivingKeys(); headLook.yaw = 0;
    mouseCam.down = false; mouseCam.pointerId = -1; document.body.classList.remove('dragging');
    resetMouseCam(true);
    releaseCockpit();
    $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('results').classList.add('hidden');
    $('results').classList.remove('collapsed'); $('hud').classList.remove('results-open');
    if ($('resExpandBtn')) $('resExpandBtn').classList.add('hidden');
    if (controls) controls.syncVisibility(); else $('touch').classList.add('hidden');
    $('flash').classList.remove('on'); $('pause').classList.add('hidden');
    if ($('cheatModal')) $('cheatModal').classList.add('hidden');
    if ($('radioToast')) $('radioToast').classList.remove('show');
    if ($('radioModal')) $('radioModal').classList.add('hidden');
    radioOpenedFromPause = false;
    if (Radio) Radio.setPaused(false);
    Audio.silence && Audio.silence();
    if (world.startLights) world.startLights.set(0, false);
    speedLines.draw(0, 0, false);
    if (!keepTab) setMenuTab('lobby'); else setMenuTab(state.menuTab || 'lobby');
    if (player) menuCamera(0);
    syncModels(0, true);
    syncAudioUI();
    refreshMapCards();
  }

  function pickRandomMap() {
    const len = Maps.list.length;
    const used = state.raceMode === 'qual' ? state.qual.usedMaps : [];
    const pool = [];
    for (let i = 0; i < len; i++) {
      if (i !== state.lastRandMap && !used.includes(i)) pool.push(i);
    }
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
    let idx = Math.floor(Math.random() * len);
    if (len > 1 && state.lastRandMap != null && idx === state.lastRandMap) {
      idx = (idx + 1 + Math.floor(Math.random() * (len - 1))) % len;
    }
    return idx;
  }

  function beginRace(randomPicked) {
    if (state.loading) return;
    if (state.carsKey !== carsKey()) createCars(); else resetRace();
    state.mode = 'countdown'; state.cd = 0; state.cdStep = -1;
    clearDrivingKeys();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    document.body.classList.remove('kb-nav');
    $('menu').classList.add('hidden'); $('results').classList.add('hidden'); $('hud').classList.remove('hidden');
    $('results').classList.remove('collapsed'); $('hud').classList.remove('results-open');
    if ($('resExpandBtn')) $('resExpandBtn').classList.add('hidden');
    const elim = state.raceMode === 'elim';
    const qual = state.raceMode === 'qual';
    if (qual && !state.qual.usedMaps.includes(state.map)) state.qual.usedMaps.push(state.map);
    $('lapbox').classList.toggle('hidden', elim);
    $('elimbar').classList.toggle('hidden', !(elim || qual));
    $('elimbar').classList.remove('danger', 'qual-safe');
    $('posbox').classList.remove('danger');
    $('hud').classList.toggle('elim', elim);
    $('hud').classList.toggle('qual', qual);
    $('lapTot').textContent = state.laps; $('posTot').textContent = cars.length;
    $('itembox').classList.toggle('hidden', !state.items);
    cam.yaw = player.heading; cam.off.set(0, 0, 0);
    resetMouseCam(true);
    world.startLights.set(0, false);
    world._forceCull = true;
    hudCache.hintsFaded = false; $('hints').classList.remove('fade');
    syncControlHints();
    if (controls) controls.syncVisibility();
    hudCache.lastLapText = '';
    for (const k in hudCache) delete hudCache[k];
    if (randomPicked) showMsg('随机赛道 · ' + Maps.list[state.map].name, 'info', 1400);
  }

  function startRace(keepQualRound) {
    if (state.loading) return;
    if (!keepQualRound && state.raceMode === 'qual') resetQualTournament();
    if (!state.randomMap) { beginRace(false); return; }
    const idx = pickRandomMap();
    state.lastRandMap = idx;
    if (idx === state.map) { beginRace(true); return; }
    const t = $('loadTxt'); t.textContent = `随机抽中「${Maps.list[idx].name}」，正在生成赛道…`; t.style.color = '';
    $('loading').classList.remove('hidden');
    state.loading = true;
    requestAnimationFrame(() => setTimeout(() => {
      try { loadMap(idx); } catch (e) { console.error(e); t.textContent = '地图生成失败:' + e.message; t.style.color = '#ff8a8a'; return; }
      $('loading').classList.add('hidden');
      refreshMapCards();
      beginRace(true);
    }, 40));
  }

  function nextQualRound() {
    if (state.loading || state.raceMode !== 'qual' || !state.qual.nextRoster || state.qual.nextRoster.length < 2) return;
    state.qual.round++;
    state.qual.roster = state.qual.nextRoster;
    state.qual.nextRoster = null;
    state.qual.cut = qualCut(state.qual.roster.length);
    $('results').classList.add('hidden');
    startRace(true);
  }

  function setPause(p) {
    if (state.mode !== 'racing' && state.mode !== 'countdown' && state.mode !== 'finished') return;
    state.paused = p; $('pause').classList.toggle('hidden', !p);
    if (!p && radioOpen()) { $('radioModal').classList.add('hidden'); radioOpenedFromPause = false; }
    if (Radio) Radio.setPaused(p);
    if (p) {
      clearDrivingKeys();
      mouseCam.down = false; mouseCam.pointerId = -1; document.body.classList.remove('dragging');
      Audio.silence && Audio.silence();
      requestAnimationFrame(() => focusDefaultUi('pause', true));
    } else {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      document.body.classList.remove('kb-nav');
    }
    if (controls) controls.syncVisibility();
    last = performance.now();
  }

  let msgTimer = 0;
  function showMsg(text, cls, ms) {
    const el = $('msg'); el.className = ''; void el.offsetWidth;
    el.textContent = text; el.className = 'show ' + (cls || 'info');
    clearTimeout(msgTimer); msgTimer = setTimeout(() => { el.className = ''; }, ms || 1400);
  }
  function showCount(text, go) {
    const el = $('count'); el.className = ''; void el.offsetWidth; el.textContent = text; el.className = 'show' + (go ? ' go' : '');
  }

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function syncFsUI() {
    const fs = isFullscreen();
    const fsBtn = $('fsBtn'), menuFsBtn = $('menuFsBtn'), pauseFsBtn = $('pauseFsBtn');
    if (fsBtn) { fsBtn.textContent = fs ? '✕ 退出全屏' : '⛶ 全屏'; fsBtn.classList.toggle('on', fs); }
    if (menuFsBtn) { menuFsBtn.textContent = fs ? '✕ 退出全屏' : '⛶ 全屏游戏'; menuFsBtn.classList.toggle('on', fs); }
    if (pauseFsBtn) { pauseFsBtn.textContent = fs ? '退出全屏' : '全屏显示'; pauseFsBtn.classList.toggle('on', fs); }
  }
  function toggleFullscreen() {
    const el = document.documentElement;
    if (!isFullscreen()) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) {
        showMsg((controls && controls.isMobileDevice()) ? 'iOS 请点击分享 → 添加到主屏幕以全屏游玩' : '当前环境不支持全屏', 'warn', 1800);
        return;
      }
      Promise.resolve(req.call(el)).catch(() => { showMsg('当前环境不支持全屏', 'warn', 1200); });
    } else {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) Promise.resolve(ex.call(document)).catch(() => {});
    }
  }
  function onFsChange() {
    syncFsUI();
    onResize();
    requestAnimationFrame(onResize);
    if (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished') {
      showMsg(isFullscreen() ? '已进入全屏' : '已退出全屏', 'info', 900);
    }
  }

  /* ---------------- 输入 ---------------- */
  function bindInput() {
    const unlockEvents = ['pointerdown', 'touchstart', 'keydown', 'click'];
    function tryUnlockAudio() {
      Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
      if (Audio.ctx && Audio.ctx.state === 'running' && (!Radio || !Radio.needsUnlock())) {
        unlockEvents.forEach((ev) => window.removeEventListener(ev, tryUnlockAudio, true));
      }
    }
    unlockEvents.forEach((ev) => window.addEventListener(ev, tryUnlockAudio, { capture: true, passive: true }));

    window.addEventListener('pointerdown', () => document.body.classList.remove('kb-nav'), true);
    window.addEventListener('keydown', (e) => {
      if (controls && controls.isListeningKey()) {
        controls.handleKeyListen(e);
        return;
      }
      if (controls && controls.isEditorOpen()) {
        if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); controls.closeEditor(false); }
        return;
      }
      if (controls && controls.isKeybindModalOpen()) {
        if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); controls.closeKeybindModal(); }
        return;
      }
      if (e.code === 'F11' || (e.altKey && e.code === 'Enter')) {
        e.preventDefault();
        if (!e.repeat) toggleFullscreen();
        return;
      }
      // 对手名字编辑弹窗:屏蔽游戏快捷键(否则输入 W/S/M/数字会触发菜单操作),Enter 跳到下一位,Esc 关闭
      if (rivalsOpen()) {
        if (e.code === 'Escape') { e.preventDefault(); closeRivals(); }
        else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && e.target && e.target.tagName === 'INPUT' && !e.isComposing) {
          e.preventDefault();
          const ins = [...document.querySelectorAll('#rivalList input')], k = ins.indexOf(e.target);
          if (k >= 0 && k < ins.length - 1) { ins[k + 1].focus(); ins[k + 1].select(); } else closeRivals();
        }
        return;
      }
      if (cheatsOpen()) {
        if (e.code === 'Escape') { e.preventDefault(); closeCheatsModal(); }
        return;
      }
      if (radioOpen()) {
        if (e.code === 'Escape') { e.preventDefault(); closeRadioModal(); return; }
        const rActs = controls ? controls.matchKey(e.code) : [];
        if (rActs.includes('mute') && !e.repeat) { Audio.toggleMute(); syncAudioUI(); return; }
        if (rActs.includes('music') && !e.repeat) { Audio.toggleMusic(); syncAudioUI(); return; }
        if (rActs.includes('radioStation') && !e.repeat && Radio) { if (!Audio.musicOn) Audio.setMusic(true); Radio.nextStation(1); syncAudioUI(); return; }
        if (rActs.includes('radioNext')) {
          e.preventDefault();
          if (!e.repeat && Radio) {
            Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
            if (!Audio.musicOn) Audio.setMusic(true);
            Radio.next(false, true);
            syncAudioUI();
          }
          return;
        }
        return;
      }
      const ui = activeUiOverlay();
      const acts = controls ? controls.matchKey(e.code) : [];
      if (ui) {
        if (acts.includes('mute') && !e.repeat) { const m = Audio.toggleMute(); syncAudioUI(); showMsg(m ? '已静音' : '声音开启', 'info', 700); return; }
        if (acts.includes('music') && !e.repeat) { const m = Audio.toggleMusic(); syncAudioUI(); showMsg(m ? '音乐开启' : '音乐关闭', 'info', 700); return; }
        if (acts.includes('radioStation') && !e.repeat && Radio) {
          Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
          if (!Audio.musicOn) Audio.setMusic(true);
          const st = Radio.nextStation(1);
          syncAudioUI();
          if (ui === 'results') showRadioToast();
          else showMsg(`📻 ${st.name} (${st.en})`, 'info', 1100);
          return;
        }
        if (acts.includes('radioNext')) {
          e.preventDefault();
          if (!e.repeat && Radio) {
            Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
            if (!Audio.musicOn) Audio.setMusic(true);
            const tr = Radio.next(false, true);
            syncAudioUI();
            if (ui === 'results') showRadioToast();
            else showMsg(tr ? `⏭ ${tr.title}` : '⏭ 切换合成器旋律', 'info', 1000);
          }
          return;
        }
        if (acts.includes('fps') && !e.repeat) { state.showFps = !state.showFps; $('fps').classList.toggle('hidden', !state.showFps); return; }
        if (e.code === 'Escape') {
          if (ui === 'pause') return;                  // Esc 留给浏览器退出全屏,暂停 / 继续只用暂停键
          e.preventDefault();
          if (e.repeat) return;
          if (ui === 'results' || ui === 'outbox') enterMenu();
          else if (ui === 'menu' && state.menuTab !== 'lobby') {
            if (state.setupFlow && state.menuTab === 'garage') setMenuTab('race');
            else if (state.setupFlow && state.menuTab === 'race') setMenuTab('tracks');
            else setMenuTab('lobby');
          }
          return;
        }
        if (ui === 'results') {
          if (acts.includes('cam') && !e.repeat) {
            e.preventDefault();
            state.cam = (state.cam + 1) % 3; resetMouseCam(true);
            showMsg(['追尾视角', '远景视角', '驾驶舱视角'][state.cam], 'info', 900);
            return;
          }
          if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) {
            e.preventDefault();
            switchSpectate(e.code === 'KeyE' ? 1 : -1);
            return;
          }
        }
        if (ui === 'pause' && (e.code === 'KeyP' || acts.includes('pause'))) {
          e.preventDefault();
          if (!e.repeat) setPause(false);
          return;
        }
        if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); moveMenuFocus(ui, 0, -1); return; }
        if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); moveMenuFocus(ui, 0, 1); return; }
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); moveMenuFocus(ui, -1, 0); return; }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); moveMenuFocus(ui, 1, 0); return; }
        if (ui === 'menu') {
          if (e.code >= 'Digit1' && e.code <= 'Digit5' && !e.repeat) {
            e.preventDefault();
            document.body.classList.add('kb-nav');
            setMenuTab(MENU_TABS[parseInt(e.code.slice(5), 10) - 1]);
            return;
          }
          if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) {
            e.preventDefault();
            document.body.classList.add('kb-nav');
            const idx = MENU_TABS.indexOf(state.menuTab || 'lobby');
            setMenuTab(MENU_TABS[(idx + (e.code === 'KeyE' ? 1 : -1) + MENU_TABS.length) % MENU_TABS.length]);
            return;
          }
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (e.repeat) return;
          Audio.init && Audio.init();
          const items = getNavItems(ui);
          const act = items.includes(document.activeElement) ? document.activeElement : focusDefaultUi(ui, true);
          if (act) {
            if (ui === 'menu' && state.menuTab === 'tracks' && act.classList.contains('mcard') && act.classList.contains('sel') && !state.randomMap) {
              setMenuTab('race');
            } else {
              act.click();
            }
          }
          return;
        }
        return;
      }

      const isSpec = player && (player.out || state.spectate) && (state.mode === 'racing' || state.mode === 'finished');
      for (const act of acts) {
        if (act === 'up' || act === 'down' || act === 'left' || act === 'right' || act === 'drift' || act === 'nitro' || act === 'lookBack') {
          keys[act] = true;
          e.preventDefault();
        } else if (act === 'shiftDown' || act === 'shiftUp') {
          e.preventDefault();
          if (isSpec) {
            if (!e.repeat) switchSpectate(act === 'shiftDown' ? -1 : 1);
          } else if ((state.mode === 'racing' || state.mode === 'countdown') && player && !player.out && !player.finished) {
            if (state.transmission === 'mt') {
              if (!e.repeat) doManualShift(act === 'shiftUp' ? 1 : -1);
            } else {
              keys[act === 'shiftDown' ? 'lookLeft' : 'lookRight'] = true;
            }
          }
        }
      }
      if (acts.includes('radioNext')) e.preventDefault();
      if (acts.length && (e.code === 'AltLeft' || e.code === 'AltRight')) e.preventDefault();
      if (e.repeat) return;
      if (isSpec) {
        if (e.code === 'KeyA' || e.code === 'KeyQ' || acts.includes('left')) { switchSpectate(-1); return; }
        if (e.code === 'KeyD' || e.code === 'KeyE' || acts.includes('right')) { switchSpectate(1); return; }
      }
      if (acts.includes('reset')) { if (player && state.mode === 'racing' && !player.out) resetPlayer(); }
      if (acts.includes('item')) usePlayerItem();
      if (acts.includes('cam')) {
        state.cam = (state.cam + 1) % 3; resetMouseCam(true);
        showMsg(['追尾视角', '远景视角', '驾驶舱视角'][state.cam], 'info', 900);
      }
      if (acts.includes('pause') && (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished')) setPause(!state.paused);
      if (acts.includes('mute')) { const m = Audio.toggleMute(); syncAudioUI(); showMsg(m ? '已静音' : '声音开启', 'info', 700); }
      if (acts.includes('music')) { const m = Audio.toggleMusic(); syncAudioUI(); showMsg(m ? '音乐开启' : '音乐关闭', 'info', 700); }
      if (acts.includes('radioStation') && Radio) {
        Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
        if (!Audio.musicOn) Audio.setMusic(true);
        const st = Radio.nextStation(1);
        syncAudioUI();
        showRadioToast();
        if (st.type === 'synth') showMsg(`📻 ${st.name}`, 'info', 900);
      }
      if (acts.includes('radioNext') && Radio) {
        Audio.unlock ? Audio.unlock() : (Audio.init && Audio.init());
        if (!Audio.musicOn) Audio.setMusic(true);
        Radio.next(false, true);
        syncAudioUI();
        showRadioToast();
      }
      if (acts.includes('fps')) { state.showFps = !state.showFps; $('fps').classList.toggle('hidden', !state.showFps); }
    });
    window.addEventListener('keyup', (e) => {
      const acts = controls ? controls.matchKey(e.code) : [];
      for (const act of acts) {
        if (act === 'up' || act === 'down' || act === 'left' || act === 'right' || act === 'drift' || act === 'nitro' || act === 'lookBack') {
          keys[act] = false;
          e.preventDefault();
        } else if (act === 'shiftDown') {
          keys.lookLeft = false;
          e.preventDefault();
        } else if (act === 'shiftUp') {
          keys.lookRight = false;
          e.preventDefault();
        }
      }
    });

    // 鼠标拖动环绕旋转 / 滚轮缩放 / 双击回正 + 触屏菜单单指旋转与双指捏合缩放
    const canvas = renderer.domElement;
    const menuEl = $('menu');
    const menuTouches = new Map();
    let pinchDist = 0, pinchZoom = 1;
    function stopDrag() {
      if (!mouseCam.down) return;
      mouseCam.down = false;
      mouseCam.pointerId = -1;
      document.body.classList.remove('dragging');
    }
    function startDrag(e, captureEl) {
      if (e.pointerType !== 'touch' && e.button !== 0 && e.button !== 2) return;
      mouseCam.down = true;
      mouseCam.pointerId = e.pointerId;
      mouseCam.lastX = e.clientX;
      mouseCam.lastY = e.clientY;
      mouseCam.idle = 0;
      document.body.classList.add('dragging');
      if (captureEl && captureEl.setPointerCapture) {
        try { captureEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (state.touch && e.pointerType === 'touch') return;
      startDrag(e, canvas);
    });
    menuEl.addEventListener('pointerdown', (e) => {
      if (state.mode !== 'menu' || e.target.closest('.m-ui-block')) return;
      if (e.pointerType === 'touch') {
        menuTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (menuTouches.size === 1) {
          startDrag(e, null);
        } else if (menuTouches.size === 2) {
          stopDrag();
          const pts = [...menuTouches.values()];
          pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchZoom = mouseCam.menuZoomT;
        }
        return;
      }
      startDrag(e, null);
    });
    window.addEventListener('pointermove', (e) => {
      if (state.mode === 'menu' && e.pointerType === 'touch' && menuTouches.has(e.pointerId)) {
        menuTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (menuTouches.size === 2 && pinchDist > 0) {
          const pts = [...menuTouches.values()];
          const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          mouseCam.idle = 0;
          mouseCam.menuZoomT = clamp(pinchZoom * (pinchDist / Math.max(20, d)), 0.42, 1.55);
          return;
        }
      }
      if (!mouseCam.down || (mouseCam.pointerId !== -1 && e.pointerId !== mouseCam.pointerId)) return;
      const dx = e.clientX - mouseCam.lastX;
      const dy = e.clientY - mouseCam.lastY;
      mouseCam.lastX = e.clientX;
      mouseCam.lastY = e.clientY;
      mouseCam.idle = 0;
      if (state.mode === 'menu') {
        cam.orbit -= dx * 0.0065;
        mouseCam.menuPitchT = clamp(mouseCam.menuPitchT + dy * 0.005, -0.22, 0.72);
      } else if (state.cam === 2) {
        mouseCam.yawT = clamp(mouseCam.yawT + dx * 0.005, -1.25, 1.25);
        mouseCam.pitchT = clamp(mouseCam.pitchT - dy * 0.004, -0.35, 0.30);
      } else {
        mouseCam.yawT -= dx * 0.0065;
        mouseCam.pitchT = clamp(mouseCam.pitchT + dy * 0.0055, -0.26, 0.95);
      }
    });
    function releaseMenuTouch(e) {
      if (menuTouches.has(e.pointerId)) {
        menuTouches.delete(e.pointerId);
        if (menuTouches.size < 2) pinchDist = 0;
      }
    }
    window.addEventListener('pointerup', (e) => {
      releaseMenuTouch(e);
      if (e.pointerId === mouseCam.pointerId || mouseCam.pointerId === -1) stopDrag();
    });
    window.addEventListener('pointercancel', (e) => {
      releaseMenuTouch(e);
      stopDrag();
    });
    function onWheel(e) {
      if (state.mode === 'menu') {
        if (e.target.closest('.m-ui-block')) return;
        e.preventDefault();
        mouseCam.idle = 0;
        mouseCam.menuZoomT = clamp(mouseCam.menuZoomT * (1 + e.deltaY * 0.001), 0.42, 1.55);
      } else if (state.cam !== 2 && (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished')) {
        e.preventDefault();
        mouseCam.idle = 0;
        mouseCam.zoomT = clamp(mouseCam.zoomT * (1 + e.deltaY * 0.001), 0.38, 1.85);
      }
    }
    canvas.addEventListener('wheel', onWheel, { passive: false });
    menuEl.addEventListener('wheel', onWheel, { passive: false });
    menuEl.addEventListener('dblclick', (e) => {
      if (state.mode !== 'menu' || e.target.closest('.m-ui-block')) return;
      mouseCam.menuPitchT = state.menuTab === 'garage' ? 0.14 : 0;
      mouseCam.menuZoomT = state.menuTab === 'garage' ? 0.94 : 1;
    });
    canvas.addEventListener('dblclick', () => {
      if (state.mode === 'menu') {
        mouseCam.menuPitchT = 0; mouseCam.menuZoomT = 1;
        return;
      }
      const hadOffset = Math.abs(mouseCam.yawT) > 0.04 || Math.abs(mouseCam.pitchT) > 0.04 || Math.abs(mouseCam.zoomT - 1) > 0.05;
      resetMouseCam(false);
      if (hadOffset) showMsg('视角已回正', 'info', 700);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('blur', () => { clearDrivingKeys(); stopDrag(); });
    document.addEventListener('visibilitychange', () => {
      if (Radio) Radio.setPageHidden(document.hidden);
      if (document.hidden) { stopDrag(); setPause(true); }
      else if (Audio.ctx && Audio.ctx.state === 'suspended') { Audio.init && Audio.init(); }
    });
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
  }

  function doManualShift(dir) {
    if (!player || !player.manual || player.out || player.finished) return { ok: false, reason: 'inactive' };
    if (state.mode !== 'racing' && state.mode !== 'countdown') return { ok: false, reason: 'mode' };
    const r = Ph.shiftGear(player, dir);
    if (r.ok) {
      player._pendingShiftEvt = dir > 0 ? 1 : -1;
      head.shiftKick = dir > 0 ? -0.024 : 0.020;
      if (r.gear === 0) showMsg('空挡 N', 'info', 750);
      else if (r.gear === -1) showMsg('倒挡 R', 'warn', 850);
    } else {
      Audio.shiftReject && Audio.shiftReject();
      if (r.reason === 'overrev') showMsg('转速过高!', 'warn', 650);
      else if (r.reason === 'speed') showMsg('车速过快,先减速!', 'warn', 700);
    }
    return r;
  }

  function gearLabelOf(c) {
    if (c && c.manual) {
      return c.gear === -1 ? 'R' : c.gear === 0 ? 'N' : String(c.gear);
    }
    const sp = Math.abs(c ? c.vf : 0);
    let gear = sp < 0.8 ? ((c && c.vf < -1) ? 'R' : 'N') : String(Audio.gearOf(sp) + 1);
    if (c && c.vf < -0.8) gear = 'R';
    return gear;
  }

  function usePlayerItem() {
    if (!player || state.mode !== 'racing' || player.out || player.finished || !Items.enabled) return;
    if (!player.item) return;
    if (!Items.use(player, cars)) showMsg('道具抽取中…', 'info', 500);
  }

  function resetPlayer() {
    Ph.resetOnTrack(player, 0);
    player.nitro = player.infiniteNitro ? 1 : Math.max(0, player.nitro - 0.15);
    player.stunT = 0; player.recoverT = 0;
    showMsg('已复位', 'info', 800);
  }

  function readPlayerInput(c) {
    const inp = c.inp;
    const brakeOn = keys.down || touch.brake;
    const autoGas = Boolean(controls && controls.isTouchEnabled() && controls.isAutoGas() && !brakeOn);
    inp.throttle = (keys.up || touch.gas || autoGas) ? 1 : 0;
    inp.brake = brakeOn ? 1 : 0;
    const btnSteer = ((keys.right || touch.right) ? 1 : 0) - ((keys.left || touch.left) ? 1 : 0);
    inp.steer = clamp(btnSteer + (touch.steerVal || 0), -1, 1);
    inp.drift = keys.drift || touch.drift;
    inp.nitro = keys.nitro || touch.nitro;
    if (window.__forceInput) Object.assign(inp, window.__forceInput);
  }

  /* ---------------- 主循环 ---------------- */
  let last = 0, acc = 0, fpsAcc = 0, fpsN = 0;
  const aiCtx = { cars: null, player: null, rubber: 1, locked: false, laneHint: null, rubberScale: 1 };

  function loop(now) {
    requestAnimationFrame(loop);
    let dt = (now - last) / 1000; last = now;
    if (dt < 0) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    frame(dt, true);
  }

  function spectateList() {
    return (state.sorted || cars).filter(c => !c.out);
  }
  function selectSpectate(car) {
    if (!car || car.out) return;
    state.spectateId = car.id;
    head.init = false;
    cam.yaw = car.heading;
    if (state.resultsShown) renderResultsTable();
    showMsg('观战: ' + car.name, 'info', 900);
  }
  function switchSpectate(dir) {
    if (!(player && (player.out || state.spectate))) return;
    const alive = spectateList();
    if (alive.length <= 1) return;
    let idx = alive.findIndex(c => c.id === state.spectateId);
    if (idx < 0) idx = 0;
    selectSpectate(alive[(idx + dir + alive.length) % alive.length]);
  }
  function camTarget() {
    if (player && (player.out || state.spectate)) {
      const alive = spectateList();
      if (!alive.length) return player;
      let c = alive.find(x => x.id === state.spectateId);
      if (!c) { c = alive[0]; state.spectateId = c.id; }
      return c;
    }
    return player;
  }

  function frame(dt, doRender) {
    if (state.loading) return;
    if (doRender) qualityTick(dt);
    if (state.showFps) { fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = (fpsN / fpsAcc).toFixed(0) + ' FPS Q' + Q.level + '  draw:' + renderer.info.render.calls + ' tri:' + (renderer.info.render.triangles / 1000).toFixed(0) + 'k'; fpsAcc = 0; fpsN = 0; } }
    if (state.paused) { if (doRender) renderFrame(); return; }
    state.time += dt;

    if (state.mode === 'menu') {
      menuCamera(dt);
      world.update(dt, camera, player, state.time);
      itemVis.update(dt, state.time);
      updateFxParticles(dt);
      if (doRender) renderFrame();
      return;
    }

    // --- 倒计时 ---
    if (state.mode === 'countdown') {
      state.cd += dt;
      const steps = [0.4, 1.4, 2.4, 3.4];
      for (let i = 0; i < 4; i++) {
        if (state.cd >= steps[i] && state.cdStep < i) {
          state.cdStep = i;
          if (i < 3) { showCount(String(3 - i)); world.startLights.set(i + 1, false); Audio.beep(520, 0.22); }
          else { showCount('GO!', true); world.startLights.set(0, true); Audio.go(); state.mode = 'racing'; state.raceTime = 0; showMsg(state.raceMode === 'elim' ? '淘汰赛开始!' : state.raceMode === 'qual' ? `${qualStageName(cars.length, state.qual.round)} · 出发!` : '出发!', 'good', 1200); }
        }
      }
    }
    if (state.mode === 'racing' || state.mode === 'finished') state.raceTime += dt;
    if (state.mode === 'racing' && state.raceTime > 14 && !hudCache.hintsFaded) { hudCache.hintsFaded = true; $('hints').classList.add('fade'); }

    // --- 物理(固定步长 120Hz)---
    acc += dt;
    const H = 1 / 120; let steps = 0;
    while (acc >= H && steps < 14) { physics(H); acc -= H; steps++; }
    if (steps >= 14) acc = 0;

    afterPhysics(dt);
    const tgt = camTarget();
    updateCamera(dt, tgt);
    world.update(dt, camera, tgt, state.time);
    itemVis.update(dt, state.time);
    updateFxParticles(dt);
    skid.flush();
    if (doRender) renderFrame();
  }

  /* ---------------- 自适应画质(按帧率动态调整) ---------------- */
  const Q = { level: 3, max: 3, acc: 0, n: 0, win: 0, goodWindows: 0, since: 0, auto: true };
  function applyQuality() {
    const dpr = window.devicePixelRatio || 1;
    const L = Q.level;
    const pr = [0.7, 1, Math.min(dpr, 1.5), Math.min(dpr, 2)][L];
    renderer.setPixelRatio(Math.max(0.6, Math.min(pr, 2)));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    const sz = [512, 1024, 2048, 2048][L];
    const sh = world.sun.shadow;
    if (sh.mapSize.x !== sz) { sh.mapSize.set(sz, sz); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    // 注意:不能在低画质时关闭 shadowMap.enabled —— 它是着色器程序 key 的一部分,开关一次会让场景里
    // 所有材质同步重编译(在帧率本来就低的时候再卡 1 秒以上)。改为最低档用小阴影贴图 + 隔帧更新。
    renderer.shadowMap.enabled = true;
    Q.shadowEvery = L === 0 ? 2 : 1;
    world.decorScale = [0.45, 0.65, 0.85, 1][L];
    world._forceCull = true;
  }
  function qualityTick(dt) {
    if (!Q.auto || state.mode === 'boot') return;
    Q.acc += dt; Q.n++; Q.since += dt;
    if (Q.acc < 1.5) return;
    const fps = Q.n / Q.acc; Q.acc = 0; Q.n = 0;
    Q.fps = fps;
    if (fps < 36 && Q.level > 0) { Q.level--; Q.since = 0; Q.goodWindows = 0; applyQuality(); }
    else if (fps > 57 && Q.level < Q.max) { if (++Q.goodWindows >= 3 && Q.since > 8) { Q.level++; Q.since = 0; Q.goodWindows = 0; applyQuality(); } }
    else if (fps <= 57) Q.goodWindows = 0;
  }

  function physics(h) {
    const racing = state.mode === 'racing' || state.mode === 'finished';
    aiCtx.cars = cars; aiCtx.player = player; aiCtx.rubber = 1;
    aiCtx.laneHint = Items.enabled ? Items.laneHint : null;
    let n = 0;
    for (const c of cars) {
      if (c.out) continue;
      if (c.isPlayer && !c.finished && !window.__autodrive) readPlayerInput(c);
      else if (c.ai) {
        aiCtx.locked = !racing || state.raceTime < c.ai.startDelay;
        Ph.aiControl(c, h, aiCtx);
      }
      const locked = !racing || (c.ai && state.raceTime < c.ai.startDelay && !c.isPlayer);
      Ph.stepCar(c, h, locked);
      Ph.trackUpdate(c, h);
      n++;
    }
    Ph.carCollisions(cars.filter(c => !c.out));
  }

  /* ---------------- 淘汰赛 ---------------- */
  function eliminate(c) {
    c.out = true; c.outRound = ++state.elim.count; c.outTime = state.raceTime;
    state.elim.order.push(c);
    c.model.group.visible = false; c.speed = 0; c.vx = c.vz = 0; c.vf = 0;
    // 爆炸烟火
    const cy = c.y || 0;
    for (let i = 0; i < 40; i++) sparks.spawn(c.x, cy + 0.7 + Math.random() * 0.8, c.z, (Math.random() - 0.5) * 22, 4 + Math.random() * 9, (Math.random() - 0.5) * 22, 0.4, 0.07, 0.6 + Math.random() * 0.6, 1.0, 0.45 + Math.random() * 0.4, 0.15, 1, 16, 0.4);
    for (let i = 0; i < 16; i++) smoke.spawn(c.x + (Math.random() - 0.5) * 2, cy + 0.6, c.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, 1.4, 6, 1.4 + Math.random() * 0.8, 0.25, 0.25, 0.27, 0.6, -0.5, 1.2);
    const alive = activeCars().length;
    if (c.isPlayer) {
      Audio.elimSelf(); showMsg('你被淘汰了!', 'warn', 2400);
      const rank = alive + 1;
      $('outTitle').textContent = `第 ${state.elim.count} 轮被淘汰`;
      $('outSub').textContent = `最终名次 第 ${rank} 名 / ${cars.length}`;
      setTimeout(() => {
        if (state.mode === 'racing' && !state.resultsShown) {
          $('outbox').classList.remove('hidden'); clearDrivingKeys();
          if (controls) controls.syncVisibility();
          requestAnimationFrame(() => focusDefaultUi('outbox', true));
        }
      }, 1700);
    } else {
      Audio.elim(); showMsg(`${c.name} 被淘汰!`, 'warn', 1500);
    }
    if (alive <= ELIM.keep && !state.elim.sprint) startSprint();
  }

  function startSprint() {
    const E = state.elim; E.sprint = true;
    const list = activeCars();
    const lead = Math.max(...list.map(c => c.total));
    state.lapsEff = Math.ceil((lead + 0.55 * Track.L) / Track.L);
    setTimeout(() => showMsg('决赛圈!冲向终点线!', 'good', 2600), 1500);
    Audio.lap();
  }

  function updateElim(dt) {
    const E = state.elim;
    if (state.raceMode !== 'elim' || state.mode !== 'racing' || E.sprint) return;
    E.timer -= dt;
    const list = activeCars();
    if (E.timer <= 3.05 && E.timer > 0) {
      const sec = Math.ceil(E.timer);
      if (hudCache.elimBeep !== sec) { hudCache.elimBeep = sec; Audio.beep(sec === 1 ? 900 : 660, 0.12); }
    }
    if (E.timer <= 0 && list.length > ELIM.keep) {
      let worst = null;
      for (const c of list) if (!c.finished && (!worst || c.total < worst.total)) worst = c;
      if (worst) eliminate(worst);
      E.timer = list.length - 1 > 6 ? ELIM.interval : ELIM.intervalLate;
    }
  }

  /* ---------------- 每帧逻辑:圈数、排名、道具、特效、HUD ---------------- */
  function afterPhysics(dt) {
    const L = Track.L;
    for (const c of cars) {
      if (c.out) continue;
      // 圈数
      if (!c.crossed && c.total >= 0) { c.crossed = true; c.lapStart = state.raceTime; }
      if (c.crossed && !c.finished) {
        const lapNow = Math.floor(c.total / L) + 1;
        while (c.lap < lapNow && !c.finished) {
          const lt = state.raceTime - c.lapStart;
          c.lapTimes.push(lt); c.bestLap = c.bestLap ? Math.min(c.bestLap, lt) : lt; c.lapStart = state.raceTime;
          c.lap++;
          if (c.lap > state.lapsEff) { c.finished = true; c.finishTime = state.raceTime; }
          else if (c.isPlayer && (state.raceMode === 'race' || state.raceMode === 'qual')) onPlayerLap(c, lt);
        }
      }
      // 碰撞声/火花
      if (c.wallHit > 2.5 || c.hit > 2.5) {
        const k = Math.max(c.wallHit, c.hit);
        spawnSparks(c, Math.min(26, 6 + k * 0.8), c.wallHit > c.hit);
        if (c.isPlayer) { Audio.hit(k); cam.shake = Math.max(cam.shake, Math.min(0.6, k / 40)); }
        else if (Math.hypot(c.x - player.x, c.z - player.z) < 35) Audio.hit(k * 0.4);
      }
      c.wallHit = 0; c.hit = 0;
    }

    // 淘汰赛计时
    if (state.mode === 'racing') updateElim(dt);

    // 排名:存活车辆按进度排,淘汰者按淘汰先后排在后面
    const sorted = cars.filter(c => !c.out).sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1; if (b.finished) return 1;
      return b.total - a.total;
    });
    const outs = cars.filter(c => c.out).sort((a, b) => b.outRound - a.outRound);
    sorted.push(...outs);
    sorted.forEach((c, i) => { c.rank = i + 1; });
    state.sorted = sorted;

    // 道具
    if (state.mode === 'racing' || state.mode === 'finished') {
      Items.update(dt, cars);
      handleItemEvents();
      for (const m of Items.missiles) {          // 导弹尾焰
        const my = m.y || 0;
        fire.spawn(m.x, my + 0.95, m.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 2, 0.55, 0.1, 0.25, 1.0, 0.65, 0.25, 0.9, 0, 3);
        smoke.spawn(m.x, my + 0.95, m.z, (Math.random() - 0.5) * 1.5, 0.4, (Math.random() - 0.5) * 1.5, 0.5, 2.6, 0.9, 0.85, 0.85, 0.88, 0.4, 0, 1.2);
      }
    }

    // 玩家专属事件
    const p = player;
    if (p && !p.out) {
      // 氮气启停
      if (p.nitroOn && !p._nitroPrev) { Audio.nitro(); showMsg('氮气喷射!', 'nitro', 900); $('flash').classList.add('on'); }
      if (!p.nitroOn && p._nitroPrev) $('flash').classList.remove('on');
      p._nitroPrev = p.nitroOn;
      // 漂移 / 出弯小喷
      if (p.drift && !p._driftPrev) { Audio.drift(); }
      if (!p.drift && p._driftPrev) {
        Audio.driftEnd();
        if (p.driftEndTime > 0.9) { showMsg('漂移加速!', 'good', 900); Audio.boost(); p.driftEndTime = 0; }
      }
      p._driftPrev = p.drift;
    }
    // 比赛结束判定
    if (p && state.mode === 'racing') {
      const anyFin = cars.some(c => c.finished);
      if (p.finished) {
        state.mode = 'finished'; state.finishedAt = state.time;
        p.manual = false;
        if (!p.ai) Ph.makeAI(p, 0.8, DIFFS[1]);
        Audio.finish();
        $('hud').classList.remove('spec'); $('outbox').classList.add('hidden');
        const r = p.rank;
        if (state.raceMode === 'qual') {
          if (cars.length <= 2) showMsg(r === 1 ? '🏆 1v1 冠军!!' : '亚军 · 惜败决赛!', r === 1 ? 'good' : 'warn', 2400);
          else showMsg(r <= state.qual.cut ? '成功晋级下一场!!' : '止步本轮 · 遗憾淘汰!', r <= state.qual.cut ? 'good' : 'warn', 2400);
        } else {
          showMsg(r === 1 ? '冠军!!' : (state.raceMode === 'elim' && r <= 3 ? `第 ${r} 名!` : '冲线!'), 'good', 2400);
        }
      } else if (p.out && anyFin) {
        state.mode = 'finished'; state.finishedAt = state.time; $('outbox').classList.add('hidden');
      }
    }
    if (p && state.mode === 'finished') {
      if (!state.resultsShown) {
        if (state.time - state.finishedAt >= 1.0) showResults();
      } else {
        resultsT -= dt;
        if (resultsT <= 0) { resultsT = 0.25; renderResultsTable(); }
      }
    }

    // 特效 + 模型同步
    if (p && p.manual && p.gear === 0 && p.inp.throttle > 0.5 && state.mode === 'racing' && !p.out && !p.finished) {
      if (!p._neutralHintAt || state.time - p._neutralHintAt > 2.2) {
        p._neutralHintAt = state.time;
        const upKey = controls ? controls.getKeyLabel('shiftUp', true).split(' / ')[0] : '→';
        showMsg(`空挡 N · 按 ${upKey} 升入 1 挡`, 'info', 900);
      }
    }
    for (const c of cars) if (!c.out) emitCarFx(c, dt);
    syncModels(dt, false);
    updateHud(dt);

    // 音频(跟随当前镜头车辆)
    const tg = camTarget();
    if (tg && (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished')) {
      const isP = tg === player;
      const thr = state.mode === 'countdown' ? ((keys.up || touch.gas) ? 0.8 : 0) : (isP && !tg.finished ? (tg.inp.throttle || 0) : Math.max(0.35, tg.inp.throttle || 0));
      const shiftEvt = isP ? (tg._pendingShiftEvt || 0) : 0;
      if (isP) tg._pendingShiftEvt = 0;
      Audio.updateEngine(Math.abs(tg.vf), thr, tg.nitroOn || tg.turboT > 0, dt, {
        brake: tg.inp.brake, grass: tg.onGrass, stun: tg.stunT > 0,
        manual: Boolean(isP && tg.manual), gear: tg.gear, shiftEvt
      });
      // 轮胎声:侧滑 / 漂移(只要在漂移就一定有尖叫)/ 打滑旋转 / 急刹抱死;草地给碎石摩擦声
      let skidAmt = (tg.speed > 10 && !tg.onGrass) ? clamp((Math.abs(tg.slip) - 0.10) / 0.22, 0, 1) : 0;
      if (tg.drift && tg.speed > 12 && !tg.onGrass) skidAmt = Math.max(skidAmt, clamp(0.55 + Math.abs(tg.slip) * 1.2, 0.55, 1));
      if (tg.stunT > 0) skidAmt = Math.max(skidAmt, 0.9);
      if (tg.inp.brake > 0.5 && tg.vf > 28 && !tg.onGrass) skidAmt = Math.max(skidAmt, 0.35);
      Audio.setSkid(skidAmt, tg.onGrass ? clamp(tg.speed / 40, 0, 1) : 0, tg.speed);
      // 对手发动机声(最近 3 辆,距离衰减 + 声像 + 多普勒)
      if (Audio.ready && dt > 0) {
        camera.getWorldDirection(_fw);
        const fl = Math.hypot(_fw.x, _fw.z) || 1, rx = -_fw.z / fl, rz = _fw.x / fl;
        const near3 = []; let osk = 0;
        for (const c of cars) {
          if (c === tg || c.out) continue;
          const dx = c.x - camera.position.x, dz = c.z - camera.position.z, d = Math.hypot(dx, dz);
          if (d > 120 || d < 0.5) continue;
          let sl = (c.speed > 10 && !c.onGrass) ? clamp((Math.abs(c.slip) - 0.12) / 0.25, 0, 1) : 0;
          if (c.stunT > 0) sl = 0.9;
          if (sl > 0) osk = Math.max(osk, sl / Math.pow(1 + d / 18, 1.5));
          const closing = -((c.vx - tg.vx) * dx + (c.vz - tg.vz) * dz) / d;
          near3.push({ id: c.id, speed: c.vf, throttle: c.stunT > 0 ? 0 : (c.inp.throttle || 0), dist: d, pan: (dx * rx + dz * rz) / d, closing });
        }
        near3.sort((a, b) => a.dist - b.dist);
        Audio.updateOthers(near3, dt);
        Audio.setOtherSkid(osk);
      }
    }
  }
  const _fw = new THREE.Vector3();

  function onPlayerLap(c, lt) {
    Audio.lap();
    const best = c.bestLap === lt;
    const last = c.lap === state.laps;
    showMsg(last ? '最后一圈!' : `第 ${c.lap} 圈`, last ? 'warn' : 'good', 1500);
    if (!bestLapAll || lt < bestLapAll) { bestLapAll = lt; try { localStorage.setItem(bestKey(), String(lt)); } catch (e) { /* ignore */ } }
    hudCache.lastLapText = `上一圈 <b>${fmt(lt)}</b>${best ? ' · 本场最快' : ''}`;
  }

  /* ---------------- 道具事件 ---------------- */
  const near = (x, z, r) => Math.hypot(x - camera.position.x, z - camera.position.z) < r;
  function burst(x, z, y, n, spd, rgb, size, life) {
    for (let i = 0; i < n; i++) sparks.spawn(x, y + Math.random() * 0.6, z, (Math.random() - 0.5) * spd, 2 + Math.random() * spd * 0.5, (Math.random() - 0.5) * spd, size, 0.05, life * (0.6 + Math.random() * 0.6), rgb[0], rgb[1], rgb[2], 1, 12, 0.4);
  }
  function handleItemEvents() {
    const evs = Items.events;
    for (const e of evs) {
      const c = e.car;
      switch (e.type) {
        case 'pickup':
          if (c.isPlayer) { Audio.pickup(); showMsg(`获得 ${Items.INFO[e.item].name}`, 'good', 900); }
          burst(e.box.x, e.box.z, (e.box.y || 0) + 1.2, 10, 8, [1, 0.9, 0.4], 0.28, 0.5);
          break;
        case 'use':
          if (c.isPlayer) { Audio.itemUse(e.item); showMsg(Items.INFO[e.item].name + '!', e.item === 'shield' ? 'nitro' : 'good', 800); }
          else if (near(c.x, c.z, 60)) Audio.itemUse(e.item, 0.5);
          if (e.item === 'turbo' || e.item === 'nitro') burst(c.x, c.z, (c.y || 0) + 0.5, 14, 10, [0.4, 0.8, 1], 0.3, 0.5);
          break;
        case 'hit':
          burst(c.x, c.z, (c.y || 0) + 0.5, 26, 16, [1, 0.6, 0.2], 0.4, 0.7);
          for (let i = 0; i < 8; i++) smoke.spawn(c.x + (Math.random() - 0.5) * 2, (c.y || 0) + 0.6, c.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 4, 1.2, 5, 1.2, 0.3, 0.3, 0.32, 0.6, -0.4, 1.2);
          if (c.isPlayer) { Audio.hit(26); cam.shake = Math.max(cam.shake, 0.9); showMsg(e.kind === 'missile' ? '被导弹击中!' : '打滑了!', 'warn', 1300); }
          else if (e.src && e.src.isPlayer) { showMsg(`击中 ${c.name}!`, 'good', 1100); Audio.hit(14); }
          else if (near(c.x, c.z, 70)) Audio.hit(14);
          break;
        case 'blocked':
          burst(c.x, c.z, (c.y || 0) + 0.8, 24, 14, [0.4, 0.85, 1], 0.35, 0.6);
          if (c.isPlayer) { Audio.shieldBreak(); showMsg('护盾挡下攻击!', 'nitro', 1100); } else if (near(c.x, c.z, 60)) Audio.shieldBreak();
          break;
        case 'explode':
          burst(e.x, e.z, (e.y || 0) + 0.6, 30, 18, [1, 0.7, 0.25], 0.5, 0.8);
          for (let i = 0; i < 10; i++) fire.spawn(e.x, (e.y || 0) + 0.8, e.z, (Math.random() - 0.5) * 8, 1 + Math.random() * 4, (Math.random() - 0.5) * 8, 1.4, 0.2, 0.5, 1.0, 0.55, 0.2, 0.9, 0, 3);
          if (near(e.x, e.z, 90)) Audio.explode();
          break;
        case 'zap':
          if (c.isPlayer) { $('flash').classList.add('on'); setTimeout(() => { if (!player.nitroOn) $('flash').classList.remove('on'); }, 250); }
          for (const v of e.victims) {
            burst(v.x, v.z, (v.y || 0) + 1.0, 22, 10, [0.7, 0.85, 1], 0.3, 0.8);
            if (v.isPlayer) { showMsg('被闪电击中!', 'warn', 1400); cam.shake = Math.max(cam.shake, 0.6); }
          }
          if (c.isPlayer && e.victims.length) showMsg(`闪电!${e.victims.length} 人减速`, 'nitro', 1200);
          Audio.zap();
          break;
        case 'pad':
          if (c.isPlayer) { Audio.boost(); showMsg('加速带!', 'nitro', 700); cam.shake = Math.max(cam.shake, 0.15); }
          burst(c.x, c.z, (c.y || 0) + 0.3, 10, 8, [0.5, 0.9, 1], 0.25, 0.4);
          break;
        case 'fizzle':
          burst(e.x, e.z, (e.y || 0) + 0.6, 8, 6, [0.8, 0.8, 0.8], 0.25, 0.4);
          break;
      }
    }
    evs.length = 0;
  }

  function ordinal(n) { return n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH'; }
  function fmt(t) {
    if (!isFinite(t) || t <= 0) return '--:--.---';
    const m = Math.floor(t / 60), s = t - m * 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0');
  }

  let resultsT = 0;
  function renderResultsTable() {
    const elim = state.raceMode === 'elim';
    const qual = state.raceMode === 'qual';
    const sorted = state.sorted || cars;
    const body = $('resBody');
    if (!body) return;
    body.innerHTML = '';
    const best = Math.min(...cars.map(c => c.bestLap || 1e9));
    const cut = qual ? state.qual.cut : 0;
    const isFinal = qual && cars.length <= 2;
    const qualified = qual && player.rank <= cut;
    if (qual && !isFinal && qualified) {
      state.qual.nextRoster = sorted.slice(0, cut).map(c => ({
        isPlayer: !!c.isPlayer, name: c.name, color: c.color, num: c.num, rid: c.rid,
        skill: c.rosterSkill || 0.85, model: c.carModel || 'gt3'
      }));
    } else if (qual) {
      state.qual.nextRoster = null;
    }

    const watching = state.spectate ? camTarget() : null;
    $('resCol').textContent = elim ? '结果' : '总成绩';
    sorted.forEach((c, i) => {
      const tr = document.createElement('tr');
      if (!c.out) tr.dataset.cid = String(c.id);
      if (c.isPlayer) tr.classList.add('me');
      if (watching && watching === c) tr.classList.add('watching');
      if (qual && i === cut - 1 && i < sorted.length - 1) tr.classList.add('cutline');
      if (qual && i >= cut) tr.classList.add('out-row');
      let t;
      if (elim) {
        t = c.out ? `第 ${c.outRound} 轮淘汰 · ${fmt(c.outTime)}` : (c.finished ? '决赛 ' + fmt(c.finishTime) : `距终点 ${Math.max(0, Math.round(state.lapsEff * Track.L - c.total))} m`);
      } else {
        t = c.finished ? fmt(c.finishTime) : `行驶中 · 距终点 ${Math.max(0, Math.round(state.lapsEff * Track.L - c.total))} m`;
      }
      let badge = '';
      if (qual) {
        if (isFinal) badge = i === 0 ? '<span class="qbadge champ">🏆 冠军</span>' : '<span class="qbadge out">亚军</span>';
        else badge = i < cut ? '<span class="qbadge ok">晋级</span>' : '<span class="qbadge out">淘汰</span>';
      }
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1);
      tr.innerHTML = `<td>${medal}</td><td><u style="background:${U.hex(c.color)}"></u>${c.name}${badge}</td><td>${t}</td><td>${c.bestLap && !elim ? fmt(c.bestLap) : '--'}${c.bestLap === best && !elim ? ' ★' : ''}</td>`;
      body.appendChild(tr);
    });
  }

  function showResults() {
    state.resultsShown = true;
    state.spectate = true;
    const alive = spectateList();
    if (state.spectateId < 0 || !alive.some(c => c.id === state.spectateId)) {
      state.spectateId = player.out ? (alive[0] ? alive[0].id : -1) : player.id;
    }
    const elim = state.raceMode === 'elim';
    const qual = state.raceMode === 'qual';
    const cut = qual ? state.qual.cut : 0;
    const isFinal = qual && cars.length <= 2;
    const qualified = qual && player.rank <= cut;
    renderResultsTable();
    resultsT = 0.25;
    const r = player.rank;
    const nextBtn = $('nextRoundBtn'), againBtn = $('againBtn');
    if (nextBtn) nextBtn.classList.add('hidden');
    if (againBtn) { againBtn.className = 'pri'; againBtn.textContent = '再来一局'; }

    if (elim) {
      $('resTitle').textContent = player.out ? `淘汰赛 · 第 ${r} 名` : (r === 1 ? '🏆 淘汰赛冠军!' : r <= 3 ? `第 ${r} 名 · 登上领奖台` : `第 ${r} 名`);
      $('resYou').textContent = player.out ? `你在第 ${player.outRound} 轮被淘汰` : `决赛用时 ${fmt(player.finishTime)}`;
    } else if (qual) {
      const stage = qualStageName(cars.length, state.qual.round);
      if (isFinal) {
        $('resTitle').textContent = r === 1 ? '🏆 晋级赛总冠军!' : '🥈 晋级赛亚军';
        $('resYou').textContent = (r === 1 ? '1v1 决赛获胜!' : '惜败 1v1 冠军决赛') + ` · 总用时 ${fmt(player.finishTime)} · 最快圈 ${fmt(player.bestLap)}`;
      } else if (qualified) {
        const nextStage = qualStageName(cut, state.qual.round + 1);
        $('resTitle').textContent = `✅ 成功晋级! (${stage})`;
        $('resYou').textContent = `第 ${r} 名晋级下一场 (${nextStage}) · 总用时 ${fmt(player.finishTime)}`;
        if (nextBtn) { nextBtn.textContent = `进入${nextStage} ›`; nextBtn.classList.remove('hidden'); }
        if (againBtn) { againBtn.className = ''; againBtn.textContent = '重新挑战'; }
      } else {
        $('resTitle').textContent = `❌ 遗憾止步 (${stage})`;
        $('resYou').textContent = `第 ${r} 名未能进入前 ${cut} 名 · 总用时 ${fmt(player.finishTime)}`;
      }
    } else {
      $('resTitle').textContent = r === 1 ? '🏆 冠军!' : r <= 3 ? `第 ${r} 名 · 登上领奖台` : `第 ${r} 名`;
      $('resYou').textContent = `总用时 ${fmt(player.finishTime)} · 你的最快圈 ${fmt(player.bestLap)}` + (bestLapAll ? ` · 本图历史最快 ${fmt(bestLapAll)}` : '');
    }
    $('hud').classList.add('spec', 'results-open');
    $('results').classList.remove('hidden', 'collapsed');
    if ($('resExpandBtn')) $('resExpandBtn').classList.add('hidden');
    $('outbox').classList.add('hidden');
    clearDrivingKeys();
    if (controls) controls.syncVisibility(); else $('touch').classList.add('hidden');
    requestAnimationFrame(() => focusDefaultUi('results', true));
  }

  /* ---------------- 模型同步 ---------------- */
  function syncModels(dt, snap) {
    for (const c of cars) {
      const m = c.model, s = c.skin;
      if (c.out) { m.group.visible = false; continue; }
      const cy = c.y || 0;
      m.group.position.set(c.x, cy + 0.05, c.z);
      m.group.rotation.y = c.heading;
      // 远距离 LOD:离相机 > 46m 隐藏胎侧 / 刹车盘 / 卡钳 / 号码贴花(菜单与玩家/观战车永远保留高精度细节)
      if (m.setLod) {
        if (state.mode === 'boot' || state.mode === 'menu' || c.isPlayer || c === camTarget()) {
          m.setLod(false);
        } else {
          const ddx = c.x - camera.position.x, ddz = c.z - camera.position.z, d2 = ddx * ddx + ddz * ddz;
          if (d2 > 46 * 46) m.setLod(true); else if (d2 < 40 * 40) m.setLod(false);
        }
      }
      // 车身侧倾/俯仰 + 贴合路面坡度
      const lat = c.yawRate * c.speed;
      const acc = dt > 0 ? (c.vf - s.vfPrev) / dt : 0; s.vfPrev = c.vf;
      const sH = Math.sin(c.heading), cH = Math.cos(c.heading);
      const tx = (c.trk && c.trk.tx) || 0, tz = (c.trk && c.trk.tz) || 1;
      const roadP = -Math.atan((c.slope || 0) * (sH * tx + cH * tz));
      const roadR = Math.atan((c.slope || 0) * (cH * tx - sH * tz));
      const rollT = clamp(lat * 0.0022, -0.11, 0.11) + roadR;
      const pitchT = clamp(-acc * 0.0012, -0.05, 0.05) + roadP;
      const k = snap ? 1 : Math.min(1, dt * 8);
      s.rollS += (rollT - s.rollS) * k; s.pitchS += (pitchT - s.pitchS) * k;
      m.tilt.rotation.z = s.rollS; m.tilt.rotation.x = s.pitchS;
      // 车轮
      const steerVis = clamp(-c.steer * 0.42 - c.slip * 0.45 * (c.drift ? 1 : 0.4), -0.7, 0.7);
      s.steerVis += (steerVis - s.steerVis) * Math.min(1, dt * 14 + (snap ? 1 : 0));
      for (const w of m.wheels) { if (w.front) w.pivot.rotation.y = s.steerVis; w.spin.rotation.x = c.wheelSpin; }
      // 灯与火焰(氮气 / 涡轮)
      m.setBrake(c.brakeLight > 0);
      const nf = c.nitroOn || c.turboT > 0;
      for (let i = 0; i < m.flames.length; i++) {
        const f = m.flames[i]; f.visible = nf;
        if (nf) { const flick = 0.75 + Math.random() * 0.6; f.scale.z = (i % 2 ? 0.6 : 1) * flick * (c.isPlayer ? 1.15 : 1); f.scale.x = f.scale.y = (i % 2 ? 0.5 : 1) * (0.85 + Math.random() * 0.3); }
      }
      // 护盾(最后 1.5 秒闪烁提示)
      const sh = m.shield;
      const showSh = c.shieldT > 0 && (c.shieldT > 1.5 || Math.floor(state.time * 9) % 2 === 0);
      if (sh.visible !== showSh) sh.visible = showSh;
      if (showSh) sh.material.uniforms.uT.value = state.time;
    }
  }

  /* ---------------- 特效 ---------------- */
  function wheelPos(c, lat, back, out) {
    const sH = Math.sin(c.heading), cH = Math.cos(c.heading);
    out.x = c.x + sH * back + cH * lat; out.z = c.z + cH * back - sH * lat; return out;
  }
  const _w = { x: 0, z: 0 };
  function emitCarFx(c, dt) {
    if (dt <= 0) return;
    const s = c.skin, sp = c.speed;
    const driving = state.mode === 'racing' || state.mode === 'finished';
    const nearCam = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 160;
    let slipAmt = (sp > 9 && !c.onGrass) ? clamp((Math.abs(c.slip) - 0.11) / 0.24, 0, 1) : 0;
    if (c.inp.brake > 0.5 && c.vf > 28 && !c.onGrass) slipAmt = Math.max(slipAmt, 0.3);
    if (c.stunT > 0) slipAmt = Math.max(slipAmt, 0.9);
    if (!driving) slipAmt = 0;
    const cy = c.y || 0;
    const dirx = sp > 1 ? c.vx / sp : Math.sin(c.heading), dirz = sp > 1 ? c.vz / sp : Math.cos(c.heading);
    const ra = (c.model && c.model.rearAxle) || { lat: 0.96, back: -1.34 };
    for (let i = 0; i < 2; i++) {
      const lat = i ? ra.lat : -ra.lat;
      wheelPos(c, lat, ra.back, _w);
      const key = c.id * 2 + i;
      if (slipAmt > 0.06) {
        skid.add(key, _w.x, _w.z, dirx, dirz, 0.36, 0.62 * slipAmt, cy + 0.092);
        if (nearCam) {
          s.smokeAcc += dt * (70 * slipAmt);
          while (s.smokeAcc > 1) {
            s.smokeAcc -= 1;
            smoke.spawn(_w.x + (Math.random() - 0.5) * 0.4, cy + 0.2, _w.z + (Math.random() - 0.5) * 0.4,
              c.vx * 0.12 + (Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 1.2, c.vz * 0.12 + (Math.random() - 0.5) * 1.6,
              0.9, 4.2 + Math.random() * 2, 0.9 + Math.random() * 0.7, 0.94, 0.94, 0.96, 0.52 * Math.min(1, slipAmt + 0.2), -0.25, 1.4);
          }
        }
      } else skid.stop(key);
      // 漂移火花
      if (c.drift && Math.abs(c.slip) > 0.14 && nearCam) {
        s.driftAcc += dt * 34;
        while (s.driftAcc > 1) {
          s.driftAcc -= 1;
          const t = c.driftTime;
          const col = t > 2.0 ? [0.55, 0.75, 1.0] : t > 0.9 ? [1.0, 0.55, 0.15] : [1.0, 0.9, 0.45];
          sparks.spawn(_w.x, cy + 0.12, _w.z, -c.vx * 0.15 + (Math.random() - 0.5) * 5, 1.5 + Math.random() * 3, -c.vz * 0.15 + (Math.random() - 0.5) * 5,
            0.22, 0.08, 0.35 + Math.random() * 0.3, col[0], col[1], col[2], 1, 9, 0.6);
        }
      }
    }
    // 草地尘土(颜色随主题:沙漠偏黄、雪地偏白)
    if (c.onGrass && sp > 8 && nearCam) {
      s.smokeAcc += dt * 40 * Math.min(1, sp / 40);
      const dc = world.theme.dust || [0.55, 0.62, 0.35];
      while (s.smokeAcc > 1) {
        s.smokeAcc -= 1;
        wheelPos(c, (Math.random() - 0.5) * 2, -1.0, _w);
        smoke.spawn(_w.x, cy + 0.2, _w.z, -c.vx * 0.1 + (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, -c.vz * 0.1 + (Math.random() - 0.5) * 2,
          0.8, 3.5, 0.8 + Math.random() * 0.5, dc[0], dc[1], dc[2], 0.45, -0.2, 1.8);
      }
    }
    // 氮气 / 涡轮火焰粒子
    if ((c.nitroOn || c.turboT > 0) && nearCam) {
      s.flameAcc += dt * 140;
      const sH = Math.sin(c.heading), cH = Math.cos(c.heading);
      const exPts = (c.model && c.model.exhaustPts) || [[-0.5, 0.39, -2.34], [0.5, 0.39, -2.34]];
      while (s.flameAcc > 1) {
        s.flameAcc -= 1;
        const ep = exPts[Math.floor(Math.random() * exPts.length)];
        wheelPos(c, ep[0], ep[2], _w);
        const bv = 11 + Math.random() * 8;
        fire.spawn(_w.x, cy + ep[1] + 0.05, _w.z, c.vx * 0.7 - sH * bv + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.2, c.vz * 0.7 - cH * bv + (Math.random() - 0.5) * 1.5,
          0.55, 0.12, 0.22 + Math.random() * 0.18, 0.35, 0.65, 1.0, 0.9, 0, 3);
        if (Math.random() < 0.5) fire.spawn(_w.x, cy + ep[1] + 0.05, _w.z, c.vx * 0.7 - sH * bv * 0.6, (Math.random() - 0.5) * 1.2, c.vz * 0.7 - cH * bv * 0.6,
          0.45, 0.1, 0.18, 1.0, 0.7, 0.3, 0.9, 0, 3);
      }
    }
    // 打滑冒烟 / 被闪电电弧
    if (c.stunT > 0 && nearCam && Math.random() < dt * 40) {
      smoke.spawn(c.x + (Math.random() - 0.5) * 2, cy + 0.8, c.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 1.5, (Math.random() - 0.5) * 3, 0.8, 3.2, 0.9, 0.35, 0.35, 0.37, 0.5, -0.3, 1.2);
    }
    if (c.slowT > 0 && nearCam && Math.random() < dt * 30) {
      sparks.spawn(c.x + (Math.random() - 0.5) * 2, cy + 0.4 + Math.random() * 1.2, c.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.22, 0.05, 0.3, 0.7, 0.85, 1, 1, 10, 0.5);
    }
  }

  function spawnSparks(c, count, wall) {
    let ox = 0, oz = 0;
    const cy = c.y || 0;
    if (wall) { const sg = Math.sign(c.d) || 1; ox = c.trk.nx * sg * 1.0; oz = c.trk.nz * sg * 1.0; }
    for (let i = 0; i < count; i++) {
      sparks.spawn(c.x + ox, cy + 0.5 + Math.random() * 0.5, c.z + oz, c.vx * 0.3 + (Math.random() - 0.5) * 14, 2 + Math.random() * 5, c.vz * 0.3 + (Math.random() - 0.5) * 14,
        0.3, 0.06, 0.4 + Math.random() * 0.5, 1.0, 0.65 + Math.random() * 0.3, 0.2, 1, 14, 0.3);
    }
  }

  function updateFxParticles(dt) {
    const h = renderer.domElement.clientHeight * renderer.getPixelRatio();
    smoke.update(dt, h); fire.update(dt, h); sparks.update(dt, h);
  }

  /* ---------------- 相机 ---------------- */
  function menuCamera(dt) {
    const c = player;
    const autoSpin = !(state.menuTab === 'garage' && state.garageCam !== 'orbit');
    if (!mouseCam.down && autoSpin) {
      mouseCam.idle += dt;
      if (mouseCam.idle > 2.5) cam.orbit += dt * 0.22;
    }
    const km = 1 - Math.exp(-dt * 12);
    mouseCam.menuPitch += (mouseCam.menuPitchT - mouseCam.menuPitch) * km;
    mouseCam.menuZoom += (mouseCam.menuZoomT - mouseCam.menuZoom) * km;
    const a = cam.orbit + 0.8;
    const r = 8.5 * mouseCam.menuZoom;
    const elev = clamp(0.26 + mouseCam.menuPitch, 0.06, 1.10);
    const hR = Math.cos(elev) * r;
    const cy = c.y || 0;
    const targetY = cy + (state.menuTab === 'garage' ? -0.35 : 0.85);
    camera.position.set(c.x + Math.sin(a) * hR, cy + 0.85 + Math.sin(elev) * r, c.z + Math.cos(a) * hR);
    camera.lookAt(c.x, targetY, c.z);
    camera.fov += (52 - camera.fov) * 0.1; camera.updateProjectionMatrix();
    speedLines.draw(0, 0, false);
  }

  /* ---------------- 第一人称驾驶舱 ---------------- */
  const head = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vfPrev: 0, t: 0, shiftKick: 0, init: false };
  const _e = new THREE.Vector3(), _qb = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _eu = new THREE.Euler(), _qFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const _sun = new THREE.Vector3();
  function releaseCockpit() {
    if (ckHidden) { ckHidden.model.group.visible = !ckHidden.out; ckHidden = null; }
    if (cockpit && cockpit.active) {
      cockpit.active = false; camera.near = 0.4; camera.updateProjectionMatrix();
      $('hud').classList.remove('cockpit'); Audio.setCabin && Audio.setCabin(false);
    }
  }
  function updateCockpitCamera(dt, p) {
    const ck = cockpit, m = p.model;
    if (!ck.active) {
      ck.active = true; camera.near = 0.12; head.init = false;
      $('hud').classList.add('cockpit'); Audio.setCabin && Audio.setCabin(true);
    }
    if (ckHidden !== p) { if (ckHidden) ckHidden.model.group.visible = !ckHidden.out; ckHidden = p; }
    p.model.group.visible = false;                                   // 自己的车身不画(看不见车头以外的外壳),改画驾驶舱内饰
    if (ckColor !== p.color) { ckColor = p.color; ck.setColor(p.color); }
    const spd = Math.abs(p.vf), sr = clamp(spd / 70, 0, 1.3);
    const boosting = p.nitroOn || p.turboT > 0;
    // 头部动态:横向 G 把头甩向弯外、刹车点头、加速后仰、看向弯内 / 沿着行驶方向看(漂移时不会跟着车头乱转)
    const acc = dt > 0 ? (p.vf - head.vfPrev) / dt : 0; head.vfPrev = p.vf;
    const latAcc = p.yawRate * p.vf;
    head.t += dt;
    const tx = clamp(-latAcc * 0.0011, -0.075, 0.075);
    const tz = clamp(-acc * 0.00075, -0.06, 0.05);
    const slipLook = p.speed > 6 ? clamp(p.slip, -0.8, 0.8) * 0.62 : 0;
    const tyaw = slipLook + clamp(p.yawRate * 0.075, -0.16, 0.16);
    const tpitch = clamp(acc * -0.00055, -0.05, 0.045) + (p.onGrass ? 0.01 : 0);
    const troll = clamp(-latAcc * 0.0006, -0.06, 0.06);
    const k = head.init ? 1 - Math.exp(-dt * 7) : 1; head.init = true;
    head.x += (tx - head.x) * k; head.z += (tz - head.z) * k; head.yaw += (tyaw - head.yaw) * k;
    head.pitch += (tpitch - head.pitch) * k; head.roll += (troll - head.roll) * k;
    head.shiftKick *= Math.exp(-dt * 12);
    // 自动挡左右方向键扭头看
    const lookTarget = (state.transmission === 'at' && !state.spectate && !(player && player.out) && !p.finished)
      ? ((keys.lookLeft ? 1 : 0) - (keys.lookRight ? 1 : 0)) : 0;
    headLook.yaw += (lookTarget * 1.05 - headLook.yaw) * (1 - Math.exp(-dt * 12));
    // 路面震动 / 氮气抖动 / 碰撞
    cam.shake = Math.max(0, cam.shake - dt * 2.4);
    const jv = 0.0008 + sr * 0.0012 + (p.onGrass ? 0.006 * sr : 0) + (boosting ? 0.0016 : 0) + (p.boostT > 0 ? 0.0008 : 0) + cam.shake * 0.02;
    const tt = head.t;
    const vib = (Math.sin(tt * 57) + 0.7 * Math.sin(tt * 91.3 + 1.2)) * 0.5 * jv + (Math.random() - 0.5) * jv;
    const hx = head.x + Math.sin(headLook.yaw) * 0.035 + (Math.random() - 0.5) * jv * 0.6, hy = vib * 0.9, hz = head.z + head.shiftKick * 0.45;
    // 鼠标拖拽驾驶舱自由环顾(行驶中松开后缓慢回正)
    if (!mouseCam.down) {
      mouseCam.idle += dt;
      if (state.mode === 'racing' && p.speed > 5 && mouseCam.idle > 1.4) {
        const kr = 1 - Math.exp(-dt * 3.8);
        mouseCam.yawT += (0 - mouseCam.yawT) * kr;
        mouseCam.pitchT += (0 - mouseCam.pitchT) * kr;
      }
    }
    const km = 1 - Math.exp(-dt * 14);
    mouseCam.yaw += (mouseCam.yawT - mouseCam.yaw) * km;
    mouseCam.pitch += (mouseCam.pitchT - mouseCam.pitch) * km;

    const bodyRoll = m.tilt.rotation.z;
    _eu.set(head.pitch + mouseCam.pitch + head.shiftKick * 0.6 + vib * 0.8, head.yaw + mouseCam.yaw + headLook.yaw, head.roll - bodyRoll * 0.38 + (Math.random() - 0.5) * jv * 0.5, 'YXZ');
    _qh.setFromEuler(_eu);
    // 世界相机:眼睛位置跟着车身(含侧倾 / 俯仰)
    m.group.updateMatrixWorld(true);
    _e.set(ck.EYE.x + hx, ck.EYE.y + hy, ck.EYE.z + hz);
    m.tilt.localToWorld(_e);
    camera.position.copy(_e);
    m.tilt.getWorldQuaternion(_qb);
    camera.quaternion.copy(_qb).multiply(_qh).multiply(_qFlip);
    const fovT = 70 + sr * 7 + (boosting ? 10 : 0) + (p.boostT > 0 ? 3 : 0);
    camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
    if ((keys.lookBack || touch.lookBack) && !state.paused) {
      const sH0 = Math.sin(p.heading), cH0 = Math.cos(p.heading), py0 = p.y || 0;
      camera.position.set(p.x - sH0 * 0.4, py0 + 1.36, p.z - cH0 * 0.4);
      camera.lookAt(p.x - sH0 * 24, py0 + 1.15 - (p.slope || 0) * 14, p.z - cH0 * 24);
      camera.fov = 72;
      camera.updateProjectionMatrix();
    }
    // 内饰相机:与世界相机共用同一个头部姿态(内饰随头部运动产生视差)
    ck.camera.position.set(ck.EYE.x + hx, ck.EYE.y + hy, ck.EYE.z + hz);
    ck.camera.quaternion.copy(_qh).multiply(_qFlip);
    ck.camera.fov = camera.fov; ck.camera.updateProjectionMatrix();
    // 太阳方向换算到车身局部坐标
    _sun.copy(world.sun.position).sub(world.sun.target.position).normalize().applyQuaternion(_qb.invert());
    const kmh = Math.abs(p.vf) * 3.6;
    const gearStr = gearLabelOf(p);
    const lapText = state.raceMode === 'elim'
      ? (state.elim.sprint ? '决赛圈' : `剩余 ${activeCars().length}/${cars.length}`)
      : `LAP ${Math.min(state.laps, p.lap)}/${state.laps}`;
    const posText = `P${p.rank || 1}/${state.raceMode === 'elim' && !p.out ? activeCars().length : cars.length}`;
    // 后方左右盲区来车检测
    let blindL = 0, blindR = 0;
    const sH = Math.sin(p.heading), cH = Math.cos(p.heading);
    for (const o of cars) {
      if (o === p || o.out) continue;
      const dx = o.x - p.x, dz = o.z - p.z;
      const fwd = dx * sH + dz * cH, lat = dx * cH - dz * sH;
      if (fwd > -28 && fwd < 2.5 && Math.abs(lat) > 1.2 && Math.abs(lat) < 11) {
        const lv = (dx * dx + dz * dz) < 13 * 13 ? 2 : 1;
        if (lat > 0) blindL = Math.max(blindL, lv); else blindR = Math.max(blindR, lv);
      }
    }
    ck.update(dt, {
      wheelAngle: clamp(p.steer * 1.65 + (p.drift ? -p.slip * 0.75 : 0), -2.15, 2.15),
      kmh, rpm: Audio.rpm || 1000, gear: gearStr, manual: Boolean(p.manual), shiftDir: p.shiftDir || 0, shiftSeq: p.shiftSeq || 0,
      nitro: p.nitro, nitroOn: p.nitroOn, drift: p.drift, onGrass: p.onGrass, time: state.time,
      minimap: $('minimap'), lapText, posText, blindL, blindR,
      sunLocal: _sun, sunTint: [1.0, 0.94, 0.82], ambient: 1.15
    });
    // 速度线
    const si = clamp((spd - 46) / 36, 0, 1) * 0.55 + (boosting ? 0.5 : 0);
    speedLines.draw(dt, Math.min(1, si), boosting);
  }

  /** 后视镜:从车尾方向再渲染一次世界到小分辨率贴图(按画质降频更新) */
  function renderMirror(tg) {
    const mi = cockpit.mirror;
    mi.every = Q.level >= 2 ? 2 : Q.level === 1 ? 4 : 8;
    if ((mi.tick++ % mi.every) !== 0) return;
    const mc = mi.cam;
    mc.position.set(tg.x, (tg.y || 0) + 1.28, tg.z);
    mc.rotation.set(-0.02 + Math.atan(tg.slope || 0), tg.heading, 0, 'YXZ');
    mc.updateMatrixWorld(true);
    const hs = mi.rt.height;
    for (const ps of [smoke, fire, sparks]) ps.mat.uniforms.uHeight.value = hs;
    const sa = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    const draw = () => { renderer.setRenderTarget(mi.rt); renderer.render(scene, mc); renderer.setRenderTarget(null); };
    if (world.withDecorRange) world.withDecorRange(mc.position, 250, draw); else draw();
    renderer.shadowMap.autoUpdate = sa;
    const H = renderer.domElement.clientHeight * renderer.getPixelRatio();
    for (const ps of [smoke, fire, sparks]) ps.mat.uniforms.uHeight.value = H;
  }
  let shadowTick = 0;
  function renderFrame() {
    if (Q.shadowEvery > 1) {
      renderer.shadowMap.autoUpdate = false;
      if ((++shadowTick % Q.shadowEvery) === 0) renderer.shadowMap.needsUpdate = true;
    } else renderer.shadowMap.autoUpdate = true;
    if (cockpit && cockpit.active && ckHidden) {
      if ((keys.lookBack || touch.lookBack) && !state.paused) {
        renderer.render(scene, camera);
        return;
      }
      renderMirror(ckHidden);
      renderer.render(scene, camera);
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(cockpit.scene, cockpit.camera);
      renderer.autoClear = true;
    } else renderer.render(scene, camera);
  }

  const _t = new THREE.Vector3(), _l = new THREE.Vector3();
  function updateCamera(dt, p) {
    if (state.cam === 2 && p && p.model && cockpit && (state.mode === 'racing' || state.mode === 'countdown' || state.mode === 'finished')) { updateCockpitCamera(dt, p); return; }
    releaseCockpit();
    const spd = Math.abs(p.vf), sr = clamp(spd / 70, 0, 1.3);
    const vAng = p.speed > 7 ? Math.atan2(p.vx, p.vz) : p.heading;
    const slipD = wrapAngle(vAng - p.heading);
    const targetYaw = p.heading + clamp(slipD, -0.8, 0.8) * 0.5;
    const yawRate = state.cam === 2 ? 14 : 5.5;
    cam.yaw += wrapAngle(targetYaw - cam.yaw) * (1 - Math.exp(-dt * yawRate));
    const sY = Math.sin(cam.yaw), cY = Math.cos(cam.yaw);
    let dist, height, lookAhead, lookH, fovBase;
    if (state.cam === 0) { dist = 7.2 + sr * 1.6; height = 2.75 + sr * 0.3; lookAhead = 10; lookH = 1.05; fovBase = 62; }
    else if (state.cam === 1) { dist = 11.5 + sr * 2.4; height = 4.6 + sr * 0.6; lookAhead = 12; lookH = 0.9; fovBase = 60; }
    else { dist = -1.1; height = 1.0; lookAhead = 30; lookH = 0.9; fovBase = 74; }
    const boosting = p.nitroOn || p.turboT > 0;
    if (boosting && state.cam !== 2) dist += 1.1;

    // 鼠标拖拽 360° 环绕车身 + 滚轮缩放(高速行驶时松手 2.2s 后自动缓慢回正)
    if (!mouseCam.down) {
      mouseCam.idle += dt;
      if (state.mode === 'racing' && !state.spectate && p.speed > 5 && mouseCam.idle > 2.2) {
        const kr = 1 - Math.exp(-dt * 3.2);
        mouseCam.yawT += (0 - mouseCam.yawT) * kr;
        mouseCam.pitchT += (0 - mouseCam.pitchT) * kr;
      }
    }
    const km = 1 - Math.exp(-dt * 14);
    mouseCam.yaw += (mouseCam.yawT - mouseCam.yaw) * km;
    mouseCam.pitch += (mouseCam.pitchT - mouseCam.pitch) * km;
    mouseCam.zoom += (mouseCam.zoomT - mouseCam.zoom) * km;

    const lookTarget = (state.transmission === 'at' && !state.spectate && !(player && player.out) && !p.finished)
      ? ((keys.lookLeft ? 1 : 0) - (keys.lookRight ? 1 : 0)) : 0;
    headLook.yaw += (lookTarget * 1.15 - headLook.yaw) * (1 - Math.exp(-dt * 12));

    const blendT = clamp(Math.abs(mouseCam.yaw) * 2.5 + Math.abs(headLook.yaw) * 2.5 + Math.abs(mouseCam.pitch) * 3.0 + Math.abs(mouseCam.zoom - 1) * 1.6 + (mouseCam.down ? 1 : 0), 0, 1);
    mouseCam.blend += (blendT - mouseCam.blend) * (1 - Math.exp(-dt * 12));

    const r0 = Math.hypot(dist, height - 0.92);
    const basePitch = Math.atan2(height - 0.92, dist);
    const effYaw = cam.yaw + mouseCam.yaw + headLook.yaw;
    const effPitch = clamp(basePitch + mouseCam.pitch, 0.04, 1.22);
    const effR = r0 * mouseCam.zoom;
    const hDist = Math.cos(effPitch) * effR;
    const camY = Math.max(0.28, 0.92 + Math.sin(effPitch) * effR);

    // 偏移量平滑(而非位置),避免高速时相机"拖尾"
    _t.set(-Math.sin(effYaw) * hDist, camY, -Math.cos(effYaw) * hDist);
    const k = 1 - Math.exp(-dt * (12 + mouseCam.blend * 18));
    cam.off.lerp(_t, k);
    // 震动
    cam.shake = Math.max(0, cam.shake - dt * 2.4);
    let sh = cam.shake * 0.5 + (boosting ? 0.035 : 0) + (p.onGrass ? 0.04 * sr : 0) + (p.boostT > 0 ? 0.02 : 0);
    const jx = (Math.random() - 0.5) * sh, jy = (Math.random() - 0.5) * sh, jz = (Math.random() - 0.5) * sh;
    const py = p.y || 0;
    if ((keys.lookBack || touch.lookBack) && !state.paused) {
      const bDist = dist * 0.92, bH = height * 0.92;
      camera.position.set(p.x + sY * bDist + jx, py + 0.05 + bH + jy, p.z + cY * bDist + jz);
      const slopeBackY = -(p.slope || 0) * lookAhead * 0.55;
      _l.set(p.x - sY * lookAhead, py + lookH + 0.05 + slopeBackY, p.z - cY * lookAhead);
      camera.lookAt(_l);
    } else {
      camera.position.set(p.x + cam.off.x + jx, py + 0.05 + cam.off.y + jy, p.z + cam.off.z + jz);
      const effAhead = lookAhead * (1 - mouseCam.blend);
      const effLookH = lookH + (0.85 - lookH) * mouseCam.blend;
      const slopeAheadY = (p.slope || 0) * effAhead * 0.55;
      _l.set(p.x + sY * effAhead, py + effLookH + 0.05 + slopeAheadY, p.z + cY * effAhead);
      camera.lookAt(_l);
    }
    const fovT = fovBase + sr * 9 + (boosting ? 13 : 0) + (p.boostT > 0 ? 4 : 0);
    camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
    // 速度线
    const si = clamp((spd - 46) / 36, 0, 1) * 0.7 + (boosting ? 0.55 : 0);
    speedLines.draw(dt, Math.min(1, si), boosting);
  }

  /* ---------------- HUD ---------------- */
  let mmBase = null, mmScale = 1, mmOx = 0, mmOz = 0;
  function buildMinimap() {
    const B = Track.bounds, W = 352, Hh = 380, pad = 34;
    const w = B.maxX - B.minX, h = B.maxZ - B.minZ;
    mmScale = Math.min((W - pad * 2) / w, (Hh - pad * 2) / h);
    mmOx = (W - w * mmScale) / 2 - B.minX * mmScale; mmOz = (Hh - h * mmScale) / 2 - B.minZ * mmScale;
    mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = Hh;
    const g = mmBase.getContext('2d');
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); for (let i = 0; i <= Track.n; i++) { const k = i % Track.n; const x = Track.px[k] * mmScale + mmOx, y = Track.pz[k] * mmScale + mmOz; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    // 分层赛道带:暗色外框 -> 清晰边线 -> 深色路面 -> 极淡中心线,突出车辆图标
    g.strokeStyle = 'rgba(0,0,0,0.78)'; g.lineWidth = 17; path(); g.stroke();
    g.strokeStyle = 'rgba(170,196,228,0.50)'; g.lineWidth = 11.5; path(); g.stroke();
    g.strokeStyle = '#252e3f'; g.lineWidth = 7.5; path(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1.2; path(); g.stroke();
    if (Items.enabled) {
      // 加速带(青色短线)与道具箱(低调琥珀菱形)
      for (const p of Items.pads) {
        g.strokeStyle = 'rgba(55,224,255,0.85)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo((p.x - p.tx * 4.5) * mmScale + mmOx, (p.z - p.tz * 4.5) * mmScale + mmOz); g.lineTo((p.x + p.tx * 4.5) * mmScale + mmOx, (p.z + p.tz * 4.5) * mmScale + mmOz); g.stroke();
      }
      const seen = new Set();
      for (const b of Items.boxes) {
        if (seen.has(b.cluster)) continue; seen.add(b.cluster);
        const cx = (Track.sample(b.s, {}).x) * mmScale + mmOx, cz = (Track.sample(b.s, {}).z) * mmScale + mmOz;
        g.fillStyle = '#f2b632'; g.strokeStyle = '#4a2d00'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(cx, cz - 3.8); g.lineTo(cx + 3.8, cz); g.lineTo(cx, cz + 3.8); g.lineTo(cx - 3.8, cz); g.closePath(); g.fill(); g.stroke();
      }
    }
    // 起点/终点棋盘格线(垂直于赛道切向) + 前进方向小箭头
    const sx = Track.px[0] * mmScale + mmOx, sy = Track.pz[0] * mmScale + mmOz;
    const startAng = Math.atan2(Track.tz[0], Track.tx[0]);
    g.save(); g.translate(sx, sy); g.rotate(startAng);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 2; c++) {
        g.fillStyle = ((r + c) & 1) ? '#111' : '#fff';
        g.fillRect(-3.5 + c * 3.5, -8 + r * 4, 3.5, 4);
      }
    }
    g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 1.2; g.strokeRect(-3.5, -8, 7, 16);
    g.strokeStyle = 'rgba(255,255,255,0.48)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(8.5, -4.5); g.lineTo(13, 0); g.lineTo(8.5, 4.5); g.stroke();
    g.restore();
  }

  function drawMinimap() {
    if (!mmBase) return;
    const cv = $('minimap'), g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(mmBase, 0, 0);
    const focus = camTarget();
    for (const c of cars) {
      if (c === focus || c.out) continue;
      const cx = c.x * mmScale + mmOx, cy = c.z * mmScale + mmOz;
      g.beginPath(); g.arc(cx, cy, 5.2, 0, 7);
      g.strokeStyle = 'rgba(0,0,0,0.78)'; g.lineWidth = 3.2; g.stroke();
      g.fillStyle = U.hex(c.color); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.72)'; g.lineWidth = 1.3; g.stroke();
    }
    if (!focus || focus.out) return;
    const px = focus.x * mmScale + mmOx, py = focus.z * mmScale + mmOz;
    let accentHex, r, gCol, b;
    if (focus.isPlayer) {
      if (hudCache.wrong || hudCache.danger) { accentHex = '#ff4d4d'; r = 255; gCol = 77; b = 77; }
      else if (focus.nitroOn || focus.turboT > 0) { accentHex = '#38e8ff'; r = 56; gCol = 232; b = 255; }
      else { accentHex = '#3dff7c'; r = 61; gCol = 255; b = 124; }
    } else {
      accentHex = U.hex(focus.color); r = 255; gCol = 255; b = 255;
    }
    // 1. 扩散雷达脉冲环
    const pulse = (state.time * 0.75) % 1;
    const ease = 1 - (1 - pulse) * (1 - pulse);
    g.beginPath(); g.arc(px, py, 13 + ease * 19, 0, 7);
    g.strokeStyle = `rgba(${r},${gCol},${b},${((1 - pulse) * (focus.isPlayer ? 0.8 : 0.45)).toFixed(3)})`;
    g.lineWidth = 2.6 - pulse * 1.4; g.stroke();
    // 2. 柔和外发光光晕
    const halo = g.createRadialGradient(px, py, 6, px, py, 24);
    halo.addColorStop(0, `rgba(${r},${gCol},${b},0.34)`);
    halo.addColorStop(1, `rgba(${r},${gCol},${b},0)`);
    g.fillStyle = halo; g.beginPath(); g.arc(px, py, 24, 0, 7); g.fill();
    // 3. 前向视锥 (旋转 PI - heading: 局部 (0, -L) -> 世界 (+L sin h, +L cos h) 正前方)
    g.save(); g.translate(px, py); g.rotate(Math.PI - focus.heading);
    const cone = g.createLinearGradient(0, -6, 0, -34);
    cone.addColorStop(0, 'rgba(255,255,255,0.40)');
    cone.addColorStop(0.45, `rgba(${r},${gCol},${b},0.18)`);
    cone.addColorStop(1, `rgba(${r},${gCol},${b},0)`);
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 34, -Math.PI / 2 - 0.44, -Math.PI / 2 + 0.44); g.closePath(); g.fill();
    g.restore();
    // 4. 深色隔离底盘 + 高亮描边环(与重叠 AI 点和赛道线彻底分离)
    g.beginPath(); g.arc(px, py, 12.5, 0, 7);
    g.fillStyle = 'rgba(6,12,24,0.88)'; g.fill();
    g.strokeStyle = accentHex; g.lineWidth = 2.6; g.stroke();
    // 5. 大号高对比度车头方向箭头
    g.save(); g.translate(px, py); g.rotate(Math.PI - focus.heading);
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -16.5); g.lineTo(10.5, 8.5); g.lineTo(0, 3.8); g.lineTo(-10.5, 8.5); g.closePath();
    g.strokeStyle = 'rgba(5,10,20,0.92)'; g.lineWidth = 5.5; g.stroke();
    g.fillStyle = accentHex; g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.4; g.stroke();
    // 内部纯白核心指针
    g.beginPath(); g.moveTo(0, -9.5); g.lineTo(4.2, 3.2); g.lineTo(0, 1.0); g.lineTo(-4.2, 3.2); g.closePath();
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
    g.restore();
  }

  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  let boardT = 0;
  function updateHud(dt) {
    const p = player; if (!p || state.mode === 'menu') return;
    const rearOn = Boolean((keys.lookBack || touch.lookBack) && !state.paused);
    if (hudCache.rear !== rearOn) { hudCache.rear = rearOn; $('hud').classList.toggle('rear', rearOn); }
    if (controls) controls.syncRuntimeVisuals(p, Items.INFO, Items.time, state.time);
    const elim = state.raceMode === 'elim';
    const alive = activeCars().length;
    const v = (p.out || state.spectate) ? camTarget() : p;            // 观战时速度表显示正在观战的车
    const kmh = Math.abs(v.vf) * 3.6;
    // 档位(与发动机声浪共用同一套换挡点, 手动挡直接读车辆挡位)
    const gear = gearLabelOf(v);
    if (hudGauge && !(cockpit && cockpit.active)) {
      hudGauge.update(dt, {
        kmh, rpm: Audio.rpm || 1000, gear, manual: Boolean(v.manual),
        nitroOn: v.nitroOn || v.turboT > 0, drift: v.drift, time: state.time
      });
    }
    // 氮气
    const nf = $('nfill'), np = Math.round(p.nitro * 100);
    if (hudCache.np !== np) { hudCache.np = np; nf.style.width = np + '%'; }
    const nb = $('nitrobox');
    nb.classList.toggle('active', p.nitroOn); nb.classList.toggle('ready', !p.nitroOn && p.nitro > 0.98); nb.classList.toggle('inf', Boolean(p.infiniteNitro));
    // 排名/圈数
    setText('posNum', String(p.rank || 1)); setText('posSuf', ordinal(p.rank || 1));
    setText('posTot', String(elim && !p.out ? alive : cars.length));
    setText('lapNum', String(Math.min(state.laps, p.lap)));
    if (p.out || state.spectate) {
      setText('specName', v.name);
      setText('specRank', `第 ${v.rank || 1} 名 · ${Math.round(kmh)} km/h`);
      const dotCol = U.hex(v.color);
      if (hudCache.specCol !== dotCol) { hudCache.specCol = dotCol; $('specDot').style.background = dotCol; }
    }
    // 淘汰赛 / 晋级赛条
    if (elim) {
      const E = state.elim;
      if (E.sprint) { setText('elimTxt', '决赛圈 · 冲线!'); $('elimfill').style.width = '100%'; }
      else {
        const full = alive - 1 > 6 ? ELIM.interval : ELIM.intervalLate, first = E.count === 0 ? ELIM.first : full;
        setText('elimTxt', `下一次淘汰 ${Math.max(0, E.timer).toFixed(1)}s · 剩余 ${alive}/${cars.length}`);
        $('elimfill').style.width = clamp(E.timer / first, 0, 1) * 100 + '%';
      }
      const worst = state.sorted && state.sorted.filter(c => !c.out).slice(-1)[0];
      const danger = !E.sprint && alive > ELIM.keep && worst === p && !p.out;
      if (hudCache.danger !== danger) { hudCache.danger = danger; $('elimbar').classList.toggle('danger', danger); $('posbox').classList.toggle('danger', danger); }
    } else if (state.raceMode === 'qual') {
      const cut = state.qual.cut;
      const safe = (p.rank || 1) <= cut;
      const stage = qualStageName(cars.length, state.qual.round);
      const txt = cars.length <= 2
        ? `${stage} · ${p.rank === 1 ? '领先对手' : '落后对手'}`
        : `${stage} · ${safe ? '安全晋级区' : '⚠ 危险淘汰区'}`;
      setText('elimTxt', txt);
      $('elimfill').style.width = clamp(p.total / (state.laps * Track.L), 0, 1) * 100 + '%';
      if (hudCache.qualSafe !== safe) {
        hudCache.qualSafe = safe;
        $('elimbar').classList.toggle('qual-safe', safe);
        $('elimbar').classList.toggle('danger', !safe);
        $('posbox').classList.toggle('danger', !safe);
      }
    }
    // 时间
    const rt = state.mode === 'countdown' ? 0 : state.raceTime;
    setText('curTime', fmt(rt).replace('--:--.---', '00:00.000'));
    const bestTxt = p.bestLap ? `最佳圈速 ${fmt(p.bestLap)}` : (bestLapAll ? `本图最快 ${fmt(bestLapAll)}` : '最佳圈速 --:--.---');
    const ll = elim ? (state.elim.sprint ? '最后冲刺中' : `已淘汰 ${state.elim.count} 人`) : (hudCache.lastLapText ? hudCache.lastLapText + ' · ' : '') + bestTxt;
    if (hudCache.ll !== ll) { hudCache.ll = ll; $('lastLap').innerHTML = ll; }
    // 漂移
    const db = $('driftbox');
    const showD = p.drift && p.driftTime > 0.25;
    db.classList.toggle('on', showD);
    if (showD) { setText('driftTime', p.driftTime.toFixed(1) + 's' + (p.driftTime > 0.9 ? '  ▶ 松开加速' : '')); const f = $('driftfill'); f.style.width = clamp(p.driftTime / 2.2, 0, 1) * 100 + '%'; f.classList.toggle('max', p.driftTime > 2.0); }
    // 道具栏
    if (Items.enabled) {
      let icon = '', name = '', cls = '';
      if (p.item) {
        if (Items.time < p.itemReady) { icon = Items.INFO[Items.TYPES[Math.floor(state.time * 14) % Items.TYPES.length]].icon; name = '抽取中…'; cls = 'roll'; }
        else { icon = Items.INFO[p.item].icon; name = Items.INFO[p.item].name; cls = 'ready'; }
      } else { icon = '·'; name = '无道具'; }
      if (hudCache.itm !== icon + name + cls) { hudCache.itm = icon + name + cls; $('itemIcon').textContent = icon; $('itemName').textContent = name; $('itembox').className = 'panel ' + cls; }
    }
    // 逆行
    let wrong = false;
    if (state.mode === 'racing' && p.speed > 7 && !p.out) {
      const dot = (p.vx * p.trk.tx + p.vz * p.trk.tz) / p.speed;
      wrong = dot < -0.35 && Math.abs(p.d) < 30;
    }
    if (hudCache.wrong !== wrong) { hudCache.wrong = wrong; $('wrong').classList.toggle('hidden', !wrong); }
    // 小地图 + 排行榜
    drawMinimap();
    boardT -= dt;
    if (boardT <= 0) {
      boardT = 0.2;
      const worst = elim && state.sorted ? state.sorted.filter(c => !c.out).slice(-1)[0] : null;
      const watching = (p.out || state.spectate) ? v : null;
      const qual = state.raceMode === 'qual';
      const qCut = qual ? state.qual.cut : 0;
      const list = state.sorted || cars;
      const rows = list.map((c, i) => {
        let gap = '';
        if (c.out) gap = '出局';
        else if (c.finished) gap = '完赛';
        else if (p.out && watching && c === watching) gap = '观战';
        else if (p.out && watching) { const d = c.total - watching.total; gap = d >= 0 ? `▲${Math.round(d)}m` : `▼${Math.round(-d)}m`; }
        else if (!c.isPlayer && !p.out) { const d = c.total - p.total; gap = d >= 0 ? `▲${Math.round(d)}m` : `▼${Math.round(-d)}m`; }
        const cls = 'row' + (c.isPlayer ? ' me' : '') + (c.out ? ' out' : '') + (watching === c ? ' watch' : '')
          + (worst === c && !state.elim.sprint && alive > ELIM.keep ? ' warn' : '')
          + (qual && i === qCut - 1 && i < list.length - 1 ? ' cutline' : '')
          + (qual && i >= qCut ? ' qual-out' : '');
        const item = (Items.enabled && c.item && !c.out) ? `<b>${Items.INFO[c.item].icon}</b>` : '';
        return `<div class="${cls}" data-cid="${c.id}"><i>${i + 1}</i><u style="background:${U.hex(c.color)}"></u>${c.name}${item}<s>${gap}</s></div>`;
      }).join('');
      if (hudCache.board !== rows) { hudCache.board = rows; $('board').innerHTML = rows; }
    }
  }

  // 调试/自动化测试接口
  window.__game = {
    Q, frame, advance(sec, hz) { hz = hz || 30; const n = Math.round(sec * hz); for (let i = 0; i < n; i++) frame(1 / hz, false); frame(1 / 240, true); },
    state, keys, touch, get controls() { return controls; }, get cars() { return cars; }, get player() { return player; }, get world() { return world; },
    get cockpit() { return cockpit; }, camera: () => camera, scene: () => scene, renderer: () => renderer, startRace, nextQualRound, qualCut, enterMenu, setMenuTab, setGarageCam, setCarModel, CAR_MODELS: G.CAR_MODELS, doManualShift, resetRace, showResults, Track, loadMap, switchMap, eliminate, Items, createCars, toggleFullscreen, applyPlayerCheats, openCheatsModal, closeCheatsModal
  };

  window.addEventListener('error', (e) => {
    const t = $('loadTxt'); if (t && !$('loading').classList.contains('hidden')) { t.textContent = '出错了:' + e.message; t.style.color = '#ff8a8a'; }
  });
  setTimeout(() => { try { init(); } catch (e) { console.error(e); const t = $('loadTxt'); if (t) { t.textContent = '初始化失败:' + e.message; t.style.color = '#ff8a8a'; } } }, 60);
})();
