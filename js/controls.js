/* ============================================================
 *  触屏操控、响应式布局、可视化键位编辑器与键盘改键模块
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};

  const TOUCH_KEY = 'turborush_controls_v1';
  const KB_KEY = 'turborush_keybinds_v1';

  const BUTTON_DEFS = {
    left:      { id: 'tLeft',  label: '左转',     w: 78,  h: 78, kind: 'steer', optional: false },
    right:     { id: 'tRight', label: '右转',     w: 78,  h: 78, kind: 'steer', optional: false },
    steer:     { id: 'tSteer', label: '方向摇杆', w: 168, h: 74, kind: 'stick', optional: false },
    gas:       { id: 'tGas',   label: '油门',     w: 90,  h: 90, kind: 'hold',  key: 'gas',      optional: true },
    brake:     { id: 'tBrake', label: '刹车',     w: 70,  h: 70, kind: 'hold',  key: 'brake',    optional: false },
    drift:     { id: 'tDrift', label: '漂移',     w: 70,  h: 70, kind: 'hold',  key: 'drift',    optional: false },
    nitro:     { id: 'tNitro', label: '氮气',     w: 74,  h: 74, kind: 'hold',  key: 'nitro',    optional: false },
    item:      { id: 'tItem',  label: '道具',     w: 62,  h: 62, kind: 'tap',   cond: 'items',    condLabel: '道具',   optional: true },
    shiftDown: { id: 'tDown',  label: '退档',     w: 64,  h: 64, kind: 'tap',   cond: 'mt',       condLabel: '手动挡', optional: true },
    shiftUp:   { id: 'tUp',    label: '升档',     w: 64,  h: 64, kind: 'tap',   cond: 'mt',       condLabel: '手动挡', optional: true },
    rear:      { id: 'tRear',  label: '后视镜',   w: 52,  h: 52, kind: 'hold',  key: 'lookBack', optional: true },
    cam:       { id: 'tCam',   label: '视角',     w: 52,  h: 52, kind: 'tap',   optional: true },
    reset:     { id: 'tReset', label: '复位',     w: 52,  h: 52, kind: 'tap',   optional: true },
    pause:     { id: 'tPause', label: '暂停',     w: 48,  h: 48, kind: 'tap',   optional: false }
  };

  const CLASSIC_LANDSCAPE = {
    left:      { x: 0.09, y: 0.80, scale: 1.00, opacity: 0.86, hidden: false },
    right:     { x: 0.21, y: 0.80, scale: 1.00, opacity: 0.86, hidden: false },
    steer:     { x: 0.15, y: 0.80, scale: 1.00, opacity: 0.88, hidden: false },
    shiftDown: { x: 0.09, y: 0.56, scale: 0.96, opacity: 0.84, hidden: false },
    shiftUp:   { x: 0.21, y: 0.56, scale: 0.96, opacity: 0.84, hidden: false },
    gas:       { x: 0.91, y: 0.79, scale: 1.00, opacity: 0.88, hidden: false },
    brake:     { x: 0.79, y: 0.83, scale: 1.00, opacity: 0.86, hidden: false },
    drift:     { x: 0.91, y: 0.54, scale: 1.00, opacity: 0.86, hidden: false },
    nitro:     { x: 0.80, y: 0.59, scale: 1.00, opacity: 0.88, hidden: false },
    item:      { x: 0.70, y: 0.72, scale: 1.00, opacity: 0.88, hidden: false },
    pause:     { x: 0.26, y: 0.11, scale: 0.96, opacity: 0.82, hidden: false },
    cam:       { x: 0.33, y: 0.11, scale: 0.96, opacity: 0.82, hidden: false },
    reset:     { x: 0.66, y: 0.11, scale: 0.96, opacity: 0.82, hidden: false },
    rear:      { x: 0.72, y: 0.11, scale: 0.96, opacity: 0.82, hidden: false }
  };

  const CLASSIC_PORTRAIT = {
    left:      { x: 0.15, y: 0.88, scale: 1.00, opacity: 0.86, hidden: false },
    right:     { x: 0.36, y: 0.88, scale: 1.00, opacity: 0.86, hidden: false },
    steer:     { x: 0.25, y: 0.87, scale: 1.00, opacity: 0.88, hidden: false },
    shiftDown: { x: 0.15, y: 0.76, scale: 0.92, opacity: 0.84, hidden: false },
    shiftUp:   { x: 0.35, y: 0.76, scale: 0.92, opacity: 0.84, hidden: false },
    gas:       { x: 0.86, y: 0.87, scale: 1.00, opacity: 0.88, hidden: false },
    brake:     { x: 0.65, y: 0.89, scale: 1.00, opacity: 0.86, hidden: false },
    drift:     { x: 0.86, y: 0.75, scale: 1.00, opacity: 0.86, hidden: false },
    nitro:     { x: 0.67, y: 0.77, scale: 1.00, opacity: 0.88, hidden: false },
    item:      { x: 0.15, y: 0.65, scale: 0.96, opacity: 0.88, hidden: false },
    pause:     { x: 0.09, y: 0.24, scale: 0.92, opacity: 0.82, hidden: false },
    cam:       { x: 0.23, y: 0.24, scale: 0.92, opacity: 0.82, hidden: false },
    reset:     { x: 0.09, y: 0.32, scale: 0.92, opacity: 0.82, hidden: false },
    rear:      { x: 0.23, y: 0.32, scale: 0.92, opacity: 0.82, hidden: false }
  };

  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

  function mirrorLayout(src) {
    const out = cloneObj(src);
    const swapIds = ['gas', 'brake', 'drift', 'nitro', 'item', 'shiftDown', 'shiftUp', 'steer'];
    for (const k of swapIds) if (out[k]) out[k].x = +(1 - out[k].x).toFixed(3);
    // 左转/右转整体移到右侧，但保持左转在右转左边以符合直觉
    if (out.left && out.right) {
      const lx = +(1 - src.right.x).toFixed(3);
      const rx = +(1 - src.left.x).toFixed(3);
      out.left.x = lx; out.left.y = src.right.y;
      out.right.x = rx; out.right.y = src.left.y;
    }
    return out;
  }

  function buildClawLandscape() {
    const out = cloneObj(CLASSIC_LANDSCAPE);
    out.left.y = 0.81; out.right.y = 0.81; out.steer.y = 0.81;
    out.gas.y = 0.81; out.brake.y = 0.83;
    out.shiftDown = { x: 0.08, y: 0.41, scale: 0.98, opacity: 0.85, hidden: false };
    out.shiftUp   = { x: 0.19, y: 0.41, scale: 0.98, opacity: 0.85, hidden: false };
    out.item      = { x: 0.13, y: 0.56, scale: 0.98, opacity: 0.88, hidden: false };
    out.drift     = { x: 0.91, y: 0.39, scale: 1.04, opacity: 0.88, hidden: false };
    out.nitro     = { x: 0.80, y: 0.43, scale: 1.04, opacity: 0.88, hidden: false };
    return out;
  }

  function buildClawPortrait() {
    const out = cloneObj(CLASSIC_PORTRAIT);
    out.drift     = { x: 0.86, y: 0.64, scale: 1.02, opacity: 0.88, hidden: false };
    out.nitro     = { x: 0.68, y: 0.66, scale: 1.02, opacity: 0.88, hidden: false };
    out.shiftDown = { x: 0.14, y: 0.64, scale: 0.95, opacity: 0.85, hidden: false };
    out.shiftUp   = { x: 0.33, y: 0.64, scale: 0.95, opacity: 0.85, hidden: false };
    out.item      = { x: 0.24, y: 0.54, scale: 0.96, opacity: 0.88, hidden: false };
    return out;
  }

  function buildAutoGas(src, isPort) {
    const out = cloneObj(src);
    out.gas.hidden = true;
    out.left.scale = 1.08; out.right.scale = 1.08; out.steer.scale = 1.06;
    out.brake.scale = 1.12; out.drift.scale = 1.08; out.nitro.scale = 1.08;
    if (isPort) {
      out.brake = { x: 0.85, y: 0.87, scale: 1.12, opacity: 0.88, hidden: false };
      out.drift = { x: 0.86, y: 0.74, scale: 1.08, opacity: 0.88, hidden: false };
      out.nitro = { x: 0.67, y: 0.82, scale: 1.08, opacity: 0.88, hidden: false };
    } else {
      out.brake = { x: 0.90, y: 0.80, scale: 1.12, opacity: 0.88, hidden: false };
      out.drift = { x: 0.90, y: 0.55, scale: 1.08, opacity: 0.88, hidden: false };
      out.nitro = { x: 0.79, y: 0.74, scale: 1.08, opacity: 0.88, hidden: false };
      out.item  = { x: 0.78, y: 0.53, scale: 1.02, opacity: 0.88, hidden: false };
    }
    return out;
  }

  const PRESETS = {
    classic: {
      name: '经典双指',
      autoGas: false,
      landscape: CLASSIC_LANDSCAPE,
      portrait: CLASSIC_PORTRAIT
    },
    mirror: {
      name: '镜像左手',
      autoGas: false,
      landscape: mirrorLayout(CLASSIC_LANDSCAPE),
      portrait: mirrorLayout(CLASSIC_PORTRAIT)
    },
    claw: {
      name: '四指抓握',
      autoGas: false,
      landscape: buildClawLandscape(),
      portrait: buildClawPortrait()
    },
    autogas: {
      name: '自动油门',
      autoGas: true,
      landscape: buildAutoGas(CLASSIC_LANDSCAPE, false),
      portrait: buildAutoGas(CLASSIC_PORTRAIT, true)
    }
  };

  const DEFAULT_SETTINGS = {
    touchMode: 'auto',   // 'auto' | 'on' | 'off'
    steerMode: 'buttons', // 'buttons' | 'stick'
    autoGas: false,
    haptic: true,
    snapGrid: true
  };

  const DEFAULT_KEYBINDS = {
    up:        ['KeyW', 'ArrowUp'],
    down:      ['KeyS'],
    left:      ['KeyA'],
    right:     ['KeyD'],
    drift:     ['Space', 'KeyZ'],
    nitro:     ['ShiftLeft', 'ShiftRight', 'KeyX'],
    item:      ['KeyE', 'ControlLeft', 'ControlRight'],
    shiftDown: ['ArrowLeft'],
    shiftUp:   ['ArrowRight'],
    lookBack:  ['ArrowDown'],
    cam:       ['KeyC'],
    reset:     ['KeyR'],
    pause:     ['KeyP'],
    mute:         ['KeyM'],
    music:        ['KeyN'],
    radioStation: ['BracketLeft'],
    radioNext:    ['Tab', 'BracketRight'],
    fps:          ['KeyF']
  };

  const KB_PRESETS = {
    wasd: {
      name: 'WASD 经典',
      binds: DEFAULT_KEYBINDS
    },
    arrows: {
      name: '方向键驾驶',
      binds: {
        up:        ['ArrowUp', 'KeyW'],
        down:      ['ArrowDown', 'KeyS'],
        left:      ['ArrowLeft', 'KeyA'],
        right:     ['ArrowRight', 'KeyD'],
        drift:     ['Space', 'ShiftLeft'],
        nitro:     ['KeyX', 'ShiftRight'],
        item:      ['KeyZ', 'ControlLeft'],
        shiftDown: ['KeyQ'],
        shiftUp:   ['KeyE'],
        lookBack:  ['KeyB'],
        cam:       ['KeyC'],
        reset:     ['KeyR'],
        pause:     ['KeyP'],
        mute:         ['KeyM'],
        music:        ['KeyN'],
        radioStation: ['BracketLeft'],
        radioNext:    ['Tab', 'BracketRight'],
        fps:          ['KeyF']
      }
    },
    ijkl: {
      name: '右手 IJKL',
      binds: {
        up:        ['KeyI'],
        down:      ['KeyK'],
        left:      ['KeyJ'],
        right:     ['KeyL'],
        drift:     ['Space', 'KeyS'],
        nitro:     ['KeyA', 'ShiftLeft'],
        item:      ['KeyD', 'KeyU'],
        shiftDown: ['KeyQ'],
        shiftUp:   ['KeyE'],
        lookBack:  ['KeyO'],
        cam:       ['KeyC'],
        reset:     ['KeyR'],
        pause:     ['KeyP'],
        mute:         ['KeyM'],
        music:        ['KeyN'],
        radioStation: ['BracketLeft'],
        radioNext:    ['Tab', 'BracketRight'],
        fps:          ['KeyF']
      }
    }
  };

  const KEY_ACTION_META = [
    { action: 'up',        label: '油门加速',          group: '驾驶' },
    { action: 'down',      label: '刹车 / 倒车',       group: '驾驶' },
    { action: 'left',      label: '向左转向',          group: '驾驶' },
    { action: 'right',     label: '向右转向',          group: '驾驶' },
    { action: 'drift',     label: '漂移',              group: '驾驶' },
    { action: 'nitro',     label: '氮气加速',          group: '驾驶' },
    { action: 'shiftDown', label: '退档 / 自动挡左看', group: '换挡与视角' },
    { action: 'shiftUp',   label: '升档 / 自动挡右看', group: '换挡与视角' },
    { action: 'lookBack',  label: '按住后视镜视角',    group: '换挡与视角' },
    { action: 'cam',       label: '切换镜头视角',      group: '换挡与视角' },
    { action: 'item',      label: '使用道具',          group: '赛场' },
    { action: 'reset',     label: '赛道复位',          group: '赛场' },
    { action: 'pause',     label: '暂停 / 继续',       group: '赛场' },
    { action: 'mute',         label: '音效静音开关',      group: '系统' },
    { action: 'music',        label: '背景音乐开关',      group: '系统' },
    { action: 'radioStation', label: '切换音乐电台',      group: '系统' },
    { action: 'radioNext',    label: '电台随机切歌',      group: '系统' },
    { action: 'fps',          label: '帧率信息开关',      group: '系统' }
  ];

  function formatKeyCode(code) {
    if (!code) return '--';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
    const map = {
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
      Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
      ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
      AltLeft: 'L-Alt', AltRight: 'R-Alt',
      Enter: 'Enter', Backspace: 'Bksp', Tab: 'Tab',
      BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'",
      Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '='
    };
    return map[code] || code;
  }

  function compactKeyCode(code) {
    if (!code) return '';
    if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
    if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
    if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
    return formatKeyCode(code);
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const $ = (id) => document.getElementById(id);

  function create(hooks) {
    hooks = hooks || {};
    const state = hooks.state || {};
    const touchState = hooks.touch || {};

    let config = loadTouchConfig();
    let keybinds = loadKeybinds();
    let editorOpen = false;
    let kbModalOpen = false;
    let editorBottom = false;
    let drawerOpen = false;
    let selectedBtn = 'gas';
    let editorSnapshot = null;
    let kbListen = null; // { action, index }
    let kbTableEl = null;
    let kbModalListEl = null;

    const activePointers = new Map();
    let dragEdit = null;
    let safeProbe = null;
    let cachedSafe = { top: 0, right: 0, bottom: 0, left: 0 };

    function makeDefaultTouchConfig() {
      return {
        version: 1,
        settings: cloneObj(DEFAULT_SETTINGS),
        layouts: {
          landscape: cloneObj(PRESETS.classic.landscape),
          portrait: cloneObj(PRESETS.classic.portrait)
        }
      };
    }

    function normalizeLayout(raw, fallback) {
      const out = cloneObj(fallback);
      if (!raw || typeof raw !== 'object') return out;
      for (const k in out) {
        const s = raw[k];
        if (!s || typeof s !== 'object') continue;
        if (typeof s.x === 'number' && isFinite(s.x)) out[k].x = clamp(s.x, 0.02, 0.98);
        if (typeof s.y === 'number' && isFinite(s.y)) out[k].y = clamp(s.y, 0.04, 0.96);
        if (typeof s.scale === 'number' && isFinite(s.scale)) out[k].scale = clamp(s.scale, 0.65, 1.60);
        if (typeof s.opacity === 'number' && isFinite(s.opacity)) out[k].opacity = clamp(s.opacity, 0.25, 1.00);
        if (typeof s.hidden === 'boolean' && BUTTON_DEFS[k].optional) out[k].hidden = s.hidden;
      }
      return out;
    }

    function loadTouchConfig() {
      const def = makeDefaultTouchConfig();
      try {
        const raw = JSON.parse(localStorage.getItem(TOUCH_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return def;
        if (raw.settings && typeof raw.settings === 'object') {
          if (['auto', 'on', 'off'].includes(raw.settings.touchMode)) def.settings.touchMode = raw.settings.touchMode;
          if (['buttons', 'stick'].includes(raw.settings.steerMode)) def.settings.steerMode = raw.settings.steerMode;
          if (typeof raw.settings.autoGas === 'boolean') def.settings.autoGas = raw.settings.autoGas;
          if (typeof raw.settings.haptic === 'boolean') def.settings.haptic = raw.settings.haptic;
          if (typeof raw.settings.snapGrid === 'boolean') def.settings.snapGrid = raw.settings.snapGrid;
        }
        if (raw.layouts) {
          def.layouts.landscape = normalizeLayout(raw.layouts.landscape, def.layouts.landscape);
          def.layouts.portrait  = normalizeLayout(raw.layouts.portrait,  def.layouts.portrait);
        }
      } catch (_) { /* ignore */ }
      return def;
    }

    function saveTouchConfig() {
      try { localStorage.setItem(TOUCH_KEY, JSON.stringify(config)); } catch (_) { /* ignore */ }
    }

    function loadKeybinds() {
      const def = cloneObj(DEFAULT_KEYBINDS);
      try {
        const raw = JSON.parse(localStorage.getItem(KB_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return def;
        for (const k in def) {
          if (Array.isArray(raw[k]) && raw[k].length) {
            const cleaned = raw[k].filter((c) => typeof c === 'string' && c.length > 0).slice(0, 3);
            if (cleaned.length) def[k] = cleaned;
          }
        }
        if (def.radioNext.length === 1 && def.radioNext[0] === 'BracketRight') {
          const tabUsed = Object.keys(def).some((k) => k !== 'radioNext' && def[k].includes('Tab'));
          if (!tabUsed) def.radioNext = ['Tab', 'BracketRight'];
        }
      } catch (_) { /* ignore */ }
      return def;
    }

    function saveKeybinds() {
      try { localStorage.setItem(KB_KEY, JSON.stringify(keybinds)); } catch (_) { /* ignore */ }
    }

    /* ---------------- 视口 / 方向 / 安全区 ---------------- */
    function hasCoarsePointer() {
      if (window.matchMedia) {
        if (window.matchMedia('(pointer: coarse)').matches) return true;
        if (window.matchMedia('(pointer: fine)').matches) return false;
      }
      return Boolean('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);
    }

    function isMobileDevice() {
      const w = window.innerWidth, h = window.innerHeight;
      return hasCoarsePointer() && Math.min(w, h) <= 900;
    }

    function isTouchEnabled() {
      if (config.settings.touchMode === 'on') return true;
      if (config.settings.touchMode === 'off') return false;
      return hasCoarsePointer();
    }

    function getOrientationKey() {
      return window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
    }

    function ensureSafeProbe() {
      if (safeProbe) return safeProbe;
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;inset:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);pointer-events:none;visibility:hidden;z-index:-1;';
      document.body.appendChild(el);
      safeProbe = el;
      return el;
    }

    function readSafeInsets() {
      const el = ensureSafeProbe();
      const cs = getComputedStyle(el);
      cachedSafe = {
        top: parseFloat(cs.paddingTop) || 0,
        right: parseFloat(cs.paddingRight) || 0,
        bottom: parseFloat(cs.paddingBottom) || 0,
        left: parseFloat(cs.paddingLeft) || 0
      };
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--sat', cachedSafe.top + 'px');
      rootStyle.setProperty('--sar', cachedSafe.right + 'px');
      rootStyle.setProperty('--sab', cachedSafe.bottom + 'px');
      rootStyle.setProperty('--sal', cachedSafe.left + 'px');
      return cachedSafe;
    }

    function getSafeRect() {
      const ins = readSafeInsets();
      const vv = window.visualViewport;
      const vw = vv ? vv.width : window.innerWidth;
      const vh = vv ? vv.height : window.innerHeight;
      const pad = 6;
      const left = ins.left + pad;
      const top = ins.top + pad;
      const right = Math.max(left + 120, vw - ins.right - pad);
      const bottom = Math.max(top + 120, vh - ins.bottom - pad);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    }

    function updateViewportClasses() {
      const w = window.innerWidth, h = window.innerHeight;
      const touchOn = isTouchEnabled();
      const land = w >= h;
      const compactLand = land && h <= 540;
      const compactPort = !land && w <= 640;
      const b = document.body;
      b.classList.toggle('touch-on', touchOn);
      b.classList.toggle('mobile-landscape', compactLand || (touchOn && land && w <= 1024));
      b.classList.toggle('mobile-portrait', compactPort || (touchOn && !land));
      b.classList.toggle('mobile-compact', compactLand || compactPort);
      state.touch = touchOn;
    }

    function currentLayout() {
      return config.layouts[getOrientationKey()];
    }

    function applyLayout() {
      const rect = getSafeRect();
      const lay = currentLayout();
      for (const name in BUTTON_DEFS) {
        const def = BUTTON_DEFS[name];
        const el = $(def.id);
        const cfg = lay[name];
        if (!el || !cfg) continue;
        const w = Math.round(def.w * cfg.scale);
        const h = Math.round(def.h * cfg.scale);
        const minCx = rect.left + w * 0.5;
        const maxCx = Math.max(minCx, rect.right - w * 0.5);
        const minCy = rect.top + h * 0.5;
        const maxCy = Math.max(minCy, rect.bottom - h * 0.5);
        const cx = clamp(rect.left + cfg.x * rect.width, minCx, maxCx);
        const cy = clamp(rect.top + cfg.y * rect.height, minCy, maxCy);
        el.style.width = w + 'px';
        el.style.height = h + 'px';
        el.style.left = Math.round(cx - w * 0.5) + 'px';
        el.style.top = Math.round(cy - h * 0.5) + 'px';
        el.style.opacity = editorOpen && cfg.hidden ? '0.28' : String(cfg.opacity);
        el.classList.toggle('ed-hidden', Boolean(cfg.hidden));
        if (def.kind === 'stick') {
          const knob = $('tSteerKnob');
          if (knob) {
            const ks = Math.round(Math.min(w, h) * 0.72);
            knob.style.width = ks + 'px';
            knob.style.height = ks + 'px';
          }
        }
      }
      if (editorOpen) syncEditorControls();
    }

    function syncVisibility() {
      updateViewportClasses();
      const wrap = $('touch');
      if (!wrap) return;
      const touchOn = isTouchEnabled();
      const lay = currentLayout();
      const p = hooks.getPlayer ? hooks.getPlayer() : null;
      const inRace = state.mode === 'countdown' || state.mode === 'racing' || state.mode === 'finished';
      const isSpec = Boolean(p && (p.out || state.spectate));
      const resultsOpen = $('results') && !$('results').classList.contains('hidden');
      const outboxOpen = $('outbox') && !$('outbox').classList.contains('hidden');

      const showWrap = editorOpen || (touchOn && inRace && !state.paused && !resultsOpen && !outboxOpen);
      wrap.classList.toggle('hidden', !showWrap);
      wrap.classList.toggle('editing', editorOpen);
      if (!showWrap) {
        clearTouch();
        return;
      }

      for (const name in BUTTON_DEFS) {
        const def = BUTTON_DEFS[name];
        const el = $(def.id);
        const cfg = lay[name];
        if (!el || !cfg) continue;

        let visible = true;
        if (def.kind === 'steer' && config.settings.steerMode !== 'buttons') visible = false;
        if (def.kind === 'stick' && config.settings.steerMode !== 'stick') visible = false;

        if (!editorOpen) {
          if (cfg.hidden) visible = false;
          if (def.cond === 'mt' && state.transmission !== 'mt') visible = false;
          if (def.cond === 'items' && !state.items) visible = false;
          if (isSpec && name !== 'pause' && name !== 'cam') visible = false;
        }
        el.classList.toggle('hidden', !visible);
        el.classList.toggle('ed-selected', editorOpen && selectedBtn === name);
      }
      applyLayout();
      syncGasLabel();
    }

    function syncGasLabel() {
      const gasEl = $('tGas');
      if (!gasEl) return;
      const ag = Boolean(config.settings.autoGas);
      gasEl.classList.toggle('autogas', ag);
      const lbl = gasEl.querySelector('.tb-lbl');
      if (lbl) lbl.textContent = ag ? '自动油门' : '油门';
    }

    /* ---------------- 触觉反馈与多指触控运行时 ---------------- */
    function buzz(ms) {
      if (config.settings.haptic && navigator.vibrate) {
        try { navigator.vibrate(ms || 12); } catch (_) { /* ignore */ }
      }
    }

    function recomputeHoldState() {
      let left = false, right = false, gas = false, brake = false, drift = false, nitro = false, lookBack = false;
      let steerVal = 0;
      activePointers.forEach((p) => {
        if (p.role === 'left') left = true;
        else if (p.role === 'right') right = true;
        else if (p.role === 'gas') gas = true;
        else if (p.role === 'brake') brake = true;
        else if (p.role === 'drift') drift = true;
        else if (p.role === 'nitro') nitro = true;
        else if (p.role === 'lookBack') lookBack = true;
        else if (p.role === 'stick') steerVal = p.val;
      });
      touchState.left = left;
      touchState.right = right;
      touchState.gas = gas;
      touchState.brake = brake;
      touchState.drift = drift;
      touchState.nitro = nitro;
      touchState.lookBack = lookBack;
      touchState.steerVal = steerVal;

      const setOn = (id, on) => { const el = $(id); if (el) el.classList.toggle('on', Boolean(on)); };
      setOn('tLeft', left);
      setOn('tRight', right);
      setOn('tGas', gas);
      setOn('tBrake', brake);
      setOn('tDrift', drift);
      setOn('tNitro', nitro);
      setOn('tRear', lookBack);
      setOn('tSteer', activePointersHasRole('stick'));
    }

    function activePointersHasRole(role) {
      for (const p of activePointers.values()) if (p.role === role) return true;
      return false;
    }

    function clearTouch() {
      activePointers.clear();
      recomputeHoldState();
      updateStickKnob(0);
      ['tItem', 'tDown', 'tUp', 'tCam', 'tReset', 'tPause'].forEach((id) => {
        const el = $(id);
        if (el) el.classList.remove('on');
      });
    }

    function updateStickKnob(val) {
      const track = $('tSteer'), knob = $('tSteerKnob');
      if (!track || !knob) return;
      const w = track.clientWidth || 168;
      const kw = knob.clientWidth || 52;
      const maxOff = Math.max(12, (w - kw) * 0.5 - 6);
      knob.style.transform = `translate3d(${(val * maxOff).toFixed(1)}px, 0, 0)`;
    }

    function calcStickVal(clientX) {
      const track = $('tSteer');
      if (!track) return 0;
      const r = track.getBoundingClientRect();
      const half = Math.max(20, r.width * 0.42);
      let v = (clientX - (r.left + r.width * 0.5)) / half;
      v = clamp(v, -1, 1);
      if (Math.abs(v) < 0.06) v = 0;
      return v;
    }

    function hitSteerButton(x, y) {
      const pad = 12;
      for (const name of ['left', 'right']) {
        const el = $(BUTTON_DEFS[name].id);
        if (!el || el.classList.contains('hidden')) continue;
        const r = el.getBoundingClientRect();
        if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return name;
      }
      return null;
    }

    function bindRuntimeTouch() {
      for (const name in BUTTON_DEFS) {
        const def = BUTTON_DEFS[name];
        const el = $(def.id);
        if (!el) continue;

        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (editorOpen) {
            startEditorDrag(name, el, e);
            return;
          }
          hooks.onAction && hooks.onAction('audioInit');
          if (el.setPointerCapture) {
            try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
          }
          if (def.kind === 'steer') {
            activePointers.set(e.pointerId, { role: name, el });
            recomputeHoldState();
            buzz(8);
          } else if (def.kind === 'stick') {
            const val = calcStickVal(e.clientX);
            activePointers.set(e.pointerId, { role: 'stick', val, el });
            updateStickKnob(val);
            recomputeHoldState();
            buzz(8);
          } else if (def.kind === 'hold') {
            activePointers.set(e.pointerId, { role: def.key, el });
            recomputeHoldState();
            buzz(8);
          } else if (def.kind === 'tap') {
            el.classList.add('on');
            activePointers.set(e.pointerId, { role: 'tap', el });
            buzz(12);
            hooks.onAction && hooks.onAction(name);
          }
        });

        el.addEventListener('pointermove', (e) => {
          if (editorOpen) {
            moveEditorDrag(e);
            return;
          }
          const rec = activePointers.get(e.pointerId);
          if (!rec) return;
          if (rec.role === 'left' || rec.role === 'right') {
            const hit = hitSteerButton(e.clientX, e.clientY);
            if (hit && hit !== rec.role) {
              rec.role = hit;
              recomputeHoldState();
              buzz(6);
            }
          } else if (rec.role === 'stick') {
            const val = calcStickVal(e.clientX);
            rec.val = val;
            updateStickKnob(val);
            recomputeHoldState();
          }
        });

        const release = (e) => {
          if (editorOpen) {
            endEditorDrag(e);
            return;
          }
          const rec = activePointers.get(e.pointerId);
          if (!rec) return;
          if (rec.role === 'tap' && rec.el) rec.el.classList.remove('on');
          if (rec.role === 'stick') updateStickKnob(0);
          activePointers.delete(e.pointerId);
          recomputeHoldState();
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
      }
    }

    function syncRuntimeVisuals(p, itemsInfo, itemsTime, stateTime) {
      if (!p || !isTouchEnabled()) return;
      const nb = $('tNitro');
      if (nb) {
        const pct = Math.round(clamp(p.nitro || 0, 0, 1) * 100);
        nb.style.setProperty('--np', pct + '%');
        nb.classList.toggle('active', Boolean(p.nitroOn));
        nb.classList.toggle('ready', !p.nitroOn && p.nitro > 0.98);
      }
      const ib = $('tItem');
      if (ib && state.items && itemsInfo) {
        const lbl = ib.querySelector('.tb-lbl');
        const ico = ib.querySelector('.tb-ico');
        if (p.item) {
          const rolling = itemsTime < p.itemReady;
          ib.classList.toggle('roll', rolling);
          ib.classList.toggle('ready', !rolling);
          if (rolling) {
            const keys = Object.keys(itemsInfo);
            const k = keys[Math.floor(stateTime * 14) % keys.length];
            if (ico) ico.textContent = (itemsInfo[k] && itemsInfo[k].icon) || '🎲';
            if (lbl) lbl.textContent = '抽取';
          } else {
            const info = itemsInfo[p.item];
            if (ico) ico.textContent = (info && info.icon) || '★';
            if (lbl) lbl.textContent = (info && info.name) || '道具';
          }
        } else {
          ib.classList.remove('roll', 'ready');
          if (ico) ico.textContent = '🎁';
          if (lbl) lbl.textContent = '道具';
        }
      }
    }

    /* ---------------- 可视化触屏键位编辑器 ---------------- */
    function startEditorDrag(name, el, e) {
      selectEditorBtn(name);
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      const rect = getSafeRect();
      const lay = currentLayout();
      const cfg = lay[name];
      const cx = rect.left + cfg.x * rect.width;
      const cy = rect.top + cfg.y * rect.height;
      dragEdit = {
        name,
        pointerId: e.pointerId,
        offX: cx - e.clientX,
        offY: cy - e.clientY
      };
    }

    function moveEditorDrag(e) {
      if (!dragEdit || dragEdit.pointerId !== e.pointerId) return;
      e.preventDefault();
      const rect = getSafeRect();
      const def = BUTTON_DEFS[dragEdit.name];
      const lay = currentLayout();
      const cfg = lay[dragEdit.name];
      const w = def.w * cfg.scale, h = def.h * cfg.scale;
      let nx = (e.clientX + dragEdit.offX - rect.left) / rect.width;
      let ny = (e.clientY + dragEdit.offY - rect.top) / rect.height;
      if (config.settings.snapGrid) {
        nx = Math.round(nx / 0.025) * 0.025;
        ny = Math.round(ny / 0.025) * 0.025;
      }
      const minX = (w * 0.5) / rect.width;
      const maxX = Math.max(minX, 1 - minX);
      const minY = (h * 0.5) / rect.height;
      const maxY = Math.max(minY, 1 - minY);
      cfg.x = clamp(nx, minX, maxX);
      cfg.y = clamp(ny, minY, maxY);
      applyLayout();
    }

    function endEditorDrag(e) {
      if (dragEdit && dragEdit.pointerId === e.pointerId) dragEdit = null;
    }

    function selectEditorBtn(name) {
      if (!BUTTON_DEFS[name]) return;
      selectedBtn = name;
      syncVisibility();
      syncEditorControls();
    }

    function syncEditorControls() {
      const lay = currentLayout();
      let cfg = lay[selectedBtn];
      if (!cfg || (selectedBtn === 'steer' && config.settings.steerMode === 'buttons') || ((selectedBtn === 'left' || selectedBtn === 'right') && config.settings.steerMode === 'stick')) {
        selectedBtn = config.settings.steerMode === 'stick' ? 'steer' : 'gas';
        cfg = lay[selectedBtn];
      }
      const def = BUTTON_DEFS[selectedBtn];
      const orientEl = $('edOrient');
      if (orientEl) orientEl.textContent = getOrientationKey() === 'landscape' ? '横屏布局' : '竖屏布局';
      const selEl = $('edSelName');
      if (selEl) selEl.textContent = def.label;
      const scEl = $('edScale'), scVal = $('edScaleVal');
      if (scEl) scEl.value = String(Math.round(cfg.scale * 100));
      if (scVal) scVal.textContent = Math.round(cfg.scale * 100) + '%';
      const opEl = $('edOpacity'), opVal = $('edOpacityVal');
      if (opEl) opEl.value = String(Math.round(cfg.opacity * 100));
      if (opVal) opVal.textContent = Math.round(cfg.opacity * 100) + '%';
      const hb = $('edHideBtn');
      if (hb) {
        hb.disabled = !def.optional;
        hb.textContent = !def.optional ? '核心按键' : (cfg.hidden ? '已隐藏 · 点此显示' : '显示中 · 点此隐藏');
        hb.classList.toggle('off', Boolean(cfg.hidden));
      }

      const tmWrap = $('edTouchMode');
      if (tmWrap) tmWrap.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === config.settings.touchMode));
      const smWrap = $('edSteerMode');
      if (smWrap) smWrap.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === config.settings.steerMode));

      const ag = $('edAutoGas');
      if (ag) { ag.classList.toggle('sel', config.settings.autoGas); ag.textContent = config.settings.autoGas ? '自动油门: 开' : '自动油门: 关'; }
      const hp = $('edHaptic');
      if (hp) { hp.classList.toggle('sel', config.settings.haptic); hp.textContent = config.settings.haptic ? '触觉震动: 开' : '触觉震动: 关'; }
      const sg = $('edSnap');
      if (sg) { sg.classList.toggle('sel', config.settings.snapGrid); sg.textContent = config.settings.snapGrid ? '网格吸附: 开' : '网格吸附: 关'; }

      syncGuideTouchUI();
    }

    function openEditor() {
      if (editorOpen) return;
      editorSnapshot = cloneObj(config);
      editorOpen = true;
      drawerOpen = false;
      clearTouch();
      const ed = $('layoutEditor');
      if (ed) ed.classList.remove('hidden');
      const dr = $('edDrawer');
      if (dr) dr.classList.add('hidden');
      const bar = document.querySelector('#layoutEditor .ed-bar');
      if (bar) bar.classList.toggle('ed-bar--bottom', editorBottom);
      selectedBtn = config.settings.steerMode === 'stick' ? 'steer' : 'gas';
      hooks.onAction && hooks.onAction('editorOpen');
      syncVisibility();
      syncEditorControls();
    }

    function closeEditor(save) {
      if (!editorOpen) return;
      if (!save && editorSnapshot) {
        config = cloneObj(editorSnapshot);
      } else if (save) {
        saveTouchConfig();
      }
      editorSnapshot = null;
      editorOpen = false;
      dragEdit = null;
      const ed = $('layoutEditor');
      if (ed) ed.classList.add('hidden');
      clearTouch();
      hooks.onAction && hooks.onAction('editorClose');
      syncVisibility();
      syncGuideTouchUI();
      if (save && hooks.showMsg) hooks.showMsg('触屏布局已保存', 'good', 1000);
    }

    function applyPreset(presetId) {
      const p = PRESETS[presetId];
      if (!p) return;
      const orient = getOrientationKey();
      config.layouts[orient] = cloneObj(p[orient]);
      config.settings.autoGas = Boolean(p.autoGas);
      syncVisibility();
      syncEditorControls();
      if (hooks.showMsg) hooks.showMsg(`已套用「${p.name}」`, 'info', 900);
    }

    function bindEditorUI() {
      const sc = $('edScale');
      if (sc) sc.addEventListener('input', () => {
        currentLayout()[selectedBtn].scale = clamp(parseInt(sc.value, 10) / 100, 0.65, 1.60);
        applyLayout();
      });
      const op = $('edOpacity');
      if (op) op.addEventListener('input', () => {
        currentLayout()[selectedBtn].opacity = clamp(parseInt(op.value, 10) / 100, 0.25, 1.00);
        applyLayout();
      });
      const hb = $('edHideBtn');
      if (hb) hb.onclick = () => {
        const def = BUTTON_DEFS[selectedBtn];
        if (!def || !def.optional) return;
        const cfg = currentLayout()[selectedBtn];
        cfg.hidden = !cfg.hidden;
        syncVisibility();
      };
      const dt = $('edDockToggleBtn');
      if (dt) dt.onclick = () => {
        editorBottom = !editorBottom;
        const bar = document.querySelector('#layoutEditor .ed-bar');
        if (bar) bar.classList.toggle('ed-bar--bottom', editorBottom);
        dt.textContent = editorBottom ? '↕ 移到顶部' : '↕ 移到底部';
      };
      const db = $('edDrawerBtn');
      if (db) db.onclick = () => {
        drawerOpen = !drawerOpen;
        const dr = $('edDrawer');
        if (dr) dr.classList.toggle('hidden', !drawerOpen);
        db.classList.toggle('sel', drawerOpen);
      };
      const tmWrap = $('edTouchMode');
      if (tmWrap) tmWrap.querySelectorAll('button').forEach((b) => {
        b.onclick = () => { setTouchMode(b.dataset.v, false); syncEditorControls(); };
      });
      const smWrap = $('edSteerMode');
      if (smWrap) smWrap.querySelectorAll('button').forEach((b) => {
        b.onclick = () => {
          config.settings.steerMode = b.dataset.v === 'stick' ? 'stick' : 'buttons';
          selectedBtn = config.settings.steerMode === 'stick' ? 'steer' : 'left';
          syncVisibility();
        };
      });
      const ag = $('edAutoGas');
      if (ag) ag.onclick = () => {
        config.settings.autoGas = !config.settings.autoGas;
        currentLayout().gas.hidden = config.settings.autoGas;
        syncVisibility();
      };
      const hp = $('edHaptic');
      if (hp) hp.onclick = () => {
        config.settings.haptic = !config.settings.haptic;
        if (config.settings.haptic) buzz(18);
        syncEditorControls();
      };
      const sg = $('edSnap');
      if (sg) sg.onclick = () => {
        config.settings.snapGrid = !config.settings.snapGrid;
        syncEditorControls();
      };
      const prWrap = $('edPresets');
      if (prWrap) prWrap.querySelectorAll('button[data-preset]').forEach((b) => {
        b.onclick = () => applyPreset(b.dataset.preset);
      });
      const rst = $('edResetBtn');
      if (rst) rst.onclick = () => {
        const orient = getOrientationKey();
        config.layouts[orient] = cloneObj(PRESETS.classic[orient]);
        config.settings.autoGas = false;
        config.settings.steerMode = 'buttons';
        syncVisibility();
        if (hooks.showMsg) hooks.showMsg('已恢复本屏默认布局', 'info', 900);
      };
      const can = $('edCancelBtn');
      if (can) can.onclick = () => closeEditor(false);
      const sav = $('edSaveBtn');
      if (sav) sav.onclick = () => closeEditor(true);
      const toKb = $('edToKbBtn');
      if (toKb) toKb.onclick = () => { closeEditor(true); openKeybindModal(); };
    }

    function openKeybindModal() {
      if (kbModalOpen) return;
      if (editorOpen) closeEditor(true);
      kbModalOpen = true;
      kbListen = null;
      const el = $('kbModal');
      if (el) el.classList.remove('hidden');
      hooks.onAction && hooks.onAction('kbModalOpen');
      renderAllKeybindUIs();
      syncKbPresetUI();
    }

    function closeKeybindModal() {
      if (!kbModalOpen) return;
      kbListen = null;
      kbModalOpen = false;
      const el = $('kbModal');
      if (el) el.classList.add('hidden');
      renderAllKeybindUIs();
      hooks.onAction && hooks.onAction('kbModalClose');
    }

    function openControlSettings() {
      if (isTouchEnabled()) openEditor();
      else openKeybindModal();
    }

    function setTouchMode(mode, persist) {
      if (!['auto', 'on', 'off'].includes(mode)) return;
      config.settings.touchMode = mode;
      if (persist) saveTouchConfig();
      syncVisibility();
      syncGuideTouchUI();
      hooks.onAction && hooks.onAction('touchModeChanged');
    }

    function syncGuideTouchUI() {
      const wrap = $('guideTouchMode');
      if (!wrap) return;
      wrap.querySelectorAll('button[data-v]').forEach((b) => {
        b.classList.toggle('sel', b.dataset.v === config.settings.touchMode);
      });
    }

    /* ---------------- 键盘改键引擎 ---------------- */
    function matchKey(code) {
      const hits = [];
      for (const action in keybinds) {
        if (keybinds[action].includes(code)) hits.push(action);
      }
      return hits;
    }

    function getKeyLabel(action, compact) {
      const list = keybinds[action] || [];
      if (!list.length) return '--';
      const fn = compact ? compactKeyCode : formatKeyCode;
      return list.map(fn).join(' / ');
    }

    function renderKeybindRows(tbody, items) {
      if (!tbody) return;
      tbody.innerHTML = '';
      items.forEach(({ action, label }) => {
        const tr = document.createElement('tr');
        const tdKeys = document.createElement('td');
        const tdLbl = document.createElement('td');
        tdLbl.textContent = label;

        const wrap = document.createElement('div');
        wrap.className = 'kb-slot-wrap';
        const arr = keybinds[action] || [];
        arr.forEach((code, idx) => {
          const isList = kbListen && kbListen.action === action && kbListen.index === idx;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'kb-bind-btn' + (isList ? ' listening' : '');
          b.textContent = isList ? '请按键…' : formatKeyCode(code);
          b.title = '点击修改此键位';
          b.onclick = () => startKeyListen(action, idx);
          wrap.appendChild(b);
          if (arr.length > 1) {
            const rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'kb-del-btn';
            rm.textContent = '×';
            rm.title = '移除备用按键';
            rm.onclick = () => {
              keybinds[action].splice(idx, 1);
              kbListen = null;
              saveKeybinds();
              renderAllKeybindUIs();
              syncKbPresetUI();
              hooks.onAction && hooks.onAction('keybindsChanged');
            };
            wrap.appendChild(rm);
          }
        });
        if (arr.length < 2) {
          const isAdd = kbListen && kbListen.action === action && kbListen.index === arr.length;
          const add = document.createElement('button');
          add.type = 'button';
          add.className = 'kb-bind-btn kb-add-btn' + (isAdd ? ' listening' : '');
          add.textContent = isAdd ? '请按键…' : '+';
          add.title = '添加备用按键';
          add.onclick = () => startKeyListen(action, arr.length);
          wrap.appendChild(add);
        }
        tdKeys.appendChild(wrap);
        tr.appendChild(tdKeys);
        tr.appendChild(tdLbl);
        tbody.appendChild(tr);
      });
    }

    function renderKeybindUI(tableEl) {
      if (tableEl) kbTableEl = tableEl;
      renderKeybindRows(kbTableEl, KEY_ACTION_META);
    }

    function renderKeybindModalUI(containerEl) {
      if (containerEl) kbModalListEl = containerEl;
      if (!kbModalListEl) return;
      kbModalListEl.innerHTML = '';
      const cols = [
        [
          { title: '驾驶操控', groups: ['驾驶'] },
          { title: '换挡与视角', groups: ['换挡与视角'] }
        ],
        [
          { title: '赛场功能', groups: ['赛场'] },
          { title: '系统快捷键', groups: ['系统'] }
        ]
      ];
      cols.forEach((secList) => {
        const col = document.createElement('div');
        col.className = 'kbm-col';
        secList.forEach((sec) => {
          const box = document.createElement('div');
          box.className = 'guide-box kbm-sec';
          const h3 = document.createElement('h3');
          h3.textContent = sec.title;
          box.appendChild(h3);
          const tbl = document.createElement('table');
          tbl.className = 'keys';
          const tb = document.createElement('tbody');
          renderKeybindRows(tb, KEY_ACTION_META.filter((m) => sec.groups.includes(m.group)));
          tbl.appendChild(tb);
          box.appendChild(tbl);
          col.appendChild(box);
        });
        kbModalListEl.appendChild(col);
      });
    }

    function renderAllKeybindUIs() {
      renderKeybindUI();
      renderKeybindModalUI();
    }

    function matchKbPreset() {
      for (const pid in KB_PRESETS) {
        const b = KB_PRESETS[pid].binds;
        let same = true;
        for (const a in b) {
          const cur = keybinds[a] || [];
          const ref = b[a] || [];
          if (cur.length !== ref.length || cur.some((v, i) => v !== ref[i])) { same = false; break; }
        }
        if (same) return pid;
      }
      return '';
    }

    function syncKbPresetUI() {
      const cur = matchKbPreset();
      ['kbPresets', 'guideKbPresets'].forEach((id) => {
        const wrap = $(id);
        if (!wrap) return;
        wrap.querySelectorAll('button[data-kbpreset]').forEach((b) => {
          b.classList.toggle('sel', b.dataset.kbpreset === cur);
        });
      });
    }

    function applyKeybindPreset(presetId) {
      const p = KB_PRESETS[presetId];
      if (!p) return;
      keybinds = cloneObj(p.binds);
      kbListen = null;
      saveKeybinds();
      renderAllKeybindUIs();
      syncKbPresetUI();
      hooks.onAction && hooks.onAction('keybindsChanged');
      if (hooks.showMsg) hooks.showMsg(`已套用「${p.name}」键位`, 'good', 950);
    }

    function startKeyListen(action, index) {
      kbListen = { action, index };
      renderAllKeybindUIs();
    }

    function cancelKeyListen() {
      if (!kbListen) return;
      kbListen = null;
      renderAllKeybindUIs();
    }

    function handleKeyListen(e) {
      if (!kbListen) return false;
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        cancelKeyListen();
        return true;
      }
      if (e.code === 'F11' || e.code === 'MetaLeft' || e.code === 'MetaRight') {
        if (hooks.showMsg) hooks.showMsg('该系统按键保留，请换一个键', 'warn', 1000);
        return true;
      }
      const { action, index } = kbListen;
      const oldCode = keybinds[action][index];
      const newCode = e.code;
      let swappedAction = '';

      // 冲突处理：从其他动作中移除或互换
      for (const other in keybinds) {
        if (other === action) continue;
        const oi = keybinds[other].indexOf(newCode);
        if (oi !== -1) {
          if (keybinds[other].length > 1) {
            keybinds[other].splice(oi, 1);
          } else if (oldCode) {
            keybinds[other][oi] = oldCode;
            const meta = KEY_ACTION_META.find((m) => m.action === other);
            swappedAction = meta ? meta.label : other;
          } else {
            if (hooks.showMsg) hooks.showMsg('目标按键已被占用且无法替换', 'warn', 1000);
            kbListen = null;
            renderAllKeybindUIs();
            return true;
          }
        }
      }
      // 同一动作去重
      const dupIdx = keybinds[action].indexOf(newCode);
      if (dupIdx !== -1 && dupIdx !== index) {
        keybinds[action].splice(dupIdx, 1);
      } else {
        keybinds[action][index] = newCode;
      }
      kbListen = null;
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      saveKeybinds();
      renderAllKeybindUIs();
      syncKbPresetUI();
      hooks.onAction && hooks.onAction('keybindsChanged');
      if (hooks.showMsg) {
        const curMeta = KEY_ACTION_META.find((m) => m.action === action);
        const msg = swappedAction
          ? `${curMeta ? curMeta.label : action} → ${formatKeyCode(newCode)}（已与「${swappedAction}」互换）`
          : `${curMeta ? curMeta.label : action} → ${formatKeyCode(newCode)}`;
        hooks.showMsg(msg, 'info', 1000);
      }
      return true;
    }

    function resetKeybinds() {
      keybinds = cloneObj(DEFAULT_KEYBINDS);
      kbListen = null;
      saveKeybinds();
      renderAllKeybindUIs();
      syncKbPresetUI();
      hooks.onAction && hooks.onAction('keybindsChanged');
      if (hooks.showMsg) hooks.showMsg('已恢复默认键盘键位', 'info', 900);
    }

    function init() {
      bindRuntimeTouch();
      bindEditorUI();
      const tm = $('guideTouchMode');
      if (tm) tm.querySelectorAll('button[data-v]').forEach((b) => {
        b.onclick = () => setTouchMode(b.dataset.v, true);
      });
      const gl = $('guideLayoutBtn');
      if (gl) gl.onclick = () => openEditor();
      const gk = $('guideKbModalBtn');
      if (gk) gk.onclick = () => openKeybindModal();
      const kr = $('kbResetBtn');
      if (kr) kr.onclick = resetKeybinds;
      const kmDone = $('kbModalDoneBtn');
      if (kmDone) kmDone.onclick = closeKeybindModal;
      const kmReset = $('kbModalResetBtn');
      if (kmReset) kmReset.onclick = resetKeybinds;
      const kmTouch = $('kbToTouchBtn');
      if (kmTouch) kmTouch.onclick = () => { closeKeybindModal(); openEditor(); };
      const kmEl = $('kbModal');
      if (kmEl) kmEl.addEventListener('pointerdown', (e) => { if (e.target === kmEl) closeKeybindModal(); });
      ['kbPresets', 'guideKbPresets'].forEach((id) => {
        const wrap = $(id);
        if (wrap) wrap.querySelectorAll('button[data-kbpreset]').forEach((b) => {
          b.onclick = () => applyKeybindPreset(b.dataset.kbpreset);
        });
      });

      kbTableEl = $('kbBindTable');
      kbModalListEl = $('kbModalList');
      renderAllKeybindUIs();
      syncKbPresetUI();
      syncVisibility();
      hooks.onAction && hooks.onAction('keybindsChanged');
    }

    function onResize() {
      clearTouch();
      syncVisibility();
    }

    return {
      init,
      onResize,
      isMobileDevice,
      isTouchEnabled,
      isAutoGas: () => Boolean(config.settings.autoGas),
      isEditorOpen: () => editorOpen,
      isKeybindModalOpen: () => kbModalOpen,
      isListeningKey: () => Boolean(kbListen),
      openEditor,
      closeEditor,
      openKeybindModal,
      closeKeybindModal,
      openControlSettings,
      applyPreset,
      applyKeybindPreset,
      setTouchMode,
      clearTouch,
      syncVisibility,
      syncRuntimeVisuals,
      matchKey,
      getKeyLabel,
      handleKeyListen,
      cancelKeyListen,
      resetKeybinds,
      renderKeybindUI,
      getConfig: () => cloneObj(config),
      getKeybinds: () => cloneObj(keybinds)
    };
  }

  G.Controls = { create, BUTTON_DEFS, PRESETS, KB_PRESETS, DEFAULT_KEYBINDS, formatKeyCode };
})(window);
