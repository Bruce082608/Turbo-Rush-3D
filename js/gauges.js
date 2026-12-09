/* ============================================================
 *  真实双指针仪表盘模块 (HUD 底部居中 + 第一人称座舱共用)
 *  - 左表: 发动机转速表 (0-8 x1000 RPM, 红线区 6.5-8.0, 表盘内嵌实时数字 RPM)
 *  - 右表: 车速表 (0-320 KM/H, 高速区段标记, 表盘内嵌实时数字 KM/H)
 *  - 中央桥接区: 档位显示 (N / R / 1-6) + DRIFT / NITRO 指示灯 (+ 座舱氮气条)
 *  - 顶部: WRC 换挡提示 LED 灯组 (绿 -> 琥珀 -> 红, 红线闪烁)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const DEG = Math.PI / 180;
  const A0 = 150 * DEG;
  const SWEEP = 240 * DEG;
  const FONT_NUM = '"Bahnschrift","DIN Alternate","Arial Narrow","Segoe UI",Arial,sans-serif';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  /** 绘制单个表盘的静态结构 (金属表圈、碳纤维/深黑表盘、刻度、数字、红线区、底部数字LCD框) */
  function drawDialStatic(g, cx, cy, R, cfg) {
    const s = R / 136; // 以 HUD 标准半径 136 为基准做等比缩放

    // 1. 外阴影与深色阳极氧化外圈
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.75)';
    g.shadowBlur = 16 * s;
    g.shadowOffsetY = 5 * s;
    g.fillStyle = '#090b10';
    g.beginPath();
    g.arc(cx, cy, R + 12 * s, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 2. 拉丝钛金属倒角表圈
    const rimGrad = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    rimGrad.addColorStop(0.0, '#9aa5b8');
    rimGrad.addColorStop(0.28, '#3f4756');
    rimGrad.addColorStop(0.52, '#1c212b');
    rimGrad.addColorStop(0.76, '#505a6c');
    rimGrad.addColorStop(1.0, '#788294');
    g.fillStyle = rimGrad;
    g.beginPath();
    g.arc(cx, cy, R + 10 * s, 0, Math.PI * 2);
    g.fill();

    // 内倒角暗环
    const innerRim = g.createLinearGradient(cx + R, cy + R, cx - R, cy - R);
    innerRim.addColorStop(0.0, '#5a6374');
    innerRim.addColorStop(0.5, '#11151d');
    innerRim.addColorStop(1.0, '#2a303c');
    g.fillStyle = innerRim;
    g.beginPath();
    g.arc(cx, cy, R + 5.5 * s, 0, Math.PI * 2);
    g.fill();

    // 3. 深邃碳黑渐变表盘底面
    const faceGrad = g.createRadialGradient(cx, cy - R * 0.18, R * 0.08, cx, cy, R + 2 * s);
    faceGrad.addColorStop(0.0, '#1b2230');
    faceGrad.addColorStop(0.55, '#0c1018');
    faceGrad.addColorStop(1.0, '#05070b');
    g.fillStyle = faceGrad;
    g.beginPath();
    g.arc(cx, cy, R + 2 * s, 0, Math.PI * 2);
    g.fill();

    // 同心车削微纹理
    g.strokeStyle = 'rgba(255,255,255,0.032)';
    g.lineWidth = Math.max(0.8, 1 * s);
    for (let r = R * 0.34; r < R * 0.96; r += 5 * s) {
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
    }

    // 4. 外围基准弧线 & 警示区/红线区
    const arcR = R * 0.90;
    g.strokeStyle = 'rgba(185,205,230,0.22)';
    g.lineWidth = 2 * s;
    g.beginPath();
    g.arc(cx, cy, arcR, A0, A0 + SWEEP);
    g.stroke();

    if (cfg.zones) {
      for (const z of cfg.zones) {
        const za0 = A0 + SWEEP * (z.from / cfg.max);
        const za1 = A0 + SWEEP * (z.to / cfg.max);
        g.save();
        g.strokeStyle = z.color;
        g.lineWidth = 6 * s;
        g.shadowColor = z.color;
        g.shadowBlur = 8 * s;
        g.beginPath();
        g.arc(cx, cy, arcR - 3 * s, za0, za1);
        g.stroke();
        g.restore();
      }
    }

    // 5. 刻度线与数字标尺
    const totalMinor = Math.round(cfg.max / cfg.minorStep);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const numFontSize = Math.round((cfg.numFontPx || 20) * s);
    g.font = `700 ${numFontSize}px ${FONT_NUM}`;

    for (let i = 0; i <= totalMinor; i++) {
      const val = i * cfg.minorStep;
      const frac = val / cfg.max;
      const a = A0 + SWEEP * frac;
      const ca = Math.cos(a), sa = Math.sin(a);
      const isMajor = Math.abs(val % cfg.majorStep) < 1e-4 || Math.abs((val % cfg.majorStep) - cfg.majorStep) < 1e-4;
      const isMed = !isMajor && cfg.medStep && (Math.abs(val % cfg.medStep) < 1e-4 || Math.abs((val % cfg.medStep) - cfg.medStep) < 1e-4);

      const inDanger = cfg.dangerFrom != null && val >= cfg.dangerFrom;
      const inWarn = !inDanger && cfg.warnFrom != null && val >= cfg.warnFrom;
      const tickColor = inDanger ? '#ff3d32' : inWarn ? '#ffb020' : (isMajor ? '#eef4ff' : isMed ? 'rgba(220,232,248,0.72)' : 'rgba(180,200,225,0.34)');

      const rOut = arcR - 1 * s;
      const rIn = rOut - (isMajor ? 15 * s : isMed ? 10 * s : 6 * s);
      g.strokeStyle = tickColor;
      g.lineWidth = (isMajor ? 2.8 : isMed ? 1.8 : 1.1) * s;
      g.beginPath();
      g.moveTo(cx + ca * rIn, cy + sa * rIn);
      g.lineTo(cx + ca * rOut, cy + sa * rOut);
      g.stroke();

      if (isMajor) {
        const labelR = R * 0.655;
        const label = cfg.labelFn ? cfg.labelFn(val) : String(Math.round(val));
        g.save();
        g.fillStyle = inDanger ? '#ff6256' : inWarn ? '#ffc65c' : '#edf3fc';
        if (inDanger) { g.shadowColor = 'rgba(255,55,45,0.55)'; g.shadowBlur = 6 * s; }
        g.fillText(label, cx + ca * labelR, cy + sa * labelR);
        g.restore();
      }
    }

    // 6. 表盘上方小标题 (如 RPM x1000 / KM/H)
    g.fillStyle = 'rgba(185,204,228,0.62)';
    g.font = `700 ${Math.round(11 * s)}px ${FONT_NUM}`;
    g.fillText(cfg.subLabel, cx, cy - R * 0.34);

    // 7. 底部内嵌数字 LCD 视窗边框
    const bw = cfg.lcdW * s, bh = cfg.lcdH * s;
    const bx = cx - bw * 0.5, by = cy + cfg.lcdY * s - bh * 0.5;
    roundRect(g, bx, by, bw, bh, 6 * s);
    g.fillStyle = '#04070d';
    g.fill();
    g.strokeStyle = 'rgba(130,155,190,0.36)';
    g.lineWidth = Math.max(1, 1.3 * s);
    g.stroke();

    // LCD 内部微弱顶部内阴影
    roundRect(g, bx + 1.5 * s, by + 1.5 * s, bw - 3 * s, bh - 3 * s, 5 * s);
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    g.lineWidth = 2 * s;
    g.stroke();
  }

  /** 动态扫光进度弧 */
  function drawArcGlow(g, cx, cy, R, frac, color) {
    if (frac <= 0.005) return;
    const s = R / 136;
    const a1 = A0 + SWEEP * clamp(frac, 0, 1);
    g.save();
    g.strokeStyle = color;
    g.lineWidth = 4.2 * s;
    g.shadowColor = color;
    g.shadowBlur = 10 * s;
    g.beginPath();
    g.arc(cx, cy, R * 0.90, A0, a1);
    g.stroke();
    g.restore();
  }

  /** 表盘内嵌数字读数 */
  function drawLcdReadout(g, cx, cy, R, cfg, text, color, glow) {
    const s = R / 136;
    const y = cy + cfg.lcdY * s;
    const numOffY = cfg.lcdNumOffY != null ? cfg.lcdNumOffY : -6.5;
    const unitOffY = cfg.lcdUnitOffY != null ? cfg.lcdUnitOffY : 20.5;
    const unitFontPx = cfg.lcdUnitFontPx != null ? cfg.lcdUnitFontPx : 10.5;
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    if (glow) { g.shadowColor = glow; g.shadowBlur = 10 * s; }
    g.font = `900 ${Math.round(cfg.lcdFontPx * s)}px ${FONT_NUM}`;
    g.fillText(text, cx, y + numOffY * s, (cfg.lcdW - 14) * s);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(165,190,220,0.58)';
    g.font = `700 ${Math.round(unitFontPx * s)}px ${FONT_NUM}`;
    g.fillText(cfg.unit, cx, y + unitOffY * s);
    g.restore();
  }

  /** 真实 3D 锥形指针 + 阴影 + 拉丝金属中心帽 */
  function drawNeedle(g, cx, cy, R, angle, opts) {
    const s = R / 136;
    const tip = R * 0.84;
    const tail = -R * 0.22;
    const wTail = 4.6 * s;
    const wTip = 1.2 * s;
    const bodyCol = (opts && opts.body) || '#ff3b1f';
    const spineCol = (opts && opts.spine) || '#ffd6c2';
    const glowCol = (opts && opts.glow) || 'rgba(255,70,32,0.55)';

    // 指针投影
    g.save();
    g.translate(cx + 2.6 * s, cy + 3.6 * s);
    g.rotate(angle);
    g.fillStyle = 'rgba(0,0,0,0.62)';
    g.beginPath();
    g.moveTo(tail, -wTail);
    g.lineTo(tip, -wTip);
    g.lineTo(tip, wTip);
    g.lineTo(tail, wTail);
    g.closePath();
    g.fill();
    g.restore();

    // 指针本体
    g.save();
    g.translate(cx, cy);
    g.rotate(angle);
    g.shadowColor = glowCol;
    g.shadowBlur = 8 * s;
    const nGrad = g.createLinearGradient(tail, 0, tip, 0);
    nGrad.addColorStop(0.0, '#8f1708');
    nGrad.addColorStop(0.28, bodyCol);
    nGrad.addColorStop(1.0, '#ff7d3a');
    g.fillStyle = nGrad;
    g.beginPath();
    g.moveTo(tail, -wTail);
    g.lineTo(tip, -wTip);
    g.lineTo(tip + 2.5 * s, 0);
    g.lineTo(tip, wTip);
    g.lineTo(tail, wTail);
    g.closePath();
    g.fill();

    // 中心高光脊线
    g.shadowBlur = 0;
    g.strokeStyle = spineCol;
    g.lineWidth = Math.max(1, 1.3 * s);
    g.beginPath();
    g.moveTo(tail * 0.5, 0);
    g.lineTo(tip - 1 * s, 0);
    g.stroke();
    g.restore();

    // 中心金属轴帽
    const hubR = 14.5 * s;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.75)';
    g.shadowBlur = 7 * s;
    g.fillStyle = '#181c24';
    g.beginPath();
    g.arc(cx, cy, hubR + 3 * s, 0, Math.PI * 2);
    g.fill();
    g.restore();

    const capG = g.createRadialGradient(cx - hubR * 0.35, cy - hubR * 0.35, 1, cx, cy, hubR);
    capG.addColorStop(0.0, '#c6cfde');
    capG.addColorStop(0.45, '#596374');
    capG.addColorStop(0.85, '#1d222c');
    capG.addColorStop(1.0, '#3a4250');
    g.fillStyle = capG;
    g.beginPath();
    g.arc(cx, cy, hubR, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = Math.max(0.8, 1 * s);
    g.beginPath();
    g.arc(cx, cy, hubR, 0, Math.PI * 2);
    g.stroke();
  }

  /** 表镜微弱弧面玻璃反光 (只覆盖左上方弧面,不遮挡底部数字) */
  function drawGlassGlare(g, cx, cy, R) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.clip();
    const gl = g.createLinearGradient(cx - R, cy - R, cx + R * 0.35, cy + R * 0.35);
    gl.addColorStop(0.0, 'rgba(255,255,255,0.11)');
    gl.addColorStop(0.45, 'rgba(255,255,255,0.03)');
    gl.addColorStop(0.55, 'rgba(255,255,255,0)');
    gl.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.beginPath();
    g.ellipse(cx - R * 0.18, cy - R * 0.25, R * 0.92, R * 0.56, -0.35, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  /** 顶部 WRC 换挡指示灯组 */
  function drawShiftLights(g, cx, y, count, spacing, radius, rpm, time) {
    const rpmN = clamp((rpm - 4100) / (6950 - 4100), 0, 1);
    const blink = rpm > 6750 && (Math.floor(time * 15) % 2 === 0);
    const startX = cx - ((count - 1) * spacing) * 0.5;
    for (let i = 0; i < count; i++) {
      const thresh = (i + 0.55) / count;
      const on = rpm > 6750 ? blink : rpmN >= thresh;
      const col = i < Math.floor(count * 0.45) ? '#32ff76' : i < Math.floor(count * 0.78) ? '#ffc42e' : '#ff382e';
      const lx = startX + i * spacing;
      g.save();
      if (on) {
        g.fillStyle = col;
        g.shadowColor = col;
        g.shadowBlur = 12;
      } else {
        g.fillStyle = 'rgba(255,255,255,0.11)';
      }
      g.beginPath();
      g.arc(lx, y, radius, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }

  /* ============================================================
   *  HUD 底部居中双圆指针仪表盘 (780 x 400)
   * ============================================================ */
  const TACHO_CFG = {
    max: 8, majorStep: 1, medStep: 0.5, minorStep: 0.25,
    warnFrom: 6, dangerFrom: 6.5, numFontPx: 26,
    subLabel: 'RPM ×1000', unit: 'RPM',
    lcdW: 134, lcdH: 62, lcdY: 87, lcdFontPx: 46,
    zones: [
      { from: 5.8, to: 6.5, color: 'rgba(255,176,32,0.85)' },
      { from: 6.5, to: 8.0, color: 'rgba(255,47,47,0.95)' }
    ]
  };
  const SPEED_CFG = {
    max: 320, majorStep: 40, medStep: 20, minorStep: 10,
    warnFrom: 240, dangerFrom: 280, numFontPx: 22,
    subLabel: 'KM / H', unit: 'KM/H',
    lcdW: 134, lcdH: 62, lcdY: 87, lcdFontPx: 50,
    zones: [
      { from: 240, to: 280, color: 'rgba(255,176,32,0.70)' },
      { from: 280, to: 320, color: 'rgba(255,47,47,0.88)' }
    ]
  };

  function createHudCluster(canvas) {
    const W = canvas.width || 780, H = canvas.height || 400;
    const g = canvas.getContext('2d');
    const tac = { cx: 192, cy: 222, R: 142 };
    const spd = { cx: 588, cy: 222, R: 142 };

    // 静态底图离屏缓存
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    const bg = bgCanvas.getContext('2d');

    // 雕塑感仪表罩底座 (连结双表与中央档位桥)
    bg.save();
    bg.shadowColor = 'rgba(0,0,0,0.65)';
    bg.shadowBlur = 18;
    bg.shadowOffsetY = 6;
    const podGrad = bg.createLinearGradient(0, 14, 0, 386);
    podGrad.addColorStop(0.0, 'rgba(24,31,45,0.92)');
    podGrad.addColorStop(0.5, 'rgba(12,16,25,0.94)');
    podGrad.addColorStop(1.0, 'rgba(7,10,16,0.96)');
    bg.fillStyle = podGrad;
    bg.beginPath();
    bg.moveTo(192, 58);
    bg.lineTo(298, 58);
    bg.quadraticCurveTo(332, 16, 390, 16);
    bg.quadraticCurveTo(448, 16, 482, 58);
    bg.lineTo(588, 58);
    bg.arc(588, 222, 164, -Math.PI / 2, Math.PI / 2, false);
    bg.lineTo(448, 386);
    bg.lineTo(332, 386);
    bg.lineTo(192, 386);
    bg.arc(192, 222, 164, Math.PI / 2, -Math.PI / 2, false);
    bg.closePath();
    bg.fill();
    bg.restore();

    bg.strokeStyle = 'rgba(255,255,255,0.14)';
    bg.lineWidth = 2;
    bg.stroke();

    // 顶部换挡灯槽底框
    roundRect(bg, 260, 20, 260, 26, 13);
    bg.fillStyle = '#05080e';
    bg.fill();
    bg.strokeStyle = 'rgba(255,255,255,0.12)';
    bg.lineWidth = 1.5;
    bg.stroke();

    // 中央档位桥凹槽
    roundRect(bg, 344, 154, 92, 108, 12);
    bg.fillStyle = '#05080e';
    bg.fill();
    bg.strokeStyle = 'rgba(130,155,190,0.3)';
    bg.lineWidth = 1.5;
    bg.stroke();
    bg.fillStyle = 'rgba(175,195,220,0.55)';
    bg.font = `700 12px ${FONT_NUM}`;
    bg.textAlign = 'center';
    bg.textBaseline = 'middle';
    bg.fillText('GEAR', 390, 168);

    // 绘入左转速表与右车速表的静态层
    drawDialStatic(bg, tac.cx, tac.cy, tac.R, TACHO_CFG);
    drawDialStatic(bg, spd.cx, spd.cy, spd.R, SPEED_CFG);

    let rpmVis = 1000, kmhVis = 0;

    function update(dt, d) {
      const kR = 1 - Math.exp(-Math.min(0.1, dt || 0.016) * 18);
      const kS = 1 - Math.exp(-Math.min(0.1, dt || 0.016) * 20);
      rpmVis += (d.rpm - rpmVis) * kR;
      kmhVis += (d.kmh - kmhVis) * kS;

      // 怠速极轻微呼吸抖动
      const idleJit = rpmVis < 1400 ? Math.sin((d.time || 0) * 17) * 18 : 0;
      const rpmDraw = clamp(rpmVis + idleJit, 0, 8000);
      const kmhDraw = clamp(kmhVis, 0, 320);

      g.clearRect(0, 0, W, H);
      g.drawImage(bgCanvas, 0, 0);

      // 顶部换挡灯
      drawShiftLights(g, 390, 33, 10, 23, 6.5, rpmDraw, d.time || 0);

      // 动态进度扫光弧
      const rpmFrac = clamp(rpmDraw / 8000, 0, 1);
      const rpmCol = rpmDraw >= 6500 ? 'rgba(255,55,45,0.8)' : rpmDraw >= 5800 ? 'rgba(255,176,32,0.75)' : 'rgba(255,140,40,0.45)';
      drawArcGlow(g, tac.cx, tac.cy, tac.R, rpmFrac, rpmCol);

      const spdFrac = clamp(kmhDraw / 320, 0, 1);
      const spdCol = d.nitroOn ? 'rgba(56,214,255,0.85)' : 'rgba(24,198,255,0.52)';
      drawArcGlow(g, spd.cx, spd.cy, spd.R, spdFrac, spdCol);

      // 表盘内嵌实时数字显示
      const rpmText = String(Math.round(clamp(d.rpm, 0, 8000)));
      const rpmTxtCol = d.rpm >= 6650 ? '#ff5c52' : d.rpm >= 6000 ? '#ffc74d' : '#eef5ff';
      const rpmTxtGlow = d.rpm >= 6650 ? 'rgba(255,60,50,0.55)' : 'rgba(130,190,255,0.28)';
      drawLcdReadout(g, tac.cx, tac.cy, tac.R, TACHO_CFG, rpmText, rpmTxtCol, rpmTxtGlow);

      const kmhText = String(Math.round(clamp(d.kmh, 0, 999)));
      const spdTxtCol = d.nitroOn ? '#8be8ff' : '#ffffff';
      const spdTxtGlow = d.nitroOn ? 'rgba(40,205,255,0.65)' : 'rgba(130,200,255,0.35)';
      drawLcdReadout(g, spd.cx, spd.cy, spd.R, SPEED_CFG, kmhText, spdTxtCol, spdTxtGlow);

      // 物理指针 + 表帽
      const rpmAng = A0 + SWEEP * rpmFrac;
      const spdAng = A0 + SWEEP * spdFrac;
      drawNeedle(g, tac.cx, tac.cy, tac.R, rpmAng, {
        body: '#ff3b1f', spine: '#ffe0cc', glow: 'rgba(255,65,30,0.6)'
      });
      drawNeedle(g, spd.cx, spd.cy, spd.R, spdAng, {
        body: d.nitroOn ? '#18c6ff' : '#ff4b24',
        spine: d.nitroOn ? '#e4fbff' : '#ffe0cc',
        glow: d.nitroOn ? 'rgba(24,198,255,0.75)' : 'rgba(255,75,36,0.6)'
      });

      // 表镜玻璃高光
      drawGlassGlare(g, tac.cx, tac.cy, tac.R);
      drawGlassGlare(g, spd.cx, spd.cy, spd.R);

      // 中央档位显示 + MT/AT 徽标 + 换挡提示 + 状态灯
      const gStr = String(d.gear || 'N');
      const shiftPrompt = !!d.manual && d.rpm >= 6350 && gStr >= '1' && gStr <= '5';
      drawStatusPill(g, 390, 134, 48, 20, d.manual ? 'MT' : 'AT', !!d.manual, '#ff9e2c');

      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const gCol = gStr === 'R' ? '#ff5e57' : gStr === 'N' ? '#9bb0ca' : '#ffd23f';
      g.fillStyle = gCol;
      g.shadowColor = gStr === 'N' ? 'transparent' : gCol;
      g.shadowBlur = 12;
      g.font = `italic 900 68px ${FONT_NUM}`;
      g.fillText(gStr, 390, 212);
      if (shiftPrompt && (Math.floor((d.time || 0) * 14) % 2 === 0)) {
        g.shadowColor = 'rgba(255,60,40,0.85)';
        g.shadowBlur = 8;
        g.fillStyle = '#ff4b3a';
        g.font = `900 12px ${FONT_NUM}`;
        g.fillText('SHIFT ▲', 390, 251);
      }
      g.restore();

      // 状态指示灯: DRIFT / NITRO
      drawStatusPill(g, 390, 286, 84, 22, 'DRIFT', !!d.drift, '#ffb020');
      drawStatusPill(g, 390, 316, 84, 22, 'NITRO', !!d.nitroOn, '#18c6ff');
    }

    update(0.016, { kmh: 0, rpm: 1000, gear: 'N', nitroOn: false, drift: false, time: 0 });

    return { update };
  }

  function drawStatusPill(g, cx, cy, w, h, label, on, col) {
    roundRect(g, cx - w * 0.5, cy - h * 0.5, w, h, 5);
    g.save();
    g.fillStyle = on ? col : 'rgba(255,255,255,0.06)';
    if (on) { g.shadowColor = col; g.shadowBlur = 10; }
    g.fill();
    g.restore();
    g.strokeStyle = on ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.12)';
    g.lineWidth = 1;
    g.stroke();
    g.fillStyle = on ? '#070b12' : 'rgba(255,255,255,0.28)';
    g.font = `800 11px ${FONT_NUM}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, cx, cy + 0.5);
  }

  /* ============================================================
   *  第一人称座舱仪表盘 (768 x 288, 映射到 3D 仪表屏)
   * ============================================================ */
  function createCockpitCluster(canvas) {
    const W = canvas.width || 768, H = canvas.height || 288;
    const g = canvas.getContext('2d');
    const tac = { cx: 156, cy: 168, R: 103 };
    const spd = { cx: 612, cy: 168, R: 103 };

    const ckTachoCfg = Object.assign({}, TACHO_CFG, { lcdW: 132, lcdH: 60, lcdY: 87, lcdFontPx: 44, numFontPx: 25 });
    const ckSpeedCfg = Object.assign({}, SPEED_CFG, { lcdW: 134, lcdH: 60, lcdY: 87, lcdFontPx: 48, numFontPx: 22 });

    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    const bg = bgCanvas.getContext('2d');

    const panelBg = bg.createLinearGradient(0, 0, 0, H);
    panelBg.addColorStop(0, '#0c111a');
    panelBg.addColorStop(1, '#04060b');
    bg.fillStyle = panelBg;
    bg.fillRect(0, 0, W, H);

    // 换挡灯带底槽
    roundRect(bg, 120, 10, 528, 30, 14);
    bg.fillStyle = '#05080f';
    bg.fill();
    bg.strokeStyle = 'rgba(255,255,255,0.12)';
    bg.lineWidth = 1.5;
    bg.stroke();

    // 中央数显列底框 (档位 + 状态 + 氮气)
    roundRect(bg, 294, 56, 180, 212, 12);
    bg.fillStyle = '#060a12';
    bg.fill();
    bg.strokeStyle = 'rgba(130,155,190,0.28)';
    bg.lineWidth = 1.5;
    bg.stroke();

    bg.fillStyle = 'rgba(175,195,220,0.55)';
    bg.font = `700 12px ${FONT_NUM}`;
    bg.textAlign = 'center';
    bg.textBaseline = 'middle';
    bg.fillText('GEAR', 356, 72);

    drawDialStatic(bg, tac.cx, tac.cy, tac.R, ckTachoCfg);
    drawDialStatic(bg, spd.cx, spd.cy, spd.R, ckSpeedCfg);

    function draw(d) {
      g.clearRect(0, 0, W, H);
      g.drawImage(bgCanvas, 0, 0);

      // 12 颗顶部换挡灯
      drawShiftLights(g, 384, 25, 12, 41, 8, d.rpm, d.time || 0);

      const rpmFrac = clamp(d.rpm / 8000, 0, 1);
      const rpmCol = d.rpm >= 6500 ? 'rgba(255,55,45,0.8)' : d.rpm >= 5800 ? 'rgba(255,176,32,0.75)' : 'rgba(255,140,40,0.45)';
      drawArcGlow(g, tac.cx, tac.cy, tac.R, rpmFrac, rpmCol);

      const kmhNum = Number(d.kmh) || 0;
      const spdFrac = clamp(kmhNum / 320, 0, 1);
      const spdCol = d.nitroOn ? 'rgba(56,214,255,0.85)' : 'rgba(24,198,255,0.52)';
      drawArcGlow(g, spd.cx, spd.cy, spd.R, spdFrac, spdCol);

      // 表盘内嵌数字读数
      const rpmText = String(Math.round(clamp(d.rpm, 0, 8000)));
      const rpmTxtCol = d.rpm >= 6650 ? '#ff5c52' : d.rpm >= 6000 ? '#ffc74d' : '#eef5ff';
      drawLcdReadout(g, tac.cx, tac.cy, tac.R, ckTachoCfg, rpmText, rpmTxtCol, 'rgba(130,190,255,0.28)');

      const kmhText = String(Math.round(clamp(kmhNum, 0, 999)));
      const spdTxtCol = d.nitroOn ? '#8be8ff' : '#ffffff';
      drawLcdReadout(g, spd.cx, spd.cy, spd.R, ckSpeedCfg, kmhText, spdTxtCol, d.nitroOn ? 'rgba(40,205,255,0.65)' : 'rgba(130,200,255,0.35)');

      // 双指针
      drawNeedle(g, tac.cx, tac.cy, tac.R, A0 + SWEEP * rpmFrac, {
        body: '#ff3b1f', spine: '#ffe0cc', glow: 'rgba(255,65,30,0.6)'
      });
      drawNeedle(g, spd.cx, spd.cy, spd.R, A0 + SWEEP * spdFrac, {
        body: d.nitroOn ? '#18c6ff' : '#ff4b24',
        spine: d.nitroOn ? '#e4fbff' : '#ffe0cc',
        glow: d.nitroOn ? 'rgba(24,198,255,0.75)' : 'rgba(255,75,36,0.6)'
      });

      drawGlassGlare(g, tac.cx, tac.cy, tac.R);
      drawGlassGlare(g, spd.cx, spd.cy, spd.R);

      // 中央档位 + MT/AT 徽标 + 换挡提示
      const gStr = String(d.gear || 'N');
      drawStatusPill(g, 434, 72, 46, 20, d.manual ? 'MT' : 'AT', !!d.manual, '#ff9e2c');
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const gCol = gStr === 'R' ? '#ff5e57' : gStr === 'N' ? '#9bb0ca' : '#ffd23f';
      g.fillStyle = gCol;
      g.shadowColor = gStr === 'N' ? 'transparent' : gCol;
      g.shadowBlur = 14;
      g.font = `italic 900 72px ${FONT_NUM}`;
      g.fillText(gStr, 384, 120);
      if (d.manual && d.rpm >= 6350 && gStr >= '1' && gStr <= '5' && (Math.floor((d.time || 0) * 14) % 2 === 0)) {
        g.shadowColor = 'rgba(255,60,40,0.85)';
        g.shadowBlur = 8;
        g.fillStyle = '#ff4b3a';
        g.font = `900 13px ${FONT_NUM}`;
        g.fillText('SHIFT ▲', 384, 156);
      }
      g.restore();

      // DRIFT 指示灯
      drawStatusPill(g, 384, 178, 126, 24, 'DRIFT', !!d.drift, '#ffb020');

      // 氮气条
      g.fillStyle = d.nitroOn ? '#8fe2ff' : 'rgba(180,205,235,0.68)';
      g.font = `700 12px ${FONT_NUM}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(d.nitroOn ? 'NITRO ACTIVE' : 'NITRO', 384, 212);

      const segs = 14, filled = Math.round(clamp(d.nitro || 0, 0, 1) * segs);
      const barX = 309, barY = 228, step = 11;
      for (let i = 0; i < segs; i++) {
        const on = i < filled;
        g.save();
        g.fillStyle = on ? (d.nitroOn ? '#9fe8ff' : '#1faeff') : 'rgba(255,255,255,0.09)';
        if (on && d.nitroOn) { g.shadowColor = '#5cd0ff'; g.shadowBlur = 8; }
        g.fillRect(barX + i * step, barY, 8, 22);
        g.restore();
      }
    }

    return { draw };
  }

  G.Gauges = { createHudCluster, createCockpitCluster };
})(typeof window !== 'undefined' ? window : globalThis);
