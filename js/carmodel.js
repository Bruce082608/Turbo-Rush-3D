/* ============================================================
 *  赛车模型系统 (多车型高精度程序化建模):
 *  - 5 大原型车系: GT3 超跑 / F1 方程式 / LMP1 勒芒原型 / 美式肌肉 / WRC 拉力
 *  - 共享高精度轮组工厂: 沟槽胎面 + 极坐标胎壁文字 + 5种风格锻造轮毂 + 通风打孔盘 + 6活塞卡钳
 *  - 兼容接口: buildCarModel(color, number, envMap, modelId) -> { group, tilt, wheels, flames, paint, shield, exhaustPts, rearAxle, modelId, setBrake, dispose }
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils;

  /* ---------------- 几何辅助工具 ---------------- */
  function mergeAndDispose(list) {
    const out = U.merge(list);
    for (let i = 0; i < list.length; i++) list[i].dispose();
    return out;
  }

  function boxAt(w, h, d, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return g;
  }

  function cylAt(rt, rb, h, seg, x, y, z, rx, ry, rz, openEnded) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!openEnded);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return g;
  }

  /** 将 (z, y) 侧视图轮廓沿 X 轴挤出并居中 */
  function extrudeProfile(points, depth, bevel, segs, offsetX) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    return extrudeShapeX(shape, depth, bevel, bevel, segs, offsetX);
  }

  function extrudeShapeX(shape, depth, bevelSize, bevelThick, segs, offsetX) {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevelSize > 0,
      bevelThickness: bevelThick || bevelSize,
      bevelSize: bevelSize || 0,
      bevelSegments: segs || 3,
      curveSegments: 12
    });
    geo.rotateY(-Math.PI / 2); // 形状 x -> +z, 挤出 depth -> -x
    geo.computeBoundingBox();
    const c = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-c.x + (offsetX || 0), 0, 0);
    geo.computeVertexNormals();
    return geo;
  }

  /** 沿截面列表放样出平滑曲面 (每个截面是等长度的 [x,y,z] 环，逆时针排列使法线朝外) */
  function loftSections(sections, capEnds) {
    const nSec = sections.length;
    const nPts = sections[0].length;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let s = 0; s < nSec; s++) {
      const ring = sections[s];
      const v = s / Math.max(1, nSec - 1);
      for (let i = 0; i < nPts; i++) {
        const p = ring[i];
        positions.push(p[0], p[1], p[2]);
        uvs.push(i / nPts, v);
      }
    }

    for (let s = 0; s < nSec - 1; s++) {
      const r0 = s * nPts;
      const r1 = (s + 1) * nPts;
      for (let i = 0; i < nPts; i++) {
        const iNext = (i + 1) % nPts;
        const a = r0 + i, b = r0 + iNext, c = r1 + iNext, d = r1 + i;
        indices.push(a, b, c, a, c, d);
      }
    }

    if (capEnds) {
      // 起始端盖
      const c0 = [0, 0, 0];
      for (const p of sections[0]) { c0[0] += p[0]; c0[1] += p[1]; c0[2] += p[2]; }
      c0[0] /= nPts; c0[1] /= nPts; c0[2] /= nPts;
      const idx0 = positions.length / 3;
      positions.push(c0[0], c0[1], c0[2]); uvs.push(0.5, 0);
      for (let i = 0; i < nPts; i++) indices.push(idx0, (i + 1) % nPts, i);

      // 末端盖
      const last = sections[nSec - 1];
      const c1 = [0, 0, 0];
      for (const p of last) { c1[0] += p[0]; c1[1] += p[1]; c1[2] += p[2]; }
      c1[0] /= nPts; c1[1] /= nPts; c1[2] /= nPts;
      const idx1 = positions.length / 3;
      positions.push(c1[0], c1[1], c1[2]); uvs.push(0.5, 1);
      const base = (nSec - 1) * nPts;
      for (let i = 0; i < nPts; i++) indices.push(idx1, base + i, base + ((i + 1) % nPts));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    nonIdx.computeVertexNormals();
    return nonIdx;
  }

  /** 构建轮拱宽体轮眉与轮拱内衬 */
  function buildFenderFlare(cz, cy, rInner, rOuter, xIn, xOut, aStart, aEnd, segs) {
    const sections = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = aStart + (aEnd - aStart) * t;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const bulge = Math.sin(t * Math.PI); // 中段最宽，两端收窄贴合车身
      const xo = xIn + (xOut - xIn) * (0.35 + 0.65 * bulge);
      const rMid = rInner + (rOuter - rInner) * (0.48 + 0.14 * bulge);
      const ring = [
        [xIn - 0.02, cy + rInner * sa, cz + rInner * ca],
        [xo,         cy + (rInner + 0.008) * sa, cz + (rInner + 0.008) * ca],
        [xo * 0.992, cy + rMid * sa, cz + rMid * ca],
        [xIn - 0.01, cy + rOuter * sa, cz + rOuter * ca]
      ];
      sections.push(ring);
    }
    return loftSections(sections, true);
  }

  /** 对称构建左右两件 */
  function mirrorX(buildFn) {
    const l = buildFn(1);
    const r = l.clone();
    // 镜像 X 并翻转三角形绕序以保持正确外法线
    const pos = r.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, -pos.getX(i));
    const arr = pos.array;
    const uv = r.attributes.uv ? r.attributes.uv.array : null;
    const col = r.attributes.color ? r.attributes.color.array : null;
    for (let i = 0; i < pos.count; i += 3) {
      const i1 = (i + 1) * 3, i2 = (i + 2) * 3;
      for (let k = 0; k < 3; k++) { const t = arr[i1 + k]; arr[i1 + k] = arr[i2 + k]; arr[i2 + k] = t; }
      if (uv) {
        const u1 = (i + 1) * 2, u2 = (i + 2) * 2;
        for (let k = 0; k < 2; k++) { const t = uv[u1 + k]; uv[u1 + k] = uv[u2 + k]; uv[u2 + k] = t; }
      }
      if (col) {
        for (let k = 0; k < 3; k++) { const t = col[i1 + k]; col[i1 + k] = col[i2 + k]; col[i2 + k] = t; }
      }
    }
    r.computeVertexNormals();
    return [l, r];
  }

  /** 构建渐变截面 3D 轮辐条 (p0 -> p1 沿径向/轴向延展) */
  function makeSpokeBar(p0, p1, w0, w1, d0, d1, faceHex, sideHex) {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    dir.normalize();
    // p0/p1 主要在 (x, y, z) 平面内；切向向量取 dir x (1, 0, 0)
    const tang = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(1, 0, 0));
    if (tang.lengthSq() < 1e-4) tang.set(0, 0, 1);
    tang.normalize();
    const norm = new THREE.Vector3().crossVectors(tang, dir).normalize();
    if (norm.x < 0) norm.negate();

    const makeRing = (c, w, d) => {
      const hw = w * 0.5, hd = d * 0.5;
      // 前面略收窄呈现精密切削倒角感
      return [
        [c.x + norm.x * hd - tang.x * hw * 0.78, c.y + norm.y * hd - tang.y * hw * 0.78, c.z + norm.z * hd - tang.z * hw * 0.78],
        [c.x + norm.x * hd + tang.x * hw * 0.78, c.y + norm.y * hd + tang.y * hw * 0.78, c.z + norm.z * hd + tang.z * hw * 0.78],
        [c.x - norm.x * hd + tang.x * hw,        c.y - norm.y * hd + tang.y * hw,        c.z - norm.z * hd + tang.z * hw],
        [c.x - norm.x * hd - tang.x * hw,        c.y - norm.y * hd - tang.y * hw,        c.z - norm.z * hd - tang.z * hw]
      ];
    };

    const pMid = p0.clone().lerp(p1, 0.5);
    const g = loftSections([
      makeRing(p0, w0, d0),
      makeRing(pMid, (w0 + w1) * 0.5 * 0.94, (d0 + d1) * 0.5),
      makeRing(p1, w1, d1)
    ], true);

    // 双色顶点着色: 朝向轮毂外侧 (+X) 的精密铣削正面为亮银，侧面/背面为枪灰
    const nAttr = g.attributes.normal;
    const col = new Float32Array(nAttr.count * 3);
    const cFace = new THREE.Color(faceHex);
    const cSide = new THREE.Color(sideHex);
    for (let i = 0; i < nAttr.count; i++) {
      const nx = nAttr.getX(i);
      const c = nx > 0.45 ? cFace : cSide;
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  /* ---------------- 高清程序化贴图 ---------------- */
  function makeTireTreadTextures() {
    const W = 512, H = 512;
    const [ca, ga] = U.canvas(W, H); // 反照率
    const [cb, gb] = U.canvas(W, H); // 凹凸 (linear)
    const [cr, gr] = U.canvas(W, H); // 粗糙度 (linear)
    const rnd = U.RNG(307);

    // 底色: 哑光硫化深炭黑橡胶 (避免死黑丢失明暗层次)
    ga.fillStyle = '#24262b'; ga.fillRect(0, 0, W, H);
    gb.fillStyle = '#d4d4d4'; gb.fillRect(0, 0, W, H); // 高块基准
    gr.fillStyle = '#bfbfbf'; gr.fillRect(0, 0, W, H); // ~0.75 粗糙度

    // 橡胶微颗粒纹理
    for (let i = 0; i < 18000; i++) {
      const x = rnd() * W, y = rnd() * H;
      const d = rnd();
      ga.fillStyle = d > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.08)';
      ga.fillRect(x, y, 1.5, 1.5);
      gb.fillStyle = d > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      gb.fillRect(x, y, 1.4, 1.4);
    }

    // 4 条对称纵向主排水沟 (y 方向是轮胎宽度 0..H, x 方向是圆周)
    const mainGrooves = [0.22, 0.39, 0.61, 0.78];
    for (const yf of mainGrooves) {
      const y = yf * H, gw = 16;
      const gA = ga.createLinearGradient(0, y - gw * 0.7, 0, y + gw * 0.7);
      gA.addColorStop(0, 'rgba(14,15,18,0)');
      gA.addColorStop(0.28, '#0b0c0e');
      gA.addColorStop(0.72, '#0b0c0e');
      gA.addColorStop(1, 'rgba(14,15,18,0)');
      ga.fillStyle = gA; ga.fillRect(0, y - gw * 0.7, W, gw * 1.4);

      const gB = gb.createLinearGradient(0, y - gw * 0.65, 0, y + gw * 0.65);
      gB.addColorStop(0, '#d4d4d4');
      gB.addColorStop(0.26, '#141414');
      gB.addColorStop(0.74, '#141414');
      gB.addColorStop(1, '#d4d4d4');
      gb.fillStyle = gB; gb.fillRect(0, y - gw * 0.65, W, gw * 1.3);

      gr.fillStyle = '#f2f2f2';
      gr.fillRect(0, y - gw * 0.48, W, gw * 0.96);
    }

    // 中央肋条微细刀槽与侧向胎块沟槽 (对称花纹，保证左右轮旋转180度后观感一致)
    const numBlocks = 8;
    const stepX = W / numBlocks;
    function drawGrooveSegment(x0, y0, x1, y1, lw) {
      for (const ox of [-W, 0, W]) {
        ga.strokeStyle = '#0d0e11'; ga.lineWidth = lw; ga.lineCap = 'round';
        ga.beginPath(); ga.moveTo(x0 + ox, y0); ga.lineTo(x1 + ox, y1); ga.stroke();

        gb.strokeStyle = '#1d1d1d'; gb.lineWidth = lw; gb.lineCap = 'round';
        gb.beginPath(); gb.moveTo(x0 + ox, y0); gb.lineTo(x1 + ox, y1); gb.stroke();

        gr.strokeStyle = '#ededed'; gr.lineWidth = lw; gr.lineCap = 'round';
        gr.beginPath(); gr.moveTo(x0 + ox, y0); gr.lineTo(x1 + ox, y1); gr.stroke();
      }
    }

    for (let i = 0; i < numBlocks; i++) {
      const bx = i * stepX;
      // 胎肩大块斜向排水槽 (两侧对称V型交错)
      drawGrooveSegment(bx, 0.02 * H, bx + stepX * 0.56, 0.21 * H, 10);
      drawGrooveSegment(bx, 0.98 * H, bx + stepX * 0.56, 0.79 * H, 10);
      // 胎肩块二次细纹
      drawGrooveSegment(bx + stepX * 0.45, 0.06 * H, bx + stepX * 0.80, 0.19 * H, 4);
      drawGrooveSegment(bx + stepX * 0.45, 0.94 * H, bx + stepX * 0.80, 0.81 * H, 4);

      // 中外肋条半热熔刀槽
      drawGrooveSegment(bx + stepX * 0.25, 0.23 * H, bx + stepX * 0.62, 0.38 * H, 5.5);
      drawGrooveSegment(bx + stepX * 0.25, 0.77 * H, bx + stepX * 0.62, 0.62 * H, 5.5);

      // 中央筋条微斜切口
      drawGrooveSegment(bx + stepX * 0.12, 0.42 * H, bx + stepX * 0.36, 0.48 * H, 3.5);
      drawGrooveSegment(bx + stepX * 0.12, 0.58 * H, bx + stepX * 0.36, 0.52 * H, 3.5);
    }

    // 胎肩微亮磨损高光带 (突出胎面接地轮廓)
    for (const cy of [0.11, 0.305, 0.5, 0.695, 0.89]) {
      ga.fillStyle = 'rgba(255,255,255,0.028)';
      ga.fillRect(0, cy * H - 14, W, 28);
    }

    const map = U.texFrom(ca, { anisotropy: 8 });
    map.repeat.set(6, 1);
    const bumpMap = U.texFrom(cb, { linear: true, anisotropy: 8 });
    bumpMap.repeat.set(6, 1);
    const roughnessMap = U.texFrom(cr, { linear: true, anisotropy: 8 });
    roughnessMap.repeat.set(6, 1);
    return { map, bumpMap, roughnessMap };
  }

  /** 沿圆弧绘制清晰字体 (rad 为半径, centerAngle 为中心角, dir=1 顺时针正排 / -1 逆时针底排) */
  function drawCurvedText(ctx, text, cx, cy, rad, centerAngle, letterStep, dir) {
    const total = (text.length - 1) * letterStep;
    for (let i = 0; i < text.length; i++) {
      const a = centerAngle + (i - (text.length - 1) * 0.5) * letterStep * dir;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      ctx.rotate(a + (dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5));
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
    return total;
  }

  function makeTireSidewallTextures() {
    const S = 512, C = S * 0.5;
    const [ca, ga] = U.canvas(S, S);
    const [cb, gb] = U.canvas(S, S);
    const rnd = U.RNG(409);

    ga.fillStyle = '#1b1d22'; ga.fillRect(0, 0, S, S);
    gb.fillStyle = '#606060'; gb.fillRect(0, 0, S, S);

    // 橡胶微颗粒
    for (let i = 0; i < 12000; i++) {
      const x = rnd() * S, y = rnd() * S;
      ga.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.07)';
      ga.fillRect(x, y, 1.5, 1.5);
    }

    // 胎侧同心立体筋圈 (极坐标半径归一化: 内圈 r~165, 外圈 r~246)
    const rings = [
      { r: 170, w: 4, col: '#131519', b: '#888888' },
      { r: 176, w: 3, col: '#25282f', b: '#bcbcbc' },
      { r: 196, w: 2, col: '#111317', b: '#303030' },
      { r: 222, w: 2, col: '#111317', b: '#303030' },
      { r: 232, w: 5, col: '#23262d', b: '#b4b4b4' },
      { r: 242, w: 4, col: '#16181c', b: '#404040' }
    ];
    for (const rg of rings) {
      ga.strokeStyle = rg.col; ga.lineWidth = rg.w;
      ga.beginPath(); ga.arc(C, C, rg.r, 0, Math.PI * 2); ga.stroke();
      gb.strokeStyle = rg.b; gb.lineWidth = rg.w;
      gb.beginPath(); gb.arc(C, C, rg.r, 0, Math.PI * 2); gb.stroke();
    }

    // 胎侧径向细肋纹带 (2个对角象限分布防滑棱线，增加橡胶精致质感)
    for (const baseAng of [Math.PI * 0.5, Math.PI * 1.5]) {
      for (let k = -24; k <= 24; k++) {
        const a = baseAng + k * 0.024;
        const r0 = 198, r1 = 220;
        const x0 = C + Math.cos(a) * r0, y0 = C + Math.sin(a) * r0;
        const x1 = C + Math.cos(a) * r1, y1 = C + Math.sin(a) * r1;
        ga.strokeStyle = 'rgba(255,255,255,0.045)'; ga.lineWidth = 1.6;
        ga.beginPath(); ga.moveTo(x0, y0); ga.lineTo(x1, y1); ga.stroke();
        gb.strokeStyle = '#b8b8b8'; gb.lineWidth = 1.6;
        gb.beginPath(); gb.moveTo(x0, y0); gb.lineTo(x1, y1); gb.stroke();
      }
    }

    // 胎肩小块咬花边齿
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const x0 = C + Math.cos(a) * 234, y0 = C + Math.sin(a) * 234;
      const x1 = C + Math.cos(a) * 252, y1 = C + Math.sin(a) * 252;
      ga.strokeStyle = '#121317'; ga.lineWidth = 5;
      ga.beginPath(); ga.moveTo(x0, y0); ga.lineTo(x1, y1); ga.stroke();
      gb.strokeStyle = '#242424'; gb.lineWidth = 5;
      gb.beginPath(); gb.moveTo(x0, y0); gb.lineTo(x1, y1); gb.stroke();
    }

    // 胎壁赛事白字 + 黄色标徽 (上下双对称弧线)
    ga.textAlign = 'center'; ga.textBaseline = 'middle';
    gb.textAlign = 'center'; gb.textBaseline = 'middle';

    ga.font = '900 17px Arial Black, Arial, sans-serif';
    gb.font = '900 17px Arial Black, Arial, sans-serif';
    ga.fillStyle = '#f2f4f7';
    gb.fillStyle = '#f4f4f4';
    drawCurvedText(ga, 'TURBO SPORT', C, C, 209, -Math.PI * 0.5, 0.088, 1);
    drawCurvedText(gb, 'TURBO SPORT', C, C, 209, -Math.PI * 0.5, 0.088, 1);

    ga.fillStyle = '#f7c927';
    drawCurvedText(ga, 'GT3 R-SLICK', C, C, 209, Math.PI * 0.5, 0.088, -1);
    drawCurvedText(gb, 'GT3 R-SLICK', C, C, 209, Math.PI * 0.5, 0.088, -1);

    // 细小轮胎规格压印文字 (左右弧线)
    ga.font = 'bold 10px Arial, sans-serif';
    gb.font = 'bold 10px Arial, sans-serif';
    ga.fillStyle = '#8b929e';
    gb.fillStyle = '#e0e0e0';
    drawCurvedText(ga, '305/30 ZR20 103Y', C, C, 209, 0, 0.052, 1);
    drawCurvedText(gb, '305/30 ZR20 103Y', C, C, 209, 0, 0.052, 1);
    drawCurvedText(ga, 'RADIAL TUBELESS', C, C, 209, Math.PI, 0.052, 1);
    drawCurvedText(gb, 'RADIAL TUBELESS', C, C, 209, Math.PI, 0.052, 1);

    // 四象限赛事方格微标
    for (const a of [0.58, -0.58, Math.PI + 0.58, Math.PI - 0.58]) {
      ga.save();
      ga.translate(C + Math.cos(a) * 209, C + Math.sin(a) * 209);
      ga.rotate(a + Math.PI * 0.5);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        ga.fillStyle = (r + c) % 2 === 0 ? '#e6e8ec' : '#1b1d22';
        ga.fillRect(-10 + c * 5, -5 + r * 5, 5, 5);
      }
      ga.restore();
    }

    const map = U.texFrom(ca, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8 });
    const bumpMap = U.texFrom(cb, { linear: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8 });
    return { map, bumpMap };
  }

  function makeBrakeRotorTextures() {
    const S = 512, C = S * 0.5;
    const [ca, ga] = U.canvas(S, S);
    const [cb, gb] = U.canvas(S, S);
    const rnd = U.RNG(517);

    // 金属拉丝底盘
    const grad = ga.createRadialGradient(C, C, 100, C, C, 256);
    grad.addColorStop(0, '#444850');
    grad.addColorStop(0.50, '#787e88');
    grad.addColorStop(0.55, '#b8bec7');
    grad.addColorStop(0.82, '#c8ced6');
    grad.addColorStop(0.97, '#9da4af');
    grad.addColorStop(1, '#585e68');
    ga.fillStyle = grad; ga.fillRect(0, 0, S, S);
    gb.fillStyle = '#b4b4b4'; gb.fillRect(0, 0, S, S);

    // 车床同心磨痕线
    for (let r = 136; r <= 246; r += 2) {
      const a = 0.04 + rnd() * 0.07;
      ga.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(25,28,34,${a})`;
      ga.lineWidth = 1;
      ga.beginPath(); ga.arc(C, C, r, 0, Math.PI * 2); ga.stroke();
      gb.strokeStyle = rnd() > 0.5 ? '#c6c6c6' : '#9c9c9c';
      gb.lineWidth = 1;
      gb.beginPath(); gb.arc(C, C, r, 0, Math.PI * 2); gb.stroke();
    }

    // 10 组 Brembo 弧形交叉打孔 + 5 道散热划线槽
    const arms = 10;
    for (let i = 0; i < arms; i++) {
      const base = (i / arms) * Math.PI * 2;
      for (let h = 0; h < 4; h++) {
        const rr = 148 + h * 26;
        const aa = base + h * 0.085;
        const hx = C + Math.cos(aa) * rr, hy = C + Math.sin(aa) * rr;
        // 孔外倒角亮环
        ga.fillStyle = '#dde2ea';
        ga.beginPath(); ga.arc(hx, hy, 5.2, 0, Math.PI * 2); ga.fill();
        // 深邃通风孔心
        ga.fillStyle = '#15171b';
        ga.beginPath(); ga.arc(hx, hy, 3.6, 0, Math.PI * 2); ga.fill();
        gb.fillStyle = '#0e0e0e';
        gb.beginPath(); gb.arc(hx, hy, 4.2, 0, Math.PI * 2); gb.fill();
      }
      if (i % 2 === 0) {
        const sA = base + 0.24;
        const x0 = C + Math.cos(sA) * 144, y0 = C + Math.sin(sA) * 144;
        const x1 = C + Math.cos(sA + 0.16) * 242, y1 = C + Math.sin(sA + 0.16) * 242;
        ga.strokeStyle = '#2c3038'; ga.lineWidth = 3.2; ga.lineCap = 'round';
        ga.beginPath(); ga.moveTo(x0, y0); ga.lineTo(x1, y1); ga.stroke();
        gb.strokeStyle = '#202020'; gb.lineWidth = 3.2; gb.lineCap = 'round';
        gb.beginPath(); gb.moveTo(x0, y0); gb.lineTo(x1, y1); gb.stroke();
      }
    }

    const map = U.texFrom(ca, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8 });
    const bumpMap = U.texFrom(cb, { linear: true, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 8 });
    return { map, bumpMap };
  }

  function makeCarbonTextures() {
    const S = 128;
    const [ca, ga] = U.canvas(S, S);
    const [cb, gb] = U.canvas(S, S);
    ga.fillStyle = '#0e1014'; ga.fillRect(0, 0, S, S);
    gb.fillStyle = '#707070'; gb.fillRect(0, 0, S, S);
    const cell = 8;
    for (let y = 0; y < S; y += cell) {
      for (let x = 0; x < S; x += cell) {
        const ix = (x / cell) | 0, iy = (y / cell) | 0;
        const phase = (ix + iy) % 4;
        const bright = phase < 2;
        const grA = ga.createLinearGradient(x, y, x + cell, y + cell);
        if (bright) {
          grA.addColorStop(0, '#2a2e36'); grA.addColorStop(0.5, '#3b404b'); grA.addColorStop(1, '#1c1f25');
        } else {
          grA.addColorStop(0, '#121418'); grA.addColorStop(0.5, '#1b1e24'); grA.addColorStop(1, '#0d0e11');
        }
        ga.fillStyle = grA; ga.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        gb.fillStyle = bright ? '#c4c4c4' : '#4a4a4a';
        gb.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      }
    }
    const map = U.texFrom(ca, { anisotropy: 4 });
    map.repeat.set(6, 6);
    const bumpMap = U.texFrom(cb, { linear: true, anisotropy: 4 });
    bumpMap.repeat.set(6, 6);
    return { map, bumpMap };
  }

  function makeGrilleTexture() {
    const S = 128, [c, g] = U.canvas(S, S);
    g.fillStyle = '#07080a'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#2e333c'; g.lineWidth = 2.2;
    const dx = 16, dy = 14;
    for (let row = -1; row < S / dy + 2; row++) {
      for (let col = -1; col < S / dx + 2; col++) {
        const cx = col * dx + (row % 2 ? dx * 0.5 : 0);
        const cy = row * dy;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3 + Math.PI / 6;
          const px = cx + Math.cos(a) * 6.5, py = cy + Math.sin(a) * 6.5;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath(); g.stroke();
      }
    }
    const tex = U.texFrom(c, { anisotropy: 4 });
    tex.repeat.set(6, 2);
    return tex;
  }

  function makeContactAOTexture() {
    const S = 256, [c, g] = U.canvas(S, S);
    g.clearRect(0, 0, S, S);
    // 软矩形车底投影
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const padX = 24 + t * 28, padY = 16 + t * 20;
      g.fillStyle = `rgba(0,0,0,${0.065 + (1 - t) * 0.025})`;
      g.beginPath();
      g.roundRect(padX, padY, S - padX * 2, S - padY * 2, 34);
      g.fill();
    }
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 });
  }

  function numberTexture(num, color) {
    const [c, g] = U.canvas(256, 256);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(128, 128, 114, 0, Math.PI * 2); g.fill();
    g.lineWidth = 14; g.strokeStyle = U.hex(color); g.stroke();
    g.lineWidth = 4; g.strokeStyle = '#181a1f';
    g.beginPath(); g.arc(128, 128, 98, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#111317';
    g.font = '900 132px Arial Black, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), 128, 136);
    return U.texFrom(c, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, anisotropy: 4 });
  }

  /* ---------------- 精密轮胎 + 锻造轮毂 + 刹车盘/卡钳几何构建 ---------------- */
  function buildWheelParts(R, width, rimR, dish, rotorR, rimStyle) {
    rimStyle = rimStyle || 'yspoke';
    const halfW = width * 0.5;
    const treadEdge = halfW - 0.024;

    // 1) 轮胎胎面 (含4条真实物理凹陷排水沟槽 + 圆润胎肩)
    const grooveDepth = 0.0075;
    const shoulderDrop = 0.013;
    const trPts = [];
    const addTreadPt = (yNorm, rOff) => trPts.push(new THREE.Vector2(R + rOff, yNorm * treadEdge));
    addTreadPt(-1.00, -shoulderDrop);
    addTreadPt(-0.92, -0.004);
    addTreadPt(-0.80, 0.000);
    // 沟槽 1 (-0.56)
    addTreadPt(-0.62, 0.000); addTreadPt(-0.58, -grooveDepth); addTreadPt(-0.54, -grooveDepth); addTreadPt(-0.50, 0.000);
    // 沟槽 2 (-0.22)
    addTreadPt(-0.27, 0.000); addTreadPt(-0.24, -grooveDepth); addTreadPt(-0.20, -grooveDepth); addTreadPt(-0.17, 0.000);
    // 中央胎冠
    addTreadPt(0.00, 0.0012);
    // 沟槽 3 (+0.22)
    addTreadPt(0.17, 0.000); addTreadPt(0.20, -grooveDepth); addTreadPt(0.24, -grooveDepth); addTreadPt(0.27, 0.000);
    // 沟槽 4 (+0.56)
    addTreadPt(0.50, 0.000); addTreadPt(0.54, -grooveDepth); addTreadPt(0.58, -grooveDepth); addTreadPt(0.62, 0.000);
    addTreadPt(0.80, 0.000);
    addTreadPt(0.92, -0.004);
    addTreadPt(1.00, -shoulderDrop);

    const treadRaw = new THREE.LatheGeometry(trPts, 44);
    treadRaw.rotateZ(-Math.PI / 2); // +Y -> +X 外侧
    treadRaw.computeVertexNormals();
    const treadGeo = treadRaw.toNonIndexed();
    treadRaw.dispose();

    // 2) 轮胎胎壁 (鼓包弧线 + 轮辋防擦保护唇 + 极坐标平面UV重映射)
    const rShoulder = R - shoulderDrop;
    function makeSidewall(sign) {
      // sign = +1 外侧(+X), sign = -1 内侧(-X)
      const pts = [];
      const wallCurve = [
        [rimR - 0.006, halfW - 0.010],
        [rimR + 0.008, halfW + 0.005], // 轮辋保护凸唇
        [rimR + 0.022, halfW + 0.002],
        [rimR + (rShoulder - rimR) * 0.35, halfW + 0.006], // 胎壁自然鼓包
        [rimR + (rShoulder - rimR) * 0.68, halfW + 0.004],
        [rimR + (rShoulder - rimR) * 0.90, halfW - 0.008],
        [rShoulder, treadEdge]
      ];
      // 外侧(+X): 要求法线朝 +Y(旋转后+X) -> 从大半径到小半径排列
      // 内侧(-X): 要求法线朝 -Y(旋转后-X) -> 从小半径到大半径排列
      if (sign > 0) {
        for (let i = wallCurve.length - 1; i >= 0; i--) pts.push(new THREE.Vector2(wallCurve[i][0], wallCurve[i][1]));
      } else {
        for (let i = 0; i < wallCurve.length; i++) pts.push(new THREE.Vector2(wallCurve[i][0], -wallCurve[i][1]));
      }
      const raw = new THREE.LatheGeometry(pts, 44);
      raw.rotateZ(-Math.PI / 2);
      raw.computeVertexNormals();
      const g = raw.toNonIndexed();
      raw.dispose();
      // 用顶点 (y, z) 重新映射极坐标平面 UV，避免圆环字母拉伸畸变
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      const uvSpan = 0.485 / (R * 1.01);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), z = pos.getZ(i);
        uv.setXY(i, 0.5 - sign * z * uvSpan, 0.5 + y * uvSpan);
      }
      uv.needsUpdate = true;
      return g;
    }
    const sideGeo = mergeAndDispose([makeSidewall(1), makeSidewall(-1)]);

    // 3) 锻造深凹10辐(5对Y型)双色合金轮毂 + 筒壁 + 中心锁盖 + 5颗六角螺栓 + 气门嘴 + 浮动刹车盘合头
    const rimParts = [];
    const barrelOuter = rimR - 0.004;
    const barrelInner = rimR - 0.022;
    const xOutLip = halfW - 0.012;
    const xInLip = -halfW + 0.014;
    // 闭环轮辋桶剖面: 外壁(y递增)->外唇台阶->内壁(y递减)->内唇闭合
    const barrelPts = [
      new THREE.Vector2(barrelOuter, xInLip),
      new THREE.Vector2(barrelOuter, xOutLip),
      new THREE.Vector2(barrelInner + 0.008, xOutLip),
      new THREE.Vector2(barrelInner, xOutLip - 0.016),
      new THREE.Vector2(barrelInner, xInLip + 0.018),
      new THREE.Vector2(barrelInner + 0.008, xInLip),
      new THREE.Vector2(barrelOuter, xInLip)
    ];
    const barrelRaw = new THREE.LatheGeometry(barrelPts, 40);
    barrelRaw.rotateZ(-Math.PI / 2);
    barrelRaw.computeVertexNormals();
    const barrelNon = barrelRaw.toNonIndexed();
    barrelRaw.dispose();
    // 轮辋桶双色顶点着色: 按轮毂风格定制外唇与内桶腔配色
    {
      const pos = barrelNon.attributes.position;
      const col = new Float32Array(pos.count * 3);
      const lipHex = rimStyle === 'formula' ? 0x3b404b : rimStyle === 'rally' ? 0xf2f5f9 : rimStyle === 'star5' ? 0xf5f8fc : rimStyle === 'mesh' ? 0xdbe1eb : 0xeef2f7;
      const inHex  = rimStyle === 'formula' ? 0x1e222a : rimStyle === 'rally' ? 0xc2c9d4 : rimStyle === 'star5' ? 0x2a2f38 : 0x3a404a;
      const cLip = new THREE.Color(lipHex);
      const cInner = new THREE.Color(inHex);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const c = x > xOutLip - 0.022 ? cLip : cInner;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      barrelNon.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    rimParts.push(barrelNon);

    // 中心碗 & 风格化辐条 / 锁盖 / 螺栓
    const xHub = halfW - dish;
    const xRimSeat = xOutLip - 0.020;
    const hubCol = rimStyle === 'rally' ? 0xd8dfe8 : rimStyle === 'formula' ? 0x262b34 : 0x3b414b;
    const hubBowl = cylAt(0.068, 0.068, 0.030, 20, xHub - 0.004, 0, 0, 0, 0, -Math.PI / 2);
    rimParts.push(U.colorize(hubBowl, hubCol, 0));

    const rEnd = barrelInner + 0.004;

    if (rimStyle === 'formula') {
      // F1 单孔中心锁 + 10 根细直锻造竞技辐条
      rimParts.push(U.colorize(cylAt(0.042, 0.046, 0.018, 20, xHub + 0.011, 0, 0, 0, 0, -Math.PI / 2), 0xc91c1c, 0));
      rimParts.push(U.colorize(cylAt(0.028, 0.030, 0.026, 6, xHub + 0.018, 0, 0, 0, 0, -Math.PI / 2), 0xe6a817, 0));
      rimParts.push(U.colorize(cylAt(0.014, 0.014, 0.030, 12, xHub + 0.020, 0, 0, 0, 0, -Math.PI / 2), 0x1e2228, 0));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        const p0 = new THREE.Vector3(xHub + 0.006, Math.sin(a) * 0.056, Math.cos(a) * 0.056);
        const p1 = new THREE.Vector3(xRimSeat, Math.sin(a) * rEnd, Math.cos(a) * rEnd);
        rimParts.push(makeSpokeBar(p0, p1, 0.022, 0.014, 0.020, 0.016, 0xe2e8f0, 0x2c313a));
      }
    } else if (rimStyle === 'mesh') {
      // LMP1 勒芒耐力 10 辐分叉竞技轮毂 + 金色六角中心锁
      rimParts.push(U.colorize(cylAt(0.038, 0.042, 0.016, 20, xHub + 0.012, 0, 0, 0, 0, -Math.PI / 2), 0x1a1e26, 0));
      rimParts.push(U.colorize(cylAt(0.026, 0.028, 0.024, 6, xHub + 0.017, 0, 0, 0, 0, -Math.PI / 2), 0xe4a212, 0));
      for (let k = 0; k < 5; k++) {
        const baseA = (k / 5) * Math.PI * 2;
        for (const sgn of [-1, 1]) {
          const a0 = baseA + sgn * 0.14;
          const a1 = baseA + sgn * 0.24;
          const p0 = new THREE.Vector3(xHub + 0.006, Math.sin(a0) * 0.058, Math.cos(a0) * 0.058);
          const p1 = new THREE.Vector3(xRimSeat, Math.sin(a1) * rEnd, Math.cos(a1) * rEnd);
          rimParts.push(makeSpokeBar(p0, p1, 0.021, 0.014, 0.020, 0.016, 0xd8dfe8, 0x343a44));
        }
      }
    } else if (rimStyle === 'star5') {
      // 美式肌肉深凹大五辐星形电镀/机加工轮毂 + 5颗镀铬螺母
      rimParts.push(U.colorize(cylAt(0.040, 0.042, 0.018, 20, xHub + 0.012, 0, 0, 0, 0, -Math.PI / 2), 0x22262e, 0));
      rimParts.push(U.colorize(cylAt(0.022, 0.022, 0.022, 16, xHub + 0.015, 0, 0, 0, 0, -Math.PI / 2), 0xf0f4fa, 0));
      for (let k = 0; k < 5; k++) {
        const baseA = (k / 5) * Math.PI * 2;
        const lugA = baseA + Math.PI / 5;
        const lug = cylAt(0.009, 0.010, 0.020, 6, xHub + 0.015, Math.sin(lugA) * 0.048, Math.cos(lugA) * 0.048, 0, 0, -Math.PI / 2);
        rimParts.push(U.colorize(lug, 0xf2f6fc, 0));
        const p0 = new THREE.Vector3(xHub + 0.006, Math.sin(baseA) * 0.054, Math.cos(baseA) * 0.054);
        const p1 = new THREE.Vector3(xRimSeat - 0.008, Math.sin(baseA) * rEnd, Math.cos(baseA) * rEnd);
        rimParts.push(makeSpokeBar(p0, p1, 0.048, 0.036, 0.024, 0.018, 0xcbd2dc, 0x2c3138));
      }
    } else if (rimStyle === 'rally') {
      // WRC 拉力多辐白色加强轮毂 (12 根密辐)
      rimParts.push(U.colorize(cylAt(0.038, 0.040, 0.016, 20, xHub + 0.012, 0, 0, 0, 0, -Math.PI / 2), 0xf0f3f8, 0));
      rimParts.push(U.colorize(cylAt(0.020, 0.020, 0.020, 16, xHub + 0.015, 0, 0, 0, 0, -Math.PI / 2), 0x1e2228, 0));
      for (let k = 0; k < 5; k++) {
        const lugA = (k / 5) * Math.PI * 2;
        const lug = cylAt(0.0085, 0.0095, 0.018, 6, xHub + 0.014, Math.sin(lugA) * 0.048, Math.cos(lugA) * 0.048, 0, 0, -Math.PI / 2);
        rimParts.push(U.colorize(lug, 0x2a2e35, 0));
      }
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const p0 = new THREE.Vector3(xHub + 0.006, Math.sin(a) * 0.058, Math.cos(a) * 0.058);
        const p1 = new THREE.Vector3(xRimSeat, Math.sin(a) * rEnd, Math.cos(a) * rEnd);
        rimParts.push(makeSpokeBar(p0, p1, 0.022, 0.018, 0.018, 0.016, 0xf2f5f9, 0xc5ccd6));
      }
    } else {
      // 默认 GT3 5对 Y 型双色锻造轮毂
      rimParts.push(U.colorize(cylAt(0.034, 0.036, 0.014, 20, xHub + 0.012, 0, 0, 0, 0, -Math.PI / 2), 0xb81a1a, 0));
      rimParts.push(U.colorize(cylAt(0.025, 0.025, 0.018, 20, xHub + 0.014, 0, 0, 0, 0, -Math.PI / 2), 0x1e2228, 0));
      rimParts.push(U.colorize(cylAt(0.015, 0.015, 0.020, 16, xHub + 0.015, 0, 0, 0, 0, -Math.PI / 2), 0xe8edf3, 0));

      for (let k = 0; k < 5; k++) {
        const baseA = (k / 5) * Math.PI * 2;
        const lugA = baseA + Math.PI / 5;
        const lug = cylAt(0.0085, 0.0095, 0.018, 6, xHub + 0.014, Math.sin(lugA) * 0.046, Math.cos(lugA) * 0.046, 0, 0, -Math.PI / 2);
        rimParts.push(U.colorize(lug, 0xd8dee6, 0));

        const pRoot = new THREE.Vector3(xHub + 0.006, Math.sin(baseA) * 0.056, Math.cos(baseA) * 0.056);
        const rSplit = rimR * 0.46;
        const xSplit = xHub + (xRimSeat - xHub) * 0.36;
        const pSplit = new THREE.Vector3(xSplit, Math.sin(baseA) * rSplit, Math.cos(baseA) * rSplit);
        rimParts.push(makeSpokeBar(pRoot, pSplit, 0.028, 0.024, 0.022, 0.020, 0xe8edf4, 0x454c57));

        for (const sgn of [-1, 1]) {
          const aEnd = baseA + sgn * 0.255;
          const pEnd = new THREE.Vector3(xRimSeat, Math.sin(aEnd) * rEnd, Math.cos(aEnd) * rEnd);
          rimParts.push(makeSpokeBar(pSplit, pEnd, 0.018, 0.013, 0.018, 0.016, 0xedf1f7, 0x454c57));
        }
      }
    }

    // 气门嘴 (位于外唇内沿)
    const valve = cylAt(0.0045, 0.0055, 0.022, 8, xOutLip - 0.018, barrelInner - 0.010, 0, 0, 0, 0);
    rimParts.push(U.colorize(valve, 0xdce2ea, 0));

    // 浮动刹车盘合头 + 10颗浮动铆钉 (与轮毂同材质但顶点着色为黑钛/铝铆钉)
    const xRotor = xHub - 0.028;
    const hat = cylAt(0.098, 0.104, 0.032, 24, xRotor + 0.006, 0, 0, 0, 0, -Math.PI / 2);
    rimParts.push(U.colorize(hat, 0x262930, 0));
    for (let b = 0; b < 10; b++) {
      const ba = (b / 10) * Math.PI * 2;
      const bob = cylAt(0.006, 0.006, 0.030, 8, xRotor + 0.004, Math.sin(ba) * 0.102, Math.cos(ba) * 0.102, 0, 0, -Math.PI / 2);
      rimParts.push(U.colorize(bob, 0xb8c0ca, 0));
    }

    const rimGeo = mergeAndDispose(rimParts);

    // 4) 打孔通风刹车盘 (独立材质 rotorMat 接收高精度钢盘+钻孔凹凸纹理)
    const rotorRaw = new THREE.CylinderGeometry(rotorR, rotorR, 0.024, 36);
    rotorRaw.rotateZ(-Math.PI / 2);
    rotorRaw.translate(xRotor, 0, 0);
    const rotorGeo = rotorRaw.toNonIndexed();
    rotorRaw.dispose();
    // 给盘面赋精准圆盘平面 UV
    {
      const pos = rotorGeo.attributes.position;
      const uv = rotorGeo.attributes.uv;
      const inv = 0.495 / rotorR;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, 0.5 - pos.getZ(i) * inv, 0.5 + pos.getY(i) * inv);
      }
      uv.needsUpdate = true;
    }

    return { treadGeo, sideGeo, rimGeo, rotorGeo, xRotor };
  }

  /** 构建对称 6 活塞 Monoblock 制动卡钳 (绕 Z/Y 平面跨骑刹车盘，不随车轮转动) */
  function buildCaliperGeo(rotorR) {
    const rIn = rotorR - 0.036;
    const rOut = rotorR + 0.028;
    const a0 = -0.26, a1 = 0.62;
    const shape = new THREE.Shape();
    shape.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
    shape.absarc(0, 0, rIn, a0, a1, false);
    shape.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
    shape.absarc(0, 0, rOut, a1, a0, true);
    shape.closePath();

    const body = extrudeShapeX(shape, 0.056, 0.008, 0.008, 2, 0);
    // 增加中间散热加强筋桥块
    const midA = (a0 + a1) * 0.5;
    const bridge = boxAt(0.076, 0.044, 0.052, 0, Math.sin(midA) * (rOut + 0.002), Math.cos(midA) * (rOut + 0.002), -midA, 0, 0);
    return mergeAndDispose([body, bridge]);
  }

  /* ---------------- 共享资源仓库 & 多车型注册 ---------------- */
  const CAR_MODELS = [
    { id: 'gt3',    name: '雷霆 GT3',   en: 'APEX GT3',   tag: '宽体超跑', desc: '中置宽体 GT3 战车 · 溜背飞翼 C 柱 · 天鹅颈碳纤大尾翼' },
    { id: 'f1',     name: '幻影 F1',    en: 'VORTEX F1',  tag: '方程式',   desc: '开轮式单座方程式 · 三片式前翼 · 外露推杆悬挂与 Halo 护环' },
    { id: 'lmp',    name: '星穹 LMP1',  en: 'NOVA LMP1',  tag: '勒芒原型', desc: '勒芒原型超跑 · 高耸前轮眉与水滴座舱 · 贯通式鲨鱼鳍背脊' },
    { id: 'muscle', name: '狂飙 GT500', en: 'TITAN V8',   tag: '美式肌肉', desc: '经典长鼻宽体肌肉车 · 机盖外露机械增压器 · 三联竖条尾灯' },
    { id: 'rally',  name: '极地 WRC',   en: 'STORM WRC',  tag: '拉力战车', desc: '宽体拉力钢炮 · 车鼻四圆射灯组 · 双层拉力尾翼与红色挡泥板' }
  ];
  G.CAR_MODELS = CAR_MODELS;

  const modelBuilders = {};
  function registerModel(id, buildFn) { modelBuilders[id] = buildFn; }

  G.CarModelKit = {
    mergeAndDispose, boxAt, cylAt, extrudeProfile, extrudeShapeX,
    loftSections, buildFenderFlare, mirrorX, registerModel
  };

  let S = null, lastEnv = null;
  const sharedGeos = new Set();
  const sharedMats = new Set();

  function trackG(g) { sharedGeos.add(g); return g; }
  function trackM(m) { sharedMats.add(m); return m; }

  function getWheelParts(spec) {
    const style = spec.rimStyle || 'yspoke';
    const key = `${spec.R}_${spec.width}_${spec.rimR}_${spec.dish}_${spec.rotorR}_${style}`;
    if (!S.wheelCache[key]) {
      const w = buildWheelParts(spec.R, spec.width, spec.rimR, spec.dish, spec.rotorR, style);
      trackG(w.treadGeo); trackG(w.sideGeo); trackG(w.rimGeo); trackG(w.rotorGeo);
      S.wheelCache[key] = w;
    }
    return S.wheelCache[key];
  }

  function getCaliperGeo(rotorR) {
    const key = String(rotorR);
    if (!S.caliperCache[key]) S.caliperCache[key] = trackG(buildCaliperGeo(rotorR));
    return S.caliperCache[key];
  }

  function getModelSpec(modelId) {
    const id = modelBuilders[modelId] ? modelId : 'gt3';
    if (!S.models[id]) {
      const spec = modelBuilders[id]();
      for (const k of ['paintGeo', 'carbonGeo', 'darkGeo', 'grilleGeo', 'metalGeo', 'glassGeo', 'headGeo', 'tailGeo', 'stripeGeo']) {
        if (spec[k]) trackG(spec[k]);
      }
      S.models[id] = spec;
    }
    return S.models[id];
  }

  /** 构建所有车型共享的精细材质与基础特效几何 */
  function sharedAssets(envMap) {
    if (S) {
      if (envMap !== lastEnv) {
        lastEnv = envMap;
        for (const m of S.envMats) { m.envMap = envMap; m.needsUpdate = true; }
      }
      return;
    }
    lastEnv = envMap;

    const treadTex = makeTireTreadTextures();
    const sideTex = makeTireSidewallTextures();
    const rotorTex = makeBrakeRotorTextures();
    const carbonTex = makeCarbonTextures();
    const grilleTex = makeGrilleTexture();
    const aoTex = makeContactAOTexture();

    const treadMat = trackM(new THREE.MeshStandardMaterial({
      map: treadTex.map, bumpMap: treadTex.bumpMap, bumpScale: 0.018,
      roughnessMap: treadTex.roughnessMap, roughness: 0.92, metalness: 0.04,
      envMap, envMapIntensity: 0.35
    }));
    const sideMat = trackM(new THREE.MeshStandardMaterial({
      map: sideTex.map, bumpMap: sideTex.bumpMap, bumpScale: 0.014,
      roughness: 0.78, metalness: 0.04, envMap, envMapIntensity: 0.35
    }));
    const rimMat = trackM(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.22, metalness: 0.88, envMap, envMapIntensity: 1.25
    }));
    const rotorMat = trackM(new THREE.MeshStandardMaterial({
      map: rotorTex.map, bumpMap: rotorTex.bumpMap, bumpScale: 0.012,
      roughness: 0.32, metalness: 0.86, envMap, envMapIntensity: 1.05
    }));
    const caliperMatRed = trackM(new THREE.MeshPhysicalMaterial({
      color: 0xd81818, roughness: 0.22, metalness: 0.35, clearcoat: 0.95, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.85
    }));
    const caliperMatGold = trackM(new THREE.MeshPhysicalMaterial({
      color: 0xe4a212, roughness: 0.22, metalness: 0.55, clearcoat: 0.95, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.95
    }));
    const carbonMat = trackM(new THREE.MeshPhysicalMaterial({
      map: carbonTex.map, bumpMap: carbonTex.bumpMap, bumpScale: 0.004,
      roughness: 0.34, metalness: 0.20, clearcoat: 0.65, clearcoatRoughness: 0.16, envMap, envMapIntensity: 0.75
    }));
    const darkMat = trackM(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.68, metalness: 0.26, envMap, envMapIntensity: 0.42
    }));
    const grilleMat = trackM(new THREE.MeshStandardMaterial({
      map: grilleTex, roughness: 0.52, metalness: 0.55, envMap, envMapIntensity: 0.6
    }));
    const metalMat = trackM(new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.20, metalness: 0.92, envMap, envMapIntensity: 1.25
    }));
    const glassMat = trackM(new THREE.MeshPhysicalMaterial({
      color: 0x050910, roughness: 0.06, metalness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.04,
      transparent: true, opacity: 0.68, depthWrite: false, envMap, envMapIntensity: 1.35
    }));
    const headMat = trackM(new THREE.MeshBasicMaterial({ color: 0xfff8e2 }));
    const aoMat = trackM(new THREE.MeshBasicMaterial({
      map: aoTex, transparent: true, opacity: 0.76, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
    }));

    const flameGeo = trackG(new THREE.ConeGeometry(0.18, 1.05, 12, 1, true));
    flameGeo.rotateX(-Math.PI / 2); flameGeo.translate(0, 0, -0.52);

    const shieldGeo = trackG(new THREE.SphereGeometry(1, 24, 16));
    const aoGeo = trackG(new THREE.PlaneGeometry(1, 1));
    aoGeo.rotateX(-Math.PI / 2);

    S = {
      treadMat, sideMat, rimMat, rotorMat,
      caliperMatRed, caliperMatGold,
      carbonMat, darkMat, grilleMat, metalMat, glassMat, headMat, aoMat,
      envMats: [treadMat, sideMat, rimMat, rotorMat, caliperMatRed, caliperMatGold, carbonMat, darkMat, grilleMat, metalMat, glassMat],
      wheelCache: {}, caliperCache: {}, models: {},
      flameGeo, shieldGeo, aoGeo
    };
  }

  /* ---------------- 1. 雷霆 GT3 宽体超跑 ---------------- */
  function buildGt3Spec() {
    const paintParts = [];
    {
      // 主体侧轮廓 (挤出加倒角 0.045，轮廓轮拱半径额外 +0.045 保证倒角后净空仍 >= 0.452 / 0.458)
      const bev = 0.045;
      const rF = 0.452 + bev, rR = 0.458 + bev;
      const aF = Math.asin((0.375 - 0.22) / rF);
      const aR = Math.asin((0.380 - 0.22) / rR);
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-2.18, 0.26);
      bodyShape.lineTo(-1.34 - Math.cos(aR) * rR, 0.22);
      bodyShape.absarc(-1.34, 0.380, rR, Math.PI + aR, -aR, true);
      bodyShape.lineTo(1.38 - Math.cos(aF) * rF, 0.22);
      bodyShape.absarc(1.38, 0.375, rF, Math.PI + aF, -aF, true);
      bodyShape.lineTo(2.24, 0.24);
      bodyShape.lineTo(2.35, 0.35);
      bodyShape.lineTo(2.33, 0.50);
      bodyShape.lineTo(2.15, 0.65);
      bodyShape.lineTo(1.74, 0.80);
      bodyShape.lineTo(1.06, 0.88);
      bodyShape.lineTo(0.56, 0.90);
      bodyShape.lineTo(-0.78, 0.94);
      bodyShape.lineTo(-1.58, 0.96);
      bodyShape.lineTo(-2.12, 0.89);
      bodyShape.lineTo(-2.28, 0.72);
      bodyShape.lineTo(-2.30, 0.46);
      bodyShape.closePath();
      paintParts.push(extrudeShapeX(bodyShape, 1.72, bev, 0.055, 3, 0));

      // 机盖中央立体隆起曲面 (从鼻尖顺滑延展到前风挡根部)
      paintParts.push(loftSections([
        [[-0.44, 0.58, 2.26], [0.44, 0.58, 2.26], [0.52, 0.51, 2.24], [-0.52, 0.51, 2.24]],
        [[-0.56, 0.79, 1.74], [0.56, 0.79, 1.74], [0.68, 0.72, 1.74], [-0.68, 0.72, 1.74]],
        [[-0.60, 0.90, 1.06], [0.60, 0.90, 1.06], [0.74, 0.84, 1.06], [-0.74, 0.84, 1.06]],
        [[-0.58, 0.92, 0.66], [0.58, 0.92, 0.66], [0.72, 0.86, 0.66], [-0.72, 0.86, 0.66]]
      ], true));

      // 宽体前后轮眉 (绝对在 r=0.452 / 0.458 之外，永不穿模)
      for (const fl of mirrorX(() => buildFenderFlare(1.38, 0.375, 0.456, 0.555, 0.86, 1.04, -0.34, Math.PI + 0.32, 18))) paintParts.push(fl);
      for (const rl of mirrorX(() => buildFenderFlare(-1.34, 0.380, 0.462, 0.575, 0.87, 1.09, -0.34, Math.PI + 0.34, 18))) paintParts.push(rl);

      // 后翼子板肌肉感肩线隆起 (顺滑包裹至后轮眉上方)
      for (const h of mirrorX(() => loftSections([
        [[0.78, 0.88, -0.25], [0.89, 0.85, -0.25], [0.90, 0.62, -0.25], [0.76, 0.62, -0.25]],
        [[0.80, 0.96, -1.05], [1.03, 0.89, -1.05], [1.05, 0.66, -1.05], [0.78, 0.66, -1.05]],
        [[0.78, 0.97, -1.68], [0.98, 0.90, -1.68], [1.00, 0.72, -1.68], [0.76, 0.72, -1.68]],
        [[0.74, 0.91, -2.20], [0.88, 0.87, -2.20], [0.89, 0.74, -2.20], [0.72, 0.74, -2.20]]
      ], true))) paintParts.push(h);

      // 锥形流线车顶穹顶
      paintParts.push(loftSections([
        [[-0.50, 1.32, 0.24], [0.50, 1.32, 0.24], [0.55, 1.27, 0.26], [-0.55, 1.27, 0.26]],
        [[-0.52, 1.36, -0.14], [0.52, 1.36, -0.14], [0.57, 1.31, -0.14], [-0.57, 1.31, -0.14]],
        [[-0.48, 1.32, -0.62], [0.48, 1.32, -0.62], [0.54, 1.27, -0.62], [-0.54, 1.27, -0.62]],
        [[-0.42, 1.18, -1.16], [0.42, 1.18, -1.16], [0.48, 1.13, -1.16], [-0.48, 1.13, -1.16]]
      ], true));

      // 车顶中置进气铲 (Roof Scoop)
      paintParts.push(loftSections([
        [[-0.14, 1.38, -0.10], [0.14, 1.38, -0.10], [0.17, 1.32, -0.10], [-0.17, 1.32, -0.10]],
        [[-0.12, 1.41, -0.45], [0.12, 1.41, -0.45], [0.15, 1.31, -0.45], [-0.15, 1.31, -0.45]],
        [[-0.08, 1.30, -0.92], [0.08, 1.30, -0.92], [0.11, 1.23, -0.92], [-0.11, 1.23, -0.92]]
      ], true));

      // A 柱 + 溜背 C 柱飞翼撑杆 (Flying Buttresses)
      for (const ap of mirrorX(() => loftSections([
        [[0.61, 0.90, 0.78], [0.68, 0.89, 0.78], [0.65, 0.85, 0.74], [0.58, 0.86, 0.74]],
        [[0.51, 1.30, 0.22], [0.57, 1.29, 0.22], [0.54, 1.25, 0.18], [0.48, 1.26, 0.18]]
      ], true))) paintParts.push(ap);

      for (const cp of mirrorX(() => loftSections([
        [[0.46, 1.30, -0.58], [0.54, 1.28, -0.58], [0.51, 1.22, -0.62], [0.43, 1.24, -0.62]],
        [[0.49, 1.15, -1.24], [0.58, 1.13, -1.24], [0.55, 1.04, -1.26], [0.46, 1.06, -1.26]],
        [[0.50, 0.96, -1.96], [0.60, 0.95, -1.96], [0.57, 0.89, -1.96], [0.47, 0.90, -1.96]]
      ], true))) paintParts.push(cp);

      // 流线水滴外后视镜壳 + 尾翼外端板车漆徽章面
      for (const mr of mirrorX(() => loftSections([
        [[0.93, 0.92, 0.62], [1.03, 0.91, 0.62], [1.03, 0.85, 0.62], [0.93, 0.85, 0.62]],
        [[0.92, 0.93, 0.52], [1.08, 0.92, 0.52], [1.07, 0.84, 0.52], [0.92, 0.84, 0.52]],
        [[0.95, 0.91, 0.42], [1.04, 0.90, 0.42], [1.03, 0.86, 0.42], [0.95, 0.86, 0.42]]
      ], true))) paintParts.push(mr);

      paintParts.push(boxAt(0.025, 0.24, 0.42, -0.995, 1.24, -2.14, 0.08));
      paintParts.push(boxAt(0.025, 0.24, 0.42,  0.995, 1.24, -2.14, 0.08));
    }
    const paintGeo = mergeAndDispose(paintParts);

    // ---- 2. 编织碳纤维空力套件 ----
    const carbonParts = [];
    {
      // 贴地宽体前唇 + 左右定风端翼 + 车头双层风刀 Canards
      carbonParts.push(boxAt(1.94, 0.042, 0.40, 0, 0.16, 2.28));
      carbonParts.push(boxAt(1.66, 0.036, 0.14, 0, 0.16, 2.46));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.036, 0.13, 0.36, sx * 0.96, 0.21, 2.26));
        carbonParts.push(boxAt(0.14, 0.024, 0.26, sx * 0.96, 0.36, 2.18, 0.12, sx * -0.18, sx * -0.22));
        carbonParts.push(boxAt(0.12, 0.022, 0.22, sx * 0.94, 0.48, 2.08, 0.14, sx * -0.15, sx * -0.20));
      }

      // 侧裙刀片 + 后轮前导流小翼
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.14, 0.045, 1.92, sx * 0.95, 0.175, 0.02));
        carbonParts.push(boxAt(0.035, 0.14, 0.30, sx * 1.01, 0.235, -0.74));
      }

      // 门后碳纤维侧进气口框与导流横叶片
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.08, 0.44, 0.04, sx * 0.93, 0.61, -0.42));
        carbonParts.push(boxAt(0.09, 0.035, 0.42, sx * 0.94, 0.81, -0.60, -0.12));
        carbonParts.push(boxAt(0.09, 0.035, 0.42, sx * 0.94, 0.41, -0.60, 0.08));
        carbonParts.push(boxAt(0.08, 0.024, 0.36, sx * 0.92, 0.61, -0.58));
        carbonParts.push(boxAt(0.08, 0.024, 0.36, sx * 0.92, 0.51, -0.58));
        carbonParts.push(boxAt(0.08, 0.024, 0.36, sx * 0.92, 0.71, -0.58));
      }

      // 前机盖散热百叶口 + 前翼子板顶部鲨鱼鳃散热片
      for (let i = 0; i < 3; i++) {
        carbonParts.push(boxAt(0.32, 0.022, 0.09, -0.34, 0.86 - i * 0.026, 1.24 + i * 0.16, 0.34));
        carbonParts.push(boxAt(0.32, 0.022, 0.09,  0.34, 0.86 - i * 0.026, 1.24 + i * 0.16, 0.34));
        carbonParts.push(boxAt(0.14, 0.022, 0.07, -0.84, 0.845, 1.42 - i * 0.11, 0.25));
        carbonParts.push(boxAt(0.14, 0.022, 0.07,  0.84, 0.845, 1.42 - i * 0.11, 0.25));
      }

      // 中置发动机百叶散热百叶 + 鲨鱼鳍定风背脊
      for (let i = 0; i < 5; i++) {
        carbonParts.push(boxAt(0.76, 0.026, 0.10, 0, 1.07 - i * 0.028, -1.24 - i * 0.16, -0.32));
      }
      carbonParts.push(boxAt(0.026, 0.18, 0.72, 0, 1.19, -1.16, -0.18));

      // 天鹅颈 GT3 弧形翼型尾翼 + 弯折支架 + 大端板
      const wingAirfoil = new THREE.Shape();
      wingAirfoil.moveTo(0.24, 0.025);
      wingAirfoil.quadraticCurveTo(0.02, 0.055, -0.26, 0.095);
      wingAirfoil.lineTo(-0.27, 0.075);
      wingAirfoil.quadraticCurveTo(0.02, 0.010, 0.24, 0.000);
      wingAirfoil.closePath();
      const mainWing = extrudeShapeX(wingAirfoil, 1.96, 0.008, 0.008, 2, 0);
      mainWing.translate(0, 1.22, -2.14);
      carbonParts.push(mainWing);

      for (const sx of [-1, 1]) {
        // 天鹅颈主立柱 (由尾箱伸出上拱再垂吊尾翼上表面)
        carbonParts.push(boxAt(0.042, 0.36, 0.16, sx * 0.44, 1.08, -2.02, -0.28));
        carbonParts.push(boxAt(0.042, 0.10, 0.24, sx * 0.44, 1.28, -2.12, 0.18));
        // 尾翼端板
        carbonParts.push(boxAt(0.032, 0.34, 0.56, sx * 0.98, 1.25, -2.14, 0.08));
        // 后视镜支架
        carbonParts.push(boxAt(0.11, 0.032, 0.045, sx * 0.89, 0.86, 0.56, 0, 0, sx * 0.28));
      }

      // 赛级5道立鳍后扩散器
      carbonParts.push(boxAt(1.68, 0.04, 0.38, 0, 0.18, -2.18, -0.16));
      for (const fx of [-0.68, -0.34, 0, 0.34, 0.68]) {
        carbonParts.push(boxAt(0.034, 0.23, 0.38, fx, 0.26, -2.20, -0.14));
      }
    }
    const carbonGeo = mergeAndDispose(carbonParts);

    // ---- 3. 深色底盘内桶 + 轮拱内衬 + 双叉臂悬挂 + 座舱剪影 ----
    const darkParts = [];
    {
      // 严控在转向扫掠包络内 (前 |x| <= 0.54, 后 |x| <= 0.64)，转向绝不穿模
      darkParts.push(U.colorize(boxAt(1.06, 0.38, 4.10, 0, 0.36, 0.02), 0x121418, 0));
      darkParts.push(U.colorize(boxAt(1.26, 0.32, 1.40, 0, 0.36, -0.10), 0x121418, 0));

      // 4 个弧形防溅轮拱内衬罩
      for (const [z, y, r, w] of [[1.38, 0.375, 0.445, 0.36], [-1.34, 0.380, 0.452, 0.40]]) {
        for (const sx of [-1, 1]) {
          const liner = new THREE.CylinderGeometry(r, r, w, 20, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
          liner.rotateZ(Math.PI / 2);
          liner.translate(sx * 0.80, y, z);
          darkParts.push(U.colorize(liner, 0x0d0e11, 0));
        }
      }

      // 4 组可见双叉臂悬挂臂与避震支柱
      for (const [z, y, xOut] of [[1.38, 0.375, 0.84], [-1.34, 0.380, 0.86]]) {
        for (const sx of [-1, 1]) {
          const armLo = boxAt(0.36, 0.026, 0.045, sx * (xOut - 0.18), y - 0.07, z + 0.06, 0, sx * 0.22, sx * -0.06);
          const armHi = boxAt(0.36, 0.024, 0.040, sx * (xOut - 0.18), y + 0.08, z - 0.05, 0, sx * -0.18, sx * 0.08);
          const strut = cylAt(0.024, 0.024, 0.28, 8, sx * (xOut - 0.16), y + 0.14, z, 0, 0, sx * 0.22);
          darkParts.push(U.colorize(armLo, 0x1e2127, 0), U.colorize(armHi, 0x1e2127, 0), U.colorize(strut, 0x262a32, 0));
        }
      }

      // 前鼻进气腔黑底 & 大灯内凹底壳 & 车尾黑饰板
      darkParts.push(U.colorize(boxAt(1.36, 0.20, 0.10, 0, 0.28, 2.26), 0x090a0d, 0));
      darkParts.push(U.colorize(boxAt(1.88, 0.24, 0.06, 0, 0.66, -2.28), 0x14161a, 0));
      for (const sx of [-1, 1]) {
        darkParts.push(U.colorize(boxAt(0.38, 0.11, 0.14, sx * 0.66, 0.56, 2.16, -0.22, sx * -0.16), 0x0b0c10, 0));
      }

      // 透过半透车窗隐约可见的驾驶舱细节: 仪表台 + 赛车方向盘 + 防滚架横梁 + 双桶形座椅头枕
      darkParts.push(U.colorize(boxAt(1.06, 0.14, 0.42, 0, 0.89, 0.38, 0.18), 0x16181e, 0));
      const sw = new THREE.TorusGeometry(0.11, 0.016, 8, 16);
      sw.rotateX(0.32); sw.translate(0.30, 0.97, 0.24);
      darkParts.push(U.colorize(sw, 0x20232a, 0));
      // 座椅靠背与防滚架
      for (const sx of [-0.28, 0.28]) {
        darkParts.push(U.colorize(boxAt(0.34, 0.42, 0.11, sx, 1.02, -0.34, -0.24), 0x1a1c22, 0));
        darkParts.push(U.colorize(boxAt(0.20, 0.18, 0.09, sx, 1.22, -0.39, -0.14), 0xb01b1b, 0)); // 红黑赛椅头枕点缀
      }
      darkParts.push(U.colorize(cylAt(0.022, 0.022, 0.92, 8, 0, 1.24, -0.48, Math.PI / 2, 0, Math.PI / 2), 0x2a2e36, 0));
    }
    const darkGeo = mergeAndDispose(darkParts);

    // ---- 4. 蜂窝金属进气格栅 ----
    const grilleParts = [
      boxAt(1.22, 0.16, 0.02, 0, 0.28, 2.33, 0.12),
      boxAt(0.34, 0.14, 0.02, -0.70, 0.27, 2.26, 0.12, -0.22),
      boxAt(0.34, 0.14, 0.02,  0.70, 0.27, 2.26, 0.12,  0.22),
      boxAt(1.56, 0.15, 0.02, 0, 0.56, -2.30)
    ];
    const grilleGeo = mergeAndDispose(grilleParts);

    // ---- 5. 金属/钛合金质感件 (四出烧蓝钛合金排气尾喉 + 拖车环 + 前唇拉杆 + 发动机进气歧管 + 透镜环) ----
    const metalParts = [];
    {
      // 四出空心排气尾喉 (双层套管: 外壁钛银 + 尾端灼烧蓝 + 内孔暗黑)
      for (const ex of [-0.57, -0.43, 0.43, 0.57]) {
        const outer = cylAt(0.056, 0.056, 0.17, 16, ex, 0.39, -2.27, Math.PI / 2, 0, 0, true);
        metalParts.push(U.colorize(outer, 0xc8d0da, 0));
        const tip = cylAt(0.057, 0.057, 0.036, 16, ex, 0.39, -2.34, Math.PI / 2, 0, 0, true);
        metalParts.push(U.colorize(tip, 0x5c82c8, 0));
        const inner = cylAt(0.046, 0.046, 0.16, 12, ex, 0.39, -2.275, Math.PI / 2, 0, 0, true);
        metalParts.push(U.colorize(inner, 0x101215, 0));
        const back = cylAt(0.046, 0.046, 0.02, 12, ex, 0.39, -2.20, Math.PI / 2, 0, 0);
        metalParts.push(U.colorize(back, 0x0a0b0e, 0));
      }

      // 前唇不锈钢支撑拉杆
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(cylAt(0.008, 0.008, 0.22, 8, sx * 0.48, 0.25, 2.38, -0.25, 0, 0), 0xdde3ec, 0));
      }

      // 前后赛事红色阳极拖车环
      const towF = new THREE.TorusGeometry(0.042, 0.010, 8, 16);
      towF.rotateX(Math.PI / 2); towF.translate(0.46, 0.22, 2.43);
      metalParts.push(U.colorize(towF, 0xd81f1f, 0));
      const towR = new THREE.TorusGeometry(0.042, 0.010, 8, 16);
      towR.rotateX(Math.PI / 2); towR.translate(-0.46, 0.26, -2.35);
      metalParts.push(U.colorize(towR, 0xd81f1f, 0));

      // 后引擎百叶下隐约可见的金属 V8 进气歧管风箱
      for (const sx of [-0.18, 0.18]) {
        metalParts.push(U.colorize(boxAt(0.24, 0.08, 0.56, sx, 0.99, -1.48, -0.10), 0xa8b2be, 0));
      }

      // 镜面玻璃与前大灯反光碗金属环
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(boxAt(0.11, 0.055, 0.012, sx * 1.00, 0.885, 0.435, 0, sx * -0.14), 0xcfd6e0, 0));
        metalParts.push(U.colorize(cylAt(0.026, 0.026, 0.02, 12, sx * 0.61, 0.57, 2.21, Math.PI / 2 - 0.2), 0xe2e8f0, 0));
        metalParts.push(U.colorize(cylAt(0.024, 0.024, 0.02, 12, sx * 0.72, 0.56, 2.18, Math.PI / 2 - 0.2), 0xe2e8f0, 0));
      }
    }
    const metalGeo = mergeAndDispose(metalParts);

    // ---- 6. 透明溜背玻璃座舱 (放样平滑水滴曲面，看得到内部赛车座椅/防滚架) ----
    const glassParts = [];
    {
      glassParts.push(loftSections([
        [[-0.58, 0.88, 0.78], [0.58, 0.88, 0.78], [0.58, 0.84, 0.78], [-0.58, 0.84, 0.78]],
        [[-0.52, 1.28, 0.22], [0.52, 1.28, 0.22], [0.54, 0.88, 0.22], [-0.54, 0.88, 0.22]],
        [[-0.53, 1.32, -0.16], [0.53, 1.32, -0.16], [0.56, 0.90, -0.16], [-0.56, 0.90, -0.16]],
        [[-0.48, 1.27, -0.60], [0.48, 1.27, -0.60], [0.52, 0.92, -0.60], [-0.52, 0.92, -0.60]],
        [[-0.42, 1.13, -1.14], [0.42, 1.13, -1.14], [0.46, 0.93, -1.14], [-0.46, 0.93, -1.14]]
      ], true));
      // 后置透明引擎盖观察窗
      glassParts.push(boxAt(0.68, 0.02, 0.62, 0, 1.04, -1.48, -0.14));
    }
    const glassGeo = mergeAndDispose(glassParts);

    // ---- 7. 锐利 LED 前大灯日行灯带 & 双透镜核 ----
    const headParts = [];
    for (const sx of [-1, 1]) {
      headParts.push(boxAt(0.32, 0.024, 0.09, sx * 0.67, 0.54, 2.21, -0.18, sx * -0.16, sx * 0.14));
      headParts.push(boxAt(0.026, 0.085, 0.12, sx * 0.81, 0.56, 2.15, -0.35, sx * -0.12));
      headParts.push(cylAt(0.018, 0.018, 0.025, 12, sx * 0.61, 0.57, 2.222, Math.PI / 2 - 0.2));
      headParts.push(cylAt(0.017, 0.017, 0.025, 12, sx * 0.72, 0.56, 2.192, Math.PI / 2 - 0.2));
    }
    const headGeo = mergeAndDispose(headParts);

    // ---- 8. 立体 3D LED 尾灯 + 中置 F1 扩散器领航刹车灯 ----
    const tailParts = [
      boxAt(1.66, 0.032, 0.04, 0, 0.70, -2.31),
      boxAt(0.48, 0.026, 0.045, -0.62, 0.64, -2.31),
      boxAt(0.48, 0.026, 0.045,  0.62, 0.64, -2.31),
      boxAt(0.08, 0.08, 0.045, 0, 0.27, -2.35) // F1 中置领航雨灯/刹车灯
    ];
    for (let i = 0; i < 4; i++) {
      tailParts.push(boxAt(0.05, 0.055, 0.045, -0.48 - i * 0.10, 0.67, -2.31));
      tailParts.push(boxAt(0.05, 0.055, 0.045,  0.48 + i * 0.10, 0.67, -2.31));
    }
    const tailGeo = mergeAndDispose(tailParts);

    // ---- 9. 车身中线双道赛车拉花 ----
    const stripeParts = [
      boxAt(0.095, 0.006, 0.60, -0.075, 0.705, 1.98, 0.34),
      boxAt(0.095, 0.006, 0.60,  0.075, 0.705, 1.98, 0.34),
      boxAt(0.095, 0.006, 0.96, -0.075, 0.865, 1.24, 0.13),
      boxAt(0.095, 0.006, 0.96,  0.075, 0.865, 1.24, 0.13),
      boxAt(0.095, 0.006, 0.88, -0.075, 1.352, -0.18, -0.04),
      boxAt(0.095, 0.006, 0.88,  0.075, 1.352, -0.18, -0.04)
    ];
    const stripeGeo = mergeAndDispose(stripeParts);

    return {
      paintGeo, carbonGeo, darkGeo, grilleGeo, metalGeo, glassGeo, headGeo, tailGeo, stripeGeo,
      frontWheelSpec: { R: 0.375, width: 0.295, rimR: 0.252, dish: 0.088, rotorR: 0.186, rimStyle: 'yspoke' },
      rearWheelSpec:  { R: 0.380, width: 0.345, rimR: 0.255, dish: 0.114, rotorR: 0.178, rimStyle: 'yspoke' },
      wheelDefs: [
        [-0.935, 0.375,  1.38, true],
        [ 0.935, 0.375,  1.38, true],
        [-0.955, 0.380, -1.34, false],
        [ 0.955, 0.380, -1.34, false]
      ],
      exhaustPts: [[-0.50, 0.39, -2.33], [0.50, 0.39, -2.33]],
      decalPlacements: [
        { pos: [-0.916, 0.57, 0.28], rot: [0, -Math.PI / 2, 0], size: 0.50 },
        { pos: [ 0.916, 0.57, 0.28], rot: [0,  Math.PI / 2, 0], size: 0.50 }
      ],
      aoSize: [2.55, 5.15],
      shieldScale: [1.78, 1.25, 3.08]
    };
  }
  registerModel('gt3', buildGt3Spec);

  function shieldMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
      uniforms: { uT: { value: 0 }, uA: { value: 1 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; uniform float uT; uniform float uA;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
          float pulse = 0.85 + 0.15 * sin(uT * 9.0);
          vec3 c = mix(vec3(0.25,0.75,1.0), vec3(0.8,0.97,1.0), f);
          gl_FragColor = vec4(c * (0.55 + f * 1.1) * pulse, (0.10 + f * 0.55) * uA); }`
    });
  }

  /** 创建一辆车的 3D 模型。返回 { group, tilt, wheels[], setBrake, flames[], shield, paint, exhaustPts, rearAxle, modelId, dispose } */
  G.buildCarModel = function (color, number, envMap, modelId) {
    sharedAssets(envMap);
    const resolvedId = modelBuilders[modelId] ? modelId : 'gt3';
    const spec = getModelSpec(resolvedId);
    const group = new THREE.Group();
    const tilt = new THREE.Group();
    group.add(tilt);

    // 车底接触 AO 软影 (贴近地面, 与车身随动偏航但不随侧倾)
    const aoMesh = new THREE.Mesh(S.aoGeo, S.aoMat);
    const aoW = (spec.aoSize && spec.aoSize[0]) || 2.55;
    const aoD = (spec.aoSize && spec.aoSize[1]) || 5.15;
    aoMesh.scale.set(aoW, 1, aoD);
    aoMesh.position.y = 0.012;
    aoMesh.renderOrder = 1;
    group.add(aoMesh);

    // 高光泽金属清漆车漆
    const paint = new THREE.MeshPhysicalMaterial({
      color, metalness: 0.42, roughness: 0.28,
      clearcoat: 1.0, clearcoatRoughness: 0.06,
      envMap, envMapIntensity: 0.88
    });
    const paintMesh = new THREE.Mesh(spec.paintGeo, paint);
    paintMesh.castShadow = true;
    paintMesh.receiveShadow = true;
    tilt.add(paintMesh);

    if (spec.carbonGeo) {
      const carbonMesh = new THREE.Mesh(spec.carbonGeo, S.carbonMat);
      carbonMesh.castShadow = true;
      carbonMesh.receiveShadow = true;
      tilt.add(carbonMesh);
    }
    if (spec.darkGeo) {
      const darkMesh = new THREE.Mesh(spec.darkGeo, S.darkMat);
      darkMesh.castShadow = true;
      tilt.add(darkMesh);
    }
    if (spec.grilleGeo) tilt.add(new THREE.Mesh(spec.grilleGeo, S.grilleMat));
    if (spec.metalGeo) tilt.add(new THREE.Mesh(spec.metalGeo, S.metalMat));
    if (spec.glassGeo) {
      const glassMesh = new THREE.Mesh(spec.glassGeo, S.glassMat);
      glassMesh.renderOrder = 2;
      tilt.add(glassMesh);
    }
    if (spec.headGeo) tilt.add(new THREE.Mesh(spec.headGeo, S.headMat));

    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x990c0c, emissive: 0xff160c, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.1
    });
    if (spec.tailGeo) tilt.add(new THREE.Mesh(spec.tailGeo, tailMat));

    // 车身对比赛车条纹 (浅色车配深碳条纹，深/彩色车配亮白条纹)
    const cObj = new THREE.Color(color);
    const luma = cObj.r * 0.299 + cObj.g * 0.587 + cObj.b * 0.114;
    const stripeMat = new THREE.MeshStandardMaterial({
      color: luma > 0.72 ? 0x161920 : 0xf4f6f9,
      roughness: 0.35, metalness: 0.15,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    if (spec.stripeGeo) tilt.add(new THREE.Mesh(spec.stripeGeo, stripeMat));

    // 赛事号码贴花 (按车型配置位置与朝向)
    const numTex = numberTexture(number, color);
    const numMat = new THREE.MeshBasicMaterial({
      map: numTex, transparent: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const decals = spec.decalPlacements || [];
    const detail = [];             // 远距离 LOD 时隐藏的小部件(号码贴花 / 胎侧 / 刹车盘 / 卡钳),每辆车可省约 14 次 draw call
    for (const dp of decals) {
      const sz = dp.size || 0.50;
      const d = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), numMat);
      d.position.set(dp.pos[0], dp.pos[1], dp.pos[2]);
      if (dp.rot) d.rotation.set(dp.rot[0], dp.rot[1], dp.rot[2]);
      tilt.add(d); detail.push(d);
    }

    // 4 个独立转向/旋转精细轮组 + 固定不转的刹车卡钳
    const isReddish = cObj.r > 0.55 && cObj.r > cObj.g * 1.45;
    const calMat = isReddish ? S.caliperMatGold : S.caliperMatRed;
    const frontWParts = getWheelParts(spec.frontWheelSpec);
    const rearWParts = getWheelParts(spec.rearWheelSpec);
    const calGeoF = getCaliperGeo(spec.frontWheelSpec.rotorR);
    const calGeoR = getCaliperGeo(spec.rearWheelSpec.rotorR);
    const wheels = [];
    for (const [x, y, z, front] of spec.wheelDefs) {
      const wParts = front ? frontWParts : rearWParts;
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);

      const spin = new THREE.Group();
      pivot.add(spin);

      const wheelGroup = new THREE.Group();
      const treadMesh = new THREE.Mesh(wParts.treadGeo, S.treadMat);
      const sideMesh = new THREE.Mesh(wParts.sideGeo, S.sideMat);
      const rimMesh = new THREE.Mesh(wParts.rimGeo, S.rimMat);
      const rotorMesh = new THREE.Mesh(wParts.rotorGeo, S.rotorMat);
      treadMesh.castShadow = true;
      rimMesh.castShadow = true;
      wheelGroup.add(treadMesh, sideMesh, rimMesh, rotorMesh);
      detail.push(sideMesh, rotorMesh);
      if (x < 0) wheelGroup.rotation.y = Math.PI;
      spin.add(wheelGroup);

      const caliper = new THREE.Mesh(front ? calGeoF : calGeoR, calMat);
      caliper.position.set(Math.sign(x) * wParts.xRotor, 0, 0);
      if (front) caliper.rotation.y = Math.PI;
      pivot.add(caliper); detail.push(caliper);

      tilt.add(pivot);
      wheels.push({ pivot, spin, front });
    }

    // 氮气火焰 (按车型排气点位置放置)
    const flames = [];
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x3f8fe0, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xbfe6ff, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const exPts = spec.exhaustPts || [[-0.50, 0.39, -2.33], [0.50, 0.39, -2.33]];
    for (const [ex, ey, ez] of exPts) {
      const f = new THREE.Mesh(S.flameGeo, flameMat);
      f.position.set(ex, ey, ez); f.visible = false; tilt.add(f);
      const f2 = new THREE.Mesh(S.flameGeo, innerMat);
      f2.position.set(ex, ey, ez); f2.scale.set(0.5, 0.5, 0.6); f2.visible = false; tilt.add(f2);
      flames.push(f, f2);
    }

    // 护盾泡泡
    const shield = new THREE.Mesh(S.shieldGeo, shieldMaterial());
    const shS = spec.shieldScale || [1.78, 1.25, 3.08];
    shield.scale.set(shS[0], shS[1], shS[2]);
    shield.position.set(0, 0.85, 0);
    shield.visible = false; shield.renderOrder = 14; shield.frustumCulled = false;
    tilt.add(shield);

    const rDef = spec.wheelDefs.find(d => !d[3]) || [-0.955, 0.38, -1.34];
    const rearAxle = { lat: Math.abs(rDef[0]), back: rDef[2] };

    let lodFar = false;
    return {
      group, tilt, wheels, flames, paint, shield,
      exhaustPts: exPts, rearAxle, modelId: resolvedId,
      /** 远近细节切换(只在状态改变时遍历) */
      setLod(far) {
        if (far === lodFar) return;
        lodFar = far;
        for (let i = 0; i < detail.length; i++) detail[i].visible = !far;
      },
      setBrake(on) {
        tailMat.color.setHex(on ? 0xff3824 : 0x990c0c);
        tailMat.emissiveIntensity = on ? 3.2 : 0.9;
      },
      dispose() {
        group.traverse(o => {
          if (!o.isMesh) return;
          if (!sharedGeos.has(o.geometry)) o.geometry.dispose();
          const m = o.material;
          if (!sharedMats.has(m) && m !== flameMat && m !== innerMat && m !== numMat) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        });
        numTex.dispose();
        numMat.dispose();
        flameMat.dispose();
        innerMat.dispose();
      }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
