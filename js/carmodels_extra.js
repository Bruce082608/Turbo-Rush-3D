/* ============================================================
 *  扩展高精度赛车模型库:
 *  - f1     : 幻影 F1 (开轮单座方程式 + 三片式前翼 + 外露推杆悬挂 + Halo + DRS尾翼)
 *  - lmp    : 星穹 LMP1 (勒芒原型车 + 高耸前轮眉 + 水滴座舱 + 贯通鲨鱼鳍 + 刀锋贯穿尾灯)
 *  - muscle : 狂飙 GT500 (宽体美式肌肉 + 外露机械增压鼓包 + 四圆天使眼 + 三联竖条尾灯)
 *  - rally  : 极地 WRC (宽体拉力钢炮 + 鼻锥四圆射灯组 + 双层拉力尾翼 + 红色挡泥板 + 防滚架)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const U = G.Utils;
  const K = G.CarModelKit;
  if (!K) return;

  const {
    mergeAndDispose, boxAt, cylAt, extrudeShapeX,
    loftSections, buildFenderFlare, mirrorX, registerModel
  } = K;

  /* ============================================================
   *  2. 幻影 F1 方程式 (VORTEX F1)
   * ============================================================ */
  function buildF1Spec() {
    const paintParts = [];
    {
      // 细长锥形前鼻锥 + 单体壳座舱前段 (z: 2.44 -> 0.46)
      paintParts.push(loftSections([
        [[-0.08, 0.34, 2.44], [0.08, 0.34, 2.44], [0.09, 0.25, 2.42], [-0.09, 0.25, 2.42]],
        [[-0.14, 0.45, 2.02], [0.14, 0.45, 2.02], [0.16, 0.30, 2.02], [-0.16, 0.30, 2.02]],
        [[-0.20, 0.56, 1.48], [0.20, 0.56, 1.48], [0.22, 0.33, 1.48], [-0.22, 0.33, 1.48]],
        [[-0.27, 0.68, 0.92], [0.27, 0.68, 0.92], [0.28, 0.28, 0.92], [-0.28, 0.28, 0.92]],
        [[-0.33, 0.72, 0.48], [0.33, 0.72, 0.48], [0.34, 0.22, 0.48], [-0.34, 0.22, 0.48]]
      ], true));

      // 座舱两侧加高护肩围壁 (留出中间开放式驾驶舱)
      for (const wp of mirrorX(() => loftSections([
        [[0.26, 0.72, 0.50], [0.34, 0.72, 0.50], [0.35, 0.22, 0.50], [0.25, 0.22, 0.50]],
        [[0.28, 0.77, 0.02], [0.37, 0.76, 0.02], [0.37, 0.22, 0.02], [0.25, 0.22, 0.02]],
        [[0.25, 0.84, -0.38], [0.35, 0.82, -0.38], [0.34, 0.22, -0.38], [0.22, 0.22, -0.38]]
      ], true))) paintParts.push(wp);

      // 发动机舱主罩 + 顶置进气箱 + 可乐瓶收腰尾部 (z: -0.36 -> -2.06)
      paintParts.push(loftSections([
        [[-0.18, 1.12, -0.36], [0.18, 1.12, -0.36], [0.35, 0.76, -0.36], [-0.35, 0.76, -0.36]],
        [[-0.16, 1.14, -0.78], [0.16, 1.14, -0.78], [0.33, 0.62, -0.78], [-0.33, 0.62, -0.78]],
        [[-0.11, 0.96, -1.32], [0.11, 0.96, -1.32], [0.26, 0.44, -1.32], [-0.26, 0.44, -1.32]],
        [[-0.08, 0.74, -1.78], [0.08, 0.74, -1.78], [0.18, 0.38, -1.78], [-0.18, 0.38, -1.78]],
        [[-0.07, 0.62, -2.08], [0.07, 0.62, -2.08], [0.12, 0.44, -2.08], [-0.12, 0.44, -2.08]]
      ], true));

      // 发动机罩下半主体
      paintParts.push(loftSections([
        [[-0.35, 0.78, -0.36], [0.35, 0.78, -0.36], [0.36, 0.20, -0.36], [-0.36, 0.20, -0.36]],
        [[-0.33, 0.64, -0.82], [0.33, 0.64, -0.82], [0.34, 0.20, -0.82], [-0.34, 0.20, -0.82]],
        [[-0.25, 0.48, -1.36], [0.25, 0.48, -1.36], [0.26, 0.22, -1.36], [-0.26, 0.22, -1.36]],
        [[-0.16, 0.48, -1.86], [0.16, 0.48, -1.86], [0.16, 0.28, -1.86], [-0.16, 0.28, -1.86]]
      ], true));

      // 侧箱 Undercut 雕塑化进气侧翼 (z: 0.44 -> -1.52)
      for (const sp of mirrorX(() => loftSections([
        [[0.34, 0.66, 0.42], [0.72, 0.64, 0.42], [0.70, 0.24, 0.42], [0.32, 0.20, 0.42]],
        [[0.33, 0.67, 0.08], [0.76, 0.62, 0.08], [0.71, 0.22, 0.08], [0.32, 0.18, 0.08]],
        [[0.31, 0.62, -0.45], [0.71, 0.56, -0.45], [0.64, 0.20, -0.45], [0.30, 0.18, -0.45]],
        [[0.26, 0.54, -0.98], [0.54, 0.47, -0.98], [0.46, 0.20, -0.98], [0.24, 0.18, -0.98]],
        [[0.18, 0.46, -1.52], [0.34, 0.40, -1.52], [0.30, 0.21, -1.52], [0.16, 0.20, -1.52]]
      ], true))) paintParts.push(sp);

      // 引擎盖背部鲨鱼鳍
      paintParts.push(loftSections([
        [[-0.016, 1.14, -0.72], [0.016, 1.14, -0.72], [0.020, 0.92, -0.72], [-0.020, 0.92, -0.72]],
        [[-0.015, 1.08, -1.30], [0.015, 1.08, -1.30], [0.020, 0.82, -1.30], [-0.020, 0.82, -1.30]],
        [[-0.014, 0.92, -1.92], [0.014, 0.92, -1.92], [0.018, 0.64, -1.92], [-0.018, 0.64, -1.92]]
      ], true));

      // 后视镜壳 & 前后翼端板车漆饰面
      for (const sx of [-1, 1]) {
        paintParts.push(boxAt(0.14, 0.055, 0.085, sx * 0.56, 0.78, 0.44, 0, sx * -0.15));
        paintParts.push(boxAt(0.022, 0.22, 0.34, sx * 0.99, 0.27, 2.26));
        paintParts.push(boxAt(0.022, 0.38, 0.42, sx * 0.79, 0.94, -2.14, 0.08));
      }
    }
    const paintGeo = mergeAndDispose(paintParts);

    // ---- 碳纤维件 (三片式前翼 + 底盘文丘里地板 + 外露推杆双叉臂 + Halo + DRS双层尾翼 + T-Cam) ----
    const carbonParts = [];
    {
      // 三片式层级前翼 + 鼻锥垂吊支架 + 端板底裙
      carbonParts.push(boxAt(1.94, 0.024, 0.24, 0, 0.155, 2.38));
      carbonParts.push(boxAt(1.90, 0.022, 0.18, 0, 0.195, 2.24, 0.20));
      carbonParts.push(boxAt(1.84, 0.020, 0.14, 0, 0.245, 2.12, 0.32));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.024, 0.15, 0.22, sx * 0.11, 0.24, 2.26, 0.12));
        carbonParts.push(boxAt(0.026, 0.26, 0.44, sx * 0.97, 0.26, 2.26));
        carbonParts.push(boxAt(0.10, 0.020, 0.42, sx * 0.93, 0.15, 2.26));
      }

      // 全覆盖低矮碳纤维地板 + 侧箱导流破风片 Bargeboards
      carbonParts.push(boxAt(1.64, 0.028, 2.34, 0, 0.145, -0.52));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.024, 0.20, 0.46, sx * 0.82, 0.24, 0.56, 0, sx * 0.14));
        carbonParts.push(boxAt(0.14, 0.022, 0.36, sx * 0.78, 0.36, 0.48, 0.10, 0, sx * -0.15));
        carbonParts.push(boxAt(0.024, 0.14, 1.50, sx * 0.81, 0.21, -0.58));
      }

      // 外露碳纤维双叉臂悬挂 + 推杆 Pushrod + 轮内刹车散热风道
      for (const sx of [-1, 1]) {
        // 前悬架 (连接车身 z~1.48 与前轮 z=1.56, x=±0.98)
        carbonParts.push(boxAt(0.62, 0.018, 0.068, sx * 0.52, 0.44, 1.62, 0, sx * -0.18, sx * -0.05));
        carbonParts.push(boxAt(0.62, 0.018, 0.068, sx * 0.52, 0.44, 1.44, 0, sx *  0.22, sx * -0.05));
        carbonParts.push(boxAt(0.62, 0.018, 0.068, sx * 0.52, 0.25, 1.60, 0, sx * -0.15, sx *  0.04));
        carbonParts.push(boxAt(0.62, 0.018, 0.068, sx * 0.52, 0.25, 1.42, 0, sx *  0.20, sx *  0.04));
        carbonParts.push(cylAt(0.014, 0.014, 0.66, 8, sx * 0.52, 0.41, 1.54, 0, 0, sx * 1.24)); // 前推杆
        carbonParts.push(boxAt(0.05, 0.24, 0.22, sx * 0.78, 0.365, 1.56)); // 前刹车导管

        // 后悬架 (连接变速箱 z~-1.36 与后轮 z=-1.42, x=±0.97)
        carbonParts.push(boxAt(0.62, 0.020, 0.072, sx * 0.52, 0.46, -1.30, 0, sx * -0.18, sx * -0.04));
        carbonParts.push(boxAt(0.62, 0.020, 0.072, sx * 0.52, 0.46, -1.52, 0, sx *  0.18, sx * -0.04));
        carbonParts.push(boxAt(0.62, 0.020, 0.072, sx * 0.52, 0.27, -1.32, 0, sx * -0.15, sx *  0.05));
        carbonParts.push(boxAt(0.62, 0.020, 0.072, sx * 0.52, 0.27, -1.50, 0, sx *  0.15, sx *  0.05));
        carbonParts.push(cylAt(0.015, 0.015, 0.66, 8, sx * 0.52, 0.42, -1.42, 0, 0, sx * 1.24)); // 后推杆
        carbonParts.push(boxAt(0.05, 0.26, 0.24, sx * 0.75, 0.380, -1.42)); // 后刹车导管

        // 后视镜支架
        carbonParts.push(boxAt(0.18, 0.018, 0.032, sx * 0.44, 0.75, 0.44, 0, 0, sx * 0.24));
      }

      // 标志性 Halo 座舱保护环 (前中央立柱 + 左右环绕弧臂)
      carbonParts.push(boxAt(0.036, 0.20, 0.046, 0, 0.78, 0.38, -0.45));
      for (const hl of mirrorX(() => loftSections([
        [[0.00, 0.90, 0.34], [0.045, 0.90, 0.34], [0.045, 0.85, 0.34], [0.00, 0.85, 0.34]],
        [[0.22, 0.90, 0.14], [0.275, 0.90, 0.14], [0.275, 0.85, 0.14], [0.22, 0.85, 0.14]],
        [[0.27, 0.89, -0.14], [0.325, 0.89, -0.14], [0.325, 0.84, -0.14], [0.27, 0.84, -0.14]],
        [[0.23, 0.86, -0.42], [0.285, 0.86, -0.42], [0.285, 0.81, -0.42], [0.23, 0.81, -0.42]]
      ], true))) carbonParts.push(hl);

      // 顶置车载 T-Cam 摄像机
      carbonParts.push(boxAt(0.04, 0.09, 0.07, 0, 1.18, -0.52));
      carbonParts.push(boxAt(0.32, 0.032, 0.06, 0, 1.23, -0.52));

      // 双层 DRS 尾翼 + 中央天鹅颈主柱 + 下梁翼 + 大端板
      const wingMain = new THREE.Shape();
      wingMain.moveTo(0.20, 0.02);
      wingMain.quadraticCurveTo(0.0, 0.05, -0.22, 0.09);
      wingMain.lineTo(-0.23, 0.065);
      wingMain.quadraticCurveTo(0.0, 0.008, 0.20, 0.0);
      wingMain.closePath();
      const mainWing = extrudeShapeX(wingMain, 1.54, 0.006, 0.006, 2, 0);
      mainWing.translate(0, 1.00, -2.14);
      carbonParts.push(mainWing);

      carbonParts.push(boxAt(1.54, 0.024, 0.14, 0, 1.13, -2.24, 0.28)); // 上层 DRS 襟翼
      carbonParts.push(boxAt(1.10, 0.024, 0.18, 0, 0.61, -2.12, 0.12)); // 下梁翼 Beam Wing
      carbonParts.push(boxAt(0.034, 0.44, 0.18, 0, 0.84, -2.04, -0.22)); // 中央天鹅颈主柱
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.028, 0.56, 0.52, sx * 0.77, 0.90, -2.14, 0.06));
      }

      // 尾部 5 道文丘里扩散器
      carbonParts.push(boxAt(1.06, 0.03, 0.42, 0, 0.16, -2.12, -0.18));
      for (const fx of [-0.44, -0.22, 0, 0.22, 0.44]) {
        carbonParts.push(boxAt(0.024, 0.22, 0.40, fx, 0.24, -2.14, -0.14));
      }
    }
    const carbonGeo = mergeAndDispose(carbonParts);

    // ---- 深色舱体 + 车手头盔 + F1 矩形方向盘 + 进气黑腔 ----
    const darkParts = [];
    {
      darkParts.push(U.colorize(boxAt(0.46, 0.28, 0.96, 0, 0.34, 0.04), 0x111318, 0));
      // 矩形碳纤维 F1 方向盘
      darkParts.push(U.colorize(boxAt(0.24, 0.13, 0.03, 0, 0.67, 0.24, 0.24), 0x1b1e24, 0));
      darkParts.push(U.colorize(boxAt(0.04, 0.02, 0.04, -0.05, 0.68, 0.225, 0.24), 0xe6392e, 0));
      darkParts.push(U.colorize(boxAt(0.04, 0.02, 0.04,  0.05, 0.68, 0.225, 0.24), 0x26a6ff, 0));

      // 车手头盔与防火肩垫
      const helmet = new THREE.SphereGeometry(0.142, 16, 12);
      helmet.scale(0.95, 1.05, 1.12);
      helmet.translate(0, 0.83, -0.10);
      darkParts.push(U.colorize(helmet, 0xf2f4f8, 0));
      darkParts.push(U.colorize(boxAt(0.32, 0.14, 0.24, 0, 0.66, -0.12), 0x191c22, 0));

      // 侧箱散热器口黑腔 + 顶置进气口黑腔
      for (const sx of [-1, 1]) {
        darkParts.push(U.colorize(boxAt(0.32, 0.34, 0.08, sx * 0.51, 0.44, 0.40), 0x08090c, 0));
      }
      darkParts.push(U.colorize(boxAt(0.24, 0.18, 0.10, 0, 1.02, -0.35), 0x08090c, 0));
    }
    const darkGeo = mergeAndDispose(darkParts);

    // ---- 玻璃 (头盔深色护目镜 + 驾驶舱小风挡) ----
    const glassParts = [
      boxAt(0.23, 0.068, 0.10, 0, 0.85, 0.015),
      boxAt(0.34, 0.06, 0.14, 0, 0.74, 0.46, 0.62)
    ];
    const glassGeo = mergeAndDispose(glassParts);

    // ---- 金属件 (中置高耸烧蓝钛合金主排气管 + 双废气管 + 拉杆) ----
    const metalParts = [];
    {
      metalParts.push(U.colorize(cylAt(0.064, 0.064, 0.20, 16, 0, 0.52, -2.18, Math.PI / 2, 0, 0, true), 0xc8d0da, 0));
      metalParts.push(U.colorize(cylAt(0.065, 0.065, 0.04, 16, 0, 0.52, -2.26, Math.PI / 2, 0, 0, true), 0x5c82c8, 0));
      metalParts.push(U.colorize(cylAt(0.052, 0.052, 0.18, 12, 0, 0.52, -2.19, Math.PI / 2, 0, 0, true), 0x0e1013, 0));
      for (const sx of [-0.085, 0.085]) {
        metalParts.push(U.colorize(cylAt(0.022, 0.022, 0.16, 10, sx, 0.50, -2.16, Math.PI / 2, 0, 0, true), 0xb8c2ce, 0));
      }
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(boxAt(0.11, 0.05, 0.01, sx * 0.56, 0.78, 0.398, 0, sx * -0.15), 0xd4dce6, 0));
      }
    }
    const metalGeo = mergeAndDispose(metalParts);

    // ---- 灯光 (鼻锥纤细灯带 + FIA 领航刹车雨灯 + 尾翼端板竖向 LED 刹车条) ----
    const headGeo = mergeAndDispose([
      boxAt(0.08, 0.018, 0.16, -0.09, 0.40, 2.18, -0.18),
      boxAt(0.08, 0.018, 0.16,  0.09, 0.40, 2.18, -0.18)
    ]);
    const tailGeo = mergeAndDispose([
      boxAt(0.055, 0.15, 0.045, 0, 0.34, -2.32),
      boxAt(0.024, 0.36, 0.04, -0.785, 0.90, -2.28),
      boxAt(0.024, 0.36, 0.04,  0.785, 0.90, -2.28)
    ]);

    // ---- 赛车拉花条纹 ----
    const stripeGeo = mergeAndDispose([
      boxAt(0.08, 0.008, 1.45, 0, 0.55, 1.50, 0.22),
      boxAt(0.06, 0.008, 1.15, 0, 1.07, -1.16, -0.22)
    ]);

    return {
      paintGeo, carbonGeo, darkGeo, grilleGeo: null, metalGeo, glassGeo, headGeo, tailGeo, stripeGeo,
      frontWheelSpec: { R: 0.365, width: 0.345, rimR: 0.240, dish: 0.085, rotorR: 0.175, rimStyle: 'formula' },
      rearWheelSpec:  { R: 0.380, width: 0.410, rimR: 0.245, dish: 0.115, rotorR: 0.178, rimStyle: 'formula' },
      wheelDefs: [
        [-0.98, 0.365,  1.56, true],
        [ 0.98, 0.365,  1.56, true],
        [-0.97, 0.380, -1.42, false],
        [ 0.97, 0.380, -1.42, false]
      ],
      exhaustPts: [[0, 0.52, -2.28]],
      decalPlacements: [
        { pos: [0, 0.585, 1.42], rot: [-Math.PI / 2 + 0.22, 0, 0], size: 0.38 },
        { pos: [-0.67, 0.44, -0.32], rot: [0, -Math.PI / 2, 0], size: 0.36 },
        { pos: [ 0.67, 0.44, -0.32], rot: [0,  Math.PI / 2, 0], size: 0.36 }
      ],
      aoSize: [2.55, 5.25],
      shieldScale: [1.80, 1.18, 3.12]
    };
  }
  registerModel('f1', buildF1Spec);

  /* ============================================================
   *  3. 星穹 LMP1 勒芒原型超跑 (NOVA LMP1)
   * ============================================================ */
  function buildLmpSpec() {
    const paintParts = [];
    {
      // 左右独立高耸 Pontoon 宽体轮眉舱 (中间留出深邃下沉鼻锥与水滴窄座舱)
      const bev = 0.042;
      const rF = 0.445 + bev, rR = 0.455 + bev;
      const aF = Math.asin((0.370 - 0.20) / rF);
      const aR = Math.asin((0.380 - 0.20) / rR);
      const podShape = new THREE.Shape();
      podShape.moveTo(-2.14, 0.24);
      podShape.lineTo(-1.36 - Math.cos(aR) * rR, 0.20);
      podShape.absarc(-1.36, 0.380, rR, Math.PI + aR, -aR, true);
      podShape.lineTo(1.42 - Math.cos(aF) * rF, 0.20);
      podShape.absarc(1.42, 0.370, rF, Math.PI + aF, -aF, true);
      podShape.lineTo(2.26, 0.22);
      podShape.lineTo(2.38, 0.34);
      podShape.lineTo(2.34, 0.54);
      podShape.lineTo(2.04, 0.78);
      podShape.lineTo(1.52, 0.87);
      podShape.lineTo(0.88, 0.80);
      podShape.lineTo(0.32, 0.64);
      podShape.lineTo(-0.56, 0.66);
      podShape.lineTo(-1.12, 0.88);
      podShape.lineTo(-1.66, 0.90);
      podShape.lineTo(-2.22, 0.78);
      podShape.lineTo(-2.30, 0.50);
      podShape.closePath();

      for (const pod of mirrorX(() => extrudeShapeX(podShape, 0.44, bev, 0.040, 3, 0.71))) {
        paintParts.push(pod);
      }

      // 下沉式中央鼻锥 & 底盘脊梁 (位于左右前 Pontoon 之间)
      paintParts.push(loftSections([
        [[-0.36, 0.42, 2.38], [0.36, 0.42, 2.38], [0.40, 0.24, 2.34], [-0.40, 0.24, 2.34]],
        [[-0.42, 0.58, 1.72], [0.42, 0.58, 1.72], [0.46, 0.24, 1.72], [-0.46, 0.24, 1.72]],
        [[-0.44, 0.72, 0.98], [0.44, 0.72, 0.98], [0.48, 0.26, 0.98], [-0.48, 0.26, 0.98]],
        [[-0.42, 0.78, 0.54], [0.42, 0.78, 0.54], [0.46, 0.28, 0.54], [-0.46, 0.28, 0.54]]
      ], true));

      // 窄水滴战斗机式车顶 + 尾部脊梁 (z: 0.16 -> -2.26)
      paintParts.push(loftSections([
        [[-0.34, 1.21, 0.18], [0.34, 1.21, 0.18], [0.40, 1.13, 0.18], [-0.40, 1.13, 0.18]],
        [[-0.33, 1.24, -0.26], [0.33, 1.24, -0.26], [0.39, 1.12, -0.26], [-0.39, 1.12, -0.26]],
        [[-0.28, 1.16, -0.78], [0.28, 1.16, -0.78], [0.38, 0.88, -0.78], [-0.38, 0.88, -0.78]],
        [[-0.24, 0.92, -1.46], [0.24, 0.92, -1.46], [0.48, 0.64, -1.46], [-0.48, 0.64, -1.46]],
        [[-0.20, 0.80, -2.22], [0.20, 0.80, -2.22], [0.48, 0.44, -2.22], [-0.48, 0.44, -2.22]]
      ], true));

      // 标志性贯通式勒芒大鲨鱼鳍背脊 (连接车顶与尾翼)
      paintParts.push(loftSections([
        [[-0.022, 1.25, -0.58], [0.022, 1.25, -0.58], [0.028, 0.96, -0.58], [-0.028, 0.96, -0.58]],
        [[-0.020, 1.20, -1.28], [0.020, 1.20, -1.28], [0.026, 0.82, -1.28], [-0.026, 0.82, -1.28]],
        [[-0.018, 1.08, -2.14], [0.018, 1.08, -2.14], [0.024, 0.76, -2.14], [-0.024, 0.76, -2.14]]
      ], true));

      // 宽体前后轮眉
      for (const fl of mirrorX(() => buildFenderFlare(1.42, 0.370, 0.450, 0.545, 0.86, 1.03, -0.32, Math.PI + 0.30, 18))) paintParts.push(fl);
      for (const rl of mirrorX(() => buildFenderFlare(-1.36, 0.380, 0.460, 0.565, 0.87, 1.07, -0.32, Math.PI + 0.32, 18))) paintParts.push(rl);

      // 外后视镜 & 尾翼端板外饰板
      for (const sx of [-1, 1]) {
        paintParts.push(boxAt(0.14, 0.065, 0.16, sx * 0.90, 0.82, 0.56, 0, sx * -0.14));
        paintParts.push(boxAt(0.024, 0.32, 0.46, sx * 0.995, 0.98, -2.16, 0.06));
      }
    }
    const paintGeo = mergeAndDispose(paintParts);

    // ---- 碳纤维件 (前唇风刀 + 轮拱百叶减压孔 + 下切裙边 + 耐力赛低位大尾翼 + 6鳍扩散器) ----
    const carbonParts = [];
    {
      carbonParts.push(boxAt(1.96, 0.036, 0.44, 0, 0.15, 2.32));
      carbonParts.push(boxAt(1.76, 0.032, 0.14, 0, 0.15, 2.50));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.032, 0.14, 0.38, sx * 0.97, 0.21, 2.30));
        carbonParts.push(boxAt(0.14, 0.022, 0.24, sx * 0.97, 0.34, 2.22, 0.12, sx * -0.18, sx * -0.20));
        // 侧底裙与空力通道立片
        carbonParts.push(boxAt(0.18, 0.035, 1.98, sx * 0.90, 0.16, 0.02));
        carbonParts.push(boxAt(0.028, 0.20, 0.62, sx * 0.66, 0.26, 0.05));
        // 前翼子板顶部 5 道防抬升百叶散热孔
        for (let i = 0; i < 5; i++) {
          carbonParts.push(boxAt(0.24, 0.022, 0.065, sx * 0.72, 0.865, 1.66 - i * 0.12, 0.22));
        }
        // 后引擎百叶口
        for (let i = 0; i < 4; i++) {
          carbonParts.push(boxAt(0.32, 0.022, 0.08, sx * 0.50, 0.86 - i * 0.025, -1.24 - i * 0.16, -0.26));
        }
        carbonParts.push(boxAt(0.08, 0.028, 0.04, sx * 0.86, 0.78, 0.56, 0, 0, sx * 0.32)); // 镜臂
      }

      // 勒芒低矮宽幅耐力尾翼 + 双天鹅颈支架 + 包覆端板
      const wingFoil = new THREE.Shape();
      wingFoil.moveTo(0.22, 0.02);
      wingFoil.quadraticCurveTo(0.0, 0.05, -0.24, 0.085);
      wingFoil.lineTo(-0.25, 0.065);
      wingFoil.quadraticCurveTo(0.0, 0.01, 0.22, 0.0);
      wingFoil.closePath();
      const wing = extrudeShapeX(wingFoil, 1.96, 0.008, 0.008, 2, 0);
      wing.translate(0, 1.06, -2.18);
      carbonParts.push(wing);
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.036, 0.32, 0.16, sx * 0.42, 0.96, -2.04, -0.26));
        carbonParts.push(boxAt(0.036, 0.08, 0.22, sx * 0.42, 1.11, -2.14, 0.16));
        carbonParts.push(boxAt(0.032, 0.44, 0.54, sx * 0.98, 0.96, -2.16, 0.06));
      }

      // 6 鳍深邃后扩散器
      carbonParts.push(boxAt(1.76, 0.036, 0.40, 0, 0.17, -2.18, -0.18));
      for (const fx of [-0.72, -0.43, -0.14, 0.14, 0.43, 0.72]) {
        carbonParts.push(boxAt(0.030, 0.24, 0.40, fx, 0.25, -2.20, -0.14));
      }
    }
    const carbonGeo = mergeAndDispose(carbonParts);

    // ---- 深色舱体 + 轮拱内衬 + 双叉臂 + 座舱剪影 ----
    const darkParts = [];
    {
      darkParts.push(U.colorize(boxAt(1.00, 0.34, 4.05, 0, 0.33, 0.02), 0x111317, 0));
      for (const [z, y, r, w] of [[1.42, 0.370, 0.440, 0.36], [-1.36, 0.380, 0.448, 0.40]]) {
        for (const sx of [-1, 1]) {
          const liner = new THREE.CylinderGeometry(r, r, w, 20, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
          liner.rotateZ(Math.PI / 2);
          liner.translate(sx * 0.78, y, z);
          darkParts.push(U.colorize(liner, 0x0c0d10, 0));
        }
      }
      for (const [z, y, xOut] of [[1.42, 0.370, 0.84], [-1.36, 0.380, 0.86]]) {
        for (const sx of [-1, 1]) {
          darkParts.push(U.colorize(boxAt(0.36, 0.024, 0.042, sx * (xOut - 0.18), y - 0.06, z + 0.05, 0, sx * 0.20, sx * -0.05), 0x1d2026, 0));
          darkParts.push(U.colorize(boxAt(0.36, 0.024, 0.038, sx * (xOut - 0.18), y + 0.07, z - 0.05, 0, sx * -0.18, sx * 0.07), 0x1d2026, 0));
        }
      }
      // 战斗机座舱仪表台与中置/偏置碳纤桶椅
      darkParts.push(U.colorize(boxAt(0.68, 0.14, 0.38, 0, 0.80, 0.30, 0.18), 0x16181e, 0));
      darkParts.push(U.colorize(boxAt(0.34, 0.40, 0.10, 0, 0.92, -0.32, -0.26), 0x1a1c22, 0));
      darkParts.push(U.colorize(boxAt(0.20, 0.16, 0.09, 0, 1.12, -0.38, -0.14), 0xb01b1b, 0));
      darkParts.push(U.colorize(boxAt(1.88, 0.22, 0.06, 0, 0.64, -2.28), 0x121418, 0));
    }
    const darkGeo = mergeAndDispose(darkParts);

    // ---- 进气格栅 ----
    const grilleGeo = mergeAndDispose([
      boxAt(0.84, 0.14, 0.02, 0, 0.24, 2.36, 0.12),
      boxAt(1.62, 0.14, 0.02, 0, 0.56, -2.30)
    ]);

    // ---- 金属件 (高位双出烧蓝排气 + 拉杆 + 拖车环) ----
    const metalParts = [];
    {
      for (const ex of [-0.28, 0.28]) {
        metalParts.push(U.colorize(cylAt(0.058, 0.058, 0.18, 16, ex, 0.78, -2.22, Math.PI / 2, 0, 0, true), 0xc8d0da, 0));
        metalParts.push(U.colorize(cylAt(0.059, 0.059, 0.036, 16, ex, 0.78, -2.29, Math.PI / 2, 0, 0, true), 0x5c82c8, 0));
        metalParts.push(U.colorize(cylAt(0.048, 0.048, 0.16, 12, ex, 0.78, -2.23, Math.PI / 2, 0, 0, true), 0x0e1013, 0));
      }
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(cylAt(0.008, 0.008, 0.20, 8, sx * 0.44, 0.22, 2.40, -0.25), 0xdde3ec, 0));
        metalParts.push(U.colorize(boxAt(0.11, 0.05, 0.01, sx * 0.90, 0.82, 0.478, 0, sx * -0.14), 0xcfd6e0, 0));
      }
      const towF = new THREE.TorusGeometry(0.040, 0.010, 8, 16);
      towF.rotateX(Math.PI / 2); towF.translate(0.32, 0.20, 2.46);
      metalParts.push(U.colorize(towF, 0xd81f1f, 0));
    }
    const metalGeo = mergeAndDispose(metalParts);

    // ---- 战斗机水滴座舱玻璃罩 ----
    const glassGeo = mergeAndDispose([
      loftSections([
        [[-0.32, 0.75, 0.92], [0.32, 0.75, 0.92], [0.36, 0.68, 0.92], [-0.36, 0.68, 0.92]],
        [[-0.36, 1.15, 0.30], [0.36, 1.15, 0.30], [0.42, 0.74, 0.30], [-0.42, 0.74, 0.30]],
        [[-0.34, 1.20, -0.14], [0.34, 1.20, -0.14], [0.42, 0.76, -0.14], [-0.42, 0.76, -0.14]],
        [[-0.28, 1.14, -0.68], [0.28, 1.14, -0.68], [0.38, 0.80, -0.68], [-0.38, 0.80, -0.68]]
      ], true)
    ]);

    // ---- 灯光 (竖向双刀锋耐久前大灯 + 贯穿式 razor LED 尾灯) ----
    const headParts = [];
    for (const sx of [-1, 1]) {
      headParts.push(boxAt(0.042, 0.16, 0.14, sx * 0.67, 0.56, 2.26, -0.24));
      headParts.push(boxAt(0.036, 0.14, 0.14, sx * 0.76, 0.54, 2.22, -0.24));
      headParts.push(boxAt(0.16, 0.022, 0.08, sx * 0.71, 0.63, 2.22, -0.18));
    }
    const headGeo = mergeAndDispose(headParts);

    const tailGeo = mergeAndDispose([
      boxAt(1.90, 0.028, 0.04, 0, 0.71, -2.32),
      boxAt(0.38, 0.024, 0.04, -0.68, 0.65, -2.32),
      boxAt(0.38, 0.024, 0.04,  0.68, 0.65, -2.32),
      boxAt(0.07, 0.08, 0.04, 0, 0.28, -2.35)
    ]);

    // ---- 赛车条纹 ----
    const stripeGeo = mergeAndDispose([
      boxAt(0.09, 0.006, 1.10, -0.08, 0.60, 1.62, 0.25),
      boxAt(0.09, 0.006, 1.10,  0.08, 0.60, 1.62, 0.25),
      boxAt(0.08, 0.006, 0.74, -0.07, 1.21, -0.16, -0.05),
      boxAt(0.08, 0.006, 0.74,  0.07, 1.21, -0.16, -0.05)
    ]);

    return {
      paintGeo, carbonGeo, darkGeo, grilleGeo, metalGeo, glassGeo, headGeo, tailGeo, stripeGeo,
      frontWheelSpec: { R: 0.370, width: 0.310, rimR: 0.250, dish: 0.095, rotorR: 0.186, rimStyle: 'mesh' },
      rearWheelSpec:  { R: 0.380, width: 0.360, rimR: 0.255, dish: 0.120, rotorR: 0.182, rimStyle: 'mesh' },
      wheelDefs: [
        [-0.94, 0.370,  1.42, true],
        [ 0.94, 0.370,  1.42, true],
        [-0.96, 0.380, -1.36, false],
        [ 0.96, 0.380, -1.36, false]
      ],
      exhaustPts: [[-0.28, 0.78, -2.31], [0.28, 0.78, -2.31]],
      decalPlacements: [
        { pos: [-0.955, 0.48, 0.10], rot: [0, -Math.PI / 2, 0], size: 0.42 },
        { pos: [ 0.955, 0.48, 0.10], rot: [0,  Math.PI / 2, 0], size: 0.42 },
        { pos: [-0.025, 1.03, -1.35], rot: [0, -Math.PI / 2, 0], size: 0.32 },
        { pos: [ 0.025, 1.03, -1.35], rot: [0,  Math.PI / 2, 0], size: 0.32 }
      ],
      aoSize: [2.58, 5.20],
      shieldScale: [1.80, 1.22, 3.12]
    };
  }
  registerModel('lmp', buildLmpSpec);

  /* ============================================================
   *  4. 狂飙 GT500 宽体美式肌肉 (TITAN V8)
   * ============================================================ */
  function buildMuscleSpec() {
    const paintParts = [];
    {
      // 长车头、直立格栅鼻、宽厚 C 柱快背肌肉车轮廓
      const bev = 0.042;
      const rF = 0.455 + bev, rR = 0.470 + bev;
      const aF = Math.asin((0.380 - 0.24) / rF);
      const aR = Math.asin((0.395 - 0.24) / rR);
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-2.14, 0.28);
      bodyShape.lineTo(-1.34 - Math.cos(aR) * rR, 0.24);
      bodyShape.absarc(-1.34, 0.395, rR, Math.PI + aR, -aR, true);
      bodyShape.lineTo(1.42 - Math.cos(aF) * rF, 0.24);
      bodyShape.absarc(1.42, 0.380, rF, Math.PI + aF, -aF, true);
      bodyShape.lineTo(2.26, 0.26);
      bodyShape.lineTo(2.33, 0.40);
      bodyShape.lineTo(2.30, 0.72);
      bodyShape.lineTo(2.18, 0.80);
      bodyShape.lineTo(1.46, 0.89);
      bodyShape.lineTo(0.56, 0.94);
      bodyShape.lineTo(-0.82, 0.96);
      bodyShape.lineTo(-1.66, 0.97);
      bodyShape.lineTo(-2.22, 0.94);
      bodyShape.lineTo(-2.28, 0.78);
      bodyShape.lineTo(-2.28, 0.44);
      bodyShape.closePath();
      paintParts.push(extrudeShapeX(bodyShape, 1.74, bev, 0.050, 3, 0));

      // 发动机盖中央力量隆起
      paintParts.push(loftSections([
        [[-0.46, 0.82, 2.22], [0.46, 0.82, 2.22], [0.58, 0.74, 2.22], [-0.58, 0.74, 2.22]],
        [[-0.50, 0.94, 1.54], [0.50, 0.94, 1.54], [0.64, 0.84, 1.54], [-0.64, 0.84, 1.54]],
        [[-0.52, 0.97, 0.72], [0.52, 0.97, 0.72], [0.66, 0.88, 0.72], [-0.66, 0.88, 0.72]]
      ], true));

      // 快背车顶 + 厚实肌肉 C 柱飞肩
      paintParts.push(loftSections([
        [[-0.52, 1.35, 0.20], [0.52, 1.35, 0.20], [0.57, 1.30, 0.20], [-0.57, 1.30, 0.20]],
        [[-0.53, 1.38, -0.32], [0.53, 1.38, -0.32], [0.58, 1.32, -0.32], [-0.58, 1.32, -0.32]],
        [[-0.50, 1.31, -0.82], [0.50, 1.31, -0.82], [0.56, 1.25, -0.82], [-0.56, 1.25, -0.82]]
      ], true));

      for (const ap of mirrorX(() => loftSections([
        [[0.62, 0.94, 0.68], [0.69, 0.93, 0.68], [0.66, 0.88, 0.64], [0.59, 0.89, 0.64]],
        [[0.52, 1.34, 0.18], [0.58, 1.33, 0.18], [0.55, 1.28, 0.14], [0.49, 1.29, 0.14]]
      ], true))) paintParts.push(ap);

      for (const cp of mirrorX(() => loftSections([
        [[0.47, 1.33, -0.68], [0.56, 1.31, -0.68], [0.56, 1.04, -0.72], [0.46, 1.06, -0.72]],
        [[0.52, 1.13, -1.32], [0.64, 1.11, -1.32], [0.64, 0.94, -1.32], [0.50, 0.96, -1.32]],
        [[0.58, 0.97, -1.92], [0.72, 0.95, -1.92], [0.72, 0.88, -1.92], [0.56, 0.90, -1.92]]
      ], true))) paintParts.push(cp);

      // 宽体轮眉 & 后翼子板肌肉线条
      for (const fl of mirrorX(() => buildFenderFlare(1.42, 0.380, 0.458, 0.560, 0.87, 1.04, -0.32, Math.PI + 0.30, 18))) paintParts.push(fl);
      for (const rl of mirrorX(() => buildFenderFlare(-1.34, 0.395, 0.472, 0.585, 0.88, 1.10, -0.32, Math.PI + 0.32, 18))) paintParts.push(rl);

      for (const ha of mirrorX(() => loftSections([
        [[0.80, 0.91, -0.22], [0.92, 0.88, -0.22], [0.92, 0.64, -0.22], [0.78, 0.64, -0.22]],
        [[0.82, 0.98, -1.04], [1.04, 0.92, -1.04], [1.05, 0.68, -1.04], [0.80, 0.68, -1.04]],
        [[0.78, 0.98, -1.84], [0.96, 0.92, -1.84], [0.97, 0.72, -1.84], [0.76, 0.72, -1.84]]
      ], true))) paintParts.push(ha);

      // 集成上翘鸭尾扰流板 (Ducktail Spoiler) + 后视镜
      paintParts.push(boxAt(1.76, 0.14, 0.24, 0, 1.01, -2.20, -0.44));
      for (const sx of [-1, 1]) {
        paintParts.push(boxAt(0.14, 0.08, 0.11, sx * 1.00, 0.93, 0.48, 0, sx * -0.10));
      }
    }
    const paintGeo = mergeAndDispose(paintParts);

    // ---- 碳纤维/哑光黑运动套件 (前铲 + 侧裙 + 后风挡百叶窗 + 车尾黑饰板 + 扩散器) ----
    const carbonParts = [];
    {
      carbonParts.push(boxAt(1.94, 0.044, 0.36, 0, 0.19, 2.24));
      carbonParts.push(boxAt(1.78, 0.036, 0.12, 0, 0.19, 2.40));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.036, 0.12, 0.30, sx * 0.96, 0.23, 2.24));
        carbonParts.push(boxAt(0.14, 0.05, 1.88, sx * 0.94, 0.19, 0.04));
        // 前机盖散热百叶 + 侧窗百叶遮罩
        carbonParts.push(boxAt(0.24, 0.025, 0.32, sx * 0.46, 0.94, 1.62, 0.08));
        for (let i = 0; i < 3; i++) {
          carbonParts.push(boxAt(0.03, 0.04, 0.30, sx * 0.62, 1.15 - i * 0.06, -0.96 - i * 0.08, -0.35));
        }
        carbonParts.push(boxAt(0.10, 0.03, 0.04, sx * 0.90, 0.91, 0.50));
      }

      // 标志性 6 层阶梯式后挡风百叶窗 (Rear Window Louvers)
      for (let i = 0; i < 6; i++) {
        carbonParts.push(boxAt(0.92 - i * 0.015, 0.024, 0.13, 0, 1.24 - i * 0.055, -0.84 - i * 0.16, -0.22));
      }

      // 鸭尾顶部黑刃 Gurney Flap + 车尾黑化饰板 + 4 鳍扩散器
      carbonParts.push(boxAt(1.74, 0.045, 0.05, 0, 1.09, -2.28, -0.25));
      carbonParts.push(boxAt(1.76, 0.22, 0.05, 0, 0.74, -2.28));
      carbonParts.push(boxAt(1.66, 0.04, 0.34, 0, 0.21, -2.18, -0.14));
      for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
        carbonParts.push(boxAt(0.035, 0.20, 0.34, fx, 0.27, -2.20, -0.12));
      }
    }
    const carbonGeo = mergeAndDispose(carbonParts);

    // ---- 深色底盘 + 轮拱内衬 + 悬挂 + 座舱 ----
    const darkParts = [];
    {
      darkParts.push(U.colorize(boxAt(1.06, 0.38, 4.10, 0, 0.37, 0.02), 0x121418, 0));
      for (const [z, y, r, w] of [[1.42, 0.380, 0.450, 0.36], [-1.34, 0.395, 0.464, 0.40]]) {
        for (const sx of [-1, 1]) {
          const liner = new THREE.CylinderGeometry(r, r, w, 20, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
          liner.rotateZ(Math.PI / 2);
          liner.translate(sx * 0.80, y, z);
          darkParts.push(U.colorize(liner, 0x0d0e11, 0));
        }
      }
      for (const [z, y, xOut] of [[1.42, 0.380, 0.84], [-1.34, 0.395, 0.86]]) {
        for (const sx of [-1, 1]) {
          darkParts.push(U.colorize(boxAt(0.34, 0.028, 0.046, sx * (xOut - 0.17), y - 0.07, z, 0, sx * 0.16), 0x1d2026, 0));
          darkParts.push(U.colorize(cylAt(0.024, 0.024, 0.28, 8, sx * (xOut - 0.16), y + 0.14, z, 0, 0, sx * 0.20), 0x262a32, 0));
        }
      }
      // 车鼻内腔 & 大灯底槽
      darkParts.push(U.colorize(boxAt(1.76, 0.40, 0.10, 0, 0.54, 2.26), 0x090a0d, 0));
      // 座舱桶椅、三辐深凹方向盘、防滚架
      darkParts.push(U.colorize(boxAt(1.06, 0.14, 0.40, 0, 0.92, 0.34, 0.16), 0x16181e, 0));
      const sw = new THREE.TorusGeometry(0.12, 0.016, 8, 16);
      sw.rotateX(0.32); sw.translate(0.30, 1.00, 0.20);
      darkParts.push(U.colorize(sw, 0x20232a, 0));
      for (const sx of [-0.28, 0.28]) {
        darkParts.push(U.colorize(boxAt(0.34, 0.42, 0.11, sx, 1.05, -0.32, -0.22), 0x1a1c22, 0));
        darkParts.push(U.colorize(boxAt(0.20, 0.17, 0.09, sx, 1.24, -0.37, -0.14), 0xb01b1b, 0));
      }
    }
    const darkGeo = mergeAndDispose(darkParts);

    // ---- 格栅 ----
    const grilleGeo = mergeAndDispose([
      boxAt(1.06, 0.16, 0.02, 0, 0.62, 2.31),
      boxAt(1.36, 0.16, 0.02, 0, 0.35, 2.32, 0.08)
    ]);

    // ---- 金属件 (机盖外露 V8 机械增压进气鼓包 + 三孔红蝶阀 + 四出粗壮排气 + 铬饰框) ----
    const metalParts = [];
    {
      // 外露机械增压器本体 (由机盖中央破孔而出)
      metalParts.push(U.colorize(boxAt(0.46, 0.12, 0.54, 0, 0.97, 1.32, 0.06), 0xb5bec9, 0));
      metalParts.push(U.colorize(boxAt(0.50, 0.04, 0.56, 0, 1.04, 1.32, 0.06), 0x3b4048, 0));
      // 上层抛光镀铬三口进气 Bug-Catcher 勺型罩
      metalParts.push(U.colorize(boxAt(0.44, 0.11, 0.42, 0, 1.11, 1.28, 0.05), 0xe6ecf4, 0));
      // 3 个阳极红进气蝶阀圆片 + 进气黑腔
      for (const vx of [-0.12, 0, 0.12]) {
        metalParts.push(U.colorize(cylAt(0.052, 0.052, 0.04, 14, vx, 1.12, 1.48, Math.PI / 2, 0, 0), 0x101216, 0));
        metalParts.push(U.colorize(cylAt(0.042, 0.042, 0.05, 14, vx, 1.12, 1.49, Math.PI / 2, 0, 0), 0xd81f1f, 0));
      }

      // 前格栅外圈拉丝铝框 & 机盖锁销
      metalParts.push(U.colorize(boxAt(1.74, 0.022, 0.03, 0, 0.72, 2.315), 0xd8dfe8, 0));
      metalParts.push(U.colorize(boxAt(1.74, 0.022, 0.03, 0, 0.49, 2.32), 0xd8dfe8, 0));
      for (const sx of [-0.52, 0.52]) {
        metalParts.push(U.colorize(cylAt(0.024, 0.024, 0.018, 12, sx, 0.87, 2.04), 0xe6ecf4, 0));
      }

      // 四出粗壮肌肉车排气筒
      for (const ex of [-0.64, -0.48, 0.48, 0.64]) {
        metalParts.push(U.colorize(cylAt(0.064, 0.064, 0.18, 16, ex, 0.32, -2.26, Math.PI / 2, 0, 0, true), 0xd2dae4, 0));
        metalParts.push(U.colorize(cylAt(0.065, 0.065, 0.034, 16, ex, 0.32, -2.33, Math.PI / 2, 0, 0, true), 0x5c82c8, 0));
        metalParts.push(U.colorize(cylAt(0.052, 0.052, 0.16, 12, ex, 0.32, -2.27, Math.PI / 2, 0, 0, true), 0x0e1013, 0));
      }
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(boxAt(0.11, 0.06, 0.012, sx * 1.00, 0.93, 0.422, 0, sx * -0.10), 0xcfd6e0, 0));
      }
    }
    const metalGeo = mergeAndDispose(metalParts);

    // ---- 玻璃座舱 ----
    const glassGeo = mergeAndDispose([
      loftSections([
        [[-0.58, 0.92, 0.72], [0.58, 0.92, 0.72], [0.58, 0.88, 0.72], [-0.58, 0.88, 0.72]],
        [[-0.53, 1.32, 0.18], [0.53, 1.32, 0.18], [0.56, 0.93, 0.18], [-0.56, 0.93, 0.18]],
        [[-0.53, 1.35, -0.32], [0.53, 1.35, -0.32], [0.56, 0.94, -0.32], [-0.56, 0.94, -0.32]],
        [[-0.48, 1.24, -0.86], [0.48, 1.24, -0.86], [0.54, 0.95, -0.86], [-0.54, 0.95, -0.86]],
        [[-0.46, 0.98, -1.78], [0.46, 0.98, -1.78], [0.52, 0.95, -1.78], [-0.52, 0.95, -1.78]]
      ], true)
    ]);

    // ---- 灯光 (经典四圆天使眼大灯 + 三联竖条肌肉尾灯) ----
    const headParts = [];
    for (const sx of [-1, 1]) {
      for (const ox of [0.60, 0.75]) {
        const ring = new THREE.TorusGeometry(0.056, 0.012, 8, 18);
        ring.translate(sx * ox, 0.61, 2.30);
        headParts.push(ring);
        headParts.push(cylAt(0.026, 0.026, 0.025, 12, sx * ox, 0.61, 2.29, Math.PI / 2));
      }
      headParts.push(boxAt(0.14, 0.028, 0.03, sx * 0.74, 0.34, 2.32));
    }
    const headGeo = mergeAndDispose(headParts);

    const tailParts = [boxAt(0.64, 0.026, 0.04, 0, 1.07, -2.29)];
    for (const sx of [-1, 1]) {
      for (const bx of [0.50, 0.63, 0.76]) {
        tailParts.push(boxAt(0.056, 0.16, 0.045, sx * bx, 0.74, -2.30));
      }
    }
    const tailGeo = mergeAndDispose(tailParts);

    // ---- 经典 Shelby 双粗赛车条纹 ----
    const stripeGeo = mergeAndDispose([
      boxAt(0.15, 0.006, 0.60, -0.12, 0.87, 1.94, 0.13),
      boxAt(0.15, 0.006, 0.60,  0.12, 0.87, 1.94, 0.13),
      boxAt(0.15, 0.006, 0.90, -0.12, 1.382, -0.12, -0.02),
      boxAt(0.15, 0.006, 0.90,  0.12, 1.382, -0.12, -0.02),
      boxAt(0.15, 0.006, 0.42, -0.12, 0.96, -1.98, 0.03),
      boxAt(0.15, 0.006, 0.42,  0.12, 0.96, -1.98, 0.03)
    ]);

    return {
      paintGeo, carbonGeo, darkGeo, grilleGeo, metalGeo, glassGeo, headGeo, tailGeo, stripeGeo,
      frontWheelSpec: { R: 0.380, width: 0.295, rimR: 0.242, dish: 0.095, rotorR: 0.184, rimStyle: 'star5' },
      rearWheelSpec:  { R: 0.395, width: 0.355, rimR: 0.248, dish: 0.128, rotorR: 0.180, rimStyle: 'star5' },
      wheelDefs: [
        [-0.93, 0.380,  1.42, true],
        [ 0.93, 0.380,  1.42, true],
        [-0.96, 0.395, -1.34, false],
        [ 0.96, 0.395, -1.34, false]
      ],
      exhaustPts: [[-0.56, 0.32, -2.35], [0.56, 0.32, -2.35]],
      decalPlacements: [
        { pos: [-0.925, 0.58, 0.16], rot: [0, -Math.PI / 2, 0], size: 0.50 },
        { pos: [ 0.925, 0.58, 0.16], rot: [0,  Math.PI / 2, 0], size: 0.50 }
      ],
      aoSize: [2.58, 5.15],
      shieldScale: [1.80, 1.26, 3.08]
    };
  }
  registerModel('muscle', buildMuscleSpec);

  /* ============================================================
   *  5. 极地 WRC 拉力钢炮 (STORM WRC)
   * ============================================================ */
  function buildRallySpec() {
    const paintParts = [];
    {
      // 紧凑高顶宽体钢炮车体 + 短悬垂 + 掀背尾门
      const bev = 0.042;
      const rF = 0.450 + bev, rR = 0.450 + bev;
      const aF = Math.asin((0.375 - 0.24) / rF);
      const aR = Math.asin((0.375 - 0.24) / rR);
      const bodyShape = new THREE.Shape();
      bodyShape.moveTo(-2.00, 0.28);
      bodyShape.lineTo(-1.28 - Math.cos(aR) * rR, 0.24);
      bodyShape.absarc(-1.28, 0.375, rR, Math.PI + aR, -aR, true);
      bodyShape.lineTo(1.34 - Math.cos(aF) * rF, 0.24);
      bodyShape.absarc(1.34, 0.375, rF, Math.PI + aF, -aF, true);
      bodyShape.lineTo(2.08, 0.26);
      bodyShape.lineTo(2.18, 0.40);
      bodyShape.lineTo(2.15, 0.68);
      bodyShape.lineTo(1.86, 0.84);
      bodyShape.lineTo(1.18, 0.94);
      bodyShape.lineTo(0.80, 0.96);
      bodyShape.lineTo(-1.44, 0.99);
      bodyShape.lineTo(-2.04, 0.94);
      bodyShape.lineTo(-2.12, 0.72);
      bodyShape.lineTo(-2.12, 0.44);
      bodyShape.closePath();
      paintParts.push(extrudeShapeX(bodyShape, 1.70, bev, 0.048, 3, 0));

      // 高耸宽大温室车顶
      paintParts.push(loftSections([
        [[-0.56, 1.43, 0.32], [0.56, 1.43, 0.32], [0.60, 1.37, 0.32], [-0.60, 1.37, 0.32]],
        [[-0.56, 1.45, -0.45], [0.56, 1.45, -0.45], [0.61, 1.39, -0.45], [-0.61, 1.39, -0.45]],
        [[-0.54, 1.42, -1.48], [0.54, 1.42, -1.48], [0.59, 1.36, -1.48], [-0.59, 1.36, -1.48]]
      ], true));

      // A / B / C 粗壮拉力立柱
      for (const ap of mirrorX(() => loftSections([
        [[0.62, 0.95, 0.86], [0.70, 0.94, 0.86], [0.66, 0.89, 0.80], [0.58, 0.90, 0.80]],
        [[0.55, 1.42, 0.30], [0.62, 1.41, 0.30], [0.58, 1.35, 0.24], [0.51, 1.36, 0.24]]
      ], true))) paintParts.push(ap);

      for (const cp of mirrorX(() => loftSections([
        [[0.54, 1.41, -1.42], [0.62, 1.39, -1.42], [0.64, 1.18, -1.52], [0.54, 1.20, -1.52]],
        [[0.62, 1.00, -1.96], [0.74, 0.98, -1.96], [0.74, 0.90, -1.96], [0.60, 0.92, -1.96]]
      ], true))) paintParts.push(cp);

      // WRC 方盒形宽体箱式翼子板 Blister Fenders + 轮眉
      for (const bf of mirrorX(() => loftSections([
        [[0.82, 0.84, 1.88], [0.98, 0.80, 1.88], [0.99, 0.44, 1.88], [0.80, 0.44, 1.88]],
        [[0.84, 0.92, 1.34], [1.05, 0.87, 1.34], [1.06, 0.72, 1.34], [0.82, 0.72, 1.34]],
        [[0.82, 0.88, 0.76], [0.98, 0.84, 0.76], [0.99, 0.40, 0.76], [0.80, 0.40, 0.76]]
      ], true))) paintParts.push(bf);

      for (const br of mirrorX(() => loftSections([
        [[0.82, 0.92, -0.68], [1.01, 0.86, -0.68], [1.02, 0.40, -0.68], [0.80, 0.40, -0.68]],
        [[0.84, 0.96, -1.28], [1.06, 0.90, -1.28], [1.07, 0.72, -1.28], [0.82, 0.72, -1.28]],
        [[0.80, 0.93, -1.92], [0.98, 0.88, -1.92], [0.99, 0.44, -1.92], [0.78, 0.44, -1.92]]
      ], true))) paintParts.push(br);

      for (const fl of mirrorX(() => buildFenderFlare(1.34, 0.375, 0.454, 0.550, 0.87, 1.06, -0.32, Math.PI + 0.30, 18))) paintParts.push(fl);
      for (const rl of mirrorX(() => buildFenderFlare(-1.28, 0.375, 0.454, 0.550, 0.87, 1.07, -0.32, Math.PI + 0.30, 18))) paintParts.push(rl);

      // WRC 方盒形双层大尾翼外端板 + 上层主翼面 + 外后视镜
      paintParts.push(boxAt(1.76, 0.042, 0.28, 0, 1.50, -1.92, 0.14));
      for (const sx of [-1, 1]) {
        paintParts.push(boxAt(0.032, 0.34, 0.42, sx * 0.89, 1.40, -1.88, 0.08));
        paintParts.push(boxAt(0.14, 0.08, 0.10, sx * 0.98, 1.01, 0.56, 0, sx * -0.14));
      }
    }
    const paintGeo = mergeAndDispose(paintParts);

    // ---- 碳纤维件 (车鼻4圆射灯舱 + 双孔车顶进气 + 双层WRC盒式尾翼 + 混合动力侧进气口 + 前唇) ----
    const carbonParts = [];
    {
      // 车鼻碳纤维四圆拉力射灯荚 (Light Pod)
      carbonParts.push(boxAt(0.92, 0.14, 0.24, 0, 0.78, 1.98, 0.22));
      for (const lx of [-0.30, -0.10, 0.10, 0.30]) {
        carbonParts.push(cylAt(0.068, 0.072, 0.14, 14, lx, 0.79, 2.04, Math.PI / 2 - 0.12));
      }

      // 车顶双通道进气铲 (Roof Air Scoop)
      carbonParts.push(boxAt(0.38, 0.08, 0.44, 0, 1.48, 0.10, 0.08));
      carbonParts.push(boxAt(0.03, 0.08, 0.40, 0, 1.48, 0.10, 0.08));

      // 前铲 + 风刀 + 宽体侧裙 + 机盖散热口
      carbonParts.push(boxAt(1.88, 0.042, 0.32, 0, 0.19, 2.08));
      for (const sx of [-1, 1]) {
        carbonParts.push(boxAt(0.035, 0.12, 0.28, sx * 0.94, 0.23, 2.06));
        carbonParts.push(boxAt(0.14, 0.022, 0.22, sx * 0.94, 0.36, 1.98, 0.14, sx * -0.18, sx * -0.18));
        carbonParts.push(boxAt(0.16, 0.055, 1.72, sx * 0.92, 0.20, 0.04));
        carbonParts.push(boxAt(0.32, 0.025, 0.24, sx * 0.42, 0.92, 1.42, 0.16));
        // 后侧窗混合动力进气喉
        carbonParts.push(boxAt(0.09, 0.22, 0.26, sx * 0.88, 0.96, -0.92, 0.10));
        carbonParts.push(boxAt(0.10, 0.03, 0.04, sx * 0.88, 0.98, 0.58));
      }

      // 双层 WRC 方盒式尾翼下层翼 + 立柱 + 中隔板
      carbonParts.push(boxAt(1.74, 0.038, 0.24, 0, 1.32, -1.90, 0.10));
      for (const sx of [-0.46, 0.46]) {
        carbonParts.push(boxAt(0.045, 0.34, 0.28, sx, 1.38, -1.78, -0.35));
      }
      carbonParts.push(boxAt(0.028, 0.24, 0.32, 0, 1.40, -1.90, 0.10));

      // 高离地间隙拉力扩散器
      carbonParts.push(boxAt(1.60, 0.038, 0.32, 0, 0.22, -2.04, -0.18));
      for (const fx of [-0.56, -0.18, 0.18, 0.56]) {
        carbonParts.push(boxAt(0.032, 0.18, 0.30, fx, 0.28, -2.06, -0.14));
      }
    }
    const carbonGeo = mergeAndDispose(carbonParts);

    // ---- 深色舱体 + 4 块亮红色 WRC 挡泥板 + 全车管状防滚架 + 长行程悬挂 ----
    const darkParts = [];
    {
      darkParts.push(U.colorize(boxAt(1.04, 0.38, 3.80, 0, 0.38, 0.02), 0x121418, 0));
      for (const [z, y, r, w] of [[1.34, 0.375, 0.445, 0.36], [-1.28, 0.375, 0.445, 0.38]]) {
        for (const sx of [-1, 1]) {
          const liner = new THREE.CylinderGeometry(r, r, w, 20, 1, true, -Math.PI * 0.08, Math.PI * 1.16);
          liner.rotateZ(Math.PI / 2);
          liner.translate(sx * 0.78, y, z);
          darkParts.push(U.colorize(liner, 0x0d0e11, 0));
        }
      }
      for (const [z, y, xOut] of [[1.34, 0.375, 0.84], [-1.28, 0.375, 0.85]]) {
        for (const sx of [-1, 1]) {
          darkParts.push(U.colorize(boxAt(0.36, 0.026, 0.044, sx * (xOut - 0.18), y - 0.07, z, 0, sx * 0.18), 0x1e2127, 0));
          darkParts.push(U.colorize(cylAt(0.026, 0.026, 0.32, 8, sx * (xOut - 0.16), y + 0.16, z, 0, 0, sx * 0.22), 0x2a2e36, 0));
        }
      }

      // 标志性 4 块亮红色 WRC 拉力挡泥板 (前后轮后方)
      for (const [sx, x, z] of [[-1, -0.92, 0.86], [1, 0.92, 0.86], [-1, -0.93, -1.74], [1, 0.93, -1.74]]) {
        darkParts.push(U.colorize(boxAt(0.34, 0.25, 0.024, x, 0.21, z, 0.10), 0xd81f1f, 0));
      }

      // 全车管状钢架防滚架 (车窗内清晰可见 X 型斜撑与顶架)
      darkParts.push(U.colorize(cylAt(0.024, 0.024, 1.06, 8, 0, 1.33, -0.45, Math.PI / 2, 0, Math.PI / 2), 0x2f343d, 0));
      darkParts.push(U.colorize(cylAt(0.024, 0.024, 1.02, 8, 0, 1.31, -1.36, Math.PI / 2, 0, Math.PI / 2), 0x2f343d, 0));
      darkParts.push(U.colorize(cylAt(0.022, 0.022, 1.08, 8, 0, 1.05, -1.26, 0, 0,  0.92), 0xd82222, 0)); // 红色竞技交叉防滚杆
      darkParts.push(U.colorize(cylAt(0.022, 0.022, 1.08, 8, 0, 1.05, -1.26, 0, 0, -0.92), 0xd82222, 0));

      // 仪表台 + 桶形赛车椅 + 方向盘 + 车鼻内腔
      darkParts.push(U.colorize(boxAt(1.06, 0.14, 0.38, 0, 0.94, 0.42, 0.16), 0x16181e, 0));
      const sw = new THREE.TorusGeometry(0.115, 0.016, 8, 16);
      sw.rotateX(0.32); sw.translate(0.30, 1.02, 0.28);
      darkParts.push(U.colorize(sw, 0x20232a, 0));
      for (const sx of [-0.28, 0.28]) {
        darkParts.push(U.colorize(boxAt(0.34, 0.44, 0.11, sx, 1.07, -0.32, -0.20), 0x1a1c22, 0));
        darkParts.push(U.colorize(boxAt(0.20, 0.17, 0.09, sx, 1.27, -0.36, -0.14), 0xb01b1b, 0));
      }
      darkParts.push(U.colorize(boxAt(1.36, 0.24, 0.10, 0, 0.34, 2.06), 0x090a0d, 0));
    }
    const darkGeo = mergeAndDispose(darkParts);

    // ---- 进气格栅 ----
    const grilleGeo = mergeAndDispose([
      boxAt(1.18, 0.16, 0.02, 0, 0.36, 2.16, 0.08),
      boxAt(0.96, 0.12, 0.02, 0, 0.60, 2.16)
    ]);

    // ---- 金属件 (前铝合金护底滑板 + 车顶鞭状天线 + 烧蓝双出拉力炮筒排气) ----
    const metalParts = [];
    {
      // 拉丝铝合金底盘护板 (前杠下方上翘护甲)
      metalParts.push(U.colorize(boxAt(1.14, 0.028, 0.36, 0, 0.18, 1.98, -0.24), 0xd4dce6, 0));
      // 车顶后部鞭状无线电天线
      metalParts.push(U.colorize(cylAt(0.016, 0.024, 0.04, 10, 0, 1.44, -0.92), 0x1e2228, 0));
      metalParts.push(U.colorize(cylAt(0.005, 0.009, 0.34, 8, 0, 1.59, -0.99, -0.38), 0x2c3038, 0));

      // 双出大口径 WRC 炮筒排气
      for (const ex of [-0.54, 0.54]) {
        metalParts.push(U.colorize(cylAt(0.062, 0.062, 0.18, 16, ex, 0.34, -2.08, Math.PI / 2, 0, 0, true), 0xc8d0da, 0));
        metalParts.push(U.colorize(cylAt(0.063, 0.063, 0.036, 16, ex, 0.34, -2.15, Math.PI / 2, 0, 0, true), 0x5c82c8, 0));
        metalParts.push(U.colorize(cylAt(0.052, 0.052, 0.16, 12, ex, 0.34, -2.09, Math.PI / 2, 0, 0, true), 0x0e1013, 0));
      }
      for (const sx of [-1, 1]) {
        metalParts.push(U.colorize(boxAt(0.11, 0.058, 0.012, sx * 0.98, 1.01, 0.51, 0, sx * -0.14), 0xcfd6e0, 0));
      }
      const towF = new THREE.TorusGeometry(0.042, 0.010, 8, 16);
      towF.rotateX(Math.PI / 2); towF.translate(0.46, 0.24, 2.22);
      metalParts.push(U.colorize(towF, 0xd81f1f, 0));
    }
    const metalGeo = mergeAndDispose(metalParts);

    // ---- 高顶温室玻璃 ----
    const glassGeo = mergeAndDispose([
      loftSections([
        [[-0.58, 0.95, 0.84], [0.58, 0.95, 0.84], [0.58, 0.90, 0.84], [-0.58, 0.90, 0.84]],
        [[-0.54, 1.39, 0.30], [0.54, 1.39, 0.30], [0.58, 0.95, 0.30], [-0.58, 0.95, 0.30]],
        [[-0.55, 1.40, -0.45], [0.55, 1.40, -0.45], [0.59, 0.96, -0.45], [-0.59, 0.96, -0.45]],
        [[-0.53, 1.37, -1.42], [0.53, 1.37, -1.42], [0.57, 0.97, -1.42], [-0.57, 0.97, -1.42]],
        [[-0.48, 0.99, -1.98], [0.48, 0.99, -1.98], [0.54, 0.94, -1.98], [-0.54, 0.94, -1.98]]
      ], true)
    ]);

    // ---- 灯光 (锐利大灯 + 车鼻 4 颗高亮拉力圆射灯 + 掀背 C 型尾灯) ----
    const headParts = [];
    for (const sx of [-1, 1]) {
      headParts.push(boxAt(0.28, 0.052, 0.08, sx * 0.66, 0.64, 2.13, -0.16, sx * -0.14));
    }
    for (const lx of [-0.30, -0.10, 0.10, 0.30]) {
      headParts.push(cylAt(0.056, 0.056, 0.025, 14, lx, 0.78, 2.105, Math.PI / 2 - 0.12));
    }
    const headGeo = mergeAndDispose(headParts);

    const tailParts = [
      boxAt(0.76, 0.028, 0.04, 0, 1.48, -2.06),
      boxAt(0.07, 0.08, 0.04, 0, 0.28, -2.14)
    ];
    for (const sx of [-1, 1]) {
      tailParts.push(boxAt(0.06, 0.24, 0.045, sx * 0.78, 0.88, -2.09));
      tailParts.push(boxAt(0.22, 0.045, 0.045, sx * 0.70, 0.98, -2.09));
      tailParts.push(boxAt(0.22, 0.045, 0.045, sx * 0.70, 0.78, -2.09));
    }
    const tailGeo = mergeAndDispose(tailParts);

    // ---- 拉力赛条纹 ----
    const stripeGeo = mergeAndDispose([
      boxAt(0.11, 0.006, 0.66, -0.10, 0.87, 1.62, 0.16),
      boxAt(0.11, 0.006, 0.66,  0.10, 0.87, 1.62, 0.16),
      boxAt(0.11, 0.006, 1.12, -0.10, 1.445, -0.66),
      boxAt(0.11, 0.006, 1.12,  0.10, 1.445, -0.66)
    ]);

    return {
      paintGeo, carbonGeo, darkGeo, grilleGeo, metalGeo, glassGeo, headGeo, tailGeo, stripeGeo,
      frontWheelSpec: { R: 0.375, width: 0.295, rimR: 0.238, dish: 0.080, rotorR: 0.180, rimStyle: 'rally' },
      rearWheelSpec:  { R: 0.375, width: 0.305, rimR: 0.238, dish: 0.085, rotorR: 0.178, rimStyle: 'rally' },
      wheelDefs: [
        [-0.94, 0.375,  1.34, true],
        [ 0.94, 0.375,  1.34, true],
        [-0.95, 0.375, -1.28, false],
        [ 0.95, 0.375, -1.28, false]
      ],
      exhaustPts: [[-0.54, 0.34, -2.18], [0.54, 0.34, -2.18]],
      decalPlacements: [
        { pos: [-0.905, 0.62, 0.12], rot: [0, -Math.PI / 2, 0], size: 0.46 },
        { pos: [ 0.905, 0.62, 0.12], rot: [0,  Math.PI / 2, 0], size: 0.46 }
      ],
      aoSize: [2.52, 4.75],
      shieldScale: [1.78, 1.32, 2.86]
    };
  }
  registerModel('rally', buildRallySpec);
})(typeof window !== 'undefined' ? window : globalThis);
