/* ============================================================
 *  极速音乐电台 (Turbo Radio)
 *  - 收录 22 首 NoCopyrightSounds (NCS) 免费正版英文赛车热曲
 *  - 支持 5 个电台频道、洗牌随机播放、上一首/下一首、音量调节
 *  - 自动处理浏览器首次交互音频解锁，断网/加载失败 3 次自动切换内置合成器
 * ============================================================ */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const STORAGE_KEY = 'turborush_radio_v1';
  const LOAD_TIMEOUT_MS = 12000;
  const MAX_HISTORY = 20;

  const STATIONS = [
    { id: 'all',   name: '全频混播', en: 'ALL MIX FM',  icon: '📻', tag: '22首英文热单随机',     color: '#ff9a2e', type: 'stream' },
    { id: 'pulse', name: '极速人声', en: 'PULSE FM',    icon: '⚡', tag: '活力电音人声',         color: '#18c6ff', type: 'stream' },
    { id: 'dnb',   name: '氮气冲刺', en: 'NITRO DNB',   icon: '🔥', tag: '170+ BPM 鼓打贝斯',    color: '#ff5252', type: 'stream' },
    { id: 'drift', name: '暗夜狂飙', en: 'DRIFT ARENA', icon: '🎸', tag: '暗黑重拍 / 漂移燃曲',  color: '#c084fc', type: 'stream' },
    { id: 'synth', name: '复古合成', en: 'SYNTH FM',    icon: '🎹', tag: '内置离线合成器',       color: '#34d399', type: 'synth' }
  ];

  const TRACKS = [
    // Pulse FM (8 tracks)
    { id: 'onandon',       title: 'On & On',             artist: 'Cartoon, Jéja (feat. Daniel Levi)',                    genre: 'Future Bass',       station: 'pulse', url: 'https://audio.ncs.io/onandon/original-a5ee15a1.mp3' },
    { id: 'heroestonight', title: 'Heroes Tonight',      artist: 'Janji (feat. Johnning)',                               genre: 'Progressive House', station: 'pulse', url: 'https://audio.ncs.io/ht/original-b3d52bae.mp3' },
    { id: 'makememove',    title: 'Make Me Move',        artist: 'Culture Code (feat. KARRA)',                           genre: 'Future Bass',       station: 'pulse', url: 'https://audio.ncs.io/makememove/original-a26188f8.mp3' },
    { id: 'lightitup',     title: 'Light It Up',         artist: 'Robin Hustin, TobiMorrow (feat. Jex)',                 genre: 'Future Bounce',     station: 'pulse', url: 'https://audio.ncs.io/lightitup/original-0f28d409.mp3' },
    { id: 'wherewestarted',title: 'Where We Started',    artist: 'Lost Sky (feat. Jex)',                                 genre: 'Melodic Trap',      station: 'pulse', url: 'https://audio.ncs.io/wherewestarted/original-fb5b3093.mp3' },
    { id: 'electric',      title: 'Electric',            artist: 'Vaance, Deerock (feat. Robbie Rosen)',                 genre: 'Electronic Pop',    station: 'pulse', url: 'https://audio.ncs.io/electric/original-d2a283b8.mp3' },
    { id: 'wildfire',      title: 'WILDFIRE',            artist: 'Jim Yosef, Sara Skinner',                              genre: 'Electro House',     station: 'pulse', url: 'https://audio.ncs.io/wildfire/original-c9f68b33.mp3' },
    { id: 'firefly2',      title: 'Firefly pt. II',      artist: 'Jim Yosef (feat. STARLYTE)',                           genre: 'Melodic EDM',       station: 'pulse', url: 'https://audio.ncs.io/fireflypt2/original-dce7c47d.mp3' },

    // Nitro DnB (6 tracks)
    { id: 'whywelose',     title: 'Why We Lose',         artist: 'Cartoon, Jéja (feat. Coleman Trapp)',                  genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/whywelose/original-c74297e4.mp3' },
    { id: 'overdrive',     title: 'Overdrive',           artist: 'Millbrook (feat. Ellerslie)',                          genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/overdrive/original-36669436.mp3' },
    { id: 'colorblind',    title: 'Colorblind',          artist: 'Netrum, Halvorsen',                                    genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/colorblind/original-56e049c7.mp3' },
    { id: 'phoenix',       title: 'Phoenix',             artist: 'Netrum, Halvorsen',                                    genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/phoenix/original-f04aaedf.mp3' },
    { id: 'runaway',       title: 'Runaway',             artist: 'Halcyon (feat. Valentina Franco)',                     genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/runaway/original-e14e4788.mp3' },
    { id: 'renegade',      title: 'Renegade',            artist: '3rd Prototype (feat. Harley Bird & Valentina Franco)', genre: 'Drum & Bass',       station: 'dnb',   url: 'https://audio.ncs.io/renegade/original-870d113b.mp3' },

    // Drift Arena (8 tracks)
    { id: 'royalty',       title: 'Royalty',             artist: 'Egzod, Maestro Chives, Neoni',                         genre: 'Dark Trap',         station: 'drift', url: 'https://audio.ncs.io/royalty/original-34b6a41e.mp3' },
    { id: 'fearless2',     title: 'Fearless Pt. II',     artist: 'Lost Sky (feat. Chris Linton)',                        genre: 'Trap / Bass',       station: 'drift', url: 'https://audio.ncs.io/fearless2/original-483d6c60.mp3' },
    { id: 'mortals',       title: 'Mortals',             artist: 'Warriyo (feat. Laura Brehm)',                          genre: 'Future Trap',       station: 'drift', url: 'https://audio.ncs.io/mortals/original-1bcab384.mp3' },
    { id: 'superhero',     title: 'Superhero',           artist: 'Unknown Brain (feat. Chris Linton)',                   genre: 'Trap / Bass',       station: 'drift', url: 'https://audio.ncs.io/superhero/original-7a2cc4c8.mp3' },
    { id: 'livealie',      title: 'Live A Lie',          artist: 'Rival, Egzod (feat. Andreas Stone)',                   genre: 'Electronic Rock',   station: 'drift', url: 'https://audio.ncs.io/livealie/original-90d7fe21.mp3' },
    { id: 'wtwb',          title: 'Watch The World Burn',artist: 'Paul Flint (feat. Chris Linton)',                      genre: 'Heavy Bass',        station: 'drift', url: 'https://audio.ncs.io/wtwb/original-ce41038b.mp3' },
    { id: 'warriors',      title: 'Warriors',            artist: 'Asketa & Natan Chaim, Requenze, M.I.M.E',              genre: 'Bass Anthem',       station: 'drift', url: 'https://audio.ncs.io/warriors/original-e985876a.mp3' },
    { id: 'burnitdown',    title: 'Burn It Down',        artist: 'Robin Hustin, Jessica Chertock',                       genre: 'Electro Bass',      station: 'drift', url: 'https://audio.ncs.io/burnitdown/original-03159a75.mp3' }
  ];

  let prefs = { stationId: 'all', volume: 0.48, shuffle: true };
  let el = null;
  let initialized = false;
  let queue = [];
  let seqIdx = -1;
  let history = [];
  let currentTrack = null;
  let status = 'idle'; // idle | loading | playing | waiting | synth | offline | off
  let pendingUnlock = false;
  let failStreak = 0;
  let fallbackSynth = false;
  let paused = false;
  let pageHidden = false;
  let loadTimer = null;
  let loadToken = 0;
  const listeners = new Set();

  function loadPrefs() {
    try {
      const raw = JSON.parse(root.localStorage ? root.localStorage.getItem(STORAGE_KEY) || 'null' : 'null');
      if (!raw || typeof raw !== 'object') return;
      if (typeof raw.stationId === 'string' && STATIONS.some(s => s.id === raw.stationId)) {
        prefs.stationId = raw.stationId;
      }
      if (typeof raw.volume === 'number' && isFinite(raw.volume)) {
        prefs.volume = clamp(raw.volume, 0, 1);
      }
      if (typeof raw.shuffle === 'boolean') {
        prefs.shuffle = raw.shuffle;
      }
    } catch (_) { /* ignore */ }
  }

  function savePrefs() {
    try {
      if (root.localStorage) root.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) { /* ignore */ }
  }

  function isMusicEnabled() {
    const A = G.Audio;
    return A ? Boolean(A.musicOn && !A.muted) : true;
  }

  function getStation(id) {
    const targetId = id || prefs.stationId;
    return STATIONS.find(s => s.id === targetId) || STATIONS[0];
  }

  function getStationTracks(stationId) {
    const st = getStation(stationId);
    if (st.type === 'synth') return [];
    if (st.id === 'all') return TRACKS.slice();
    return TRACKS.filter(t => t.station === st.id);
  }

  function clearLoadTimer() {
    if (loadTimer) {
      clearTimeout(loadTimer);
      loadTimer = null;
    }
  }

  function emit(opts) {
    const snap = R.getState();
    for (const cb of listeners) {
      try { cb(snap, opts || {}); } catch (_) { /* ignore */ }
    }
  }

  function updateMediaSession() {
    try {
      const nav = root.navigator;
      if (!nav || !('mediaSession' in nav)) return;
      const ms = nav.mediaSession;
      if (currentTrack && typeof root.MediaMetadata === 'function') {
        ms.metadata = new root.MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: 'Turbo Rush · ' + getStation().en
        });
      }
      if (typeof ms.setActionHandler === 'function') {
        ms.setActionHandler('previoustrack', () => R.prev());
        ms.setActionHandler('nexttrack', () => R.next(false));
      }
    } catch (_) { /* ignore */ }
  }

  function applyVolume() {
    const active = isMusicEnabled();
    const eff = active ? clamp(prefs.volume * (paused ? 0.55 : 1), 0, 1) : 0;
    if (el) {
      try { el.volume = eff; } catch (_) { /* ignore */ }
    }
    if (G.Audio && G.Audio.setSynthVolume) {
      G.Audio.setSynthVolume(clamp(prefs.volume * (paused ? 0.55 : 1), 0, 1));
    }
  }

  function refillQueue(avoidId) {
    const list = getStationTracks(prefs.stationId).slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    if (avoidId && list.length > 1 && list[0].id === avoidId) {
      const swapIdx = 1 + Math.floor(Math.random() * (list.length - 1));
      const tmp = list[0]; list[0] = list[swapIdx]; list[swapIdx] = tmp;
    }
    queue = list;
  }

  function pickNextTrack(forceRandom) {
    const list = getStationTracks(prefs.stationId);
    if (!list.length) return null;
    if (forceRandom || prefs.shuffle) {
      const avoidId = currentTrack ? currentTrack.id : null;
      if (!queue.length) refillQueue(avoidId);
      let next = queue.shift();
      if (avoidId && list.length > 1 && next && next.id === avoidId) {
        if (!queue.length) refillQueue(avoidId);
        next = queue.shift();
      }
      return next || list[0];
    }
    seqIdx = (seqIdx + 1) % list.length;
    return list[seqIdx];
  }

  function pushHistory(track) {
    if (!track) return;
    if (history.length && history[history.length - 1].id === track.id) return;
    history.push(track);
    if (history.length > MAX_HISTORY) history.shift();
  }

  function stopStreamElement() {
    clearLoadTimer();
    loadToken++;
    if (el) {
      try { el.pause(); } catch (_) { /* ignore */ }
    }
  }

  function activateSynth(asFallback) {
    stopStreamElement();
    fallbackSynth = Boolean(asFallback);
    pendingUnlock = false;
    if (!asFallback) currentTrack = null;
    applyVolume();
    if (!isMusicEnabled() || pageHidden) {
      if (G.Audio && G.Audio.stopSynthMusic) G.Audio.stopSynthMusic();
      status = isMusicEnabled() ? (asFallback ? 'offline' : 'synth') : 'off';
      emit({ toast: false });
      return;
    }
    status = asFallback ? 'offline' : 'synth';
    if (G.Audio && G.Audio.startSynthMusic) G.Audio.startSynthMusic();
    emit({ toast: !asFallback });
  }

  function handleLoadError(token) {
    if (token !== loadToken) return;
    clearLoadTimer();
    if (getStation().type !== 'stream' || !isMusicEnabled()) return;
    failStreak++;
    if (failStreak < 3) {
      R.next(true);
    } else {
      activateSynth(true);
    }
  }

  function loadAndPlay(track, opts) {
    if (!track) return;
    opts = opts || {};
    const token = ++loadToken;
    clearLoadTimer();
    fallbackSynth = false;
    if (G.Audio && G.Audio.stopSynthMusic) G.Audio.stopSynthMusic();

    if (!opts.fromHistory && currentTrack && currentTrack.id !== track.id) {
      pushHistory(currentTrack);
    }
    currentTrack = track;

    const list = getStationTracks(prefs.stationId);
    const idx = list.findIndex(t => t.id === track.id);
    if (idx >= 0) seqIdx = idx;

    if (!el) {
      activateSynth(true);
      return;
    }

    if (!isMusicEnabled() || pageHidden) {
      try { el.pause(); } catch (_) { /* ignore */ }
      if (el.src !== track.url) el.src = track.url;
      status = isMusicEnabled() ? 'waiting' : 'off';
      applyVolume();
      emit({ toast: false });
      return;
    }

    status = 'loading';
    pendingUnlock = false;
    applyVolume();
    if (el.src !== track.url) {
      el.src = track.url;
    } else {
      try { el.currentTime = 0; } catch (_) { /* ignore */ }
    }
    emit({ toast: Boolean(opts.toast) });

    loadTimer = setTimeout(() => handleLoadError(token), LOAD_TIMEOUT_MS);

    try {
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (token !== loadToken) return;
          if (err && err.name === 'NotAllowedError') {
            clearLoadTimer();
            pendingUnlock = true;
            status = 'waiting';
            emit({ toast: false });
          } else if (err && err.name === 'AbortError') {
            // Skipped or superseded by another load
          } else {
            handleLoadError(token);
          }
        });
      }
    } catch (err) {
      if (err && err.name === 'NotAllowedError') {
        clearLoadTimer();
        pendingUnlock = true;
        status = 'waiting';
        emit({ toast: false });
      } else {
        handleLoadError(token);
      }
    }
  }

  function createAudioElement() {
    if (el || typeof root.Audio !== 'function') return;
    // IMPORTANT: Never set crossOrigin on <audio> or attach MediaElementSource;
    // audio.ncs.io streams cleanly as a plain HTML5 <audio> element without CORS headers.
    const audio = new root.Audio();
    audio.preload = 'auto';
    audio.loop = false;
    applyVolume();

    audio.addEventListener('canplay', () => {
      clearLoadTimer();
    });
    audio.addEventListener('playing', () => {
      clearLoadTimer();
      failStreak = 0;
      fallbackSynth = false;
      pendingUnlock = false;
      if (G.Audio && G.Audio.stopSynthMusic) G.Audio.stopSynthMusic();
      status = 'playing';
      updateMediaSession();
      emit({ toast: true });
    });
    audio.addEventListener('ended', () => {
      R.next(true);
    });
    audio.addEventListener('error', () => {
      handleLoadError(loadToken);
    });
    el = audio;
  }

  const R = {
    STATIONS,
    TRACKS,

    init() {
      if (initialized) return;
      initialized = true;
      loadPrefs();
      createAudioElement();
      refillQueue(null);
      if (getStation().type === 'stream') {
        const list = getStationTracks(prefs.stationId);
        if (list.length) {
          currentTrack = pickNextTrack();
        }
      }
      applyVolume();
      emit({ toast: false });
    },

    ensurePlaying() {
      if (!initialized) R.init();
      applyVolume();
      if (!isMusicEnabled() || pageHidden) {
        if (!isMusicEnabled()) status = 'off';
        emit({ toast: false });
        return;
      }
      const st = getStation();
      if (st.type === 'synth') {
        activateSynth(false);
        return;
      }
      if (fallbackSynth) {
        activateSynth(true);
        return;
      }
      if (el && currentTrack && !el.paused && el.src === currentTrack.url && status === 'playing') {
        return;
      }
      if (!currentTrack) currentTrack = pickNextTrack();
      if (currentTrack) loadAndPlay(currentTrack, { toast: false });
      else activateSynth(true);
    },

    unlock() {
      if (!initialized) R.init();
      if (!isMusicEnabled() || pageHidden) return;
      const st = getStation();
      if (st.type === 'synth' || fallbackSynth) {
        if (G.Audio && G.Audio.startSynthMusic) G.Audio.startSynthMusic();
        return;
      }
      if (pendingUnlock || !el || el.paused || status === 'waiting' || status === 'idle') {
        if (!currentTrack) currentTrack = pickNextTrack();
        if (currentTrack) loadAndPlay(currentTrack, { toast: false });
      }
    },

    getStation() {
      return getStation();
    },

    getStationTracks(stationId) {
      return getStationTracks(stationId);
    },

    getTrack() {
      return currentTrack;
    },

    getState() {
      const st = getStation();
      return {
        station: st,
        stationId: st.id,
        track: st.type === 'synth' || fallbackSynth ? null : currentTrack,
        tracks: getStationTracks(st.id),
        volume: prefs.volume,
        shuffle: prefs.shuffle,
        musicOn: isMusicEnabled(),
        muted: G.Audio ? Boolean(G.Audio.muted) : false,
        paused,
        status: !isMusicEnabled() ? 'off' : status,
        pendingUnlock,
        fallbackSynth
      };
    },

    setStation(stationId) {
      if (!initialized) R.init();
      const target = getStation(stationId);
      const changed = target.id !== prefs.stationId;
      prefs.stationId = target.id;
      savePrefs();
      failStreak = 0;
      fallbackSynth = false;
      pendingUnlock = false;
      if (changed) {
        history = [];
        seqIdx = -1;
        queue = [];
      }
      if (target.type === 'synth') {
        activateSynth(false);
        return;
      }
      refillQueue(null);
      const list = getStationTracks(target.id);
      if (changed || !currentTrack || !list.some(t => t.id === currentTrack.id)) {
        currentTrack = pickNextTrack();
      }
      if (isMusicEnabled() && !pageHidden) {
        loadAndPlay(currentTrack, { toast: true });
      } else {
        stopStreamElement();
        status = isMusicEnabled() ? 'waiting' : 'off';
        emit({ toast: false });
      }
    },

    nextStation(dir) {
      if (!initialized) R.init();
      const stepDir = dir < 0 ? -1 : 1;
      const idx = STATIONS.findIndex(s => s.id === prefs.stationId);
      const next = STATIONS[(idx + stepDir + STATIONS.length) % STATIONS.length];
      R.setStation(next.id);
      return next;
    },

    next(auto, forceRandom) {
      if (!initialized) R.init();
      const st = getStation();
      if (st.type === 'synth') {
        activateSynth(false);
        return null;
      }
      if (!auto) failStreak = 0;
      const track = pickNextTrack(Boolean(forceRandom));
      if (!track) {
        activateSynth(true);
        return null;
      }
      if (isMusicEnabled() && !pageHidden) {
        loadAndPlay(track, { toast: !auto || status === 'playing' });
      } else {
        currentTrack = track;
        emit({ toast: false });
      }
      return track;
    },

    prev() {
      if (!initialized) R.init();
      const st = getStation();
      if (st.type === 'synth') {
        activateSynth(false);
        return null;
      }
      failStreak = 0;
      if (el && el.currentTime > 4 && currentTrack && !fallbackSynth) {
        try { el.currentTime = 0; } catch (_) { /* ignore */ }
        if (isMusicEnabled() && !pageHidden && el.paused) loadAndPlay(currentTrack, { toast: false, fromHistory: true });
        return currentTrack;
      }
      const prevTrack = history.pop();
      if (prevTrack) {
        const list = getStationTracks(prefs.stationId);
        if (list.some(t => t.id === prevTrack.id)) {
          loadAndPlay(prevTrack, { toast: true, fromHistory: true });
          return prevTrack;
        }
      }
      return R.next(false);
    },

    playTrack(trackId) {
      if (!initialized) R.init();
      const idxAll = TRACKS.findIndex(t => t.id === trackId);
      if (idxAll < 0) return null;
      const track = TRACKS[idxAll];
      const st = getStation();
      if (st.type === 'synth' || (st.id !== 'all' && track.station !== st.id)) {
        prefs.stationId = 'all';
        savePrefs();
        refillQueue(track.id);
      }
      failStreak = 0;
      fallbackSynth = false;
      if (G.Audio && !G.Audio.musicOn && G.Audio.setMusic) G.Audio.setMusic(true);
      loadAndPlay(track, { toast: true });
      return track;
    },

    setVolume(v) {
      if (!initialized) R.init();
      prefs.volume = clamp(Number(v) || 0, 0, 1);
      savePrefs();
      applyVolume();
      emit({ toast: false });
    },

    toggleShuffle() {
      if (!initialized) R.init();
      prefs.shuffle = !prefs.shuffle;
      savePrefs();
      if (prefs.shuffle) refillQueue(currentTrack ? currentTrack.id : null);
      emit({ toast: false });
      return prefs.shuffle;
    },

    setPaused(p) {
      paused = Boolean(p);
      applyVolume();
      emit({ toast: false });
    },

    setPageHidden(hidden) {
      pageHidden = Boolean(hidden);
      if (pageHidden) {
        if (el) { try { el.pause(); } catch (_) { /* ignore */ } }
        if (G.Audio && G.Audio.stopSynthMusic) G.Audio.stopSynthMusic();
      } else {
        R.syncAudioState();
      }
    },

    syncAudioState() {
      if (!initialized) return;
      applyVolume();
      if (!isMusicEnabled()) {
        stopStreamElement();
        if (G.Audio && G.Audio.stopSynthMusic) G.Audio.stopSynthMusic();
        status = 'off';
        emit({ toast: false });
        return;
      }
      if (pageHidden) return;
      const st = getStation();
      if (st.type === 'synth') {
        activateSynth(false);
      } else if (fallbackSynth) {
        activateSynth(true);
      } else if (!el || el.paused || status === 'off' || status === 'idle' || status === 'waiting') {
        R.ensurePlaying();
      }
    },

    needsUnlock() {
      return Boolean(pendingUnlock && isMusicEnabled() && getStation().type === 'stream' && !fallbackSynth);
    },

    onChange(cb) {
      if (typeof cb === 'function') listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };

  G.Radio = R;
})(typeof window !== 'undefined' ? window : globalThis);
