/* ============================================================
 *  音频(WebAudio 程序合成)
 *  ★ 发动机:拉力赛车 V8 自然吸气(8 缸 / 720° 一个工作循环)
 *      - 用 PeriodicWave 直接合成“8 个不等强度排气脉冲”的一个完整循环 → 真实的 V8 低频律动与阶次谐波
 *        (怠速的“突突”起伏、中转速的咆哮、高转速的尖啸都来自同一个波形随转速变调)
 *      - 叠加:二号排气波形(轻微失谐,双排气拍频)、进气吼声(噪声 + 点火频率调幅)、高转速尖啸、齿轮啸叫
 *      - 完整的六档序列变速箱模型:转速由轮速与档位速比决定
 *          升档:点火切断(瞬间掉油) → 转速骤降 → 挂档“咔”一声 → 重新供油,伴随爆鸣
 *          降档:补油(Blip)转速飙升匹配 → “嘭”一声挂档 → 减速爆燃
 *          松油门:排气“噼啪”回火爆鸣;红线:断油限速器“突突突”
 *      - 另有最多 3 辆对手车的发动机声(距离衰减 + 声像 + 多普勒)
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const A = { cabin: 0, cabinT: 0, ctx: null, muted: false, musicOn: true, ready: false, rpm: 1100, gear: 0 };
  let master, comp, sfx, music, engBus, noiseBuf, skid = {}, wind = {}, nitroN = {}, E = null, waveA = null, waveB = null;
  let musicTimer = null, nextStep = 0, step = 0, bpm = 138, synthVol = 0.48;

  /* ---------------- 采样音频解码与无缝循环处理 ---------------- */
  function b64ToArrayBuffer(b64) {
    const bin = atob(b64), len = bin.length, bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function makeSeamlessLoopBuffer(ctx, buf, fadeSec) {
    const sr = buf.sampleRate, src = buf.getChannelData(0);
    const pad = Math.min(Math.floor(sr * 0.06), Math.floor(src.length * 0.12));
    const trimmedLen = Math.max(1, src.length - pad * 2);
    const fade = Math.min(Math.floor(sr * (fadeSec || 0.14)), Math.floor(trimmedLen * 0.35));
    const outLen = Math.max(1, trimmedLen - fade);
    const out = ctx.createBuffer(1, outLen, sr), dst = out.getChannelData(0);
    for (let i = 0; i < outLen; i++) dst[i] = src[pad + i];
    for (let i = 0; i < fade; i++) {
      const p = i / fade, a = Math.sin(p * Math.PI * 0.5), b = Math.cos(p * Math.PI * 0.5);
      dst[i] = dst[i] * a + src[pad + outLen + i] * b;
    }
    return out;
  }
  function trimMp3Buffer(ctx, buf) {
    const sr = buf.sampleRate, src = buf.getChannelData(0);
    const pad = Math.min(Math.floor(sr * 0.045), Math.floor(src.length * 0.12));
    const outLen = Math.max(1, src.length - pad * 2);
    const out = ctx.createBuffer(1, outLen, sr);
    out.getChannelData(0).set(src.subarray(pad, pad + outLen));
    return out;
  }

  /* ---------------- 变速箱 / 转速模型(不依赖 WebAudio,HUD 档位也读它) ---------------- */
  const TOP = [16, 27, 38, 48, 57, 73];      // 各档在红线转速时的车速 (m/s)
  const IDLE = 1000, REDLINE = 7000, UP_RPM = 6700;      // 红线 7000rpm → 点火基频最高约 467Hz(原来 573Hz 太尖)
  function newBox() {
    return { g: 0, rpm: IDLE, thrS: 0, shift: 0, shiftT: 0, shiftDur: 0, clunked: false, lim: 0, limCut: false, lastThr: 0,
      up: false, down: false, lift: false, clunk: false, popAcc: 0, jit: 0 };
  }
  const GB = newBox();
  /** 推进一台变速箱;返回时 box.up/down/lift/clunk 表示本帧发生的事件 */
  function gearStep(b, sp, thr, dt, nitro) {
    b.up = b.down = b.lift = b.clunk = false;
    b.thrS += (thr - b.thrS) * Math.min(1, dt * 16);
    if (b.shift === 0) {
      const rpmW = sp / TOP[b.g] * REDLINE;
      if (b.g < 5 && rpmW > UP_RPM) startShift(b, 1);
      else if (b.g > 0 && sp < 2.5) b.g = 0;
      else if (b.g > 0 && sp < TOP[b.g - 1] * 0.66) startShift(b, -1);
    } else {
      b.shiftT += dt;
      if (!b.clunked && b.shiftT > b.shiftDur * (b.shift > 0 ? 0.62 : 0.78)) { b.clunked = true; b.clunk = true; }
      if (b.shiftT >= b.shiftDur) b.shift = 0;
    }
    const topSpd = (b.g === 5 && (nitro || sp > TOP[5] * 1.01)) ? Math.max(TOP[5], 92) : TOP[b.g];
    const rpmW = sp / topSpd * REDLINE;
    const slip = b.g === 0 ? clamp(1 - sp / 10, 0, 1) : 0;                  // 一档起步离合打滑
    const freeT = IDLE + b.thrS * 4300;
    let target = rpmW * (1 - slip) + Math.max(rpmW, freeT) * slip;
    if (b.shift < 0) target *= 1.03;                                         // 补油冲高一点
    target = Math.max(IDLE, target);
    if (b.shift) {
      const tau = b.shift > 0 ? 0.05 : 0.035;
      b.rpm += (target - b.rpm) * (1 - Math.exp(-dt / tau));
    } else {
      b.rpm += (target - b.rpm) * (1 - Math.exp(-dt * (target > b.rpm ? 16 : 9)));
    }
    // 断油限速器
    if (b.rpm > REDLINE - 150 && thr > 0.5 && !b.shift) { b.lim += dt; b.limCut = ((b.lim * 24) | 0) % 2 === 0; if (b.limCut) b.rpm = REDLINE - 260; }
    else { b.lim = 0; b.limCut = false; }
    b.rpm = Math.min(b.rpm, REDLINE);
    if (b.lastThr > 0.55 && thr < 0.15 && b.rpm > 3600 && !b.shift) b.lift = true;
    b.lastThr = thr;
  }
  function startShift(b, dir) {
    b.shift = dir; b.shiftT = 0; b.clunked = false; b.g += dir;
    b.shiftDur = dir > 0 ? 0.17 : 0.22;
    if (dir > 0) b.up = true; else b.down = true;
  }

  /** 手动序列式变速箱步进: 由玩家显式升降档驱动 */
  function manualGearStep(b, sp, thr, dt, gear, shiftEvt, nitro) {
    b.up = b.down = b.lift = b.clunk = false;
    b.thrS += (thr - b.thrS) * Math.min(1, dt * 16);
    if (shiftEvt) {
      b.shift = shiftEvt > 0 ? 1 : -1;
      b.shiftT = 0;
      b.clunked = false;
      b.shiftDur = shiftEvt > 0 ? 0.13 : 0.18;
      if (shiftEvt > 0) b.up = true; else b.down = true;
    } else if (b.shift !== 0) {
      b.shiftT += dt;
      if (!b.clunked && b.shiftT > b.shiftDur * (b.shift > 0 ? 0.55 : 0.72)) { b.clunked = true; b.clunk = true; }
      if (b.shiftT >= b.shiftDur) b.shift = 0;
    }
    b.g = gear >= 1 ? clamp(gear - 1, 0, 5) : 0;

    let target = IDLE;
    if (gear === 0) {
      target = IDLE + b.thrS * (REDLINE - IDLE - 180);
    } else if (gear === -1) {
      const rpmW = (sp / 16) * REDLINE;
      const slip = clamp(1 - sp / 5, 0, 1);
      target = Math.max(IDLE, rpmW * (1 - slip) + Math.max(rpmW, IDLE + b.thrS * 3800) * slip);
    } else {
      const topSpd = (b.g === 5 && (nitro || sp > TOP[5] * 1.01)) ? Math.max(TOP[5], 92) : TOP[b.g];
      const rpmW = (sp / topSpd) * REDLINE;
      const slip = b.g === 0 ? clamp(1 - sp / 10, 0, 1) : 0;
      const freeT = IDLE + b.thrS * 4100;
      target = rpmW * (1 - slip) + Math.max(rpmW, freeT) * slip;
      if (b.shift < 0) target *= 1.05;
      target = Math.max(IDLE, target);
    }

    if (b.shift) {
      const tau = b.shift > 0 ? 0.045 : 0.032;
      b.rpm += (target - b.rpm) * (1 - Math.exp(-dt / tau));
    } else {
      b.rpm += (target - b.rpm) * (1 - Math.exp(-dt * (target > b.rpm ? 17 : 10)));
    }
    if (b.rpm > REDLINE - 150 && thr > 0.5 && !b.shift) {
      b.lim += dt; b.limCut = ((b.lim * 24) | 0) % 2 === 0;
      if (b.limCut) b.rpm = REDLINE - 260;
    } else {
      b.lim = 0; b.limCut = false;
    }
    b.rpm = Math.min(b.rpm, REDLINE);
    if (b.lastThr > 0.55 && thr < 0.15 && b.rpm > 3600 && !b.shift) b.lift = true;
    b.lastThr = thr;
  }

  /* ---------------- 基础 ---------------- */
  function noiseBuffer(ctx) {
    const len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function loopNoise(ctx) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }

  /** V8 一个工作循环(720°)内 8 个不等强度/不等间隔的排气脉冲 → 谐波系数 */
  function makeV8Wave(ctx, amps, jit, rolloff) {
    const N = 120, real = new Float32Array(N + 1), imag = new Float32Array(N + 1);
    for (let k = 1; k <= N; k++) {
      const H = 1 / Math.sqrt(1 + (k / rolloff) * (k / rolloff)) / (1 + (k / 30) * (k / 30));
      let re = 0, im = 0;
      for (let p = 0; p < 8; p++) {
        const ph = 2 * Math.PI * k * ((p + jit[p]) / 8);
        re += amps[p] * Math.cos(ph); im += amps[p] * Math.sin(ph);
      }
      real[k] = re * H / 8; imag[k] = im * H / 8;
    }
    return ctx.createPeriodicWave(real, imag);
  }
  function satCurve(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
    return c;
  }

  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') {
        try { Promise.resolve(A.ctx.resume()).catch(() => {}); } catch (_) { /* ignore */ }
      }
      if (A.ready && A.musicOn) A.startMusic();
      return;
    }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    const ctx = A.ctx = new AC();
    ctx.addEventListener('statechange', () => {
      if (A.ctx !== ctx) return;
      if (ctx.state === 'running') {
        nextStep = Math.max(nextStep, ctx.currentTime + 0.05);
        if (A.ready && A.musicOn) A.startMusic();
      }
    });
    if (ctx.state === 'suspended') {
      try { Promise.resolve(ctx.resume()).catch(() => {}); } catch (_) { /* ignore */ }
    }
    master = ctx.createGain(); master.gain.value = A.muted ? 0 : 0.8;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22;
    // 末端软限幅:小信号基本不变,大峰值被圆滑压住,避免漂移 + 全油门叠加时削波爆音
    const soft = ctx.createWaveShaper(); { const n = 2048, cv = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cv[i] = Math.tanh(1.15 * x) / 1.15; } soft.curve = cv; soft.oversample = '2x'; }
    const post = ctx.createGain(); post.gain.value = 0.9;
    master.connect(comp); comp.connect(post); post.connect(soft); soft.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = (A.musicOn && !(root.G && root.G.Radio)) ? 0.34 * synthVol : 0; music.connect(master);
    noiseBuf = noiseBuffer(ctx);

    /* ---- 发动机总线:干声 + 轻微空间感(短反馈延迟) ---- */
    engBus = ctx.createGain(); engBus.gain.value = 1; engBus.connect(sfx);
    const dly = ctx.createDelay(0.2); dly.delayTime.value = 0.047;
    const fb = ctx.createGain(); fb.gain.value = 0.30;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1700;
    const wet = ctx.createGain(); wet.gain.value = 0.15;
    engBus.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(wet); wet.connect(sfx);

    /* ---- 两组排气波形(双排气不对称 → 轻微拍频与“突突”感) ---- */
    waveA = makeV8Wave(ctx, [1.00, 0.72, 0.93, 0.80, 1.00, 0.70, 0.90, 0.78], [0, 0.05, -0.03, 0.06, -0.02, 0.04, -0.05, 0.02], 6);
    waveB = makeV8Wave(ctx, [0.90, 0.92, 0.68, 1.00, 0.78, 1.00, 0.70, 0.95], [0.02, -0.04, 0.05, 0, -0.05, 0.03, 0.04, -0.03], 4);

    const oA = ctx.createOscillator(), oB = ctx.createOscillator();
    oA.setPeriodicWave(waveA); oB.setPeriodicWave(waveB);
    oA.frequency.value = IDLE / 120; oB.frequency.value = IDLE / 120 * 1.004;
    const gA = ctx.createGain(), gB = ctx.createGain(); gA.gain.value = 0.62; gB.gain.value = 0.3;
    const mix = ctx.createGain();
    oA.connect(gA).connect(mix); oB.connect(gB).connect(mix);
    const shaper = ctx.createWaveShaper(); shaper.curve = satCurve(1.9); shaper.oversample = '2x';
    const drive = ctx.createGain(); drive.gain.value = 1.25;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 36; hp.Q.value = 0.7;
    const chest = ctx.createBiquadFilter(); chest.type = 'peaking'; chest.frequency.value = 110; chest.gain.value = 7; chest.Q.value = 0.9;
    const bark = ctx.createBiquadFilter(); bark.type = 'peaking'; bark.frequency.value = 420; bark.gain.value = 3.5; bark.Q.value = 1.2;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.6;
    const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 1900; lp2.Q.value = 0.5;     // 再压一道,彻底去掉刺耳高频
    const eg = ctx.createGain(); eg.gain.value = 0;
    mix.connect(drive).connect(shaper).connect(hp).connect(chest).connect(bark).connect(lp).connect(lp2).connect(eg).connect(engBus);

    /* ---- 高转速“嘶吼”(取排气高次谐波,压得很低,只给一点点边缘感) ---- */
    const sHp = ctx.createBiquadFilter(); sHp.type = 'highpass'; sHp.frequency.value = 900; sHp.Q.value = 0.6;
    const sBp = ctx.createBiquadFilter(); sBp.type = 'bandpass'; sBp.frequency.value = 1400; sBp.Q.value = 0.9;
    const sg = ctx.createGain(); sg.gain.value = 0;
    gA.connect(sHp); sHp.connect(sBp).connect(sg).connect(engBus);

    /* ---- 进气吼声:噪声 + 点火频率调幅 ---- */
    const inN = loopNoise(ctx), inBp = ctx.createBiquadFilter(); inBp.type = 'bandpass'; inBp.frequency.value = 300; inBp.Q.value = 0.9;
    const am = ctx.createGain(); am.gain.value = 0.55;
    const lfo = ctx.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = IDLE / 15;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.45; lfo.connect(lfoG).connect(am.gain);
    const ig = ctx.createGain(); ig.gain.value = 0;
    inN.connect(inBp).connect(am).connect(ig).connect(engBus);

    /* ---- 齿轮啸叫(直齿序列变速箱) ---- */
    const w1 = ctx.createOscillator(), w2 = ctx.createOscillator(); w1.type = 'sine'; w2.type = 'triangle';
    const wg = ctx.createGain(); wg.gain.value = 0;
    const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 900;
    w1.connect(wlp); w2.connect(wlp); wlp.connect(wg).connect(engBus);

    oA.start(); oB.start(); lfo.start(); inN.start(); w1.start(); w2.start();
    E = { oA, oB, gA, gB, lp, lp2, bark, eg, sg, sBp, lfo, inBp, ig, w1, w2, wg, cutHold: 0 };

    /* ---- 对手车发动机声(3 个声部) ---- */
    E.others = [];
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.setPeriodicWave(waveA); o.frequency.value = 60;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800; f.Q.value = 0.6;
      const sh = ctx.createWaveShaper(); sh.curve = satCurve(1.5);
      const g = ctx.createGain(); g.gain.value = 0;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.connect(sh).connect(f).connect(g);
      if (p) { g.connect(p); p.connect(sfx); } else g.connect(sfx);
      o.start();
      E.others.push({ o, f, g, p, id: -1, box: newBox() });
    }

    /* ---- 风噪 / 拉力漂移采样音效 / 氮气喷射 ---- */
    const wn = loopNoise(ctx), wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.5;
    const wgn = ctx.createGain(); wgn.gain.value = 0; wn.connect(wf).connect(wgn).connect(sfx); wn.start();
    wind = { wf, wg: wgn };

    const driftHp = ctx.createBiquadFilter(); driftHp.type = 'highpass'; driftHp.frequency.value = 160; driftHp.Q.value = 0.5;
    const driftLp = ctx.createBiquadFilter(); driftLp.type = 'lowpass'; driftLp.frequency.value = 3800; driftLp.Q.value = 0.6;
    const driftG = ctx.createGain(); driftG.gain.value = 0;
    driftHp.connect(driftLp).connect(driftG).connect(sfx);

    const gravelHp = ctx.createBiquadFilter(); gravelHp.type = 'highpass'; gravelHp.frequency.value = 120; gravelHp.Q.value = 0.5;
    const gravelLp = ctx.createBiquadFilter(); gravelLp.type = 'lowpass'; gravelLp.frequency.value = 3400; gravelLp.Q.value = 0.5;
    const gravelG = ctx.createGain(); gravelG.gain.value = 0;
    gravelHp.connect(gravelLp).connect(gravelG).connect(sfx);

    const osLp = ctx.createBiquadFilter(); osLp.type = 'lowpass'; osLp.frequency.value = 1800; osLp.Q.value = 0.5;
    const osG = ctx.createGain(); osG.gain.value = 0;
    osLp.connect(osG).connect(sfx);

    skid = {
      driftSrc: null, gravelSrc: null, osSrc: null,
      biteBuf: null, squealBuf: null,
      driftHp, driftLp, driftG, gravelHp, gravelLp, gravelG, osLp, osG,
      loaded: false
    };
    A._skid = skid;

    const dsfx = root.G && root.G.DriftSfx;
    if (dsfx && dsfx.squeal && dsfx.gravel && dsfx.bite) {
      Promise.all([
        ctx.decodeAudioData(b64ToArrayBuffer(dsfx.squeal)),
        ctx.decodeAudioData(b64ToArrayBuffer(dsfx.gravel)),
        ctx.decodeAudioData(b64ToArrayBuffer(dsfx.bite))
      ]).then(([sqRaw, grRaw, btRaw]) => {
        if (A.ctx !== ctx) return;
        const sqBuf = makeSeamlessLoopBuffer(ctx, sqRaw, 0.14);
        const grBuf = makeSeamlessLoopBuffer(ctx, grRaw, 0.14);
        const btBuf = trimMp3Buffer(ctx, btRaw);

        const dSrc = ctx.createBufferSource(); dSrc.buffer = sqBuf; dSrc.loop = true; dSrc.connect(driftHp); dSrc.start();
        const gSrc = ctx.createBufferSource(); gSrc.buffer = grBuf; gSrc.loop = true; gSrc.connect(gravelHp); gSrc.start();
        const oSrc = ctx.createBufferSource(); oSrc.buffer = sqBuf; oSrc.loop = true; oSrc.connect(osLp); oSrc.start();

        skid.driftSrc = dSrc; skid.gravelSrc = gSrc; skid.osSrc = oSrc;
        skid.squealBuf = sqBuf; skid.biteBuf = btBuf;
        skid.loaded = true;
      }).catch((err) => { console.warn('DriftSfx decode failed:', err); });
    }
    const nn = loopNoise(ctx), nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 900;
    const nlp = ctx.createBiquadFilter(); nlp.type = 'lowpass'; nlp.frequency.value = 6000;
    const ng = ctx.createGain(); ng.gain.value = 0; nn.connect(nf).connect(nlp).connect(ng).connect(sfx); nn.start();
    nitroN = { ng, nf };
    A.ready = true;
    if (A.musicOn && (A.ctx.state === 'running' || (root.G && root.G.Radio))) A.startMusic();
  };
  A.unlock = function () { A.init(); if (root.G && root.G.Radio) root.G.Radio.unlock(); };

  /* ---------------- 爆鸣 / 挂档声 ---------------- */
  /** 排气“噼啪”:带通噪声 + 低频一击 + 高频脆响 */
  function pop(vol, pitch) {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime, pf = pitch || 1;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (170 + Math.random() * 330) * pf; bp.Q.value = 1.3;
    const g = ctx.createGain(), d = 0.05 + Math.random() * 0.07;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(bp).connect(g).connect(engBus); s.start(t, Math.random()); s.stop(t + d + 0.03);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150 * pf, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.07);
    og.gain.setValueAtTime(vol * 0.8, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(og).connect(engBus); o.start(t); o.stop(t + 0.1);
    const s2 = ctx.createBufferSource(); s2.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(vol * 0.16, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
    s2.connect(hp).connect(g2).connect(engBus); s2.start(t, Math.random()); s2.stop(t + 0.05);
  }
  function crackle(n, vol, gap, pitch) {
    for (let i = 0; i < n; i++) setTimeout(() => pop(vol * (0.6 + Math.random() * 0.6), pitch), i * gap * (0.6 + Math.random() * 0.8) * 1000);
  }
  /** 挂档“咔/嘭”:低频撞击 + 金属脆响 */
  function clunk(vol) {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.08);
    og.gain.setValueAtTime(vol, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(og).connect(sfx); o.start(t); o.stop(t + 0.12);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    s.connect(bp).connect(g).connect(sfx); s.start(t, Math.random()); s.stop(t + 0.06);
  }

  /* ---------------- 每帧:发动机 ---------------- */
  A.gearOf = function () { return GB.g; };
  A.resetBox = function () {
    Object.assign(GB, newBox());
    A.rpm = IDLE; A.gear = 0;
  };
  /** 换挡被保护逻辑拦截时的机械限位声 */
  A.shiftReject = function () {
    if (!A.ready || A.muted) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(88, t + 0.045);
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(g).connect(sfx); o.start(t); o.stop(t + 0.07);
  };
  /** 座舱模式:车内听到的发动机更闷更厚、风噪被隔掉一部分、外面的声音变小 */
  A.setCabin = function (on) { A.cabinT = on ? 1 : 0; };
  A.updateEngine = function (speed, throttle, nitro, dt, extra) {
    extra = extra || {};
    dt = Math.min(dt, 0.1);
    const sp = Math.abs(speed);
    const thr = extra.stun ? 0 : throttle;
    if (extra.manual) manualGearStep(GB, sp, thr, dt, extra.gear == null ? 1 : extra.gear, extra.shiftEvt || 0, nitro);
    else gearStep(GB, sp, thr, dt, nitro);
    A.rpm = GB.rpm; A.gear = GB.g;
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime, b = GB;
    const rpmN = clamp((b.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
    A.cabin += (A.cabinT - A.cabin) * Math.min(1, dt * 4);
    const cab = A.cabin;

    // 事件:升降档 / 松油门爆鸣
    if (b.up) { if (rpmN > 0.35) crackle(1 + (Math.random() < 0.7 ? 1 : 0) + (rpmN > 0.8 ? 1 : 0), 0.20 + rpmN * 0.22, 0.045); }
    if (b.down) { crackle(1 + (rpmN > 0.5 ? 2 : 1), 0.16 + rpmN * 0.16, 0.05, 1.1); }
    if (b.clunk) clunk(0.14 + rpmN * 0.18);
    if (b.lift) crackle(3 + ((Math.random() * 4) | 0), 0.20 + rpmN * 0.25, 0.055);
    // 减速回火:松油门期间随机“噼啪”
    if (thr < 0.12 && !b.shift && b.rpm > 2800 && sp > 6) {
      b.popAcc += dt * (rpmN - 0.12) * 13;
      while (b.popAcc > 1) { b.popAcc -= 1; if (Math.random() < 0.8) pop(0.10 + rpmN * 0.20 + Math.random() * 0.06, 0.9 + Math.random() * 0.4); }
    } else b.popAcc = 0;
    // 氮气时偶发回火
    if (nitro && Math.random() < dt * 5) pop(0.12, 1.2);

    // 工作状态
    let load = b.thrS;
    if (b.shift < 0 && b.shiftT < 0.13) load = Math.max(load, 0.75);                 // 补油
    let cutMul = 1;
    if (b.shift > 0 && b.shiftT < b.shiftDur * 0.65) cutMul = 0.16;                    // 升档点火切断
    if (b.limCut) cutMul = 0.28;                                                        // 限速器断油
    if (extra.stun) cutMul *= 0.55;
    // 怠速“起伏”与转速微抖
    b.jit += (Math.random() * 2 - 1 - b.jit) * Math.min(1, dt * 9);
    const jitAmt = 0.004 + (1 - rpmN) * 0.02 * (sp < 8 ? 1 : 0.4);
    const rpmEff = b.rpm * (1 + b.jit * jitAmt);
    const cyc = rpmEff / 120;                                                          // 工作循环频率 (Hz)

    E.oA.frequency.setTargetAtTime(cyc, t, 0.012);
    E.oB.frequency.setTargetAtTime(cyc * 1.0042, t, 0.012);
    E.lfo.frequency.setTargetAtTime(cyc * 8, t, 0.012);
    // 音色:低频厚实为主,高频被两道低通压住(最高约 1.7kHz),转速/油门只让它“更亮一点”而不是“更尖”
    E.lp.frequency.setTargetAtTime((240 + rpmN * 650 + load * 650 + (nitro ? 250 : 0)) * (1 - 0.16 * cab), t, 0.035);
    E.bark.frequency.setTargetAtTime(340 + rpmN * 330, t, 0.05);
    E.gB.gain.setTargetAtTime(0.22 + 0.2 * load, t, 0.05);
    E.eg.gain.setTargetAtTime((0.115 + 0.27 * load + 0.06 * rpmN + (nitro ? 0.04 : 0)) * cutMul * (1 + 0.14 * cab), t, cutMul < 0.5 ? 0.012 : 0.03);
    E.sg.gain.setTargetAtTime(Math.pow(rpmN, 2.2) * (0.25 + 0.75 * load) * 0.05 * cutMul, t, 0.04);
    E.sBp.frequency.setTargetAtTime(1100 + rpmN * 500, t, 0.08);
    E.inBp.frequency.setTargetAtTime(240 + rpmN * 420, t, 0.06);
    E.ig.gain.setTargetAtTime(load * (0.12 + 0.88 * rpmN) * 0.26 * (cutMul < 0.5 ? 0.3 : 1), t, 0.04);
    // 齿轮啸叫:与车速成正比,松油门(倒拖)时更明显;倒挡时啸叫更明显
    const revWhine = (extra.manual && extra.gear === -1) ? 1.8 : 1;
    const whine = Math.min(1, sp / 88) * (0.006 + 0.007 * (1 - load)) * (b.shift ? 0.25 : 1) * revWhine;
    E.w1.frequency.setTargetAtTime(110 + sp * 6.5, t, 0.03);
    E.w2.frequency.setTargetAtTime((110 + sp * 6.5) * 2.003, t, 0.03);
    E.wg.gain.setTargetAtTime(whine, t, 0.04);

    wind.wg.gain.setTargetAtTime(Math.min(0.5, (sp / 90) ** 2 * 0.5) * (1 - 0.45 * cab), t, 0.1);
    wind.wf.frequency.setTargetAtTime(500 + sp * 12, t, 0.1);
    nitroN.ng.gain.setTargetAtTime(nitro ? 0.22 : 0, t, nitro ? 0.08 : 0.2);
  };

  /* ---------------- 对手发动机:距离衰减 + 声像 + 多普勒 ---------------- */
  // list: [{id, speed, throttle, dist, pan, closing}](已按距离从近到远排序,最多取 3 个)
  A.updateOthers = function (list, dt) {
    if (!A.ready || !E) return;
    const t = A.ctx.currentTime;
    const used = new Set();
    const take = list.slice(0, 3);
    for (const v of take) {
      let vo = E.others.find(o => o.id === v.id);
      if (!vo) { vo = E.others.find(o => o.id === -1 || !take.some(x => x.id === o.id)); if (!vo) continue; vo.id = v.id; vo.box = newBox(); vo.g.gain.cancelScheduledValues(t); vo.g.gain.setValueAtTime(0, t); }
      used.add(vo);
      gearStep(vo.box, Math.abs(v.speed), v.throttle, dt);
      const rpm = vo.box.rpm, rpmN = clamp((rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      const dopp = 1 / (1 - clamp(v.closing * 1.6, -120, 120) / 343);
      vo.o.frequency.setTargetAtTime(rpm / 120 * dopp, t, 0.04);
      vo.f.frequency.setTargetAtTime(300 + rpmN * 500 + v.throttle * 250, t, 0.06);
      const vol = 0.20 / (1 + v.dist / 16) ** 1.35 * (0.45 + 0.55 * Math.max(v.throttle, 0.4)) * (vo.box.shift > 0 ? 0.5 : 1) * (1 - 0.3 * A.cabin);
      vo.g.gain.setTargetAtTime(vol, t, 0.06);
      if (vo.p) vo.p.pan.setTargetAtTime(clamp(v.pan, -1, 1) * 0.9, t, 0.05);
    }
    for (const vo of E.others) if (!used.has(vo)) { vo.g.gain.setTargetAtTime(0, t, 0.08); vo.id = -1; }
  };

  /** v:轮胎侧滑强度 0..1(漂移时 ≥0.5);gravel:草地/碎石强度 0..1;speed:车速 m/s(决定尖叫音高) */
  A.setSkid = function (v, gravel, speed) {
    if (!A.ready) return;
    const t = A.ctx.currentTime;
    gravel = gravel || 0; speed = speed == null ? 35 : speed;
    const sq = v <= 0.08 ? 0 : Math.min(1, (v - 0.08) / 0.45);
    const cab = A.cabin;
    skid.driftG.gain.setTargetAtTime(sq * 0.56 * (1 - 0.20 * cab), t, sq > 0 ? 0.045 : 0.12);
    skid.driftLp.frequency.setTargetAtTime((1800 + 2600 * sq) * (1 - 0.28 * cab), t, 0.06);
    if (skid.driftSrc) {
      skid.driftSrc.playbackRate.setTargetAtTime(0.82 + 0.18 * v + 0.003 * Math.min(speed, 75), t, 0.08);
    }
    const gravAmt = Math.min(1, sq * 0.14 + gravel * 0.62) * (1 - 0.18 * cab);
    skid.gravelG.gain.setTargetAtTime(gravAmt, t, gravAmt > 0.01 ? 0.05 : 0.12);
    skid.gravelLp.frequency.setTargetAtTime((1400 + 2400 * Math.max(gravel, sq * 0.5)) * (1 - 0.22 * cab), t, 0.06);
    if (skid.gravelSrc) {
      skid.gravelSrc.playbackRate.setTargetAtTime(0.80 + 0.006 * Math.min(speed, 65), t, 0.08);
    }
  };
  A.setOtherSkid = function (v) {
    if (!A.ready) return;
    const t = A.ctx.currentTime;
    skid.osG.gain.setTargetAtTime(Math.min(0.18, v * 0.22) * (1 - 0.25 * A.cabin), t, 0.09);
    if (skid.osSrc) skid.osSrc.playbackRate.setTargetAtTime(0.94 + v * 0.12, t, 0.1);
  };
  A.silence = function () {
    if (!A.ready) return;
    const t = A.ctx.currentTime;
    E.eg.gain.setTargetAtTime(0, t, 0.1); E.sg.gain.setTargetAtTime(0, t, 0.1); E.ig.gain.setTargetAtTime(0, t, 0.1); E.wg.gain.setTargetAtTime(0, t, 0.1);
    for (const o of E.others) { o.g.gain.setTargetAtTime(0, t, 0.1); o.id = -1; }
    wind.wg.gain.setTargetAtTime(0, t, 0.1);
    for (const k of ['driftG', 'gravelG', 'osG']) if (skid[k]) skid[k].gain.setTargetAtTime(0, t, 0.05);
    nitroN.ng.gain.setTargetAtTime(0, t, 0.1);
    GB.shift = 0; GB.g = 0; GB.rpm = IDLE;
  };

  /* ---------------- 音效 ---------------- */
  function tone(freq, dur, type, vol, when, slideTo, dest) {
    if (!A.ready) return;
    const ctx = A.ctx, t = (when || ctx.currentTime);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(dur, freq, vol, type, q) {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  const now = () => A.ctx ? A.ctx.currentTime : 0;
  A.beep = function (freq, dur) { tone(freq, dur || 0.25, 'square', 0.18); };
  A.go = function () { tone(880, 0.5, 'square', 0.2); tone(1320, 0.5, 'triangle', 0.12); };
  A.hit = function (strength) {
    const k = Math.min(1, strength / 25);
    burst(0.22 + k * 0.2, 900 + k * 1200, 0.25 + k * 0.5, 'lowpass');
    tone(110, 0.22, 'sine', 0.3 + k * 0.3, 0, 45);
  };
  A.nitro = function () { burst(0.6, 3000, 0.28, 'highpass'); tone(300, 0.5, 'sawtooth', 0.08, 0, 900); crackle(3, 0.28, 0.05, 1.2); };
  A.boost = function () { tone(500, 0.25, 'triangle', 0.15, 0, 1000); };
  /** 起漂:真实拉力咬胎尖啸瞬态 + 车身重心转移的闷响 */
  A.drift = function () {
    if (!A.ready) return;
    const ctx = A.ctx, t = ctx.currentTime;
    if (skid.biteBuf) {
      const s = ctx.createBufferSource(); s.buffer = skid.biteBuf;
      s.playbackRate.value = 0.94 + Math.random() * 0.14;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800 * (1 - 0.22 * A.cabin); lp.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.34 * (1 - 0.18 * A.cabin), t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      s.connect(lp).connect(g).connect(sfx); s.start(t); s.stop(t + 0.5);
    }
    tone(85, 0.14, 'sine', 0.15, t, 46);
  };
  /** 漂移结束:轮胎重新抓地,音调快速回落的短促收尾 */
  A.driftEnd = function () {
    if (!A.ready) return;
    const buf = skid.biteBuf || skid.squealBuf;
    if (!buf) return;
    const ctx = A.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = buf;
    s.playbackRate.setValueAtTime(1.04, t);
    s.playbackRate.exponentialRampToValueAtTime(0.72, t + 0.22);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600 * (1 - 0.22 * A.cabin);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * (1 - 0.18 * A.cabin), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
    s.connect(lp).connect(g).connect(sfx); s.start(t); s.stop(t + 0.26);
  };
  A.pickup = function () {
    if (!A.ready) return; const t = now();
    tone(660, 0.1, 'square', 0.11, t); tone(990, 0.1, 'square', 0.11, t + 0.07); tone(1320, 0.18, 'square', 0.11, t + 0.14);
  };
  A.lap = function () {
    if (!A.ready) return; const t = now();
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.18, t + i * 0.09));
  };
  A.finish = function () {
    if (!A.ready) return; const t = now();
    [523, 659, 784, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'square', 0.14, t + i * 0.12));
  };
  /* 道具 */
  A.itemUse = function (item, v) {
    if (!A.ready) return; v = v == null ? 1 : v; const t = now();
    switch (item) {
      case 'nitro': [500, 700, 950].forEach((f, i) => tone(f, 0.12, 'triangle', 0.15 * v, t + i * 0.06)); burst(0.35, 2500, 0.16 * v, 'highpass'); break;
      case 'turbo': tone(260, 0.6, 'sawtooth', 0.12 * v, t, 1100); burst(0.7, 2800, 0.22 * v, 'highpass'); tone(520, 0.4, 'square', 0.06 * v, t + 0.05, 1600); break;
      case 'shield': tone(880, 0.5, 'sine', 0.14 * v, t, 1320); tone(1320, 0.6, 'sine', 0.10 * v, t + 0.05, 1760); tone(660, 0.45, 'triangle', 0.08 * v, t); break;
      case 'oil': burst(0.3, 500, 0.4 * v, 'lowpass'); tone(160, 0.25, 'sine', 0.22 * v, t, 70); break;
      case 'missile': burst(0.9, 1800, 0.28 * v, 'bandpass', 0.8); tone(200, 0.9, 'sawtooth', 0.1 * v, t, 700); tone(120, 0.2, 'sine', 0.3 * v, t, 60); break;
      default: tone(600, 0.2, 'triangle', 0.14 * v);
    }
  };
  A.explode = function () { burst(0.7, 700, 0.8, 'lowpass'); burst(0.35, 3200, 0.3, 'highpass'); tone(90, 0.5, 'sine', 0.7, 0, 28); };
  A.zap = function () {
    if (!A.ready) return; const t = now();
    for (let i = 0; i < 6; i++) setTimeout(() => burst(0.07, 2500 + Math.random() * 3500, 0.35, 'bandpass', 3), i * 45);
    tone(1500, 0.5, 'sawtooth', 0.14, t, 70); tone(90, 0.45, 'sine', 0.5, t, 40);
  };
  A.shieldBreak = function () {
    if (!A.ready) return; const t = now();
    tone(2200, 0.35, 'sine', 0.18, t, 1100); tone(1500, 0.4, 'sine', 0.16, t + 0.03, 700); burst(0.2, 5000, 0.25, 'highpass');
  };
  A.elim = function () {
    if (!A.ready) return; const t = now();
    tone(520, 0.18, 'square', 0.14, t, 330); tone(390, 0.28, 'square', 0.14, t + 0.16, 200);
  };
  A.elimSelf = function () {
    if (!A.ready) return; const t = now();
    [523, 440, 349, 262].forEach((f, i) => tone(f, 0.35, 'sawtooth', 0.16, t + i * 0.16, f * 0.8));
    burst(0.6, 600, 0.5, 'lowpass');
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.ready) master.gain.setTargetAtTime(m ? 0 : 0.8, A.ctx.currentTime, 0.05);
    if (root.G && root.G.Radio) root.G.Radio.syncAudioState();
  };
  A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };
  A.setMusic = function (on) {
    A.musicOn = on;
    if (A.ready) {
      if (musicTimer) music.gain.setTargetAtTime(on ? 0.34 * synthVol : 0, A.ctx.currentTime, 0.1);
      else if (!on) music.gain.setTargetAtTime(0, A.ctx.currentTime, 0.08);
    }
    if (root.G && root.G.Radio) root.G.Radio.syncAudioState();
    else if (on && A.ready && !musicTimer) A.startMusic();
  };
  A.toggleMusic = function () { A.setMusic(!A.musicOn); return A.musicOn; };

  /* ---- 简易程序化背景音乐:Am - F - C - G ---- */
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const ROOTS = [33, 29, 36, 31];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function mnote(freq, t, dur, type, vol, cutoff) {
    const ctx = A.ctx, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cutoff || 2500;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(music); o.start(t); o.stop(t + dur + 0.03);
  }
  function mnoise(t, dur, freq, vol, type) {
    const ctx = A.ctx, s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(music); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  function scheduleStep(st, t) {
    const sixteenth = 60 / bpm / 4;
    const bar = Math.floor(st / 16) % 4, pos = st % 16;
    const ch = CHORDS[bar];
    if (pos % 4 === 0) mnote(150, t, 0.16, 'sine', 0.9);
    if (pos % 4 === 2) mnoise(t, 0.05, 8000, 0.22, 'highpass');
    if (pos === 4 || pos === 12) mnoise(t, 0.12, 1800, 0.35, 'bandpass');
    if (pos % 2 === 0) mnote(mtof(ROOTS[bar] + ((pos / 2) % 4 === 3 ? 12 : 0)), t, sixteenth * 1.8, 'sawtooth', 0.32, 420);
    const arp = [0, 1, 2, 1, 2, 1, 0, 2][pos % 8];
    mnote(mtof(ch[arp] + 12), t, sixteenth * 0.9, 'square', 0.085, 2600);
    if (pos === 0) for (const n of ch) mnote(mtof(n), t, sixteenth * 15, 'triangle', 0.07, 1200);
  }
  A.setSynthVolume = function (v) {
    synthVol = clamp(v, 0, 1);
    if (A.ready && music && musicTimer) {
      music.gain.setTargetAtTime(A.musicOn ? 0.34 * synthVol : 0, A.ctx.currentTime, 0.08);
    }
  };
  A.startSynthMusic = function () {
    if (!A.ready) return;
    if (music) music.gain.setTargetAtTime(A.musicOn ? 0.34 * synthVol : 0, A.ctx.currentTime, 0.1);
    if (musicTimer) return;
    nextStep = A.ctx.currentTime + 0.1; step = 0;
    musicTimer = setInterval(() => {
      const ctx = A.ctx;
      if (!ctx || ctx.state !== 'running') return;
      if (nextStep < ctx.currentTime - 0.5) nextStep = ctx.currentTime + 0.05;
      const sixteenth = 60 / bpm / 4;
      while (nextStep < ctx.currentTime + 0.35) { scheduleStep(step, nextStep); step++; nextStep += sixteenth; }
    }, 100);
  };
  A.stopSynthMusic = function () {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (A.ready && music) music.gain.setTargetAtTime(0, A.ctx.currentTime, 0.08);
  };
  A.startMusic = function () {
    if (root.G && root.G.Radio) {
      root.G.Radio.ensurePlaying();
      return;
    }
    A.startSynthMusic();
  };
  A.stopMusic = function () {
    A.stopSynthMusic();
    if (root.G && root.G.Radio) root.G.Radio.syncAudioState();
  };

  A._GB = GB; A._gearStep = gearStep; A._newBox = newBox; A.TOP = TOP; A.IDLE = IDLE; A.REDLINE = REDLINE;
  G.Audio = A;
})(typeof window !== 'undefined' ? window : globalThis);
