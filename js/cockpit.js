/* ============================================================
 *  第一人称驾驶舱(拉力赛车内饰)
 *  - 独立场景 + 独立相机(近裁剪面很近、深度不与世界冲突),在世界渲染完之后清深度再叠画
 *  - 车身局部坐标:x = 左,y = 上,z = 前。驾驶员坐在左侧(左舵)
 *  - 内容:仪表台(碳纤维纹理)、仪表盘(转速表 / 车速 / 档位 / 氮气 / 换挡灯,实时绘制)、
 *         随方向盘转动的方向盘 + 戴手套的双手 + 赛车服袖子、引擎盖(车漆色 + 条纹 + 进气口)、
 *         A 柱 / 防滚架 / 车顶 / 门板、遮阳带、真实渲染的后视镜(中央 + 左右)
 *  - 后视镜:小分辨率渲染目标,从车尾方向再渲染一次世界(降频更新)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const V3 = THREE.Vector3;

  const EYE = new V3(0.34, 1.17, -0.10);          // 驾驶员眼睛(车身局部坐标)
  const WHEEL_C = new V3(0.34, 0.900, 0.50);      // 方向盘中心(略下移以完整露出上方双指针仪表)
  const WHEEL_R = 0.165;

  function canvasTex(w, h, draw, opts) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (opts && opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
    return t;
  }

  function carbonTexture() {
    return canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#07080a'; g.fillRect(0, 0, w, h);
      const sz = 4;
      for (let j = 0; j < h / sz; j++) for (let i = 0; i < w / sz; i++) {
        const base = (Math.floor(i / 2) + Math.floor(j / 2)) % 2 ? 0.13 : 0.06;     // 2x2 斜纹明暗交替
        g.fillStyle = `rgba(150,158,172,${base})`;
        g.fillRect(i * sz, j * sz, sz - 0.6, sz - 0.6);
      }
    }, { repeat: [14, 5] });
  }

  function leatherTexture() {
    return canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = '#2a2c33'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.07})`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
      for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); }
    }, { repeat: [3, 3] });
  }

  function glareTexture() {
    return canvasTex(256, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.20)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.03)'); gr.addColorStop(0.62, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  function tube(a, b, r, mat, seg) {
    const d = new V3().subVectors(b, a), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg || 10), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    return m;
  }
  function box(w, h, d, x, y, z, mat, rx, ry, rz) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; return m;
  }

  G.buildCockpit = function () {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(66, 1, 0.03, 40);
    const root3 = new THREE.Group(); scene.add(root3);

    /* ---------- 灯光(方向光随车身朝向更新,太阳会在仪表台上“扫过”) ---------- */
    const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a4a46, 1.15); scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.9); sun.position.set(2, 5, -2); scene.add(sun); scene.add(sun.target);

    /* ---------- 材质 ---------- */
    const carbonT = carbonTexture(), leatherT = leatherTexture();
    const M = {
      carbon: new THREE.MeshStandardMaterial({ map: carbonT, color: 0xffffff, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.55 }),
      dash: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.88, metalness: 0.05 }),
      dashLo: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.95, metalness: 0 }),
      panel: new THREE.MeshStandardMaterial({ color: 0x1a1c21, roughness: 0.8, metalness: 0.05 }),
      cage: new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.5, metalness: 0.65, envMapIntensity: 0.6 }),
      roof: new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 1, metalness: 0 }),
      leather: new THREE.MeshStandardMaterial({ map: leatherT, color: 0xffffff, roughness: 0.7, metalness: 0.05 }),
      alloy: new THREE.MeshStandardMaterial({ color: 0xb9bec7, roughness: 0.32, metalness: 0.9, envMapIntensity: 1 }),
      paint: new THREE.MeshPhysicalMaterial({ color: 0xe8261c, metalness: 0.25, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 0.28 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xe8261c, roughness: 0.6, metalness: 0.1 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.45, metalness: 0.05 }),
      suit: new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.9, metalness: 0 }),
      glove: new THREE.MeshStandardMaterial({ color: 0x0f1013, roughness: 0.85, metalness: 0 }),
      mirrorHouse: new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.5, metalness: 0.4 }),
      sunstrip: null, glare: null
    };
    const envMats = [M.carbon, M.cage, M.alloy, M.paint];
    M.paintDouble = M.paint.clone();
    M.paintDouble.side = THREE.DoubleSide;
    envMats.push(M.paintDouble);

    /* ---------- 仪表盘(画布,实时刷新) ---------- */
    const cl = document.createElement('canvas'); cl.width = 768; cl.height = 288;
    const ckGauge = G.Gauges.createCockpitCluster(cl);
    const clusterTex = new THREE.CanvasTexture(cl); clusterTex.colorSpace = THREE.SRGBColorSpace; clusterTex.anisotropy = 4;
    const CL = { last: '' };
    function drawCluster(d) {
      ckGauge.draw(d);
      clusterTex.needsUpdate = true;
    }

    // 位置1: 左侧数字速度计画布 (256 x 144)
    const spCv = document.createElement('canvas'); spCv.width = 256; spCv.height = 144;
    const spG = spCv.getContext('2d');
    const spTex = new THREE.CanvasTexture(spCv); spTex.colorSpace = THREE.SRGBColorSpace; spTex.anisotropy = 4;
    const SP = { last: '' };
    function drawSpeedPod(d) {
      const g = spG, W = 256, H = 144;
      g.clearRect(0, 0, W, H);
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0c1320'); bg.addColorStop(1, '#04070d');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = d.nitroOn ? 'rgba(56,214,255,0.75)' : 'rgba(130,160,200,0.35)';
      g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
      // 顶部标签与档位胶囊
      g.fillStyle = 'rgba(170,198,230,0.7)';
      g.font = '700 16px "Bahnschrift","DIN Alternate",Arial,sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('SPEED', 16, 22);
      g.fillStyle = d.manual ? 'rgba(255,158,44,0.22)' : 'rgba(140,175,215,0.14)';
      g.fillRect(142, 11, 44, 22);
      g.fillStyle = d.manual ? '#ffb347' : '#8fb6de';
      g.font = '800 13px "Bahnschrift","DIN Alternate",Arial,sans-serif';
      g.textAlign = 'center'; g.fillText(d.manual ? 'MT' : 'AT', 164, 23);
      const gStr = String(d.gear || 'N');
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(194, 9, 46, 26);
      g.fillStyle = gStr === 'R' ? '#ff5e57' : gStr === 'N' ? '#9bb0ca' : '#ffd23f';
      g.font = 'italic 900 20px "Bahnschrift","DIN Alternate",Arial,sans-serif';
      g.textAlign = 'center'; g.fillText(gStr, 217, 23);
      // 超大数字车速读数
      const kmh = String(Math.round(Number(d.kmh) || 0));
      g.save();
      g.textAlign = 'right'; g.textBaseline = 'middle';
      g.fillStyle = d.nitroOn ? '#8be8ff' : '#ffffff';
      g.shadowColor = d.nitroOn ? 'rgba(40,205,255,0.75)' : 'rgba(120,190,255,0.4)';
      g.shadowBlur = 14;
      g.font = 'italic 900 80px "Bahnschrift","DIN Alternate","Arial Narrow",Arial,sans-serif';
      g.fillText(kmh, 192, 82);
      g.restore();
      g.fillStyle = 'rgba(180,210,245,0.78)';
      g.font = '700 18px "Bahnschrift","DIN Alternate",Arial,sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillText('KM/H', 198, 102);
      // 底部转速/速度动态光条
      const frac = Math.max(0, Math.min(1, (d.rpm || 1000) / 7000));
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(14, 124, W - 28, 10);
      g.fillStyle = d.nitroOn ? '#18c6ff' : frac > 0.9 ? '#ff3b30' : frac > 0.78 ? '#ffb020' : '#35d0ff';
      g.fillRect(14, 124, (W - 28) * frac, 10);
      spTex.needsUpdate = true;
    }

    // 位置2: 中控小地图 + 圈数显示屏画布 (256 x 296)
    const mpCv = document.createElement('canvas'); mpCv.width = 256; mpCv.height = 296;
    const mpG = mpCv.getContext('2d');
    const mpTex = new THREE.CanvasTexture(mpCv); mpTex.colorSpace = THREE.SRGBColorSpace; mpTex.anisotropy = 4;
    function drawMapPod(d) {
      const g = mpG, W = 256, H = 296;
      g.clearRect(0, 0, W, H);
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0c1320'); bg.addColorStop(1, '#05080f');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(130,160,200,0.35)';
      g.lineWidth = 3; g.strokeRect(2, 2, W - 4, H - 4);
      // 顶部圈数与名次栏
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(6, 6, W - 12, 54);
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(170,198,230,0.72)';
      g.font = '700 12px "Bahnschrift","Microsoft YaHei",Arial,sans-serif';
      g.fillText('圈数 / 赛况', 14, 20);
      g.fillStyle = '#ffffff';
      g.font = '800 22px "Bahnschrift","Microsoft YaHei",Arial,sans-serif';
      g.fillText(d.lapText || 'LAP 1/3', 14, 44);
      g.textAlign = 'right';
      g.fillStyle = '#ffd23f';
      g.font = 'italic 900 22px "Bahnschrift","DIN Alternate",Arial,sans-serif';
      g.fillText(d.posText || 'P1/8', W - 14, 34);
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(8, 62); g.lineTo(W - 8, 62); g.stroke();
      // 小地图画面(保持画布纵横比居中显示)
      if (d.minimap) {
        const mw = d.minimap.width || 352, mh = d.minimap.height || 380;
        const sc = Math.min(240 / mw, 222 / mh);
        const dw = mw * sc, dh = mh * sc;
        g.drawImage(d.minimap, 8 + (240 - dw) / 2, 66 + (222 - dh) / 2, dw, dh);
      }
      mpTex.needsUpdate = true;
    }

    /* ---------- 仪表台 / 座舱结构 ---------- */
    // 仪表台主体(靠近驾驶员的一侧低,靠风挡一侧高)
    const dashTop = box(1.96, 0.30, 0.46, 0, 0.78, 0.84, M.carbon, -0.17); root3.add(dashTop);                 // 顶面 z≈0.62~1.06
    const dashFace = box(1.96, 0.40, 0.04, 0, 0.58, 0.65, M.dash, -0.0); root3.add(dashFace);                   // 面向驾驶员的下部
    const knee = box(1.96, 0.04, 0.9, 0, 0.50, 0.30, M.dashLo); root3.add(knee);                                // 脚部空间(深色)
    const firewall = box(2.04, 0.56, 0.34, 0, 0.68, 1.00, M.dashLo); root3.add(firewall);                       // 前围防火墙(彻底封死仪表台与机盖之间缝隙)
    // 位置1: 左侧数字速度计 (方向盘左侧台面)
    const speedPod = new THREE.Group();
    speedPod.position.set(0.69, 0.968, 0.72);
    speedPod.lookAt(EYE.x, EYE.y - 0.02, EYE.z);
    root3.add(speedPod);
    speedPod.add(new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.104), new THREE.MeshBasicMaterial({ map: spTex, toneMapped: false })));
    speedPod.add(box(0.198, 0.116, 0.032, 0, 0, -0.018, M.dash));
    speedPod.add(box(0.198, 0.008, 0.055, 0, 0.060, 0.016, M.dash));
    speedPod.add(box(0.008, 0.116, 0.048, -0.098, 0, 0.012, M.dash));
    speedPod.add(box(0.008, 0.116, 0.048, 0.098, 0, 0.012, M.dash));
    speedPod.add(box(0.12, 0.055, 0.05, 0, -0.072, -0.010, M.dash));

    // 位置2: 中控小地图 + 圈数显示屏 (方向盘与双指针仪表之间)
    const mapPod = new THREE.Group();
    mapPod.position.set(0.08, 0.992, 0.71);
    mapPod.lookAt(EYE.x, EYE.y - 0.02, EYE.z);
    root3.add(mapPod);
    mapPod.add(new THREE.Mesh(new THREE.PlaneGeometry(0.142, 0.164), new THREE.MeshBasicMaterial({ map: mpTex, toneMapped: false })));
    mapPod.add(box(0.154, 0.176, 0.030, 0, 0, -0.017, M.dash));
    mapPod.add(box(0.154, 0.008, 0.050, 0, 0.090, 0.015, M.dash));
    mapPod.add(box(0.008, 0.176, 0.044, -0.076, 0, 0.011, M.dash));
    mapPod.add(box(0.008, 0.176, 0.044, 0.076, 0, 0.011, M.dash));
    mapPod.add(box(0.10, 0.060, 0.048, 0, -0.104, -0.010, M.dash));

    // 右侧中控双指针仪表总成(紧凑左移,彻底让出右侧外后视镜视野)
    const clusterPod = new THREE.Group();
    clusterPod.position.set(-0.24, 0.986, 0.69);
    clusterPod.lookAt(EYE.x, EYE.y - 0.02, EYE.z);
    root3.add(clusterPod);

    const clusterMat = new THREE.MeshBasicMaterial({ map: clusterTex, toneMapped: false });
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.148), clusterMat);
    clusterPod.add(cluster);
    clusterPod.add(box(0.418, 0.160, 0.036, 0, 0, -0.020, M.dash));
    clusterPod.add(box(0.418, 0.010, 0.078, 0, 0.082, 0.024, M.dash));
    clusterPod.add(box(0.010, 0.160, 0.068, -0.207, 0, 0.020, M.dash));
    clusterPod.add(box(0.010, 0.160, 0.068, 0.207, 0, 0.020, M.dash));
    clusterPod.add(box(0.28, 0.075, 0.070, 0, -0.100, -0.015, M.dash));

    // 右侧通风口(让出仪表总成空间)
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.6, metalness: 0.5 });
    for (const vx of [-0.70, -0.83]) {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20), ventMat); v.rotation.x = Math.PI / 2 - 0.2; v.position.set(vx, 0.915, 0.80); root3.add(v);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.006, 8, 24), M.alloy); ring.rotation.x = -0.2; ring.position.set(vx, 0.925, 0.785); root3.add(ring);
    }
    // 门板 / 窗台车漆肩线 / 立柱 / 车顶(向前延伸并与前翼子板/防火墙无缝衔接)
    const doorL = box(0.20, 0.52, 1.94, 0.88, 0.68, 0.11, M.panel); root3.add(doorL);                           // 门板顶 y≈0.94, 延伸至 z=1.08
    const doorLtop = box(0.08, 0.032, 1.94, 0.96, 0.945, 0.11, M.dash); root3.add(doorLtop);
    const doorR = box(0.20, 0.52, 1.94, -0.88, 0.68, 0.11, M.panel); root3.add(doorR);
    const doorRtop = box(0.08, 0.032, 1.94, -0.96, 0.945, 0.11, M.dash); root3.add(doorRtop);
    root3.add(box(0.06, 0.055, 1.92, 0.985, 0.942, 0.12, M.paint));                                             // 左侧车门外沿车漆肩线
    root3.add(box(0.06, 0.055, 1.92, -0.985, 0.942, 0.12, M.paint));                                            // 右侧车门外沿车漆肩线
    const roofL = box(1.96, 0.03, 1.3, 0, 1.455, -0.18, M.roof); root3.add(roofL);
    const header = box(1.96, 0.075, 0.075, 0, 1.425, 0.50, M.roof, 0.25); root3.add(header);
    // A 柱(深埋入窗台与翼子板根部) + 根部三角饰板 + 防滚架
    const aL0 = new V3(0.93, 0.90, 1.03), aL1 = new V3(0.80, 1.42, 0.50);
    const aR0 = new V3(-0.93, 0.90, 1.03), aR1 = new V3(-0.80, 1.42, 0.50);
    root3.add(tube(aL0, aL1, 0.036, M.roof, 12)); root3.add(tube(aR0, aR1, 0.036, M.roof, 12));
    root3.add(box(0.045, 0.12, 0.20, 0.935, 0.99, 0.945, M.dashLo, 0.22));
    root3.add(box(0.045, 0.12, 0.20, -0.935, 0.99, 0.945, M.dashLo, 0.22));
    root3.add(tube(new V3(0.90, 0.98, 0.80), new V3(0.90, 0.99, -0.55), 0.016, M.cage, 10));            // 门内防撞杆(窗台上沿)
    root3.add(tube(new V3(0.0, 1.40, 0.47), new V3(0.0, 1.42, -0.5), 0.016, M.cage, 10));               // 顶部纵梁
    // 风挡遮阳带(顶部渐变深色)
    M.sunstrip = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false });
    const ssTex = canvasTex(8, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(10,22,40,0.85)'); gr.addColorStop(0.55, 'rgba(10,22,40,0.45)'); gr.addColorStop(1, 'rgba(10,22,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.17), new THREE.MeshBasicMaterial({ map: ssTex, transparent: true, depthWrite: false, toneMapped: false }));
    strip.position.set(0, 1.335, 0.595); strip.rotation.x = -0.5 - 0.0; strip.lookAt(EYE.x, EYE.y + 0.2, EYE.z); root3.add(strip);
    // 风挡玻璃反光(很淡的斜向光带)
    const glareTex = glareTexture();
    const glare = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.55 }));
    glare.position.set(-0.1, 1.17, 0.78); glare.lookAt(EYE); root3.add(glare);

    /* ---------- 前围雨刮盖板 + 一体化封闭 3D 引擎盖与前翼子板 ---------- */
    const HOOD_Z0 = 0.96, HOOD_L = 1.40;
    function sstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
    function hoodHalf(v) { return 0.96 - 0.22 * Math.pow(v, 1.25); }
    function hoodY(u, v) {
      v = Math.max(0, Math.min(1, v));
      const au = Math.abs(u);
      const base = 0.962 + 0.024 * sstep(0, 0.16, v) - 0.125 * Math.pow(v, 1.08);
      const dome = 0.016 * Math.pow(Math.max(0, 1 - (au / 0.42) * (au / 0.42)), 1.6) * sstep(0.05, 0.25, v) * (1 - 0.65 * v);
      const fenderLat = sstep(0.58, 0.88, au) * (1 - 0.35 * sstep(0.90, 1.0, au));
      const fenderLong = 0.22 + 0.78 * Math.sin(Math.pow(v, 0.82) * Math.PI);
      const fender = 0.052 * fenderLat * fenderLong;
      const edgeRoll = -0.022 * sstep(0.91, 1.0, au);
      const noseDrop = -0.030 * sstep(0.86, 1.0, v);
      return base + dome + fender + edgeRoll + noseDrop;
    }
    function flipUp(geo) { const idx = geo.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } geo.computeVertexNormals(); }

    // 前挡风玻璃下沿集水盖板(衔接仪表台顶面与引擎盖后缘,彻底消除底盘悬空感)
    const cowlGeo = new THREE.PlaneGeometry(1, 1, 24, 4);
    {
      const p = cowlGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2, t = Math.max(0, Math.min(1, p.getY(i) + 0.5));
        const au = Math.abs(u);
        const z = 0.90 + t * 0.16;
        const yDash = 0.944 + 0.018 * sstep(0.65, 0.95, au);
        const yLip = 0.966 + 0.014 * sstep(0.60, 0.90, au) - 0.010 * sstep(0.92, 1.0, au);
        p.setXYZ(i, u * 0.985, yDash + (yLip - yDash) * t, z);
      }
      flipUp(cowlGeo);
    }
    root3.add(new THREE.Mesh(cowlGeo, M.dashLo));
    // 低位隐藏式双雨刮臂(贴合盖板,增强挡风玻璃与机盖过渡的真实体量)
    root3.add(tube(new V3(0.56, 0.972, 1.005), new V3(-0.04, 0.972, 1.035), 0.006, M.dashLo, 6));
    root3.add(tube(new V3(-0.02, 0.972, 1.005), new V3(-0.62, 0.974, 1.038), 0.006, M.dashLo, 6));

    // 引擎盖 + 一体前翼子板顶壳
    const hoodGeo = new THREE.PlaneGeometry(1, 1, 32, 22);
    {
      const p = hoodGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2, v = Math.max(0, Math.min(1, p.getY(i) + 0.5));
        p.setXYZ(i, u * hoodHalf(v), hoodY(u, v), HOOD_Z0 + v * HOOD_L);
      }
      flipUp(hoodGeo);
    }
    root3.add(new THREE.Mesh(hoodGeo, M.paintDouble));

    // 左右前翼子板外侧裙边(与机盖外沿逐点缝合向下包覆至 y=0.50,形成完整实体车体)
    for (const side of [-1, 1]) {
      const flankGeo = new THREE.PlaneGeometry(1, 1, 22, 3);
      const p = flankGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = Math.max(0, Math.min(1, p.getX(i) + 0.5));
        const t = Math.max(0, Math.min(1, 0.5 - p.getY(i)));
        const topY = hoodY(side, v);
        const topX = side * hoodHalf(v);
        const archFlare = side * (0.026 * Math.sin(t * Math.PI) - 0.024 * t * t);
        p.setXYZ(i, topX + archFlare, topY + (0.50 - topY) * t, HOOD_Z0 + v * HOOD_L);
      }
      if (side > 0) flipUp(flankGeo); else flankGeo.computeVertexNormals();
      root3.add(new THREE.Mesh(flankGeo, M.paintDouble));
    }
    // 车头前包围下裙(封住机盖最前端)
    const noseGeo = new THREE.PlaneGeometry(1, 1, 24, 2);
    {
      const p = noseGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2;
        const t = Math.max(0, Math.min(1, 0.5 - p.getY(i)));
        const topY = hoodY(u, 1);
        p.setXYZ(i, u * hoodHalf(1) * (1 - 0.04 * t), topY + (0.50 - topY) * t, HOOD_Z0 + HOOD_L + 0.03 * Math.sin(t * Math.PI * 0.7));
      }
      noseGeo.computeVertexNormals();
    }
    root3.add(new THREE.Mesh(noseGeo, M.paintDouble));
    // 引擎盖后缘立面隔板(向下封至 y=0.70,完全遮蔽防火墙后侧)
    const rearSkirtGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
    {
      const p = rearSkirtGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 2;
        const t = Math.max(0, Math.min(1, 0.5 - p.getY(i)));
        const topY = hoodY(u, 0);
        p.setXYZ(i, u * hoodHalf(0), topY + (0.70 - topY) * t, HOOD_Z0);
      }
      flipUp(rearSkirtGeo);
    }
    root3.add(new THREE.Mesh(rearSkirtGeo, M.dashLo));

    // 引擎盖与左右翼子板接缝线(体现独立机盖嵌在车身内的结构层次)
    for (const su of [-0.66, 0.66]) {
      const seamG = new THREE.PlaneGeometry(0.011, 1, 1, 20);
      const p = seamG.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = 0.055 + 0.91 * Math.max(0, Math.min(1, p.getY(i) + 0.5));
        const x = su * hoodHalf(v) + p.getX(i);
        p.setXYZ(i, x, hoodY(x / hoodHalf(v), v) + 0.0018, HOOD_Z0 + v * HOOD_L);
      }
      flipUp(seamG);
      root3.add(new THREE.Mesh(seamG, M.dashLo));
    }
    {
      const rearGapG = new THREE.PlaneGeometry(1, 0.011, 16, 1);
      const p = rearGapG.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * 1.32;
        const v = 0.055 + p.getY(i);
        p.setXYZ(i, u * hoodHalf(v), hoodY(u, v) + 0.0018, HOOD_Z0 + v * HOOD_L);
      }
      flipUp(rearGapG);
      root3.add(new THREE.Mesh(rearGapG, M.dashLo));
    }

    // 中线白色条纹(沿用引擎盖曲面,从后接缝起延伸至车头)
    const stripeG = new THREE.PlaneGeometry(0.26, 1, 4, 22);
    {
      const p = stripeG.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const v = 0.058 + 0.935 * Math.max(0, Math.min(1, p.getY(i) + 0.5)), x = p.getX(i), u = x / hoodHalf(v);
        p.setXYZ(i, x, hoodY(u, v) + 0.0022, HOOD_Z0 + v * HOOD_L);
      }
      flipUp(stripeG);
    }
    root3.add(new THREE.Mesh(stripeG, M.white));

    // 进气口(严格贴合引擎盖曲面的散热导风槽与斜向格栅)与固定扣
    const ventHood = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.7, metalness: 0.3 });
    for (const sx of [-0.36, 0.36]) {
      const vg = new THREE.PlaneGeometry(0.26, 1, 6, 8);
      const p = vg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vt = Math.max(0, Math.min(1, p.getY(i) + 0.5));
        const v = 0.34 + vt * 0.26;
        const x = sx + p.getX(i) + (vt - 0.5) * (sx > 0 ? -0.025 : 0.025);
        const u = x / hoodHalf(v);
        p.setXYZ(i, x, hoodY(u, v) + 0.0024, HOOD_Z0 + v * HOOD_L);
      }
      flipUp(vg);
      root3.add(new THREE.Mesh(vg, ventHood));
      for (let k = 0; k < 5; k++) {
        const v = 0.37 + k * 0.05;
        const lx = sx + (v - 0.47) * (sx > 0 ? -0.096 : 0.096);
        const u = lx / hoodHalf(v);
        const y0 = hoodY(u, v) + 0.0055;
        const dyDz = (hoodY(u, v + 0.01) - hoodY(u, v - 0.01)) / (0.02 * HOOD_L);
        const sl = box(0.24, 0.005, 0.012, lx, y0, HOOD_Z0 + v * HOOD_L, M.alloy, -Math.atan(dyDz), sx > 0 ? -0.09 : 0.09, 0);
        root3.add(sl);
      }
    }
    for (const [px, pz] of [[-0.54, 1.18], [0.54, 1.18], [-0.44, 2.12], [0.44, 2.12]]) {
      const v = (pz - HOOD_Z0) / HOOD_L, u = px / hoodHalf(v);
      const dyDz = (hoodY(u, v + 0.01) - hoodY(u, v - 0.01)) / (0.02 * HOOD_L);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.010, 10), M.alloy);
      pin.position.set(px, hoodY(u, v) + 0.003, pz);
      pin.rotation.x = -Math.atan(dyDz);
      root3.add(pin);
    }

    /* ---------- 方向盘(随输入转动)+ 双手 ---------- */
    const wheelPivot = new THREE.Group();
    {
      const n = new V3(0, 0.40, -0.92).normalize(), u = new V3(0, 0.92, 0.40).normalize();
      const x = new V3().crossVectors(u, n).normalize();
      const mtx = new THREE.Matrix4().makeBasis(x, u, n);
      wheelPivot.quaternion.setFromRotationMatrix(mtx);
      wheelPivot.position.copy(WHEEL_C);
      root3.add(wheelPivot);
    }
    const wheelSpin = new THREE.Group(); wheelPivot.add(wheelSpin);
    let paddleL, paddleR;
    {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R, 0.0175, 14, 56), M.leather); wheelSpin.add(rim);
      // 9点与3点人体工学握把凸起
      for (const sx of [-1, 1]) {
        const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0205, 0.055, 4, 10), M.leather);
        grip.position.set(sx * WHEEL_R, 0, 0); grip.rotation.z = sx * 0.08; wheelSpin.add(grip);
      }
      // 12 点中线标记(赛车方向盘常见的彩色回正条)
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.040), M.accent); mark.position.set(0, WHEEL_R, 0); wheelSpin.add(mark);
      // 三根辐条(3点 / 9点 / 6点,彻底让开上半圈仪表视野)
      for (const ang of [0, Math.PI, -Math.PI / 2]) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(WHEEL_R * 0.92, 0.026, 0.012), M.alloy);
        sp.position.set(Math.cos(ang) * WHEEL_R * 0.48, Math.sin(ang) * WHEEL_R * 0.48, -0.004); sp.rotation.z = ang; wheelSpin.add(sp);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.056, 0.040, 24), M.dash); hub.rotation.x = Math.PI / 2; hub.position.z = 0.002; wheelSpin.add(hub);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 24), M.accent); cap.rotation.x = Math.PI / 2; cap.position.z = 0.024; wheelSpin.add(cap);
      // 换挡拨片(左降档 / 右升档)
      const padGeo = new THREE.BoxGeometry(0.042, 0.072, 0.007);
      paddleL = new THREE.Group(); paddleL.position.set(-0.072, 0.014, -0.020);
      const pLm = new THREE.Mesh(padGeo, M.alloy); pLm.position.set(-0.024, 0.008, 0); paddleL.add(pLm);
      wheelSpin.add(paddleL);
      paddleR = new THREE.Group(); paddleR.position.set(0.072, 0.014, -0.020);
      const pRm = new THREE.Mesh(padGeo, M.alloy); pRm.position.set(0.024, 0.008, 0); paddleR.add(pRm);
      wheelSpin.add(paddleR);
      // 轮辐上的小按钮
      for (const sx of [-0.07, 0.07]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 10), M.alloy); b.rotation.x = Math.PI / 2; b.position.set(sx, 0.002, 0.02); wheelSpin.add(b); }
    }
    // 方向盘柱
    const column = tube(WHEEL_C.clone().add(new V3(0, -0.02, 0.01)), new V3(WHEEL_C.x, 0.79, 0.78), 0.04, M.dash, 12); root3.add(column);

    /* ---------- 拉力序列式换挡杆 (WRC Tall Sequential Shifter) ---------- */
    const shifterBase = new THREE.Group();
    shifterBase.position.set(0.065, 0.665, 0.515);
    root3.add(shifterBase);
    shifterBase.add(box(0.088, 0.165, 0.145, 0, -0.082, 0, M.carbon));
    shifterBase.add(box(0.094, 0.012, 0.152, 0, 0.002, 0, M.alloy));
    shifterBase.add(box(0.046, 0.018, 0.096, 0, 0.012, 0, M.dashLo));
    for (const bx of [-0.036, 0.036]) for (const bz of [-0.062, 0.062]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 6), M.dash);
      bolt.position.set(bx, 0.010, bz); shifterBase.add(bolt);
    }
    const shifterPivot = new THREE.Group();
    shifterPivot.position.set(0, 0.012, 0);
    shifterBase.add(shifterPivot);
    const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0095, 0.215, 12), M.alloy);
    stickShaft.position.set(0, 0.108, 0); shifterPivot.add(stickShaft);
    const stickCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.022, 14), M.accent);
    stickCollar.position.set(0, 0.205, 0); shifterPivot.add(stickCollar);
    const stickGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0165, 0.092, 16), M.leather);
    stickGrip.position.set(0, 0.258, 0); shifterPivot.add(stickGrip);
    const stickCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0178, 0.0178, 0.008, 16), M.alloy);
    stickCap.position.set(0, 0.306, 0); shifterPivot.add(stickCap);
    const shifterKnobAnchor = new THREE.Object3D();
    shifterKnobAnchor.position.set(0, 0.262, 0);
    shifterPivot.add(shifterKnobAnchor);

    // 动态随动双手 + 关节连接前臂(坐标系 = wheelPivot: x 右、y 上、z 朝向驾驶员)
    function makeHand(side) {
      const handGroup = new THREE.Group();
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.050, 0.028), M.glove); back.position.set(0, 0.010, 0.020); handGroup.add(back);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.008, 0.030), M.accent); strip.position.set(0, 0.024, 0.021); handGroup.add(strip);
      const fingers = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.056, 4, 8), M.glove);
        f.position.set(-0.027 + i * 0.018, -0.004, 0.014); fingers.add(f);
      }
      handGroup.add(fingers);
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.040, 4, 8), M.glove);
      thumb.rotation.z = Math.PI / 2 + 0.2 * side; thumb.position.set(0.0, -0.030, 0.026); handGroup.add(thumb);
      wheelPivot.add(handGroup);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 1, 12), M.suit);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0375, 0.0375, 1, 12), M.glove);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0358, 0.0358, 1, 12), M.accent);
      wheelPivot.add(arm); wheelPivot.add(cuff); wheelPivot.add(stripe);
      return { handGroup, fingers, arm, cuff, stripe, side };
    }
    const hands = [makeHand(-1), makeHand(1)];
    const _up = new V3(0, 1, 0), _dir = new V3(), _wrist = new V3(), _anchor = new V3(), _tmpA = new V3(), _knobLocal = new V3();
    function alignSeg(mesh, a, b, lenOverride) {
      _dir.subVectors(b, a);
      const dist = _dir.length();
      if (dist < 1e-5) return 0;
      _dir.divideScalar(dist);
      const len = lenOverride != null ? lenOverride : dist;
      mesh.position.copy(a).addScaledVector(_dir, len * 0.5);
      mesh.quaternion.setFromUnitVectors(_up, _dir);
      mesh.scale.set(1, len, 1);
      return dist;
    }
    function updateHandsPose(wheelRot, shiftL, shiftR, reach, stickAngle) {
      // 大角度转向时使用平滑限幅,让双手自然紧握轮缘且不穿过手臂
      const handRot = Math.tanh(wheelRot / 1.95) * 1.95;
      for (const h of hands) {
        const s = h.side;
        const th = s * (Math.PI * 0.52) + handRot;
        const sn = Math.sin(th), cs = Math.cos(th);
        const px = sn * WHEEL_R, py = cs * WHEEL_R;
        let hx = px, hy = py, hz = 0.012;
        let rx = 0.06 * Math.abs(handRot), ry = -s * 0.08 * handRot, rz = -th;
        let wx = px + sn * 0.022, wy = py + cs * 0.022, wz = 0.054;
        const pull = s < 0 ? shiftL : shiftR;
        let fz = -0.012 * pull, fx = 0.22 * pull;

        if (s > 0 && reach > 0.001) {
          const arcZ = 0.028 * Math.sin(reach * Math.PI);
          const kx = _knobLocal.x + 0.014, ky = _knobLocal.y - 0.004, kz = _knobLocal.z + 0.018;
          hx = hx + (kx - hx) * reach;
          hy = hy + (ky - hy) * reach;
          hz = hz + (kz - hz) * reach + arcZ;

          const krx = -0.22 + (stickAngle || 0) * 0.8, kry = -0.58, krz = -Math.PI * 0.46;
          rx = rx + (krx - rx) * reach;
          ry = ry + (kry - ry) * reach;
          rz = rz + (krz - rz) * reach;

          const kwx = kx + 0.018, kwy = ky - 0.016, kwz = kz + 0.056;
          wx = wx + (kwx - wx) * reach;
          wy = wy + (kwy - wy) * reach;
          wz = wz + (kwz - wz) * reach + arcZ * 0.8;

          fz = fz * (1 - reach) - 0.010 * reach;
          fx = fx * (1 - reach) + 0.34 * reach;
        }

        h.handGroup.position.set(hx, hy, hz);
        h.handGroup.rotation.set(rx, ry, rz);
        h.fingers.position.z = fz;
        h.fingers.rotation.x = fx;

        _wrist.set(wx, wy, wz);
        _anchor.set(s * 0.23 + px * 0.22, -0.34 + py * 0.16, 0.44);
        const dist = alignSeg(h.cuff, _wrist, _anchor, 0.075);
        _tmpA.copy(_wrist).addScaledVector(_dir, 0.12);
        alignSeg(h.stripe, _tmpA, _anchor, 0.030);
        _tmpA.copy(_wrist).addScaledVector(_dir, 0.05);
        alignSeg(h.arm, _tmpA, _anchor, Math.max(0.15, dist - 0.05));
      }
    }
    updateHandsPose(0, 0, 0, 0, 0);

    /* ---------- 后视镜(中央 + 左右外后视镜 + 盲区提示灯) ---------- */
    const mirror = { rt: new THREE.WebGLRenderTarget(768, 192, { samples: 2 }), cam: new THREE.PerspectiveCamera(34, 768 / 192, 0.3, 1500), tick: 0, every: 2 };
    // 性能关键:让后视镜渲染与主画面使用“完全相同”的着色器程序(同样的 ACES 色调映射 + sRGB 输出)。
    // three.js 渲染到普通渲染目标时会强制“线性 + 无色调映射”,导致世界里每个材质都要再编译一套着色器
    // (首次切到驾驶舱瞬间卡 1 秒以上),并且每帧在两套程序之间来回切换。标记为 XR 渲染目标后,
    // 输出色彩空间取自贴图(sRGB)、色调映射沿用渲染器设置;internalFormat 固定 RGBA8,避免硬件再做一次 sRGB 编码。
    mirror.rt.isXRRenderTarget = true;
    mirror.rt.texture.colorSpace = THREE.SRGBColorSpace;
    mirror.rt.texture.internalFormat = 'RGBA8';
    // 镜面直接显示已经过色调映射 + sRGB 编码的像素(不再做任何颜色转换),三面镜子共用一个材质
    const mirrorMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: mirror.rt.texture } },
      vertexShader: 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map;\nvarying vec2 vUv;\nvoid main(){ gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }',
      toneMapped: false, fog: false
    });
    function mirrorPlane(w, h, u0, u1) {
      const geo = new THREE.PlaneGeometry(w, h);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setX(i, u1 + (u0 - u1) * u); }      // 左右翻转(镜像)
      return new THREE.Mesh(geo, mirrorMat);
    }
    function addMirror(parent, pos, w, h, u0, u1, lookAtEye, houseColorMat) {
      const g = new THREE.Group(); g.position.copy(pos);
      const house = box(w + 0.03, h + 0.03, 0.03, 0, 0, -0.0225, houseColorMat); g.add(house);          // 外壳整体在镜面之后(不遮挡镜面)
      const glass = mirrorPlane(w, h, u0, u1); g.add(glass);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.42 })); gl.position.z = 0.001; g.add(gl);
      g.lookAt(lookAtEye);
      parent.add(g); return g;
    }
    const eyeTarget = new V3(EYE.x, EYE.y, EYE.z);
    addMirror(root3, new V3(0.02, 1.325, 0.56), 0.27, 0.075, 0.28, 0.72, eyeTarget, M.mirrorHouse);             // 中央后视镜
    root3.add(tube(new V3(0.02, 1.385, 0.585), new V3(0.02, 1.327, 0.56), 0.010, M.mirrorHouse, 8));

    function buildSideMirror(pos, stalkFrom, w, h, u0, u1, side) {
      const g = new THREE.Group(); g.position.copy(pos);
      // 镜壳主体(车漆色外壳 + 深色内框 + 金属包边),整体朝向驾驶员眼睛
      g.add(box(w + 0.032, h + 0.028, 0.036, 0, 0, -0.024, M.paint));
      g.add(box(w + 0.016, h + 0.016, 0.016, 0, 0, -0.009, M.mirrorHouse));
      g.add(box(w + 0.020, h + 0.020, 0.006, 0, 0, -0.014, M.alloy));
      const glass = mirrorPlane(w, h, u0, u1); glass.position.z = 0.001; g.add(glass);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.28 }));
      gl.position.z = 0.002; g.add(gl);
      // 盲区提示灯(靠内侧上角)
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x201818 });
      const led = new THREE.Mesh(new THREE.CircleGeometry(0.007, 12), ledMat);
      led.position.set(side * (w * 0.40), h * 0.36, 0.003); g.add(led);
      g.lookAt(EYE.x, EYE.y - 0.015, EYE.z);
      root3.add(g);
      // 双节后视镜支架臂
      const mid = new V3(stalkFrom.x + side * 0.04, stalkFrom.y + 0.02, stalkFrom.z + 0.01);
      root3.add(tube(stalkFrom, mid, 0.011, M.mirrorHouse, 8));
      root3.add(tube(mid, new V3(pos.x - side * 0.04, pos.y - 0.02, pos.z), 0.010, M.mirrorHouse, 8));
      return ledMat;
    }
    const blindMatL = buildSideMirror(new V3(1.03, 1.045, 0.85), new V3(0.94, 0.96, 0.87), 0.165, 0.100, 0.64, 1.00, 1);
    const blindMatR = buildSideMirror(new V3(-0.96, 1.115, 1.13), new V3(-0.935, 0.98, 0.97), 0.180, 0.106, 0.00, 0.36, -1);

    /* ---------- 对外接口 ---------- */
    function setEnv(env) { for (const m of envMats) { m.envMap = env; m.needsUpdate = true; } }
    function setColor(hex) { M.paint.color.setHex(hex); M.paintDouble.color.setHex(hex); M.accent.color.setHex(hex); }
    const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _v = new V3();
    let wheelVis = 0, prevGearNum = 0, shiftL = 0, shiftR = 0;
    const stickAnim = { t: 0, dur: 0.32, dir: 0, lastSeq: -1 };
    const smoothStep = (t) => t * t * (3 - 2 * t);
    const allTextures = [carbonT, leatherT, ssTex, glareTex, clusterTex, spTex, mpTex];
    /** 预热:上传全部驾驶舱贴图、分配后视镜渲染目标、(异步并行)编译驾驶舱着色器。
     *  在加载阶段调用,避免第一次切到第一人称时集中卡顿。返回 Promise。 */
    function warmup(renderer) {
      for (const t of allTextures) renderer.initTexture(t);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(mirror.rt); renderer.clear(); renderer.setRenderTarget(prev);   // 首次绑定即分配显存
      if (renderer.compileAsync) return renderer.compileAsync(scene, camera);
      renderer.compile(scene, camera); return Promise.resolve();
    }
    /** 离屏预渲染一次驾驶舱(画进后视镜渲染目标,它与屏幕使用同一套着色器程序):
     *  提前完成几何体 / VAO 上传、贴图上传与 uniform 反射。后视镜贴图下一次更新时会被覆盖,不可见。
     *  关闭视锥剔除,保证镜头外的部件(侧窗、门板、侧后视镜)也被画到。 */
    function prerender(renderer) {
      const culled = [];
      scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
      camera.position.copy(EYE); camera.quaternion.set(0, 1, 0, 0); camera.updateMatrixWorld();
      const prev = renderer.getRenderTarget(), ac = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setRenderTarget(mirror.rt); renderer.render(scene, camera); renderer.setRenderTarget(prev);
      renderer.autoClear = ac;
      for (const o of culled) o.frustumCulled = true;
    }
    const api = {
      scene, camera, EYE, mirror, M, setEnv, setColor, drawCluster, clusterTex, warmup, prerender,
      active: false, _acc: 0, _mapAcc: 0,
      /** 每帧:方向盘转角(弧度,右转为正)、仪表、太阳方向(车身局部坐标) */
      update(dt, d) {
        const kW = 1 - Math.exp(-Math.min(0.1, dt || 0.016) * 18);
        wheelVis += (d.wheelAngle - wheelVis) * kW;
        const ffbAmp = (d.drift ? 0.024 : 0) + (d.onGrass ? 0.032 : 0) + (d.kmh > 120 ? 0.006 * Math.min(1, (d.kmh - 120) / 140) : 0);
        const ffb = ffbAmp * Math.sin((d.time || 0) * 44) * Math.cos((d.time || 0) * 19);
        const wheelEff = wheelVis + ffb;
        wheelSpin.rotation.z = -wheelEff;

        // 换挡动画: 自动挡用方向盘拨片, 手动挡用序列式换挡杆 + 右手伸手拉/推
        const gNum = parseInt(d.gear, 10) || 0;
        if (!d.manual && gNum > 0 && prevGearNum > 0 && gNum !== prevGearNum) {
          if (gNum > prevGearNum) shiftR = 1; else shiftL = 1;
        }
        prevGearNum = gNum;
        shiftL = Math.max(0, shiftL - dt * 5.5);
        shiftR = Math.max(0, shiftR - dt * 5.5);
        paddleL.rotation.y = 0.28 * shiftL;
        paddleR.rotation.y = -0.28 * shiftR;

        if (d.manual && d.shiftSeq != null && d.shiftSeq !== stickAnim.lastSeq) {
          if (stickAnim.lastSeq >= 0 && d.shiftDir) {
            stickAnim.t = 1;
            stickAnim.dir = d.shiftDir;
          }
          stickAnim.lastSeq = d.shiftSeq;
        } else if (!d.manual) {
          stickAnim.lastSeq = d.shiftSeq || 0;
        }

        let reach = 0, stickAngle = 0;
        if (stickAnim.t > 0) {
          const u = 1 - stickAnim.t;
          stickAnim.t = Math.max(0, stickAnim.t - dt / stickAnim.dur);
          if (u < 0.26) reach = smoothStep(u / 0.26);
          else if (u < 0.68) reach = 1;
          else reach = 1 - smoothStep((u - 0.68) / 0.32);

          let throwAmt = 0;
          if (u >= 0.20 && u < 0.46) throwAmt = smoothStep((u - 0.20) / 0.26);
          else if (u >= 0.46 && u < 0.68) throwAmt = 1 - smoothStep((u - 0.46) / 0.22);
          // 升档向后拉(-x), 退档向前推(+x)
          stickAngle = (stickAnim.dir > 0 ? -0.32 : 0.32) * throwAmt;
        }
        shifterPivot.rotation.x += (stickAngle - shifterPivot.rotation.x) * Math.min(1, (dt || 0.016) * 28);
        if (reach > 0.001) {
          root3.updateMatrixWorld(true);
          shifterKnobAnchor.getWorldPosition(_knobLocal);
          wheelPivot.worldToLocal(_knobLocal);
        }
        updateHandsPose(wheelEff, shiftL, shiftR, reach, shifterPivot.rotation.x);

        this._acc += dt;
        if (this._acc > 1 / 45) {
          this._acc = 0;
          const s = Math.round(d.kmh);
          const manKey = d.manual ? 1 : 0;
          const key = s + '|' + Math.round(d.rpm / 25) + '|' + d.gear + '|' + manKey + '|' + Math.round(d.nitro * 40) + '|' + d.nitroOn + '|' + d.drift + '|' + (d.rpm > 6350 ? Math.floor(d.time * 15) % 2 : 0);
          if (key !== CL.last) { CL.last = key; drawCluster({ kmh: d.kmh, rpm: d.rpm, gear: d.gear, manual: !!d.manual, nitro: d.nitro, nitroOn: d.nitroOn, drift: d.drift, time: d.time }); }
          const spKey = s + '|' + d.gear + '|' + manKey + '|' + d.nitroOn + '|' + Math.round(d.rpm / 150);
          if (spKey !== SP.last) { SP.last = spKey; drawSpeedPod({ kmh: d.kmh, rpm: d.rpm, gear: d.gear, manual: !!d.manual, nitroOn: d.nitroOn }); }
        }
        this._mapAcc += dt;
        if (this._mapAcc > 1 / 20) {
          this._mapAcc = 0;
          drawMapPod({ minimap: d.minimap, lapText: d.lapText, posText: d.posText });
        }
        sun.position.copy(d.sunLocal).multiplyScalar(8); sun.target.position.set(0, 1, 0.5);
        sun.color.setRGB(d.sunTint[0], d.sunTint[1], d.sunTint[2]);
        hemi.intensity = d.ambient;
        const blink = (Math.floor((d.time || 0) * 10) % 2) === 0;
        const bCol = (lv) => lv === 2 ? (blink ? 0xff2d20 : 0x551010) : lv === 1 ? 0xffaa00 : 0x201818;
        blindMatL.color.setHex(bCol(d.blindL || 0));
        blindMatR.color.setHex(bCol(d.blindR || 0));
      }
    };
    drawCluster({ kmh: '0', rpm: 1000, gear: 'N', nitro: 0.35, nitroOn: false, drift: false, time: 0 });
    drawSpeedPod({ kmh: 0, rpm: 1000, gear: 'N', nitroOn: false });
    drawMapPod({ minimap: null, lapText: 'LAP 1/3', posText: 'P1/8' });
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
