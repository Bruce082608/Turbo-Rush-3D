// 离线截图工具: 启动无头浏览器渲染 8 张赛道的真实游戏画面，导出为 js/map_previews.js
// 用法: node tools/capture_previews.js
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const PREVIEW_DIR = path.join(__dirname, 'previews');
const OUT_JS = path.join(ROOT, 'js', 'map_previews.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.normalize(path.join(ROOT, rel));
      if (!full.startsWith(ROOT)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Chrome 或 Edge 浏览器');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const net = require('net');
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async call(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error('Page eval error: ' + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

async function launchBrowser(extraArgs) {
  const exe = findBrowser();
  const cdpPort = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'turborush-cap-'));
  const args = [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=1280,720',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    ...extraArgs,
    'about:blank'
  ];
  const proc = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try {
      const resp = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
      const list = await resp.json();
      const page = list.find((t) => t.type === 'page') || list[0];
      if (page && page.webSocketDebuggerUrl) {
        wsUrl = page.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
  }
  if (!wsUrl) {
    proc.kill();
    throw new Error('无法连接到浏览器 CDP');
  }
  const cdp = new CDPClient(wsUrl);
  await cdp.call('Page.enable');
  await cdp.call('Runtime.enable');
  return {
    cdp,
    close: () => {
      cdp.close();
      try { proc.kill(); } catch (_) {}
      setTimeout(() => {
        try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (_) {}
      }, 400);
    }
  };
}

// 为 8 张赛道分别定制电影级构图机位:
// sRatio: 车辆集结处的赛道弧长比例
// camMode: 'chase_side' (沿赛道切线偏移) 或 'abs' (给定世界坐标观察焦点)
const SHOTS = {
  forest: {
    // 从弯道外侧俯瞰赛道、樱花林、风车与远方雪山
    carRatio: 0.725,
    cars: [
      { ds: 0, lat: -3.2 },
      { ds: 18, lat: 3.4 },
      { ds: 36, lat: -1.5 },
      { ds: 56, lat: 2.2 }
    ],
    camFromCar: { back: 24, side: -18, up: 10.5 },
    lookBias: { fwd: 34, side: 14, y: 1.5 }
  },
  canyon: {
    // 沙漠高速弯 + 红岩方山(buttes) + 仙人掌
    carRatio: 0.145,
    cars: [
      { ds: 0, lat: 2.8 },
      { ds: 17, lat: -3.5 },
      { ds: 35, lat: 1.0 },
      { ds: 54, lat: -2.4 }
    ],
    camFromCar: { back: 25, side: 17, up: 11.2 },
    lookBias: { fwd: 40, side: -14, y: 0.8 }
  },
  snow: {
    // 雪山盘道与雪松、加速带、飘雪
    carRatio: 0.44,
    cars: [
      { ds: 0, lat: -2.8 },
      { ds: 18, lat: 3.2 },
      { ds: 36, lat: -0.8 },
      { ds: 54, lat: 2.5 }
    ],
    camFromCar: { back: 24, side: -17, up: 10.0 },
    lookBias: { fwd: 36, side: 18, y: 2.0 }
  },
  coast: {
    // 从沿海直道高角度俯瞰：棕榈赛道 + 金色沙滩 + 帆船与蔚蓝大海
    carRatio: 0.635,
    cars: [
      { ds: 0, lat: -2.8 },
      { ds: 18, lat: 3.0 },
      { ds: 36, lat: -1.2 },
      { ds: 54, lat: 2.6 }
    ],
    camFromCar: { back: 24, side: -18, up: 18.0 },
    lookBias: { fwd: 36, side: 42, y: -3.5 }
  },
  mountain: {
    // 3D 环山悬崖砂石公路：外侧俯瞰百米悬崖与巍峨雪峰
    carRatio: 0.36,
    cars: [
      { ds: 0, lat: -3.0 },
      { ds: 17, lat: 3.2 },
      { ds: 35, lat: -1.0 },
      { ds: 52, lat: 2.4 }
    ],
    camFromCar: { back: 24, side: 18, up: 11.0 },
    lookBias: { fwd: 36, side: -22, y: 3.5 }
  },
  rainforest: {
    // 立体雨林湿滑高台赛道 + 俯瞰翡翠泻湖与热带密林
    carRatio: 0.145,
    cars: [
      { ds: 0, lat: 2.6 },
      { ds: 17, lat: -3.2 },
      { ds: 34, lat: 1.2 },
      { ds: 52, lat: -2.0 }
    ],
    camFromCar: { back: 22, side: -20, up: 15.0 },
    lookBias: { fwd: 34, side: 32, y: -4.0 }
  },
  autumn: {
    // 秋山红枫下坡弯 + 湖泊与飘落红叶
    carRatio: 0.27,
    cars: [
      { ds: 0, lat: -2.8 },
      { ds: 18, lat: 3.0 },
      { ds: 36, lat: -1.4 },
      { ds: 54, lat: 2.2 }
    ],
    camFromCar: { back: 24, side: -17, up: 11.0 },
    lookBias: { fwd: 34, side: 24, y: -1.5 }
  },
  volcano: {
    // 火山口 74 米环崖弯道 + 暮色橘红天际、玄武岩山峰与飞舞火星
    carRatio: 0.33,
    cars: [
      { ds: 0, lat: 2.8 },
      { ds: 17, lat: -3.2 },
      { ds: 35, lat: 0.8 },
      { ds: 53, lat: -2.4 }
    ],
    camFromCar: { back: 24, side: -16, up: 9.5 },
    lookBias: { fwd: 38, side: 10, y: 3.0 }
  }
};

async function runCapture() {
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}/index.html`;
  let session = null;

  try {
    try {
      session = await launchBrowser([]);
    } catch (e) {
      session = await launchBrowser(['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
    }

    const { cdp } = session;
    await cdp.call('Page.navigate', { url: baseUrl });

    // 等待游戏完成初始化
    for (let i = 0; i < 80; i++) {
      const ready = await cdp.eval(`Boolean(window.__game && window.__game.world && !window.__game.state.loading)`);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 200));
    }

    // 检查 WebGL 是否可用；若不可用则切换到 SwiftShader 重试
    const hasGl = await cdp.eval(`(() => {
      const r = window.__game && window.__game.renderer();
      return Boolean(r && r.getContext && r.getContext());
    })()`);
    if (!hasGl) {
      session.close();
      session = await launchBrowser(['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
      await session.cdp.call('Page.navigate', { url: baseUrl });
      for (let i = 0; i < 80; i++) {
        const ready = await session.cdp.eval(`Boolean(window.__game && window.__game.world && !window.__game.state.loading)`);
        if (ready) break;
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    const activeCdp = session.cdp;

    // 准备 1280x720 渲染与辅助函数
    await activeCdp.eval(`(() => {
      const G = window.__game;
      ['menu', 'hud', 'loading', 'vignette', 'flash', 'fps', 'results', 'outbox', 'pause', 'touch'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      G.Q.auto = false;
      G.Q.level = 3;
      const r = G.renderer();
      r.setPixelRatio(1);
      r.setSize(1280, 720, false);
      const cam = G.camera();
      cam.aspect = 1280 / 720;
      cam.fov = 54;
      cam.updateProjectionMatrix();
    })()`);

    fs.mkdirSync(PREVIEW_DIR, { recursive: true });
    const previews = {};
    const mapCount = await activeCdp.eval(`window.G.Maps.list.length`);

    for (let idx = 0; idx < mapCount; idx++) {
      const res = await activeCdp.eval(`((idx, shots) => {
        const G = window.__game;
        const Maps = window.G.Maps;
        const m = Maps.list[idx];
        G.loadMap(idx);
        const T = G.Track;
        const world = G.world;
        const cam = G.camera();
        const scene = G.scene();
        const r = G.renderer();
        const cars = G.cars;
        const shot = shots[m.id];

        // 最高画质阴影
        r.shadowMap.enabled = true;
        if (world.sun && world.sun.shadow) {
          world.sun.shadow.mapSize.set(2048, 2048);
          if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
        }
        world.decorScale = 1;
        world._forceCull = true;

        // 放置 4 辆赛道领跑车辆
        const baseS = T.L * shot.carRatio;
        const lead = T.sample(baseS, {});
        cars.forEach((c) => { if (c.model) c.model.group.visible = false; });
        const picked = [cars.find(c => c.isPlayer) || cars[0], ...cars.filter(c => !c.isPlayer).slice(0, 3)];
        picked.forEach((c, k) => {
          const cfg = shot.cars[k];
          if (!c || !c.model || !cfg) return;
          const q = T.sample(baseS + cfg.ds, {});
          c.model.group.visible = true;
          c.model.group.position.set(q.x + q.nx * cfg.lat, (q.y || 0) + 0.05, q.z + q.nz * cfg.lat);
          c.model.group.rotation.y = q.th;
          c.model.tilt.rotation.set(-Math.atan(q.slope || 0), 0, 0);
          c.model.setBrake(false);
          for (const f of c.model.flames) f.visible = (k === 1);
          if (c.model.shield) c.model.shield.visible = false;
        });

        // 布置镜头位置与焦距
        const camX = lead.x - lead.tx * shot.camFromCar.back + lead.nx * shot.camFromCar.side;
        const camZ = lead.z - lead.tz * shot.camFromCar.back + lead.nz * shot.camFromCar.side;
        const terrainH = world.heightAt ? world.heightAt(camX, camZ) : 0;
        const camY = Math.max((lead.y || 0) + shot.camFromCar.up, terrainH + 4.2);

        const lookX = lead.x + lead.tx * shot.lookBias.fwd + lead.nx * shot.lookBias.side;
        const lookZ = lead.z + lead.tz * shot.lookBias.fwd + lead.nz * shot.lookBias.side;
        const lookY = (lead.y || 0) + shot.lookBias.y;

        cam.aspect = 1280 / 720;
        cam.fov = 54;
        cam.position.set(camX, camY, camZ);
        cam.lookAt(lookX, lookY, lookZ);
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld(true);

        const focus = {
          x: lead.x + lead.tx * 18,
          z: lead.z + lead.tz * 18
        };
        // 推进数帧让云层、雪/雨/落叶/火星粒子及视锥裁剪全部到位
        for (let step = 0; step < 12; step++) {
          world._forceCull = true;
          world.update(0.05, cam, focus, 18.0 + step * 0.05);
        }
        r.render(scene, cam);

        // 立刻同步抓取 WebGL canvas 到 640x360 离屏 2D 画布
        const out = document.createElement('canvas');
        out.width = 640;
        out.height = 360;
        const ctx = out.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(r.domElement, 0, 0, 640, 360);

        // 校验整张图非全黑/全白
        const px = ctx.getImageData(0, 0, 640, 360).data;
        let minL = 255, maxL = 0;
        for (let i = 0; i < px.length; i += 64) {
          const lum = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
          if (lum < minL) minL = lum;
          if (lum > maxL) maxL = lum;
        }
        return {
          id: m.id,
          name: m.name,
          variance: maxL - minL,
          webp: out.toDataURL('image/webp', 0.86),
          png: out.toDataURL('image/png')
        };
      })(${idx}, ${JSON.stringify(SHOTS)})`);

      if (!res || res.variance < 10) {
        throw new Error(`赛道 ${res ? res.id : idx} 截图异常 (variance=${res?.variance})`);
      }
      previews[res.id] = res.webp;
      const pngBuf = Buffer.from(res.png.replace(/^data:image\/png;base64,/, ''), 'base64');
      fs.writeFileSync(path.join(PREVIEW_DIR, `${res.id}.png`), pngBuf);
      console.log(`Captured [${idx}] ${res.id} (${res.name})  webp=${(res.webp.length / 1024).toFixed(1)}KB  var=${res.variance.toFixed(1)}`);
    }

    const jsContent =
      `/* 自动生成: 8 张赛道的实景游戏截图 (tools/capture_previews.js) */\n` +
      `(function (root) {\n` +
      `  'use strict';\n` +
      `  const G = root.G = root.G || {};\n` +
      `  G.MAP_PREVIEWS = ${JSON.stringify(previews, null, 2)};\n` +
      `})(typeof window !== 'undefined' ? window : globalThis);\n`;
    fs.writeFileSync(OUT_JS, jsContent, 'utf8');
    console.log(`已写入 ${OUT_JS} (${(jsContent.length / 1024).toFixed(1)} KB)`);
  } finally {
    if (session) session.close();
    server.close();
  }
}

runCapture().catch((err) => {
  console.error(err);
  process.exit(1);
});
