/* ============================================================
 *  场景:天空/光照/地形/水/赛道路面/路缘石/护栏/起跑线(全部由主题 theme 驱动)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils;

  /* ---------------- 程序化贴图 ---------------- */
  function asphaltTexture(maxAniso, base, roadStyle) {
    const W = 512, H = 1024, [c, g] = U.canvas(W, H);
    const rnd = U.RNG(11);
    const gravel = roadStyle === 'gravel', wet = roadStyle === 'wet';
    g.fillStyle = base || '#3d4047'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {              // 大块明暗不均
      const x = rnd() * W, y = rnd() * H, r = 30 + rnd() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const l = rnd() < 0.5 ? 255 : 0;
      gr.addColorStop(0, `rgba(${l},${l},${l},${(gravel ? 0.055 : 0.035) + rnd() * 0.04})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < (gravel ? 32000 : 26000); i++) {            // 颗粒
      if (gravel) {
        const v = 90 + rnd() * 105;
        g.fillStyle = `rgba(${v + 24},${v + 6},${v - 18},${0.22 + rnd() * 0.34})`;
        g.fillRect(rnd() * W, rnd() * H, 1.4 + rnd() * 2.4, 1.4 + rnd() * 2.4);
      } else {
        const v = 40 + rnd() * 90;
        g.fillStyle = `rgba(${v},${v},${v + 4},${0.18 + rnd() * 0.3})`;
        g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
      }
    }
    // 胎痕带(车辆常走的两条深色带)
    for (const cx of [0.30, 0.70]) {
      const gr = g.createLinearGradient((cx - 0.11) * W, 0, (cx + 0.11) * W, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.5, gravel ? 'rgba(56,42,26,0.34)' : wet ? 'rgba(6,10,16,0.30)' : 'rgba(10,10,14,0.20)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect((cx - 0.11) * W, 0, 0.22 * W, H);
    }
    // 细裂纹 / 湿滑水痕
    g.strokeStyle = wet ? 'rgba(160,195,210,0.16)' : 'rgba(20,20,24,0.35)'; g.lineWidth = wet ? 1.8 : 1;
    for (let i = 0; i < 26; i++) {
      let x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 36; y += (rnd() - 0.2) * 30; g.lineTo(x, y); }
      g.stroke();
    }
    if (gravel) {
      // 砂石拉力路肩线(淡土色边缘线,无高速白虚线)
      g.fillStyle = 'rgba(218,200,166,0.45)';
      g.fillRect(0.044 * W, 0, 7, H); g.fillRect(0.956 * W - 7, 0, 7, H);
    } else {
      // 路边线(白) 与 中央虚线
      const lw = 8;
      g.fillStyle = 'rgba(240,240,236,0.93)';
      g.fillRect(0.046 * W, 0, lw, H); g.fillRect(0.954 * W - lw, 0, lw, H);
      for (const y0 of [0, 0.5]) g.fillRect(W / 2 - 5, y0 * H, 10, 0.23 * H);
      // 白线磨损
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = `rgba(61,64,71,${0.2 + rnd() * 0.5})`;
        const sx = rnd() < 0.33 ? 0.046 * W : rnd() < 0.5 ? 0.954 * W - lw : W / 2 - 5;
        g.fillRect(sx + rnd() * (sx === W / 2 - 5 ? 10 : lw), rnd() * H, 1 + rnd() * 2, 1 + rnd() * 3);
      }
    }
    return U.texFrom(c, { anisotropy: maxAniso });
  }

  function grassTexture(maxAniso, gr) {
    const W = 512, [c, g] = U.canvas(W, W);
    const rnd = U.RNG(5);
    g.fillStyle = gr.base; g.fillRect(0, 0, W, W);
    function blob(x, y, r, col) {
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
        const gg = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gg.addColorStop(0, col); gg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gg; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 70; i++) blob(rnd() * W, rnd() * W, 40 + rnd() * 110, rnd() < 0.5 ? gr.blobs[0] : gr.blobs[1]);
    const cols = gr.blades;
    for (let i = 0; i < 9000; i++) {
      const x = rnd() * W, y = rnd() * W, l = 3 + rnd() * 6, a = -Math.PI / 2 + (rnd() - 0.5) * 0.9;
      g.strokeStyle = cols[Math.floor(rnd() * cols.length)]; g.globalAlpha = 0.35 + rnd() * 0.35; g.lineWidth = 1 + rnd();
      for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) {
        if (x + ox < -10 || x + ox > W + 10 || y + oy < -10 || y + oy > W + 10) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
      }
    }
    g.globalAlpha = 1;
    return U.texFrom(c, { anisotropy: maxAniso });
  }

  function kerbTexture(maxAniso) {
    const [c, g] = U.canvas(64, 128);
    g.fillStyle = '#e8e8e4'; g.fillRect(0, 0, 64, 128);
    g.fillStyle = '#d6261f'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 64, 5); g.fillRect(0, 64, 64, 5);
    return U.texFrom(c, { anisotropy: maxAniso });
  }

  function railTexture(maxAniso, cols) {
    const [c, g] = U.canvas(512, 64);
    const seg = 128;
    for (let i = 0; i < 4; i++) { g.fillStyle = cols[i]; g.fillRect(i * seg, 0, seg, 64); }
    // 波纹钢护栏质感
    for (let y = 10; y < 64; y += 14) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, y, 512, 3); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y + 3, 512, 2); }
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, 56, 512, 8);
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(i * seg, 0, 3, 64); }
    return U.texFrom(c, { anisotropy: maxAniso });
  }

  function retainingWallTexture(maxAniso, style) {
    const W = 256, H = 256, [c, g] = U.canvas(W, H);
    const rnd = U.RNG(style === 'basalt' ? 91 : 43);
    const basalt = style === 'basalt';
    g.fillStyle = basalt ? '#242226' : '#6f6c64';
    g.fillRect(0, 0, W, H);
    const rows = 8, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4, cw = W / cols, off = (r % 2) * cw * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * cw + off, y = r * rh;
        const v = basalt ? (28 + rnd() * 24) : (96 + rnd() * 40);
        g.fillStyle = basalt ? `rgb(${v + 4},${v},${v + 6})` : `rgb(${v + 6},${v + 2},${v - 6})`;
        g.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.fillRect(x + 2, y + rh - 5, cw - 4, 3);
      }
    }
    return U.texFrom(c, { anisotropy: maxAniso });
  }

  function grassStripeTexture(gr) {
    const [c, g] = U.canvas(64, 128);
    for (let y = 0; y < 128; y++) {
      const light = y < 64;
      for (let x = 0; x < 64; x++) {
        const u = x / 63;
        const a = Math.max(0, 1 - Math.pow(u, 1.6));
        g.fillStyle = light ? `rgba(${gr.stripeL},${0.50 * a})` : `rgba(${gr.stripeD},${0.46 * a})`;
        g.fillRect(x, y, 1, 1);
      }
    }
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, anisotropy: 4 });
  }

  function checkerTexture() {
    const [c, g] = U.canvas(104, 8);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 26; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f0'; g.fillRect(x * 4, y * 4, 4, 4);
    }
    const t = U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
    t.magFilter = THREE.NearestFilter; return t;
  }

  function cloudTexture() {
    const [c, g] = U.canvas(256, 128);
    const rnd = U.RNG(77);
    for (let i = 0; i < 22; i++) {
      const x = 40 + rnd() * 176, y = 70 + (rnd() - 0.5) * 30 - Math.sin((x / 256) * Math.PI) * 18, r = 18 + rnd() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, 30, 0, 110);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,175,210,0.65)');
    g.fillStyle = sh; g.fillRect(0, 0, 256, 128);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 2 });
  }

  /* ---------------- 天空 ---------------- */
  function skyMaterial(forEnv, sunDir, sky) {
    const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: {
        uSun: { value: sunDir.clone() }, uEnv: { value: forEnv ? 1 : 0 },
        uZen: { value: v3(sky.zenith) }, uMid: { value: v3(sky.mid) }, uHor: { value: v3(sky.horizon) }, uGnd: { value: v3(sky.ground) }, uHaze: { value: v3(sky.haze) }
      },
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 uSun; uniform float uEnv; uniform vec3 uZen; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGnd; uniform vec3 uHaze;
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.30, h));
          col = mix(col, uZen, smoothstep(0.22, 0.95, h));
          float sd = max(dot(d, normalize(uSun)), 0.0);
          float haze = pow(sd, 4.0) * 0.22 * (1.0 - smoothstep(0.0, 0.55, h));
          col = mix(col, uHaze, haze);
          col += vec3(1.0,0.94,0.78) * (pow(sd, 1200.0) * 4.0 + pow(sd, 90.0) * 0.30 + pow(sd, 8.0) * 0.10);
          if (h < 0.0) {
            vec3 gnd = uEnv > 0.5 ? uGnd : uHor;
            col = mix(uHor, gnd, smoothstep(0.0, -0.25, h));
          }
          if (uEnv > 0.5) col = pow(col, vec3(2.2)) * 1.0;
          gl_FragColor = vec4(col, 1.0);
        }`
    });
  }

  /* ---------------- 条带几何 ---------------- */
  function ribbon(from, to, offA, offB, y, vOf, uA, uB) {
    const T = G.Track, n = T.n;
    const cnt = to - from + 1;
    const pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
    for (let k = 0; k < cnt; k++) {
      const i = from + k, ii = ((i % n) + n) % n;
      const a = typeof offA === 'function' ? offA(ii) : offA;
      const b = typeof offB === 'function' ? offB(ii) : offB;
      const yy = typeof y === 'function' ? y(ii) : y;
      pos.set([T.px[ii] + T.nx[ii] * a, yy, T.pz[ii] + T.nz[ii] * a, T.px[ii] + T.nx[ii] * b, yy, T.pz[ii] + T.nz[ii] * b], k * 6);
      const v = vOf(i);
      uv.set([uA == null ? 0 : uA, v, uB == null ? 1 : uB, v], k * 4);
      if (k < cnt - 1) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function wallStrip(from, to, off, y0, y1, vOf) {
    const T = G.Track, n = T.n;
    const cnt = to - from + 1;
    const pos = new Float32Array(cnt * 6), uv = new Float32Array(cnt * 4), idx = [];
    for (let k = 0; k < cnt; k++) {
      const i = from + k, ii = ((i % n) + n) % n;
      const o = typeof off === 'function' ? off(ii) : off;
      const yy0 = typeof y0 === 'function' ? y0(ii) : y0;
      const yy1 = typeof y1 === 'function' ? y1(ii) : y1;
      const x = T.px[ii] + T.nx[ii] * o, z = T.pz[ii] + T.nz[ii] * o;
      pos.set([x, yy0, z, x, yy1, z], k * 6);
      const v = vOf(i);
      uv.set([0, v, 1, v], k * 4);
      if (k < cnt - 1) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /* ---------------- 主构建 ---------------- */
  G.buildWorld = function (scene, renderer, theme) {
    const T = G.Track, CF = T.CFG, n = T.n, L = T.L;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const world = { objects: {}, updaters: [], theme };
    const rootG = new THREE.Group();            // 本地图的所有物体都挂在这里,切换地图时整体释放
    scene.add(rootG);
    world.root = rootG;
    const sunDir = new THREE.Vector3(theme.sunDir[0], theme.sunDir[1], theme.sunDir[2]).normalize();
    world.sunDir = sunDir;

    scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);
    renderer.setClearColor(theme.fog);

    /* --- 天空 --- */
    const skyGeo = new THREE.SphereGeometry(3000, 48, 24);
    const sky = new THREE.Mesh(skyGeo, skyMaterial(false, sunDir, theme.sky));
    sky.renderOrder = -1000; sky.frustumCulled = false;
    rootG.add(sky);
    world.sky = sky;
    // 环境反射贴图(车漆、玻璃、水面)
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial(true, sunDir, theme.sky)));
    world.envRT = pm.fromScene(envScene, 0.03);
    world.envMap = world.envRT.texture;
    pm.dispose();

    /* --- 光照 --- */
    const hemi = new THREE.HemisphereLight(theme.hemi[0], theme.hemi[1], theme.hemi[2]);
    rootG.add(hemi);
    const sun = new THREE.DirectionalLight(theme.sun[0], theme.sun[1]);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -85; sc.right = 85; sc.top = 85; sc.bottom = -85; sc.near = 20; sc.far = 420;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
    rootG.add(sun); rootG.add(sun.target);
    world.sun = sun; world.hemi = hemi;

    /* --- 云 --- */
    const cloudTex = cloudTexture();
    const clouds = new THREE.Group();
    const rndC = U.RNG(321);
    for (let i = 0; i < 46; i++) {
      const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 + rndC() * 0.4 });
      const s = new THREE.Sprite(m);
      const a = rndC() * Math.PI * 2, r = 700 + rndC() * 1700;
      s.position.set(Math.cos(a) * r, 260 + Math.max(0, T.maxY || 0) * 1.4 + rndC() * 380, Math.sin(a) * r);
      const w = 420 + rndC() * 700; s.scale.set(w, w * 0.42, 1);
      s.userData.spd = 3 + rndC() * 4;
      clouds.add(s);
    }
    rootG.add(clouds);

    /* --- 地形 --- */
    const TR = theme.terrain, W = theme.water || { type: 'none' };
    const noise = U.makeNoise(TR.seed);
    const B = T.bounds, margin = T.hasElevation ? 960 : 820, step = T.hasElevation ? 10 : 12;
    const x0 = Math.floor((B.minX - margin) / step) * step, x1 = Math.ceil((B.maxX + margin) / step) * step;
    const z0 = Math.floor((B.minZ - margin) / step) * step, z1 = Math.ceil((B.maxZ + margin) / step) * step;
    const gx = (x1 - x0) / step + 1, gz = (z1 - z0) / step + 1;
    const hgrid = new Float32Array(gx * gz);
    // 水体:湖(圆形凹地)/ 海(沿 z 方向的海岸线)/ 无
    const lake = W.type === 'lake' ? { x: B.cx + W.dx, z: B.cz + W.dz, r: W.r } : { x: -1e7, z: -1e7, r: 0 };
    const waterY = W.y != null ? W.y : -1.15;
    const farY = TR.farY != null ? TR.farY : -0.25;
    const seaZ = W.type === 'sea' ? ((x) => W.z + W.wobble.reduce((a, w) => a + Math.sin(x * w[0] + 1.3) * w[1], 0)) : null;
    world.lake = lake; world.seaZ = seaZ; world.waterType = W.type; world.waterY = waterY;
    const posA = new Float32Array(gx * gz * 3), uvA = new Float32Array(gx * gz * 2), colA = new Float32Array(gx * gz * 3);
    const cA = new THREE.Color(TR.colA), cB = new THREE.Color(TR.colB), cDry = new THREE.Color(TR.colDry), cRock = new THREE.Color(TR.colRock), cSand = new THREE.Color(TR.colSand);
    const cSnow = TR.colSnow != null ? new THREE.Color(TR.colSnow) : null;
    const tmpC = new THREE.Color();
    let avg = [0, 0, 0];
    for (let j = 0; j < gz; j++) {
      for (let i = 0; i < gx; i++) {
        const x = x0 + i * step, z = z0 + j * step;
        const d = T.distTo(x, z);
        const roadY = T._lastY || 0;
        const n1 = noise.fbm(x * 0.0032 + 7, z * 0.0032 + 3, 4);
        const n2 = noise.fbm(x * 0.012 + 1, z * 0.012 + 9, 3);
        const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
        const ld = Math.hypot(x - lake.x, z - lake.z);
        let h = 0, sandAmt = 0;

        if (!T.hasElevation) {
          const flat = U.smoothstep(58, 190, d);
          h = flat * (Math.max(0, n1 - TR.hillBias) * TR.hill + (n2 - 0.5) * 12);
          h *= U.smoothstep(0, 260, edge);
          if (W.type === 'lake') h -= 4.6 * (1 - U.smoothstep(52, lake.r + 16, ld));
          if (seaZ) {
            const dsea = z - seaZ(x);
            h *= 1 - U.smoothstep(-260, -90, dsea);
            const hSea = 0.45 - 7.6 * U.smoothstep(-60, 90, dsea);
            h = h + (hSea - h) * U.smoothstep(-90, -40, dsea);
            sandAmt = U.smoothstep(-100, -60, dsea);
          }
        } else {
          let hNat = 0;
          if (TR.mode === 'alpinePeak') {
            const pc = TR.peakCenter, dx = x - pc[0], dz = z - pc[1], distP = Math.hypot(dx, dz), ang = Math.atan2(dz, dx);
            const ridge = 1 + 0.14 * Math.sin(ang * 3 + 0.5) + 0.08 * Math.cos(ang * 5 - 1.2) + (n1 - 0.5) * 0.24;
            const pR = TR.peakR * ridge;
            const peakShape = Math.pow(Math.max(0, 1 - distP / (pR * 1.48)), 1.42);
            const outerHill = Math.max(0, n1 - TR.hillBias) * TR.hill * U.smoothstep(pR * 1.15, pR * 2.1, distP);
            hNat = TR.valleyY + (TR.peakH - TR.valleyY) * peakShape + outerHill + (n2 - 0.5) * 13;
            if (W.type === 'lake') {
              const lf = 1 - U.smoothstep(lake.r * 0.55, lake.r + 45, ld);
              hNat = U.lerp(hNat, waterY - 4.2, lf);
            }
          } else if (TR.mode === 'caldera') {
            const cc = TR.craterCenter, distC = Math.hypot(x - cc[0], z - cc[1]);
            const crR = TR.craterR + (n2 - 0.5) * 26;
            const innerMask = 1 - U.smoothstep(crR * 0.55, crR * 1.18, distC);
            const outerDown = U.smoothstep(crR * 1.55, crR * 3.8, distC);
            const badlands = 6 + Math.max(0, n1 - TR.hillBias) * TR.hill;
            const rimProfile = U.lerp(TR.rimH, badlands, outerDown);
            hNat = U.lerp(rimProfile, TR.craterY, innerMask) + (n2 - 0.5) * 15 * (1 - innerMask * 0.8);
          } else {
            const baseY = TR.baseY || 0;
            hNat = baseY + (roadY - baseY) * (1 - U.smoothstep(65, 240, d))
              + Math.max(0, n1 - TR.hillBias) * TR.hill * U.smoothstep(48, 175, d) + (n2 - 0.5) * 12;
            if (W.type === 'lake') {
              const lf = 1 - U.smoothstep(lake.r * 0.5, lake.r + 36, ld);
              hNat = U.lerp(hNat, waterY - 4.5, lf);
            }
          }
          hNat = U.lerp(farY, hNat, U.smoothstep(0, 260, edge));
          const rb = U.smoothstep(26, 60, d);
          h = U.lerp(roadY - 0.22, hNat, rb);
          if (d < 28) h = Math.min(h, roadY - 0.16);
        }

        const k = j * gx + i;
        hgrid[k] = h;
        posA[k * 3] = x; posA[k * 3 + 1] = h; posA[k * 3 + 2] = z;
        uvA[k * 2] = x / 9; uvA[k * 2 + 1] = z / 9;
        const t = noise.fbm(x * 0.02, z * 0.02, 3);
        tmpC.copy(cA).lerp(cB, t);
        tmpC.lerp(cDry, U.smoothstep(0.62, 0.8, noise.fbm(x * 0.006 + 40, z * 0.006, 3)) * TR.dry);
        tmpC.lerp(cRock, U.smoothstep(TR.rockLo, TR.rockHi, h) * 0.72);
        if (cSnow && TR.snowLo != null) tmpC.lerp(cSnow, U.smoothstep(TR.snowLo, TR.snowHi, h + (n2 - 0.5) * 18) * 0.92);
        if (W.type === 'lake' && h < waterY + 1.4 && ld < lake.r + 18) tmpC.lerp(cSand, 1 - U.smoothstep(waterY - 0.6, waterY + 1.4, h) * 0.9);
        if (sandAmt > 0) tmpC.lerp(cSand, sandAmt);
        colA[k * 3] = tmpC.r; colA[k * 3 + 1] = tmpC.g; colA[k * 3 + 2] = tmpC.b;
        avg[0] += tmpC.r; avg[1] += tmpC.g; avg[2] += tmpC.b;
      }
    }
    avg = avg.map(v => v / (gx * gz));
    const tidx = [];
    for (let j = 0; j < gz - 1; j++) for (let i = 0; i < gx - 1; i++) {
      const a = j * gx + i, b = a + 1, c = a + gx, d = c + 1;
      tidx.push(a, c, b, b, c, d);
    }
    const tgeo = new THREE.BufferGeometry();
    tgeo.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    tgeo.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
    tgeo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    tgeo.setIndex(tidx);
    tgeo.computeVertexNormals();
    const grassTex = grassTexture(aniso, theme.ground);
    const terrainMat = new THREE.MeshStandardMaterial({ map: grassTex, vertexColors: true, roughness: 1, metalness: 0 });
    const terrain = new THREE.Mesh(tgeo, terrainMat);
    terrain.receiveShadow = true;
    rootG.add(terrain);
    world.terrain = terrain;

    // 远处底面(海岸地图:只覆盖陆地一侧,海面另铺)
    {
      const seaBase = seaZ ? W.z - 30 : null;
      const zMin = B.cz - 7000, zMax = seaBase != null ? seaBase : B.cz + 7000;
      const farGeo = new THREE.PlaneGeometry(14000, zMax - zMin);
      farGeo.rotateX(-Math.PI / 2);
      const farUV = farGeo.attributes.uv, farPos = farGeo.attributes.position;
      for (let i = 0; i < farUV.count; i++) farUV.setXY(i, farPos.getX(i) / 9, farPos.getZ(i) / 9);
      const farCol = new Float32Array(farPos.count * 3);
      for (let i = 0; i < farPos.count; i++) { farCol[i * 3] = avg[0]; farCol[i * 3 + 1] = avg[1]; farCol[i * 3 + 2] = avg[2]; }
      farGeo.setAttribute('color', new THREE.BufferAttribute(farCol, 3));
      const far = new THREE.Mesh(farGeo, terrainMat);
      far.position.set(B.cx, farY, (zMin + zMax) / 2);
      rootG.add(far);
    }

    world.heightAt = function (x, z) {
      const fx = (x - x0) / step, fz = (z - z0) / step;
      if (fx < 0 || fz < 0 || fx >= gx - 1 || fz >= gz - 1) return farY;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
      const h00 = hgrid[j * gx + i], h10 = hgrid[j * gx + i + 1], h01 = hgrid[(j + 1) * gx + i], h11 = hgrid[(j + 1) * gx + i + 1];
      // 与三角形剖分一致(a,c,b / b,c,d):按对角线插值
      if (u + v < 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
      return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
    };
    world.terrainBounds = { x0, x1, z0, z1 };

    /* --- 水面 --- */
    if (W.type !== 'none') {
      let waterGeo, wy, mat;
      if (W.type === 'lake') {
        waterGeo = new THREE.CircleGeometry(lake.r + 60, 64); waterGeo.rotateX(-Math.PI / 2); wy = waterY;
      } else {
        const zA = W.z - 180, zB = B.cz + 7000;
        waterGeo = new THREE.PlaneGeometry(14000, zB - zA); waterGeo.rotateX(-Math.PI / 2); wy = -0.95;
        waterGeo.translate(B.cx, 0, (zA + zB) / 2 - 0);
      }
      const matOpt = {
        color: W.color, roughness: W.frozen ? 0.22 : 0.06, metalness: W.frozen ? 0.0 : 0.15, transparent: true, opacity: W.opacity,
        envMap: world.envMap, envMapIntensity: W.frozen ? 0.6 : 1.3
      };
      if (W.emissive != null) { matOpt.emissive = W.emissive; matOpt.emissiveIntensity = W.emissiveIntensity || 0.85; }
      mat = new THREE.MeshStandardMaterial(matOpt);
      const water = new THREE.Mesh(waterGeo, mat);
      if (W.type === 'lake') water.position.set(lake.x, wy, lake.z); else water.position.set(0, wy, 0);
      water.receiveShadow = false;
      rootG.add(water);
      world.water = water;
      // 海面轻微起伏的高光流动:缓慢平移贴图无需;用环境反射即可
    }

    /* --- 山脉(环形低多边形 + 噪声) --- */
    (function mountains() {
      const M = theme.mountains;
      const NA = 300, NR = 22, r0 = 980, r1 = 2500;
      const pos = new Float32Array(NA * NR * 3), col = new Float32Array(NA * NR * 3), idx = [];
      const cGreen = new THREE.Color(M.cGreen), cRock2 = new THREE.Color(M.cRock), cSnow = new THREE.Color(M.cSnow), cDark = new THREE.Color(M.cDark);
      const t = new THREE.Color();
      for (let a = 0; a < NA; a++) {
        const ang = (a / NA) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        const mask = M.northOnly ? (0.22 + 0.78 * U.smoothstep(0.35, -0.35, sa)) : 1;
        for (let r = 0; r < NR; r++) {
          const rr = r0 + (r1 - r0) * Math.pow(r / (NR - 1), 1.15);
          const x = B.cx + ca * rr, z = B.cz + sa * rr;
          const fade = Math.min(U.smoothstep(r0, r0 + 220, rr), 1 - U.smoothstep(r1 - 350, r1, rr));
          const nn = noise.fbm(ca * 2.4 + 20 + rr * 0.0011, sa * 2.4 + 20 + rr * 0.0011, 5);
          const ridge = 1 - Math.abs(noise.fbm(ca * 3.1 + 50 + rr * 0.0016, sa * 3.1 + 50, 4) * 2 - 1);
          let h = (Math.pow(nn, 1.3) * 520 + Math.pow(ridge, 3) * 260) * fade * (0.55 + 0.45 * U.smoothstep(1000, 1700, rr)) * M.hMul * mask;
          const k = a * NR + r;
          pos[k * 3] = x; pos[k * 3 + 1] = h - 2; pos[k * 3 + 2] = z;
          t.copy(cGreen).lerp(cDark, noise(ca * 30 + rr * 0.01, sa * 30) * 0.7);
          t.lerp(cRock2, U.smoothstep(M.rockLo, M.rockHi, h));
          t.lerp(cSnow, U.smoothstep(M.snowLo, M.snowHi, h + noise(x * 0.01, z * 0.01) * 80));
          col[k * 3] = t.r; col[k * 3 + 1] = t.g; col[k * 3 + 2] = t.b;
        }
      }
      for (let a = 0; a < NA; a++) {
        const a2 = (a + 1) % NA;
        for (let r = 0; r < NR - 1; r++) {
          const p00 = a * NR + r, p01 = a * NR + r + 1, p10 = a2 * NR + r, p11 = a2 * NR + r + 1;
          idx.push(p00, p01, p10, p10, p01, p11);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      rootG.add(m);
    })();

    /* --- 赛道路面 --- */
    const roadTexLen = L / Math.round(L / 26);
    const asphalt = asphaltTexture(aniso, theme.road, theme.roadStyle);
    const wetRoad = theme.roadStyle === 'wet';
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphalt, roughness: wetRoad ? 0.52 : 0.92, metalness: wetRoad ? 0.08 : 0.02,
      envMap: wetRoad ? world.envMap : null, envMapIntensity: wetRoad ? 0.42 : 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const vRoad = (i) => (i < n ? T.s[i] : T.s[i - n] + L) / roadTexLen;
    const road = new THREE.Mesh(ribbon(0, n, CF.HALF_W, -CF.HALF_W, (ii) => T.py[ii] + 0.05, vRoad), roadMat);
    road.receiveShadow = true;
    rootG.add(road);
    world.road = road;

    // 路肩底座 + 高架山道挡土墙(带起伏的地图在悬空外侧形成真实石砌/玄武岩护坡墙)
    if (T.hasElevation) {
      const shoulderMat = new THREE.MeshStandardMaterial({
        color: theme.roadStyle === 'gravel' ? 0x5c5344 : 0x2f3338,
        roughness: 0.95, metalness: 0.02,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
      });
      const retTex = retainingWallTexture(aniso, theme.wallStyle || 'stone');
      retTex.repeat.set(1, 2);
      const retMat = new THREE.MeshStandardMaterial({
        map: retTex, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide
      });
      const vRet = (i) => (i < n ? T.s[i] : T.s[i - n] + L) / 14;
      for (const side of [1, -1]) {
        const apron = new THREE.Mesh(
          ribbon(0, n, side * (CF.HALF_W - 0.2), side * (CF.WALL + 0.45), (ii) => T.py[ii] + 0.015, vRoad),
          shoulderMat
        );
        apron.receiveShadow = true;
        rootG.add(apron);
        const wall = new THREE.Mesh(
          wallStrip(0, n, side * (CF.WALL + 0.40), (ii) => T.py[ii] - 28, (ii) => T.py[ii] + 0.32, vRet),
          retMat
        );
        wall.receiveShadow = true;
        rootG.add(wall);
      }
    }

    // 割草条纹带(路边渐隐),起伏赛道限制在护栏内侧避免悬空伸出悬崖
    const stripeTex = grassStripeTexture(theme.ground);
    const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const vStripe = (i) => (i < n ? T.s[i] : T.s[i - n] + L) / 30;
    const stripeW = (ii, side) => {
      if (T.hasElevation) return CF.WALL - 0.4;
      const k = T.kappa[ii] * side;     // 左侧 side=+1;左转(κ>0)时左侧为内侧
      const inner = k > 0 ? 0.8 / k : 1e9;
      return CF.HALF_W + CF.KERB_W - 0.2 + Math.min(40, inner - CF.HALF_W - 1);
    };
    for (const side of [1, -1]) {
      const geo = ribbon(0, n, (ii) => side * (CF.HALF_W + CF.KERB_W - 0.2), (ii) => side * stripeW(ii, side), (ii) => T.py[ii] + 0.025, vStripe, 0, 1);
      const m = new THREE.Mesh(geo, stripeMat);
      m.receiveShadow = true; m.renderOrder = 1;
      rootG.add(m);
    }

    // 路缘石:曲率较大处
    const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(aniso), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const runs = [];
    {
      let r = null;
      for (let i = 0; i < n; i++) {
        const on = Math.abs(T.kappa[i]) > 0.0085;
        if (on && !r) r = { a: i };
        if (!on && r) { r.b = i - 1; runs.push(r); r = null; }
      }
      if (r) { r.b = n - 1; runs.push(r); }
      for (let k = runs.length - 1; k > 0; k--) if (runs[k].a - runs[k - 1].b < 14) { runs[k - 1].b = runs[k].b; runs.splice(k, 1); }
    }
    const vKerb = (i) => (i < n ? T.s[i] : T.s[i - n] + L) / 2.4;
    for (const r of runs) {
      const a = Math.max(0, r.a - 4), b = Math.min(n, r.b + 4);
      if (b - a < 3) continue;
      for (const side of [1, -1]) {
        const geo = ribbon(a, b, side * (CF.HALF_W + CF.KERB_W), side * CF.HALF_W, (ii) => T.py[ii] + 0.075, vKerb, 0, 1);
        const m = new THREE.Mesh(geo, kerbMat);
        m.receiveShadow = true;
        rootG.add(m);
      }
    }
    world.kerbRuns = runs;

    // 起跑线(黑白格)
    {
      const q0 = T.sample(-1.2 + L, {}), q1 = T.sample(1.2, {});
      const pos = new Float32Array([
        q0.x + q0.nx * CF.HALF_W, q0.y + 0.085, q0.z + q0.nz * CF.HALF_W,
        q0.x - q0.nx * CF.HALF_W, q0.y + 0.085, q0.z - q0.nz * CF.HALF_W,
        q1.x + q1.nx * CF.HALF_W, q1.y + 0.085, q1.z + q1.nz * CF.HALF_W,
        q1.x - q1.nx * CF.HALF_W, q1.y + 0.085, q1.z - q1.nz * CF.HALF_W]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
      geo.setIndex([0, 1, 2, 1, 3, 2]);
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
      rootG.add(new THREE.Mesh(geo, mat));
    }

    // 护栏:纹理墙面 + 顶部横梁 + 立柱
    const railTexLen = L / Math.round(L / 16);
    const railTex = railTexture(aniso, theme.rail);
    const railMat = new THREE.MeshStandardMaterial({ map: railTex, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide, envMap: world.envMap, envMapIntensity: 0.5 });
    const vRail = (i) => (i < n ? T.s[i] : T.s[i - n] + L) / railTexLen;
    const capMat = new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.4, metalness: 0.5, envMap: world.envMap, envMapIntensity: 0.6 });
    for (const side of [1, -1]) {
      const wall = new THREE.Mesh(wallStrip(0, n, side * CF.WALL, (ii) => T.py[ii] + 0.28, (ii) => T.py[ii] + 1.0, vRail), railMat);
      wall.castShadow = false; wall.receiveShadow = true;
      rootG.add(wall);
      const cap = new THREE.Mesh(ribbon(0, n, side * (CF.WALL + 0.13), side * (CF.WALL - 0.13), (ii) => T.py[ii] + 1.02, (i) => 0), capMat);
      rootG.add(cap);
    }
    const postGeo = new THREE.BoxGeometry(0.16, 1.1, 0.16);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x555b63, roughness: 0.6, metalness: 0.4 });
    const nPost = Math.floor(n / 2) * 2;
    const posts = new THREE.InstancedMesh(postGeo, postMat, nPost);
    const mtx = new THREE.Matrix4();
    let pi = 0;
    for (let i = 0; i < n; i += 2) for (const side of [1, -1]) {
      mtx.makeTranslation(T.px[i] + T.nx[i] * side * (CF.WALL + 0.12), T.py[i] + 0.55, T.pz[i] + T.nz[i] * side * (CF.WALL + 0.12));
      posts.setMatrixAt(pi++, mtx);
    }
    posts.count = pi; posts.castShadow = true;
    rootG.add(posts);

    /* --- 更新器 --- */
    world.update = function (dt, camera, focus, time) {
      sky.position.copy(camera.position);
      clouds.position.set(camera.position.x, 0, camera.position.z);
      for (const c of clouds.children) {
        c.position.x += c.userData.spd * dt;
        if (c.position.x > 2400) c.position.x -= 4800;
      }
      // 阴影相机跟随(含海拔 fy)
      const fx = Math.round(focus.x / 0.5) * 0.5, fy = Math.round((focus.y || 0) / 0.5) * 0.5, fz = Math.round(focus.z / 0.5) * 0.5;
      sun.target.position.set(fx, fy, fz);
      sun.position.set(fx + sunDir.x * 160, fy + sunDir.y * 160, fz + sunDir.z * 160);
      sun.target.updateMatrixWorld();
      for (const u of world.updaters) u(dt, time);
    };

    /* --- 释放:切换地图时调用 --- */
    world.dispose = function () {
      scene.remove(rootG);
      rootG.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) {
          for (const k in m) { const v = m[k]; if (v && v.isTexture && v !== world.envMap) v.dispose(); }
          m.dispose();
        }
        if (o.isInstancedMesh) o.dispose();
      });
      world.envRT.dispose();
    };
    return world;
  };
})(typeof window !== 'undefined' ? window : globalThis);
