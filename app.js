/* global window, document, localStorage, navigator, requestAnimationFrame */
(function () {
  "use strict";

  var BASE = window.GAME_DATA;
  var I18N = window.I18N || {};
  var STORAGE_KEY = "soz_top_state_v1";
  var LANG_ORDER = ["uz", "en", "ru"];
  var MAX_WHEEL_RADIUS = 84;
  var WHEEL_CENTER = 122;

  /* ===== Helpers ===== */
  function $(id) {
    return document.getElementById(id);
  }

  function todayKey() {
    // Always use Uzbekistan time (UTC+5, no DST) so daily limits reset at 00:00 UZT
    var uz = new Date(Date.now() + 5 * 60 * 60 * 1000);
    var m = String(uz.getUTCMonth() + 1).padStart(2, "0");
    var day = String(uz.getUTCDate()).padStart(2, "0");
    return uz.getUTCFullYear() + "-" + m + "-" + day;
  }
  var lastCheckedDayKey = todayKey();

  function shuffleArray(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function generateRoomCode() {
    return "SZ-" + String(1000 + Math.floor(Math.random() * 9000));
  }

  function getActivePack() {
    if (state.lang === "en" && window.GAME_DATA_EN) return window.GAME_DATA_EN;
    if (state.lang === "ru" && window.GAME_DATA_RU) return window.GAME_DATA_RU;
    return BASE;
  }

  function getDict() {
    return I18N[state.lang] || I18N.uz || {};
  }

  function t(key, vars) {
    var dict = getDict();
    var str = dict[key];
    if (typeof str !== "string") {
      str = (I18N.uz && I18N.uz[key]) || key;
    }
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        str = str.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
      });
    }
    return str;
  }

  /* ===== Persistent State ===== */
  function emptyLangProgress() {
    return { currentLevelIdx: 0, completedLevels: 0, levelProgress: {} };
  }

  function defaultState() {
    return {
      lang: "uz",
      langChosen: false,
      playerName: "O‘yinchi",
      coins: 50,
      diamonds: 0,
      boosters: { letter: 1, target: 0, multi: 0, word: 0 },
      totalWordsFound: 0,
      duelWins: 0,
      soundOn: true,
      musicOn: true,
      hapticOn: true,
      lastMusicTrack: -1,
      seasonMode: "auto",
      account: null,
      letterStyle: "crystal",
      unlockedLetterStyles: ["crystal"],
      progressByLang: {
        uz: emptyLangProgress(),
        en: emptyLangProgress(),
        ru: emptyLangProgress()
      },
      lastSpinDate: "",
      dailyStreak: 0,
      lastDailyDate: "",
      floatingGiftNextAt: 0,
      gamesSinceAd: 0,
      adCoinsDate: "",
      adCoinsCount: 0,
      spinAdDate: "",
      spinAdCount: 0,
      firstLaunchAt: Date.now(),
      withdrawHistory: [],
      referralCode: "",
      referredByCode: "",
      referralStartGames: -1,
      myReferralBonusClaimed: false,
      claimedReferralUids: [],
      refundedWithdrawIds: [],
      stars: 0,
      dailyStars: 0,
      dailyStarsDate: "",
      lastDailyLbClaimDate: "",
      lastDailyLbSeenDate: "",
      dailyQuests: null,
      invitedCount: 0,
      vipUntil: 0,
      vipPlusUntil: 0,
      vipProUntil: 0,
      pendingVipReqId: "",
      appliedVipReqIds: [],
      tournament: {
        pool: 0,
        players: 0,
        myTickets: 0,
        endsAt: 0
      }
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (parsed && parsed.account && parsed.account.type === "guest") {
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
        return defaultState();
      }
      var base = defaultState();
      Object.keys(base).forEach(function (k) {
        if (parsed[k] !== undefined) base[k] = parsed[k];
      });
      if (LANG_ORDER.indexOf(base.lang) === -1) base.lang = "uz";
      if (typeof base.langChosen !== "boolean") base.langChosen = false;
      if (!base.boosters || typeof base.boosters !== "object") {
        base.boosters = { letter: 1, target: 0, multi: 0, word: 0 };
      } else {
        ["letter", "target", "multi", "word"].forEach(function (id) {
          if (typeof base.boosters[id] !== "number") base.boosters[id] = base.boosters[id] || 0;
        });
      }
      if (["auto", "spring", "summer", "autumn", "winter"].indexOf(base.seasonMode) === -1) {
        base.seasonMode = "auto";
      }
      if (typeof base.diamonds !== "number" || base.diamonds < 0) base.diamonds = 0;
      if (typeof base.adCoinsCount !== "number" || base.adCoinsCount < 0) base.adCoinsCount = 0;
      if (typeof base.adCoinsDate !== "string") base.adCoinsDate = "";
      if (typeof base.spinAdCount !== "number" || base.spinAdCount < 0) base.spinAdCount = 0;
      if (typeof base.spinAdDate !== "string") base.spinAdDate = "";
      if (typeof base.firstLaunchAt !== "number" || base.firstLaunchAt <= 0) base.firstLaunchAt = Date.now();
      if (!Array.isArray(base.withdrawHistory)) base.withdrawHistory = [];
      if (typeof base.referralCode !== "string" || !base.referralCode) {
        base.referralCode = "WOW-" + String(Math.floor(100000 + Math.random() * 900000));
      }
      if (typeof base.referredByCode !== "string") base.referredByCode = "";
      if (typeof base.invitedCount !== "number" || base.invitedCount < 0) base.invitedCount = 0;
      if (typeof base.vipUntil !== "number" || base.vipUntil < 0) base.vipUntil = 0;
      if (typeof base.vipPlusUntil !== "number" || base.vipPlusUntil < 0) base.vipPlusUntil = 0;
      if (typeof base.vipProUntil !== "number" || base.vipProUntil < 0) base.vipProUntil = 0;
      if (!base.tournament || typeof base.tournament !== "object") {
        base.tournament = { pool: 0, players: 0, myTickets: 0, endsAt: Date.now() + 7 * 24 * 60 * 60 * 1000 };
      } else {
        if (typeof base.tournament.pool !== "number") base.tournament.pool = 0;
        if (typeof base.tournament.players !== "number") base.tournament.players = 0;
        if (typeof base.tournament.myTickets !== "number") base.tournament.myTickets = 0;
        if (typeof base.tournament.endsAt !== "number" || base.tournament.endsAt <= 0) {
          base.tournament.endsAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
        }
      }
      // Legacy test-data reset removed so reinstalled APKs never wipe player diamonds
      if (typeof base.musicOn !== "boolean") base.musicOn = true;
      if (typeof base.hapticOn !== "boolean") base.hapticOn = true;
      if (typeof base.lastMusicTrack !== "number") base.lastMusicTrack = -1;
      if (!Array.isArray(base.unlockedLetterStyles) || base.unlockedLetterStyles.indexOf("crystal") === -1) {
        base.unlockedLetterStyles = ["crystal"];
      }
      var validStyle = BASE.LETTER_STYLES.some(function (s) { return s.id === base.letterStyle; });
      if (!validStyle) base.letterStyle = "crystal";

      // Migrate legacy single-language fields into progressByLang.uz
      if (!base.progressByLang || typeof base.progressByLang !== "object") {
        base.progressByLang = {
          uz: emptyLangProgress(),
          en: emptyLangProgress(),
          ru: emptyLangProgress()
        };
      }
      LANG_ORDER.forEach(function (lc) {
        if (!base.progressByLang[lc] || typeof base.progressByLang[lc] !== "object") {
          base.progressByLang[lc] = emptyLangProgress();
        }
        var lp = base.progressByLang[lc];
        if (!lp.levelProgress || typeof lp.levelProgress !== "object") lp.levelProgress = {};
        if (typeof lp.currentLevelIdx !== "number" || lp.currentLevelIdx < 0) lp.currentLevelIdx = 0;
        if (typeof lp.completedLevels !== "number" || lp.completedLevels < 0) lp.completedLevels = 0;
      });
      if (parsed.levelProgress && typeof parsed.levelProgress === "object" && Object.keys(base.progressByLang.uz.levelProgress).length === 0) {
        base.progressByLang.uz.levelProgress = parsed.levelProgress;
      }
      if (typeof parsed.currentLevelIdx === "number" && base.progressByLang.uz.currentLevelIdx === 0) {
        base.progressByLang.uz.currentLevelIdx = Math.max(0, parsed.currentLevelIdx);
      }
      if (typeof parsed.completedLevels === "number" && base.progressByLang.uz.completedLevels === 0) {
        base.progressByLang.uz.completedLevels = Math.max(0, parsed.completedLevels);
      }
      try {
      if (!localStorage.getItem("soz_top_ref_reset_v2")) {
        base.referredByCode = "";
        base.invitedCount = 0;
        base.claimedReferralUids = [];
        base.myReferralBonusClaimed = false;
        localStorage.setItem("soz_top_ref_reset_v2", "1");
      }
    } catch (e) {}
    return base;
    } catch (e) {
      return defaultState();
    }
  }

  var state = loadState();

  function getLangProg() {
    if (!state.progressByLang[state.lang]) {
      state.progressByLang[state.lang] = emptyLangProgress();
    }
    return state.progressByLang[state.lang];
  }

  function saveState() {
    // Guest sessions are intentionally NOT persisted locally or synced to cloud
    if (state && state.account && state.account.type === "guest") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore storage errors
    }
    if (window.WoWFirebase && typeof window.WoWFirebase.syncState === "function") {
      window.WoWFirebase.syncState(state);
    }
  }

  /* ===== Sound Synthesizer (Web Audio API) ===== */
  var SoundFX = (function () {
    var ctx = null;
    var noiseBuffer = null;
    var trainMaster = null;
    var whistleMaster = null;
    var trainChugTimer = null;
    var trainStopTimer = null;
    var trainActive = false;

    function ensureCtx() {
      if (!state.soundOn) return null;
      try {
        if (!ctx) {
          var AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          ctx = new AudioCtx();
        }
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function getCtx() {
      var c = ensureCtx();
      if (!c) return null;
      if (c.state === "suspended") {
        try { c.resume(); } catch (e) { /* ignore */ }
      }
      return c;
    }

    function unlockAndRun(cb) {
      var c = ensureCtx();
      if (!c) return;
      if (c.state === "running") {
        if (typeof cb === "function") cb(c);
        return;
      }
      try {
        var res = c.resume();
        if (res && typeof res.then === "function") {
          res.then(function () {
            if (typeof cb === "function") cb(c);
          }).catch(function () { /* ignore */ });
        } else if (typeof cb === "function") {
          cb(c);
        }
      } catch (e) {
        // ignore audio errors
      }
    }

    function createNoiseBuffer(c) {
      if (noiseBuffer) return noiseBuffer;
      var len = c.sampleRate;
      var buffer = c.createBuffer(1, len, c.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      noiseBuffer = buffer;
      return buffer;
    }

    function playChugPulse(c, dest, strong) {
      try {
        var now = c.currentTime;
        var src = c.createBufferSource();
        src.buffer = createNoiseBuffer(c);

        var filter = c.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(strong ? 260 : 210, now);
        filter.Q.setValueAtTime(0.85, now);

        var gain = c.createGain();
        var peak = strong ? 0.55 : 0.34;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.165);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        src.start(now);
        src.stop(now + 0.19);

        // Crisp metallic rail-clack on strong beats
        if (strong) {
          var osc = c.createOscillator();
          var cg = c.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(64, now + 0.048);
          cg.gain.setValueAtTime(0.24, now);
          cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);
          osc.connect(cg);
          cg.connect(dest);
          osc.start(now);
          osc.stop(now + 0.065);
        }
      } catch (e) {
        // ignore audio errors
      }
    }

    function playSingleWhistleToot(c, dest, startTime, duration) {
      var freqs = [587.33, 739.99, 880.0]; // Warm vintage D-major steam chord
      var amps = [0.22, 0.15, 0.11];
      freqs.forEach(function (f, i) {
        var osc = c.createOscillator();
        var g = c.createGain();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f * 0.96, startTime);
        osc.frequency.exponentialRampToValueAtTime(f, startTime + 0.07);
        osc.frequency.setValueAtTime(f, startTime + Math.max(0.1, duration - 0.1));
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, startTime + duration);

        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.exponentialRampToValueAtTime(amps[i], startTime + 0.055);
        g.gain.setValueAtTime(amps[i], startTime + Math.max(0.1, duration - 0.11));
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(g);
        g.connect(dest);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.05);
      });

      // Breathy steam hiss accompanying the whistle
      var nSrc = c.createBufferSource();
      nSrc.buffer = createNoiseBuffer(c);
      var bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1750, startTime);
      bp.Q.setValueAtTime(2.2, startTime);
      var ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, startTime);
      ng.gain.exponentialRampToValueAtTime(0.09, startTime + 0.05);
      ng.gain.setValueAtTime(0.075, startTime + Math.max(0.1, duration - 0.12));
      ng.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      nSrc.start(startTime);
      nSrc.stop(startTime + duration + 0.05);
    }

    function playTrainWhistle(c, dest, delaySec) {
      try {
        var t0 = c.currentTime + (delaySec || 0);
        // Double whistle: "TUUU — TUUUUU!"
        playSingleWhistleToot(c, dest, t0, 0.55);
        playSingleWhistleToot(c, dest, t0 + 0.78, 0.85);
      } catch (e) {
        // ignore audio errors
      }
    }

    function fadeOutNode(node, c) {
      if (!node || !c) return;
      try {
        var now = c.currentTime;
        node.gain.cancelScheduledValues(now);
        node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), now);
        node.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        setTimeout(function () {
          try { node.disconnect(); } catch (err) { /* ignore */ }
        }, 160);
      } catch (e) {
        // ignore audio errors
      }
    }

    function stopTrain() {
      trainActive = false;
      clearInterval(trainChugTimer);
      clearTimeout(trainStopTimer);
      trainChugTimer = null;
      trainStopTimer = null;
      fadeOutNode(trainMaster, ctx);
      fadeOutNode(whistleMaster, ctx);
      trainMaster = null;
      whistleMaster = null;
    }

    function startTrainPass(durationMs, whistleDelaySec) {
      stopTrain();
      var c = ensureCtx();
      if (!c || c.state !== "running") return; // Never queue deferred pass that could leak into gameplay!
      try {
        var durSec = (durationMs || 8500) / 1000;
        var now = c.currentTime;

        // Distance-aware lowpass filter for chug & clack (muffled far -> crisp center -> muted far)
        var distanceFilter = c.createBiquadFilter();
        distanceFilter.type = "lowpass";
        distanceFilter.Q.setValueAtTime(0.65, now);
        distanceFilter.frequency.setValueAtTime(600, now);
        distanceFilter.frequency.exponentialRampToValueAtTime(1400, now + durSec * 0.2);
        distanceFilter.frequency.exponentialRampToValueAtTime(3200, now + durSec * 0.42);
        distanceFilter.frequency.setValueAtTime(3200, now + durSec * 0.56);
        distanceFilter.frequency.exponentialRampToValueAtTime(1250, now + durSec * 0.78);
        distanceFilter.frequency.exponentialRampToValueAtTime(550, now + durSec);

        // Strong, unmistakable proximity gain curve
        var master = c.createGain();
        master.gain.setValueAtTime(0.14, now);
        master.gain.exponentialRampToValueAtTime(0.55, now + durSec * 0.19);
        master.gain.exponentialRampToValueAtTime(1.15, now + durSec * 0.39);
        master.gain.setValueAtTime(1.15, now + durSec * 0.56);
        master.gain.exponentialRampToValueAtTime(0.42, now + durSec * 0.76);
        master.gain.exponentialRampToValueAtTime(0.001, now + durSec);

        distanceFilter.connect(master);
        master.connect(c.destination);
        trainMaster = master;

        // Dedicated clear whistle bus (bypasses chug lowpass so double toot rings crisp & warm!)
        var wGain = c.createGain();
        wGain.gain.setValueAtTime(0.9, now);
        wGain.connect(c.destination);
        whistleMaster = wGain;
        trainActive = true;

        var beat = 0;
        playChugPulse(c, distanceFilter, true);
        trainChugTimer = setInterval(function () {
          if (!trainActive || !state.soundOn) {
            stopTrain();
            return;
          }
          beat += 1;
          playChugPulse(c, distanceFilter, beat % 2 === 0);
        }, 210);

        // Loud, warm double steam whistle as locomotive enters the viaduct
        playTrainWhistle(c, wGain, typeof whistleDelaySec === "number" ? whistleDelaySec : 0.9);

        trainStopTimer = setTimeout(stopTrain, durationMs || 8500);
      } catch (e) {
        stopTrain();
      }
    }

    function playTone(freq, duration, type, volume, delay) {
      var c = getCtx();
      if (!c) return;
      try {
        var now = c.currentTime + (delay || 0);
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(volume || 0.08, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (e) {
        // ignore audio errors
      }
    }

    // ===== 3 Rotating Ambient Background Music Tracks =====
    var MUSIC_TRACKS = [
      {
        name: "Samarqand Tongi",
        tempoMs: 620,
        wave: "sine",
        notes: [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66, 261.63],
        bass: [130.81, 130.81, 164.81, 164.81, 146.83, 146.83, 130.81, 130.81]
      },
      {
        name: "Ipak Yo‘li",
        tempoMs: 560,
        wave: "triangle",
        notes: [293.66, 329.63, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63, 293.66],
        bass: [146.83, 146.83, 116.54, 116.54, 130.81, 130.81, 146.83, 146.83]
      },
      {
        name: "Buxoro Oqshomi",
        tempoMs: 680,
        wave: "sine",
        notes: [329.63, 392.0, 493.88, 440.0, 392.0, 329.63, 293.66, 392.0, 440.0, 493.88, 523.25, 493.88, 440.0, 392.0, 329.63, 293.66],
        bass: [164.81, 164.81, 146.83, 146.83, 130.81, 130.81, 123.47, 123.47]
      },
      {
        name: "Xiva Yulduzlari",
        tempoMs: 590,
        wave: "sine",
        notes: [392.0, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63, 392.0, 440.0, 523.25, 587.33, 523.25, 493.88, 440.0, 392.0, 329.63],
        bass: [196.0, 196.0, 164.81, 164.81, 146.83, 146.83, 196.0, 196.0]
      },
      {
        name: "Zomin Shamoli",
        tempoMs: 540,
        wave: "triangle",
        notes: [349.23, 392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 349.23, 440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0],
        bass: [174.61, 174.61, 130.81, 130.81, 146.83, 146.83, 174.61, 174.61]
      },
      {
        name: "Chorvoq To‘lqini",
        tempoMs: 640,
        wave: "sine",
        notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63],
        bass: [130.81, 130.81, 146.83, 146.83, 174.61, 174.61, 196.0, 196.0]
      },
      {
        name: "Navro‘z Bayram",
        tempoMs: 340,
        wave: "triangle",
        notes: [392.0, 493.88, 587.33, 493.88, 523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 493.88],
        bass: [196.0, 196.0, 130.81, 130.81, 146.83, 146.83, 196.0, 146.83]
      },
      {
        name: "Quyoshli Kun",
        tempoMs: 310,
        wave: "triangle",
        notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 659.25, 698.46, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 392.0],
        bass: [130.81, 196.0, 174.61, 196.0, 146.83, 196.0, 130.81, 196.0]
      }
    ];
    var musicTimer = null;
    var musicStep = 0;
    var musicTrackIdx = 0;
    var musicPlaying = false;

    function playMusicNote(c, freq, durSec, type, vol) {
      try {
        var now = c.currentTime;
        var osc = c.createOscillator();
        var g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(now);
        osc.stop(now + durSec + 0.04);
      } catch (e) { /* ignore */ }
    }

    function stopMusic() {
      musicPlaying = false;
      clearInterval(musicTimer);
      musicTimer = null;
    }

    function startMusic(forceIdx) {
      stopMusic();
      if (!state.soundOn || !state.musicOn) return;
      var c = ensureCtx();
      if (!c) return;
      if (c.state !== "running") {
        unlockAndRun(function () { startMusic(forceIdx); });
        return;
      }
      if (typeof forceIdx === "number") {
        musicTrackIdx = forceIdx % MUSIC_TRACKS.length;
      }
      var track = MUSIC_TRACKS[musicTrackIdx % MUSIC_TRACKS.length];
      musicPlaying = true;
      musicStep = 0;

      function tickNote() {
        if (!musicPlaying || !state.soundOn || !state.musicOn) {
          stopMusic();
          return;
        }
        var note = track.notes[musicStep % track.notes.length];
        playMusicNote(c, note, (track.tempoMs / 1000) * 1.45, track.wave, 0.068);
        if (musicStep % 2 === 0) {
          var bass = track.bass[(musicStep / 2) % track.bass.length];
          playMusicNote(c, bass, (track.tempoMs / 1000) * 2.6, "sine", 0.044);
        }
        musicStep += 1;
        // Automatically advance to the next track after 2 full loops (~15-20s)
        if (musicStep >= track.notes.length * 2) {
          musicTrackIdx = (musicTrackIdx + 1) % MUSIC_TRACKS.length;
          state.lastMusicTrack = musicTrackIdx;
          saveState();
          startMusic(musicTrackIdx);
        }
      }
      tickNote();
      musicTimer = setInterval(tickNote, track.tempoMs);
    }

    return {
      unlock: function () {
        getCtx();
      },
      unlockAndRun: unlockAndRun,
      isTrainPlaying: function () {
        return trainActive && ctx && ctx.state === "running";
      },
      isMusicPlaying: function () {
        return musicPlaying;
      },
      vipReveal: function () {
        if (!state.soundOn) return;
        var c = ensureCtx();
        if (!c || c.state !== "running") return;
        try {
          var now = c.currentTime;
          var freqs = [783.99, 987.77, 1174.66, 1567.98];
          freqs.forEach(function (f, i) {
            var t = now + i * 0.065;
            var osc = c.createOscillator();
            var g = c.createGain();
            osc.type = i === freqs.length - 1 ? "triangle" : "sine";
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(i === freqs.length - 1 ? 0.16 : 0.11, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + (i === freqs.length - 1 ? 0.65 : 0.28));
            osc.connect(g);
            g.connect(c.destination);
            osc.start(t);
            osc.stop(t + 0.7);
          });
        } catch (e) { /* ignore */ }
      },
      startMusic: startMusic,
      stopMusic: stopMusic,
      startTrainPass: startTrainPass,
      stopTrain: stopTrain,
      playTrainWhistle: playTrainWhistle,
      tap: function (step) {
        var notes = [523, 587, 659, 740, 784, 880, 988];
        playTone(notes[(step || 0) % notes.length], 0.12, "sine", 0.07);
      },
      good: function () {
        playTone(523.25, 0.18, "triangle", 0.08, 0);
        playTone(659.25, 0.22, "triangle", 0.08, 0.07);
        playTone(783.99, 0.28, "sine", 0.08, 0.14);
      },
      bad: function () {
        playTone(210, 0.16, "triangle", 0.07, 0);
        playTone(170, 0.22, "sine", 0.06, 0.08);
      },
      win: function () {
        playTone(523.25, 0.2, "sine", 0.09, 0);
        playTone(659.25, 0.2, "sine", 0.09, 0.09);
        playTone(783.99, 0.22, "sine", 0.09, 0.18);
        playTone(1046.5, 0.42, "triangle", 0.1, 0.27);
      },
      tick: function () {
        if (!state.soundOn) return;
        var c = ensureCtx();
        if (!c || c.state !== "running") return;
        try {
          var now = c.currentTime;
          var osc = c.createOscillator();
          var g = c.createGain();
          osc.type = "triangle";
          osc.frequency.setValueAtTime(980, now);
          osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.18, now + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
          osc.connect(g);
          g.connect(c.destination);
          osc.start(now);
          osc.stop(now + 0.06);
        } catch (e) { /* ignore */ }
      }
    };
  })();

  /* ===== Haptic Feedback (Tebranish) ===== */
  var Haptic = {
    vibrate: function (pattern) {
      if (!state.hapticOn) return;
      try {
        if (window.AndroidHaptic && typeof window.AndroidHaptic.vibrate === "function") {
          var ms = Array.isArray(pattern) ? pattern[0] : Number(pattern || 35);
          window.AndroidHaptic.vibrate(ms);
          if (Array.isArray(pattern) && pattern.length >= 3) {
            setTimeout(function () {
              try { window.AndroidHaptic.vibrate(pattern[2]); } catch (e2) { /* ignore */ }
            }, (pattern[0] || 30) + (pattern[1] || 40));
          }
          return;
        }
        if (navigator && typeof navigator.vibrate === "function") {
          navigator.vibrate(pattern);
        }
      } catch (e) { /* ignore */ }
    },
    tap: function () { this.vibrate(10); },
    good: function () { this.vibrate([18, 28, 26]); },
    bad: function () { this.vibrate([38, 24, 38]); },
    win: function () { this.vibrate([24, 30, 30, 40]); }
  };

  /* ===== Toast & Confetti ===== */
  var toastTimer = null;
  function showToast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2100);
  }

  function launchConfetti() {
    var layer = $("confetti-layer");
    var colors = ["#2f7cf6", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4"];
    for (var i = 0; i < 34; i++) {
      var piece = document.createElement("div");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "%";
      piece.style.background = colors[i % colors.length];
      piece.style.animationDuration = (1.6 + Math.random() * 1.4) + "s";
      piece.style.animationDelay = (Math.random() * 0.25) + "s";
      piece.style.transform = "rotate(" + Math.floor(Math.random() * 360) + "deg)";
      layer.appendChild(piece);
      (function (p) {
        setTimeout(function () {
          if (p.parentNode) p.parentNode.removeChild(p);
        }, 3200);
      })(piece);
    }
  }

  /* ===== Rewarded Ad Simulator ===== */
  var adInterval = null;
  function showSimulatedAd(rewardLabel, onComplete, adKind) {
    var kind = adKind || "rewarded";
    // Telegram Mini App: use Adsgram when configured (ZERO effect on Android APK / AdMob)
    if (window.WoWTelegram && typeof window.WoWTelegram.isMiniApp === "function" && window.WoWTelegram.isMiniApp()) {
      if (typeof window.WoWTelegram.showAd === "function" && window.WoWTelegram.showAd(kind, onComplete)) return;
    }
    if (window.WoWAdMob && typeof window.WoWAdMob.showAd === "function" && window.WoWAdMob.isNativeReady()) {
      if (window.WoWAdMob.showAd(kind, onComplete)) return;
    }
    clearInterval(adInterval);
    var modal = $("modal-ad");
    var fill = $("ad-progress-fill");
    var text = $("ad-countdown-text");
    $("modal-ad-title").textContent = t("adTitle");
    $("modal-ad-text").textContent = t("adText", { reward: rewardLabel });
    fill.style.width = "0%";
    text.textContent = t("adSeconds", { n: 3 });
    modal.classList.add("open");

    var elapsed = 0;
    var total = 3000;
    var step = 100;
    adInterval = setInterval(function () {
      elapsed += step;
      var pct = Math.min(100, (elapsed / total) * 100);
      fill.style.width = pct + "%";
      var left = Math.max(0, Math.ceil((total - elapsed) / 1000));
      text.textContent = left > 0 ? t("adSeconds", { n: left }) : t("adDone");
      if (elapsed >= total) {
        clearInterval(adInterval);
        modal.classList.remove("open");
        if (typeof onComplete === "function") onComplete();
      }
    }, step);
  }

  /* ===== Translations & Language Switching ===== */
  function setText(id, val) {
    var el = $(id);
    if (el) el.textContent = val;
  }

  function applyTranslations() {
    var d = getDict();
    document.documentElement.lang = state.lang;
    document.title = t("title");

    setText("splash-title", t("title"));
    if (d.splashTips && d.splashTips.length > 0) {
      setText("splash-tip", d.splashTips[0]);
    }
    setText("btn-splash-play", t("splashPlay"));
    if ($("splash-loading-text") && $("btn-splash-play").classList.contains("hidden")) {
      setText("splash-loading-text", t("splashPreparing"));
    }

    setText("target-prompt-text", t("targetPrompt"));
    setText("btn-cancel-target", t("cancel"));
    setText("btn-clear", t("clearMini"));
    setText("btn-submit-word", t("submitWord"));
    if (d.boosters) {
      setText("label-booster-letter", d.boosters.letter);
      setText("label-booster-target", d.boosters.target);
      setText("label-booster-multi", d.boosters.multi);
      setText("label-booster-word", d.boosters.word);
    }

    if (d.tabs) {
      setText("tab-label-game", d.tabs.game);
      setText("tab-label-wheel", d.tabs.wheel);
      setText("tab-label-duel", d.tabs.duel);
      setText("tab-label-map", d.tabs.map);
      setText("tab-label-withdraw", d.tabs.withdraw);
      setText("tab-label-profile", d.tabs.profile);
    renderWithdrawModal();
    }

    setText("wheel-title", t("wheelTitle"));
    setText("wheel-sub", t("wheelSub"));
    updateWheelButtons();
    setText("daily-title", t("dailyTitle"));

    setText("duel-title", t("duelTitle"));
    setText("duel-sub", t("duelSub"));
    setText("duel-note", t("duelNote"));
    setText("btn-create-room", t("createRoom"));
    setText("room-code-label", t("roomCodeLabel"));
    setText("btn-copy-room", t("copy"));
    if ($("join-room-input")) $("join-room-input").placeholder = t("joinPlaceholder");
    setText("btn-join-room", t("joinBtn"));
    setText("btn-start-duel", t("startDuel"));
    setText("btn-duel-clear", t("clearBtn"));
    setText("btn-duel-exit", t("exitBtn"));
    setText("btn-duel-modal-close", t("close"));
    setText("btn-duel-rematch", t("rematch"));

    setText("profile-title", t("profileTitle"));
    setText("profile-sub", t("profileSub"));
    setText("btn-open-settings-label", t("settingsBtn"));
    setText("settings-modal-title", t("settingsTitle"));
    setText("settings-lang-label", t("langTitle"));
    setText("settings-sound-label", t("settingsSound"));
    setText("settings-music-label", t("settingsMusic"));
    setText("settings-haptic-label", t("settingsHaptic"));
    setText("settings-account-label", t("settingsAccount"));
    setText("btn-settings-done", t("settingsDone"));
    setText("settings-version-text", t("title") + " • v1.0");
    setText("btn-splash-google", "🔵 Continue with Google");
    setText("btn-splash-guest", "Continue with Guest");
    var splashLangSwitch = $("splash-lang-switch");
    if (splashLangSwitch) {
      splashLangSwitch.querySelectorAll(".splash-lang-opt").forEach(function (el) {
        el.classList.toggle("active", el.getAttribute("data-lang") === state.lang);
      });
    }
    setText("btn-booster-ad-cancel", t("boosterAdCancel"));
    setText("btn-booster-ad-watch", t("boosterAdWatch"));
    setText("auth-modal-title", t("authTitle"));
    setText("auth-modal-sub", t("authSub"));
    setText("btn-auth-google", t("authGoogleBtn"));
    if ($("auth-referral-input")) $("auth-referral-input").placeholder = t("authRefPh");
    setText("btn-auth-guest", t("authGuestBtn"));
    setText("guest-warn-title", t("guestWarnTitle"));
    setText("guest-warn-text", t("guestWarnText"));
    setText("btn-guest-warn-google", t("authGoogleBtn"));
    setText("btn-guest-warn-continue", t("guestWarnContinue"));
    updateAccountUI();
    if ($("profile-name-input")) $("profile-name-input").placeholder = t("namePlaceholder");
    setText("btn-save-name", t("save"));
    setText("stat-label-games", t("statGames"));
    setText("stat-label-words", t("statWords"));
    setText("stat-label-wins", t("statWins"));
    setText("shop-title", t("shopTitle"));
    setText("shop-sub", t("shopSub"));
    setText("shop-modal-title", "🎨 " + t("shopTitle"));
    setText("invite-menu-title", t("inviteMenuTitle"));
    setText("invite-menu-sub", t("inviteMenuSub"));
    setText("invite-modal-title", t("inviteModalTitle"));
    setText("invite-modal-sub", t("inviteModalSub"));
    setText("invite-code-label", t("inviteCodeLabel"));
    setText("invite-redeem-label", t("inviteRedeemLabel"));
    setText("btn-redeem-invite", t("inviteRedeemBtn"));
    setText("invite-stat-row", t("inviteStat", { n: state.invitedCount || 0 }));
    setText("btn-copy-invite", t("copy"));
    setText("btn-share-invite", t("inviteShareBtn"));
    setText("btn-close-invite", t("close"));
    if (!state.referralCode) {
      state.referralCode = "WOW-" + String(Math.floor(100000 + Math.random() * 900000));
      saveState();
    }
    setText("invite-code-val", state.referralCode);
    setText("modal-ad-title", t("adTitle"));

    document.querySelectorAll(".lang-chip").forEach(function (chip) {
      chip.classList.toggle("active", chip.getAttribute("data-lang") === state.lang);
    });

    var lvl = getCurrentLevel();
    var ch = getChapter(lvl.chapter);
    setText("splash-level-pill", t("splashLevelPill", {
      stage: lvl.stageNum || 1,
      ch: ch.name,
      game: lvl.gameNum || lvl.id
    }));
    if (typeof applyQuestTranslations === "function") applyQuestTranslations();
  }

  function setLanguage(lang, showNotice) {
    if (LANG_ORDER.indexOf(lang) === -1) return;
    if (duel.active) stopDuel();
    var prevLp = getLangProg();
    var sharedIdx = prevLp.currentLevelIdx || 0;
    var sharedCompleted = prevLp.completedLevels || 0;
    state.lang = lang;
    var lp = getLangProg();
    lp.currentLevelIdx = sharedIdx;
    lp.completedLevels = Math.max(lp.completedLevels || 0, sharedCompleted);
    saveState();
    applyTranslations();
    loadLevel(lp.currentLevelIdx, false);
    drawSpinWheel();
    renderDailyRewards();
    updateWheelButtons();
    renderProfile();
    if (typeof scheduleGiftNotification === "function") scheduleGiftNotification();
    if (typeof scheduleTournamentNotifications === "function") scheduleTournamentNotifications();
    if (showNotice) {
      SoundFX.tap(4);
      showToast(t("toastLangChanged"));
    }
  }

  function openSettingsModal() {
    updateHeader();
    $("modal-settings").classList.add("open");
  }

  function closeSettingsModal() {
    $("modal-settings").classList.remove("open");
  }

  $("btn-open-settings").addEventListener("click", openSettingsModal);
  $("btn-close-settings").addEventListener("click", closeSettingsModal);
  $("btn-settings-done").addEventListener("click", closeSettingsModal);
  $("modal-settings").addEventListener("click", function (e) {
    if (e.target === $("modal-settings")) closeSettingsModal();
  });

  document.querySelectorAll(".lang-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var lc = chip.getAttribute("data-lang");
      setLanguage(lc, true);
    });
  });

  /* ===== Automatic Uzbekistan 4 Seasons ===== */
  var SEASON_RAIL_Y = {
    winter: 855,
    spring: 908,
    summer: 848,
    autumn: 894
  };

  function getActiveSeason() {
    var m = new Date().getMonth(); // 0=Jan ... 11=Dec
    if (m === 11 || m === 0 || m === 1) return "winter";
    if (m >= 2 && m <= 4) return "spring";
    if (m >= 5 && m <= 7) return "summer";
    return "autumn";
  }

  function renderSeasonParticles(season) {
    var wrap = $("season-particles");
    if (!wrap) return;
    wrap.innerHTML = "";
    var glyphMap = {
      winter: "❄️",
      spring: "🌸",
      summer: "✨",
      autumn: "🍂"
    };
    var glyph = glyphMap[season] || "✨";
    var count = season === "winter" ? 20 : 14;
    for (var i = 0; i < count; i++) {
      var el = document.createElement("span");
      el.className = "season-particle";
      el.textContent = glyph;
      el.style.left = Math.round(Math.random() * 94 + 2) + "%";
      el.style.fontSize = (11 + Math.floor(Math.random() * 10)) + "px";
      el.style.animationDuration = (5.5 + Math.random() * 5.5).toFixed(2) + "s";
      el.style.animationDelay = (Math.random() * 5).toFixed(2) + "s";
      wrap.appendChild(el);
    }
  }

  function applySeason() {
    var season = getActiveSeason();
    document.documentElement.setAttribute("data-season", season);
    var splashArt = document.querySelector(".splash-art");
    if (splashArt) {
      splashArt.style.backgroundImage = "url('assets/splash-" + season + ".jpg')";
    }
    var trainImg = document.querySelector(".train-3d-img");
    if (trainImg) {
      trainImg.src = season === "winter" ? "assets/train-3d-winter.png" : "assets/train-3d.png";
    }
    renderSeasonParticles(season);
  }

  /* ===== Account Auth UI ===== */
  function updateAccountUI() {
    var infoEl = $("settings-account-info");
    var btnEl = $("btn-settings-auth");
    if (!infoEl || !btnEl) return;
    if (state.account && state.account.type !== "guest") {
      infoEl.textContent = t("accountSignedIn", {
        name: state.account.name || state.playerName,
        type: state.account.type === "google" ? "Google" : "Email"
      });
    } else {
      infoEl.textContent = t("accountGuest");
    }
    btnEl.textContent = t("accountSignOut");
    var delBtn = $("btn-delete-account");
    if (delBtn) {
      var isSigned = !!(state.account && state.account.type !== "guest");
      delBtn.classList.toggle("hidden", !isSigned);
      delBtn.textContent = t("deleteAccountBtn");
    }
    setText("delete-acc-title", t("deleteAccountTitle"));
    setText("delete-acc-text", t("deleteAccountText"));
    setText("btn-delete-acc-confirm", t("deleteAccountConfirm"));
    setText("btn-delete-acc-cancel", t("deleteAccountCancel"));
  }

  function normalizeReferralInput(raw) {
    var digits = String(raw || "").replace(/[^0-9]/g, "");
    if (!digits) return "";
    return "WOW-" + digits;
  }

  var pendingAuthReferralCode = "";
  var authRefState = ""; // "" | "checking" | "valid" | "invalid" | "error"
  var authRefCheckTimer = null;
  var authRefCheckSeq = 0;

  function setAuthRefUI(mode, text) {
    authRefState = mode || "";
    var badge = $("auth-ref-badge");
    var status = $("auth-ref-status");
    if (badge) {
      badge.className = "ref-check-badge" + (mode ? (" " + mode) : " hidden");
      if (mode === "valid") badge.textContent = "✓";
      else if (mode === "invalid") badge.textContent = "✕";
      else if (mode === "checking") badge.textContent = "…";
      else if (mode === "error") badge.textContent = "!";
      else badge.textContent = "";
    }
    if (status) {
      status.className = "auth-ref-status" + (mode && text ? (" " + mode) : " hidden");
      status.textContent = text || "";
    }
  }

  (function bindAuthReferralLiveCheck() {
    var refEl = $("auth-referral-input");
    if (!refEl) return;
    refEl.addEventListener("input", function () {
      var digits = String(refEl.value || "").replace(/\D/g, "").slice(0, 6);
      if (refEl.value !== digits) refEl.value = digits;
      if (authRefCheckTimer) clearTimeout(authRefCheckTimer);
      authRefCheckSeq++;
      if (!digits) {
        setAuthRefUI("", "");
        return;
      }
      if (digits.length < 6) {
        setAuthRefUI("", "");
        return;
      }
      var seq = authRefCheckSeq;
      var code = "WOW-" + digits;
      setAuthRefUI("checking", t("authRefChecking"));
      authRefCheckTimer = setTimeout(function () {
        if (!window.WoWFirebase || typeof window.WoWFirebase.checkReferralExists !== "function") {
          if (seq === authRefCheckSeq) setAuthRefUI("error", t("authRefError"));
          return;
        }
        window.WoWFirebase.checkReferralExists(code).then(function (res) {
          if (seq !== authRefCheckSeq) return;
          if (res && res.exists) {
            var label = t("authRefValid") + (res.ownerName ? (" • " + res.ownerName) : "");
            setAuthRefUI("valid", label);
          } else if (res && res.reason === "not_found") {
            setAuthRefUI("invalid", t("authRefInvalid"));
          } else {
            setAuthRefUI("error", t("authRefError"));
          }
        });
      }, 250);
    });
  })();

  function applyOptionalAuthReferral() {
    var refEl = $("auth-referral-input");
    if (!refEl) return true;
    var val = normalizeReferralInput(refEl.value);
    if (!val) {
      pendingAuthReferralCode = "";
      return true;
    }
    if (state.referredByCode) {
      refEl.value = "";
      setAuthRefUI("", "");
      return true;
    }
    if (!/^WOW-\d{6}$/.test(val) || authRefState === "invalid") {
      SoundFX.bad();
      setAuthRefUI("invalid", t("authRefInvalid"));
      showToast(t("authRefInvalid"));
      return false;
    }
    if (val === state.referralCode) {
      SoundFX.bad();
      showToast(t("inviteRedeemSelf"));
      return false;
    }
    // Verified right before AND again with full mutual/self check right after Google authentication
    pendingAuthReferralCode = val;
    refEl.value = "";
    setAuthRefUI("", "");
    return true;
  }

  function processVerifiedReferral(code, onDone) {
    if (!code || state.referredByCode) return;
    if (!state.referralCode) {
      state.referralCode = "WOW-" + String(Math.floor(100000 + Math.random() * 900000));
      saveState();
    }
    if (!window.WoWFirebase || typeof window.WoWFirebase.verifyReferralCode !== "function") {
      SoundFX.bad();
      showToast("Internetga ulanib, qayta urinib ko‘ring.");
      if (typeof onDone === "function") onDone(false);
      return;
    }
    window.WoWFirebase.verifyReferralCode(code, state.referralCode).then(function (res) {
      if (!res || !res.ok) {
        SoundFX.bad();
        if (res && res.reason === "self") showToast(t("inviteRedeemSelf"));
        else if (res && res.reason === "mutual") showToast(state.lang === "en" ? "Mutual referral codes are not allowed!" : (state.lang === "ru" ? "Взаимные реферальные коды запрещены!" : "O‘zaro referal kod kiritib bo‘lmaydi!"));
        else if (res && (res.reason === "offline" || res.reason === "error")) showToast("Internetga ulanib, qayta urinib ko‘ring.");
        else showToast("Bunday referal kod topilmadi!");
        if (typeof onDone === "function") onDone(false);
        return;
      }
      var curLp = getLangProg();
      var startAt = Math.max(Number(curLp.completedLevels) || 0, Number(curLp.currentLevelIdx) || 0);
      state.referredByCode = res.code;
      // Count 3 NEW games strictly starting from the moment this code is entered
      state.referralStartGames = startAt;
      state.myReferralBonusClaimed = false;
      saveState();
      window.WoWFirebase.registerReferralUse(res.code, state);
      SoundFX.good();
      showToast("✓ " + (res.ownerName || "O‘yinchi") + " tasdiqlandi! (0/3 o‘yin — " + (startAt + 3) + "-gacha)");
      if (typeof onDone === "function") onDone(true);
    });
  }

  function completeAuth(accountObj) {
    state.account = accountObj;
    if (accountObj.name) {
      state.playerName = accountObj.name;
    }
    saveState();
    updateAccountUI();
    $("modal-auth").classList.remove("open");
    var authActions = $("splash-auth-actions");
    var levelPill = $("splash-level-pill");
    var playBtn = $("btn-splash-play");
    if (authActions && playBtn && !$("splash-screen").classList.contains("hidden")) {
      authActions.classList.add("hidden");
      if (levelPill) levelPill.classList.remove("hidden");
      playBtn.classList.remove("hidden");
    }
    if (accountObj.type !== "guest") {
      SoundFX.win();
      showToast(t("authWelcome", { name: state.playerName }));
    }
    if (currentTab === "profile") renderProfile();
    if (!state.langChosen) {
      $("modal-lang-picker").classList.add("open");
    }
  }

  document.querySelectorAll(".lang-pick-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var lang = btn.getAttribute("data-pick-lang");
      state.langChosen = true;
      setLanguage(lang, false);
      saveState();
      $("modal-lang-picker").classList.remove("open");
      SoundFX.good();
    });
  });

  function scheduleGiftNotification() {
    if (!window.AndroidNotify || typeof window.AndroidNotify.schedule !== "function") return;
    try {
      if (typeof window.AndroidNotify.cancel === "function") window.AndroidNotify.cancel(1001);
      var nextAt = Number(state.floatingGiftNextAt) || 0;
      var delay = nextAt - Date.now();
      if (delay < 5000) return;
      var lang = state.lang || "uz";
      var body = lang === "en"
        ? "🎁 Your 6-hour gift box is ready! Open the game to claim your diamonds & coins."
        : (lang === "ru"
          ? "🎁 Ваш 6-часовой подарочный сундук готов! Зайдите в игру и заберите алмазы и монеты."
          : "🎁 6 soatlik sovg‘a qutingiz tayyor! Kirib olmos va tangalaringizni oling.");
      window.AndroidNotify.schedule(1001, delay, "World of Words", body);
    } catch (e) {}
  }

  function scheduleTournamentNotifications() {
    if (!window.AndroidNotify || typeof window.AndroidNotify.schedule !== "function") return;
    try {
      for (var i = 0; i < 6; i++) {
        if (typeof window.AndroidNotify.cancel === "function") window.AndroidNotify.cancel(2001 + i);
      }
      var cycle = (typeof getGlobalWeeklyCycle === "function") ? getGlobalWeeklyCycle() : null;
      if (!cycle || !cycle.endsAt) return;
      var now = Date.now();
      var lang = state.lang || "uz";
      var hoursMarks = [24, 20, 16, 12, 8, 4];
      hoursMarks.forEach(function (h, idx) {
        var triggerAt = cycle.endsAt - (h * 3600 * 1000);
        var delay = triggerAt - now;
        if (delay > 5000) {
          var body = lang === "en"
            ? "🏆 Tournament ends in " + h + " hours! Check the prize pool and join before time runs out."
            : (lang === "ru"
              ? "🏆 До конца турнира осталось " + h + " ч.! Проверьте призовой фонд и успейте поучаствовать."
              : "🏆 Turnir tugashiga " + h + " soat qoldi! Sovrin jamg‘armasini ko‘rib, ulgurib qoling.");
          window.AndroidNotify.schedule(2001 + idx, delay, "World of Words", body);
        }
      });
    } catch (e) {}
  }

  function syncTournamentFromCloud() {
    if (!window.WoWFirebase) return;
    ensureTournamentCycle();
    var tn = state.tournament;
    var cycle = getGlobalWeeklyCycle();
    tn.startedAt = cycle.startedAt;
    tn.endsAt = cycle.endsAt;
    var applyInfo = function (info) {
      if (!info) return;
      tn.players = Math.max(0, Number(info.players) || 0);
      tn.pool = Math.max(0, (Number(info.totalTickets) || 0) * TOURN_TICKET_PRICE);
      if ((Number(info.myTickets) || 0) > (tn.myTickets || 0)) tn.myTickets = Number(info.myTickets);
      saveState();
      if (typeof updateTournamentUI === "function") updateTournamentUI();
    };
    scheduleTournamentNotifications();
    if (typeof window.WoWFirebase.fetchTournamentState === "function") {
      window.WoWFirebase.fetchTournamentState(tn).then(applyInfo);
    }
    if (typeof window.WoWFirebase.watchTournamentState === "function") {
      window.WoWFirebase.watchTournamentState(tn, applyInfo);
    }
  }

  function getAuthRetryMsg() {
    if (state.lang === "en") return "Check your internet connection and sign in to your account again";
    if (state.lang === "ru") return "Проверьте качество интернета и войдите в аккаунт снова";
    return "Internet sifatini tekshiring va hisobingizga qayta kiring";
  }

  function restoreCloudProfile(uid, opts) {
    var silentErr = !!(opts && opts.silentError);
    if (!uid || !window.WoWFirebase || typeof window.WoWFirebase.loadProfile !== "function") {
      return Promise.resolve(false);
    }
    if (typeof window.WoWFirebase.setSyncLocked === "function") window.WoWFirebase.setSyncLocked(true);
    return window.WoWFirebase.loadProfile(uid).then(function (data) {
      if (!data || data.__error) {
        // Network/auth failed: keep sync locked so we NEVER overwrite cloud balance with 0!
        if (!silentErr) showToast(getAuthRetryMsg());
        return false;
      }
      if (!data.__newUser) {
        var cloudCoins = Number(data.coins);
        var cloudDiamonds = Number(data.diamonds);
        var cloudStars = Number(data.stars);
        var cloudDailyStars = Number(data.dailyStars);
        if (data.dailyStarsDate === todayKey() && !isNaN(cloudDailyStars) && cloudDailyStars > ((state.dailyStarsDate === todayKey()) ? (Number(state.dailyStars) || 0) : 0)) {
          state.dailyStarsDate = todayKey();
          state.dailyStars = cloudDailyStars;
        }
        var cloudWords = Number(data.totalWordsFound);
        var cloudLvl = Number(data.currentLevelIdx);
        var cloudDone = Number(data.completedCount);
        if (!isNaN(cloudCoins) && cloudCoins > (state.coins || 0)) state.coins = cloudCoins;
        if (!isNaN(cloudDiamonds) && cloudDiamonds > (state.diamonds || 0)) state.diamonds = cloudDiamonds;
        if (!isNaN(cloudStars) && cloudStars > (state.stars || 0)) state.stars = cloudStars;
        if (!isNaN(cloudWords) && cloudWords > (state.totalWordsFound || 0)) state.totalWordsFound = cloudWords;
        var lp = getLangProg();
        var restoredLevel = false;
        if (!isNaN(cloudLvl) && cloudLvl > (lp.currentLevelIdx || 0)) {
          lp.currentLevelIdx = cloudLvl;
          restoredLevel = true;
        }
        if (!isNaN(cloudDone) && cloudDone > (lp.completedLevels || 0)) {
          lp.completedLevels = cloudDone;
        }
        lp.completedLevels = Math.max(lp.completedLevels || 0, lp.currentLevelIdx || 0);
        // ALWAYS keep the account's permanent cloud referralCode (never overwrite with a fresh random one!)
        if (data.referralCode) {
          state.referralCode = data.referralCode;
          setText("invite-code-val", state.referralCode);
        }
        // Mirror cloud referredByCode EXACTLY: if deleted/empty in Firebase, clear locally too!
        state.referredByCode = (typeof data.referredByCode === "string") ? data.referredByCode : "";
        if (!state.referredByCode) {
          state.referralStartGames = -1;
          state.myReferralBonusClaimed = false;
        } else if (typeof data.referralStartGames === "number" && data.referralStartGames >= 0) {
          state.referralStartGames = data.referralStartGames;
        }
        if (data.myReferralBonusClaimed === true) {
          state.myReferralBonusClaimed = true;
        }
        if (Array.isArray(data.claimedReferralUids)) {
          if (!Array.isArray(state.claimedReferralUids)) state.claimedReferralUids = [];
          data.claimedReferralUids.forEach(function (cuid) {
            if (cuid && state.claimedReferralUids.indexOf(cuid) === -1) state.claimedReferralUids.push(String(cuid));
          });
        }
        if (data.playerName && (!state.playerName || state.playerName === "O‘yinchi")) state.playerName = data.playerName;
        if (data.lang && !state.langChosen) {
          state.lang = data.lang;
          state.langChosen = true;
          setLanguage(data.lang, false);
        }
        var cloudGiftNext = Number(data.floatingGiftNextAt);
        if (!isNaN(cloudGiftNext) && cloudGiftNext > (state.floatingGiftNextAt || 0)) {
          state.floatingGiftNextAt = cloudGiftNext;
        }
        var today = todayKey();
        if (data.lastSpinDate && data.lastSpinDate === today) {
          state.lastSpinDate = data.lastSpinDate;
        }
        if (data.spinAdDate && data.spinAdDate === today) {
          state.spinAdDate = today;
          state.spinAdCount = Math.max(Number(state.spinAdCount) || 0, Number(data.spinAdCount) || 0);
        }
        if (data.adCoinsDate && data.adCoinsDate === today) {
          state.adCoinsDate = today;
          state.adCoinsCount = Math.max(Number(state.adCoinsCount) || 0, Number(data.adCoinsCount) || 0);
        }
        if (typeof data.dailyStreak === "number" && data.dailyStreak > (state.dailyStreak || 0)) {
          state.dailyStreak = data.dailyStreak;
        }
        if (data.lastDailyDate && String(data.lastDailyDate) > String(state.lastDailyDate || "")) {
          state.lastDailyDate = String(data.lastDailyDate);
        }
        if (data.lastDailyLbClaimDate && String(data.lastDailyLbClaimDate) === today) {
          state.lastDailyLbClaimDate = today;
        }
        if (data.lastDailyLbSeenDate && String(data.lastDailyLbSeenDate) > String(state.lastDailyLbSeenDate || "")) {
          state.lastDailyLbSeenDate = String(data.lastDailyLbSeenDate);
        }
        if (data.dailyQuests && typeof data.dailyQuests === "object" && data.dailyQuests.date === today) {
          var cq = data.dailyQuests;
          var lq = ensureDailyQuests();
          var cProg = (cq.progress && typeof cq.progress === "object") ? cq.progress : {};
          ["games", "spins", "words"].forEach(function (k) {
            lq.progress[k] = Math.max(Number(lq.progress[k]) || 0, Number(cProg[k]) || 0);
          });
          if (cq.claimed && typeof cq.claimed === "object") {
            Object.keys(cq.claimed).forEach(function (id) {
              if (cq.claimed[id]) lq.claimed[id] = true;
            });
          }
          if (cq.bonusClaimed) lq.bonusClaimed = true;
          updateQuestBadge();
        }
        if (Array.isArray(data.refundedWithdrawIds)) {
          if (!Array.isArray(state.refundedWithdrawIds)) state.refundedWithdrawIds = [];
          data.refundedWithdrawIds.forEach(function (rid) {
            if (rid && state.refundedWithdrawIds.indexOf(rid) === -1) state.refundedWithdrawIds.push(String(rid));
          });
        }
        saveState();
        if (restoredLevel) loadLevel(lp.currentLevelIdx, false);
        updateHeader();
        updateFloatingGiftUI();
        updateWheelButtons();
        renderDailyRewards();
        setText("bonus-counter", "⭐ " + (Number(state.stars) || 0));
        if (currentTab === "profile") renderProfile();
        if (cloudDiamonds > 0 || cloudStars > 0) {
          showToast("✓ Tiklandi: 💎 " + (state.diamonds || 0) + " • ⭐ " + (state.stars || 0));
        }
      }
      // Ensure this account has ONE permanent referralCode registered in Firestore
      if (!state.referralCode) {
        state.referralCode = "WOW-" + String(Math.floor(100000 + Math.random() * 900000));
        saveState();
      }
      if (typeof window.WoWFirebase.registerReferralCode === "function") {
        window.WoWFirebase.registerReferralCode(state.referralCode, state);
      }
      // Safe to unlock cloud writes ONLY after successful server read!
      if (typeof window.WoWFirebase.setSyncLocked === "function") window.WoWFirebase.setSyncLocked(false);
      // Process any deferred tournament refund NOW that cloud sync is unlocked (before watchProfile can overwrite!)
      if (typeof ensureTournamentCycle === "function") ensureTournamentCycle();
      // Watch for live admin updates from Firebase Console (e.g. diamonds/coins/stars)
      if (typeof window.WoWFirebase.watchProfile === "function") {
        window.WoWFirebase.watchProfile(uid, function (live) {
          var changed = false;
          var ld = Number(live.diamonds);
          var lc = Number(live.coins);
          var ls = Number(live.stars);
          if (!isNaN(ld) && ld !== (state.diamonds || 0)) {
            state.diamonds = Math.max(0, ld);
            changed = true;
          }
          if (!isNaN(lc) && lc !== (state.coins || 0)) {
            state.coins = Math.max(0, lc);
            changed = true;
          }
          if (!isNaN(ls) && ls !== (state.stars || 0)) {
            state.stars = Math.max(0, ls);
            changed = true;
          }
          if (typeof live.referralCode === "string" && live.referralCode && live.referralCode !== state.referralCode) {
            state.referralCode = live.referralCode;
            changed = true;
          }
          var liveRefBy = typeof live.referredByCode === "string" ? live.referredByCode : "";
          if (liveRefBy !== (state.referredByCode || "")) {
            state.referredByCode = liveRefBy;
            if (!liveRefBy) {
              state.referralStartGames = -1;
              state.myReferralBonusClaimed = false;
            }
            changed = true;
          }
          if (live.myReferralBonusClaimed === true && !state.myReferralBonusClaimed) {
            state.myReferralBonusClaimed = true;
            changed = true;
          }
          if (Array.isArray(live.claimedReferralUids)) {
            if (!Array.isArray(state.claimedReferralUids)) state.claimedReferralUids = [];
            live.claimedReferralUids.forEach(function (cuid) {
              if (cuid && state.claimedReferralUids.indexOf(cuid) === -1) {
                state.claimedReferralUids.push(String(cuid));
                changed = true;
              }
            });
          }
          if (changed) {
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
            updateHeader();
            setText("bonus-counter", "⭐ " + (Number(state.stars) || 0));
            if (typeof live.referralCode === "string") setText("invite-code-val", state.referralCode);
            if (currentTab === "withdraw") renderWithdrawModal();
            if (currentTab === "profile") renderProfile();
          }
        });
      }
      if (pendingAuthReferralCode) {
        var pendingRefAfter = pendingAuthReferralCode;
        pendingAuthReferralCode = "";
        processVerifiedReferral(pendingRefAfter);
      }
      syncTournamentFromCloud();
      if (typeof maybeAutoClaimMyReferralBonus === "function") maybeAutoClaimMyReferralBonus();
      return true;
    }).catch(function () {
      // Keep sync locked on error so cloud data is never overwritten!
      if (!silentErr) showToast(getAuthRetryMsg());
      return false;
    });
  }

  $("btn-auth-google").addEventListener("click", function () {
    if (!applyOptionalAuthReferral()) return;
    var btn = $("btn-auth-google");
    var existingName = ($("auth-name-input") && $("auth-name-input").value.trim()) || state.playerName || "Google User";
    var failGoogleAuth = function () {
      if (btn) btn.disabled = false;
      if (window.WoWFirebase && typeof window.WoWFirebase.signOut === "function") {
        try { window.WoWFirebase.signOut(); } catch (e) {}
      }
      if (window.WoWFirebase && typeof window.WoWFirebase.setSyncLocked === "function") {
        window.WoWFirebase.setSyncLocked(true);
      }
      SoundFX.bad();
      showToast(getAuthRetryMsg());
    };
    if (window.WoWFirebase && window.WoWFirebase.isReady()) {
      if (btn) btn.disabled = true;
      if (typeof window.WoWFirebase.setSyncLocked === "function") window.WoWFirebase.setSyncLocked(true);
      window.WoWFirebase.signInWithGoogle()
        .then(function (u) {
          if (!u || !u.uid) {
            failGoogleAuth();
            return;
          }
          if (typeof window.WoWFirebase.setUid === "function") window.WoWFirebase.setUid(u.uid);
          // Wait for restoreCloudProfile() to succeed from server BEFORE entering the game!
          return restoreCloudProfile(u.uid, { silentError: true }).then(function (ok) {
            if (!ok) {
              failGoogleAuth();
              return;
            }
            if (btn) btn.disabled = false;
            completeAuth({ type: "google", name: u.name || existingName, email: u.email || "google-account", uid: u.uid });
          });
        })
        .catch(function () {
          failGoogleAuth();
        });
    } else {
      failGoogleAuth();
    }
  });

  function openGuestWarning() {
    SoundFX.tap(2);
    if ($("modal-auth")) $("modal-auth").classList.remove("open");
    if ($("modal-guest-warn")) $("modal-guest-warn").classList.add("open");
  }

  $("btn-auth-guest").addEventListener("click", openGuestWarning);

  if ($("btn-guest-warn-google")) {
    $("btn-guest-warn-google").addEventListener("click", function () {
      if ($("modal-guest-warn")) $("modal-guest-warn").classList.remove("open");
      if ($("modal-auth")) $("modal-auth").classList.add("open");
    });
  }

  if ($("btn-guest-warn-continue")) {
    $("btn-guest-warn-continue").addEventListener("click", function () {
      if ($("modal-guest-warn")) $("modal-guest-warn").classList.remove("open");
      var savedLang = state.lang;
      var savedLangChosen = state.langChosen;
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      state = defaultState();
      state.lang = savedLang || "uz";
      state.langChosen = !!savedLangChosen;
      completeAuth({ type: "guest", name: state.playerName, email: "" });
      updateHeader();
      loadLevel(0, false);
    });
  }

  if ($("modal-guest-warn")) {
    $("modal-guest-warn").addEventListener("click", function (e) {
      if (e.target === $("modal-guest-warn")) {
        $("modal-guest-warn").classList.remove("open");
      }
    });
  }

  if ($("btn-delete-account")) {
    $("btn-delete-account").addEventListener("click", function () {
      SoundFX.tap(2);
      if ($("modal-settings")) $("modal-settings").classList.remove("open");
      if ($("modal-delete-account")) $("modal-delete-account").classList.add("open");
    });
  }

  if ($("btn-delete-acc-cancel")) {
    $("btn-delete-acc-cancel").addEventListener("click", function () {
      if ($("modal-delete-account")) $("modal-delete-account").classList.remove("open");
    });
  }

  if ($("btn-delete-acc-confirm")) {
    $("btn-delete-acc-confirm").addEventListener("click", function () {
      var confirmBtn = $("btn-delete-acc-confirm");
      confirmBtn.disabled = true;
      var refCodeToDelete = state.referralCode || "";
      var savedLang = state.lang || "uz";
      var done = function () {
        confirmBtn.disabled = false;
        if ($("modal-delete-account")) $("modal-delete-account").classList.remove("open");
        if ($("modal-settings")) $("modal-settings").classList.remove("open");
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
        state = defaultState();
        state.lang = savedLang;
        state.langChosen = true;
        updateAccountUI();
        updateHeader();
        showToast(t("deleteAccountDone"));
        if (typeof returnToSplashAuth === "function") returnToSplashAuth();
      };
      if (window.WoWFirebase && typeof window.WoWFirebase.deleteAccountData === "function") {
        window.WoWFirebase.deleteAccountData(refCodeToDelete).then(done).catch(done);
      } else {
        done();
      }
    });
  }

  if ($("modal-delete-account")) {
    $("modal-delete-account").addEventListener("click", function (e) {
      if (e.target === $("modal-delete-account")) {
        $("modal-delete-account").classList.remove("open");
      }
    });
  }

  $("modal-auth").addEventListener("click", function (e) {
    if (e.target === $("modal-auth")) {
      $("modal-auth").classList.remove("open");
    }
  });

  $("btn-settings-auth").addEventListener("click", function () {
    if (window.WoWFirebase && typeof window.WoWFirebase.signOut === "function") {
      window.WoWFirebase.signOut();
    }
    state.account = { type: "guest", name: state.playerName, email: "" };
    saveState();
    updateAccountUI();
    closeSettingsModal();
    if (typeof returnToSplashAuth === "function") {
      returnToSplashAuth();
    }
  });

  /* ===== Letter Style & Top Bar Sync ===== */
  function applyLetterStyle(styleId) {
    document.documentElement.setAttribute("data-letter-style", styleId);
    state.letterStyle = styleId;
  }

  function updateHeader() {
    var level = getCurrentLevel();
    var stageNum = level.stageNum || 1;
    var gameNum = level.gameNum || level.id;
    setText("top-level-text", t("topLevelPill", { stage: stageNum, game: gameNum }));
    setText("coin-count", String(state.coins));
    setText("diamond-count", String(state.diamonds || 0));
    if (typeof updateQuestBadge === "function") updateQuestBadge();
    updateAdCoinsUI();
    setText("sound-toggle-btn", state.soundOn ? "🔊" : "🔇");
    setText("splash-sound-btn", state.soundOn ? "🔊" : "🔇");
    var sw = $("settings-sound-toggle");
    if (sw) {
      sw.classList.toggle("on", state.soundOn);
      sw.setAttribute("aria-checked", state.soundOn ? "true" : "false");
    }
    var msw = $("settings-music-toggle");
    if (msw) {
      msw.classList.toggle("on", state.musicOn);
      msw.setAttribute("aria-checked", state.musicOn ? "true" : "false");
    }
    var hsw = $("settings-haptic-toggle");
    if (hsw) {
      hsw.classList.toggle("on", state.hapticOn);
      hsw.setAttribute("aria-checked", state.hapticOn ? "true" : "false");
    }
  }

  function addStars(n) {
    var delta = Number(n) || 0;
    var today = todayKey();
    state._todayKey = today;
    state.stars = (Number(state.stars) || 0) + delta;
    if (state.dailyStarsDate !== today) {
      state.dailyStarsDate = today;
      state.dailyStars = 0;
    }
    state.dailyStars = (Number(state.dailyStars) || 0) + delta;
    setText("bonus-counter", "⭐ " + state.stars);
  }

  function addCoins(amount) {
    state.coins += amount;
    saveState();
    updateHeader();
  }

  function addDiamonds(amount) {
    state.diamonds = (state.diamonds || 0) + amount;
    saveState();
    updateHeader();
  }

  var STARTER_BONUS_MS = 3 * 24 * 60 * 60 * 1000;

  function getStarterBonusRemainingText() {
    var ms = Math.max(0, STARTER_BONUS_MS - (Date.now() - (state.firstLaunchAt || Date.now())));
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(totalSec / 86400);
    var h = Math.floor((totalSec % 86400) / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    var clock = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    return d > 0 ? (d + "k " + clock) : clock;
  }

  function updateStarterBonusBanner() {
    var sBanner = $("starter-bonus-banner");
    if (!sBanner) return;
    var active = isStarterBonusActive();
    sBanner.classList.toggle("hidden", !active);
    if (active) {
      sBanner.textContent = t("starterBonusBanner", { time: getStarterBonusRemainingText() });
    }
  }

  function isStarterDaysActive() {
    return (Date.now() - (state.firstLaunchAt || Date.now())) < STARTER_BONUS_MS;
  }

  function isStarterBonusActive() {
    var lvl = getCurrentLevel();
    var withinStage = lvl && (lvl.stageNum || 1) <= 3;
    return !!(withinStage && isStarterDaysActive());
  }

  var DIAMOND_GIFT_WEIGHTS = [
    { amount: 1, weight: 300 },
    { amount: 2, weight: 200 },
    { amount: 3, weight: 140 },
    { amount: 4, weight: 100 },
    { amount: 5, weight: 80 },
    { amount: 6, weight: 60 },
    { amount: 7, weight: 45 },
    { amount: 8, weight: 35 },
    { amount: 9, weight: 25 },
    { amount: 10, weight: 15 }
  ];

  function rollWeightedDiamonds() {
    var total = 0;
    for (var i = 0; i < DIAMOND_GIFT_WEIGHTS.length; i++) {
      total += DIAMOND_GIFT_WEIGHTS[i].weight;
    }
    var r = Math.random() * total;
    var acc = 0;
    for (var j = 0; j < DIAMOND_GIFT_WEIGHTS.length; j++) {
      acc += DIAMOND_GIFT_WEIGHTS[j].weight;
      if (r < acc) return DIAMOND_GIFT_WEIGHTS[j].amount;
    }
    return 1;
  }

  function pickWeightedWheelIndex(prizes) {
    var total = 0;
    for (var i = 0; i < prizes.length; i++) {
      total += (prizes[i] && typeof prizes[i].weight === "number") ? prizes[i].weight : 10;
    }
    var r = Math.random() * total;
    var acc = 0;
    for (var j = 0; j < prizes.length; j++) {
      acc += (prizes[j] && typeof prizes[j].weight === "number") ? prizes[j].weight : 10;
      if (r < acc) return j;
    }
    return 0;
  }

  /* ===== 3D World & Uzbekistan Regions Map ===== */
  var mapSubView = "countries";

  var MAP_COUNTRIES = [
    {
      id: "uz", unlocked: true, color1: "#34d399", color2: "#0284c7",
      shape: "M12,34 L22,20 L38,22 L48,14 L62,20 L74,28 L88,30 L92,38 L78,44 L66,52 L54,48 L44,54 L34,46 L20,48 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='24' height='5.3' fill='#0099b5'/><rect y='5.3' width='24' height='0.7' fill='#ce1126'/><rect y='6' width='24' height='4' fill='#fff'/><rect y='10' width='24' height='0.7' fill='#ce1126'/><rect y='10.7' width='24' height='5.3' fill='#1eb53a'/><circle cx='4.5' cy='2.7' r='1.5' fill='#fff'/><circle cx='5.1' cy='2.7' r='1.3' fill='#0099b5'/></svg>"
    },
    {
      id: "kz", unlocked: false, color1: "#38bdf8", color2: "#0369a1",
      shape: "M6,32 L18,22 L34,16 L54,14 L72,18 L92,26 L88,38 L70,46 L48,50 L28,44 L14,42 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='24' height='16' fill='#00afca'/><circle cx='12' cy='8' r='3.5' fill='#fec50c'/></svg>"
    },
    {
      id: "tr", unlocked: false, color1: "#f87171", color2: "#b91c1c",
      shape: "M10,30 L26,24 L46,20 L70,22 L90,28 L86,40 L64,46 L40,46 L18,44 L8,38 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='24' height='16' fill='#e30a17'/><circle cx='10' cy='8' r='4' fill='#fff'/><circle cx='11.2' cy='8' r='3.2' fill='#e30a17'/><polygon points='15,6.2 15.6,7.6 17,7.6 15.9,8.4 16.3,9.8 15,8.9 13.7,9.8 14.1,8.4 13,7.6 14.4,7.6' fill='#fff'/></svg>"
    },
    {
      id: "eg", unlocked: false, color1: "#fbbf24", color2: "#b45309",
      shape: "M24,14 L72,14 L74,28 L80,50 L24,50 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='24' height='5.3' fill='#ce1126'/><rect y='5.3' width='24' height='5.4' fill='#fff'/><rect y='10.7' width='24' height='5.3' fill='#000'/><circle cx='12' cy='8' r='1.6' fill='#c09300'/></svg>"
    },
    {
      id: "jp", unlocked: false, color1: "#f472b6", color2: "#be123c",
      shape: "M58,10 L68,14 L64,26 L56,36 L44,44 L34,52 L28,46 L38,36 L48,24 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='24' height='16' fill='#fff'/><circle cx='12' cy='8' r='4.2' fill='#bc002d'/></svg>"
    },
    {
      id: "fr", unlocked: false, color1: "#60a5fa", color2: "#1d4ed8",
      shape: "M42,10 L60,16 L70,28 L66,44 L50,52 L32,48 L24,34 L30,20 Z",
      flag: "<svg viewBox='0 0 24 16'><rect width='8' height='16' fill='#0055a4'/><rect x='8' width='8' height='16' fill='#fff'/><rect x='16' width='8' height='16' fill='#ef4135'/></svg>"
    }
  ];

  function renderWorldMap() {
    var d = getDict();
    setText("map-title", mapSubView === "regions" ? t("mapUzName") : t("mapTitle"));
    setText("map-sub", mapSubView === "regions" ? t("mapUzSub") : t("mapSub"));
    setText("btn-map-back", t("mapBack"));
    var backBtn = $("btn-map-back");
    var cPanel = $("map-countries-panel");
    var rPanel = $("map-regions-panel");
    if (backBtn) backBtn.classList.toggle("hidden", mapSubView !== "regions");
    if (cPanel) cPanel.classList.toggle("hidden", mapSubView !== "countries");
    if (rPanel) rPanel.classList.toggle("hidden", mapSubView !== "regions");

    if (mapSubView === "countries") {
      var cList = $("map-countries-list");
      if (!cList) return;
      cList.innerHTML = "";
      var lp = getLangProg();
      var currentLvl = getCurrentLevel();
      var activeStage = currentLvl.stageNum || 1;
      MAP_COUNTRIES.forEach(function (c, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "map-country-card " + (c.unlocked ? "active" : "locked");
        var cName = (d.mapCountries && d.mapCountries[c.id]) ? d.mapCountries[c.id] : c.id.toUpperCase();
        var subText = c.unlocked ? t("mapUzSub") : t("mapSoon");
        var statusText = c.unlocked ? t("mapStagesDone", { done: activeStage }) : t("mapSoon");
        btn.innerHTML =
          "<div class='country-3d-shape'>" +
            "<svg viewBox='0 0 100 62'>" +
              "<defs><linearGradient id='mg-" + c.id + "' x1='0%' y1='0%' x2='100%' y2='100%'>" +
                "<stop offset='0%' stop-color='" + c.color1 + "'/>" +
                "<stop offset='100%' stop-color='" + c.color2 + "'/>" +
              "</linearGradient></defs>" +
              "<path d='" + c.shape + "' fill='rgba(15,23,42,0.22)' transform='translate(0,4)'/>" +
              "<path d='" + c.shape + "' fill='url(#mg-" + c.id + ")' stroke='rgba(255,255,255,0.9)' stroke-width='2' stroke-linejoin='round'/>" +
            "</svg>" +
          "</div>" +
          "<div class='country-meta'>" +
            "<div class='country-name-row'>" +
              "<span class='map-flag-svg'>" + c.flag + "</span>" +
              "<span class='country-name'>" + (idx + 1) + ". " + cName + "</span>" +
            "</div>" +
            "<div class='country-sub'>" + subText + "</div>" +
            "<span class='country-status-pill" + (c.unlocked ? "" : " locked") + "'>" + statusText + "</span>" +
          "</div>";
        btn.addEventListener("click", function () {
          if (c.unlocked) {
            SoundFX.tap(5);
            mapSubView = "regions";
            renderWorldMap();
          } else {
            SoundFX.bad();
            showToast(t("mapCountrySoon"));
          }
        });
        cList.appendChild(btn);
      });
    } else {
      var bannerFlag = $("map-banner-flag");
      if (bannerFlag) bannerFlag.innerHTML = "<span class='map-flag-svg'>" + MAP_COUNTRIES[0].flag + "</span>";
      setText("map-banner-name", t("mapUzName"));
      setText("map-banner-sub", t("mapUzSub"));

      var rList = $("map-regions-list");
      if (!rList) return;
      rList.innerHTML = "";
      var pack = getActivePack();
      var curLvl = getCurrentLevel();
      var curStage = curLvl.stageNum || 1;

      pack.CHAPTERS.forEach(function (ch, idx) {
        var stageNum = idx + 1;
        var isDone = stageNum < curStage;
        var isCurrent = stageNum === curStage;
        var row = document.createElement("div");
        var offsetCls = idx % 3 === 1 ? "left" : (idx % 3 === 2 ? "right" : "center");
        row.className = "region-node-row " + offsetCls;

        var startIdx = ch.levelRange[0] - 1;
        var nodeBtn = document.createElement("button");
        nodeBtn.type = "button";
        nodeBtn.className = "region-3d-btn" + (isDone ? " done" : (isCurrent ? " current" : ""));
        nodeBtn.innerHTML =
          "<span class='region-3d-num'>" + (isDone ? "✓" : (isCurrent ? stageNum : "🔒")) + "</span>" +
          (isCurrent ? "<span class='region-3d-prog'>" + (curLvl.gameNum || 1) + "/24</span>" : "");
        nodeBtn.addEventListener("click", function () {
          if (stageNum > curStage) {
            SoundFX.bad();
            showToast(t("mapLockedToast"));
            return;
          }
          SoundFX.good();
          loadLevel(isCurrent ? getLangProg().currentLevelIdx : startIdx, false);
          switchTab("game");
        });

        var chip = document.createElement("div");
        chip.className = "region-label-chip" + (isCurrent ? " current" : "");
        chip.innerHTML =
          "<div class='region-label-name'>" + stageNum + ". " + ch.name + "</div>" +
          "<div class='region-label-sub'>" + (isCurrent ? t("mapCurrentBadge") : (isDone ? "24/24 ✓" : ch.subtitle)) + "</div>";

        if (offsetCls === "right") {
          row.appendChild(chip);
          row.appendChild(nodeBtn);
        } else {
          row.appendChild(nodeBtn);
          row.appendChild(chip);
        }
        rList.appendChild(row);
      });
    }
  }

  var mapBackBtn = $("btn-map-back");
  if (mapBackBtn) {
    mapBackBtn.addEventListener("click", function () {
      SoundFX.tap(3);
      mapSubView = "countries";
      renderWorldMap();
    });
  }

  /* ===== Tab Navigation ===== */
  var currentTab = "game";
  function switchTab(tab) {
    if (currentTab === "duel" && tab !== "duel" && duel.active) {
      stopDuel();
    }
    currentTab = tab;
    document.querySelectorAll(".view").forEach(function (v) {
      v.classList.toggle("active", v.id === "view-" + tab);
    });
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
    });
    var mc = $("main-content");
    if (mc) mc.scrollTop = 0;
    if (tab === "wheel") {
      drawSpinWheel();
      renderDailyRewards();
      updateWheelButtons();
    } else if (tab === "map") {
      renderWorldMap();
    } else if (tab === "withdraw") {
      renderWithdrawModal();
      if (window.WoWFirebase && typeof window.WoWFirebase.fetchMyWithdrawals === "function") {
        window.WoWFirebase.fetchMyWithdrawals().then(function (list) {
          if (Array.isArray(list)) {
            state.withdrawHistory = list;
            if (!Array.isArray(state.refundedWithdrawIds)) state.refundedWithdrawIds = [];
            var totalRefund = 0;
            list.forEach(function (item) {
              var amt = Number(item && item.diamonds) || 0;
              if (item && item.status === "rejected" && item.id && amt > 0 && state.refundedWithdrawIds.indexOf(item.id) === -1) {
                state.refundedWithdrawIds.push(item.id);
                totalRefund += amt;
              }
            });
            if (totalRefund > 0) {
              addDiamonds(totalRefund);
              SoundFX.tap(4);
              var refMsg = state.lang === "en"
                ? ("↩️ Rejected withdrawal: +" + totalRefund + " 💎 refunded")
                : (state.lang === "ru"
                  ? ("↩️ Отклонённый запрос: +" + totalRefund + " 💎 возвращено")
                  : ("↩️ Rad etilgan so‘rov: +" + totalRefund + " 💎 qaytarildi"));
              showToast(refMsg);
            } else {
              saveState();
            }
            renderWithdrawModal();
          }
        });
      }
    } else if (tab === "profile") {
      renderProfile();
    }
    updateFloatingGiftUI();
  }

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchTab(btn.getAttribute("data-tab"));
    });
  });

  function toggleSound() {
    state.soundOn = !state.soundOn;
    if (!state.soundOn) {
      SoundFX.stopTrain();
      SoundFX.stopMusic();
    } else if (state.musicOn) {
      SoundFX.startMusic(selectedMusicTrack);
    }
    saveState();
    updateHeader();
    showToast(t(state.soundOn ? "toastSoundOn" : "toastSoundOff"));
  }

  function toggleMusic() {
    state.musicOn = !state.musicOn;
    if (!state.musicOn) {
      SoundFX.stopMusic();
    } else if (state.soundOn) {
      SoundFX.startMusic(selectedMusicTrack);
    }
    saveState();
    updateHeader();
  }

  function toggleHaptic() {
    state.hapticOn = !state.hapticOn;
    saveState();
    updateHeader();
    if (state.hapticOn) Haptic.good();
  }

  $("sound-toggle-btn").addEventListener("click", toggleSound);
  $("settings-sound-toggle").addEventListener("click", toggleSound);
  $("settings-music-toggle").addEventListener("click", toggleMusic);
  $("settings-haptic-toggle").addEventListener("click", toggleHaptic);

  var AD_COINS_DAILY_LIMIT = 5;

  function getAdCoinsRemaining() {
    if (state.adCoinsDate !== todayKey()) return AD_COINS_DAILY_LIMIT;
    return Math.max(0, AD_COINS_DAILY_LIMIT - (state.adCoinsCount || 0));
  }

  function updateAdCoinsUI() {
    var btn = $("btn-ad-coins");
    if (!btn) return;
    var rem = getAdCoinsRemaining();
    btn.innerHTML = "<span class=\"ad-tag\">AD</span> +25 (" + rem + "/" + AD_COINS_DAILY_LIMIT + ")";
    btn.disabled = rem <= 0;
  }

  function triggerAdCoins() {
    if (getAdCoinsRemaining() <= 0) {
      SoundFX.bad();
      showToast(t("adCoinsLimitReached"));
      return;
    }
    showSimulatedAd(t("adExtraCash"), function () {
      var today = todayKey();
      if (state.adCoinsDate !== today) {
        state.adCoinsDate = today;
        state.adCoinsCount = 0;
      }
      state.adCoinsCount += 1;
      addCoins(25);
      updateAdCoinsUI();
      SoundFX.win();
      showToast(t("toastAdAdded"));
    });
  }

  var MIN_WITHDRAW_DIAMONDS = 5000;
  var FIRST_WITHDRAW_DIAMONDS = 5000;
  var MIN_WITHDRAW_USD = 0.75;
  var WITHDRAW_FEE_PCT = 0.03;

  function getMinWithdrawDiamonds() {
    return MIN_WITHDRAW_DIAMONDS;
  }

  function calcWithdrawPreview() {
    var d = state.diamonds || 0;
    var minReq = getMinWithdrawDiamonds();
    var amtEl = $("withdraw-amt-input");
    var rawAmt = amtEl && amtEl.value !== "" ? Math.floor(Number(amtEl.value)) : Math.max(minReq, d);
    if (isNaN(rawAmt) || rawAmt < 0) rawAmt = 0;
    var gross = (rawAmt * MIN_WITHDRAW_USD) / MIN_WITHDRAW_DIAMONDS;
    var fee = gross * WITHDRAW_FEE_PCT;
    var net = Math.max(0, gross - fee);
    return {
      amt: rawAmt,
      minReq: minReq,
      gross: gross,
      fee: fee,
      net: net,
      grossStr: gross.toFixed(2),
      feeStr: fee.toFixed(2),
      netStr: net.toFixed(2),
      valid: rawAmt >= minReq && rawAmt <= d
    };
  }

  function updateWithdrawFeeUI() {
    var calc = calcWithdrawPreview();
    var minReq = calc.minReq;
    setText("withdraw-gross-label", t("withdrawGrossLabel"));
    setText("withdraw-fee-label", t("withdrawFeeLabel"));
    setText("withdraw-net-label", t("withdrawNetLabel"));
    setText("withdraw-gross-val", "$" + calc.grossStr);
    setText("withdraw-fee-val", "-$" + calc.feeStr);
    setText("withdraw-net-val", "$" + calc.netStr);
    setText("btn-withdraw-max", t("convertMax"));
    var amtEl = $("withdraw-amt-input");
    if (amtEl) amtEl.placeholder = minReq.toLocaleString("en-US").replace(/,/g, " ") + "+";
    var btn = $("btn-withdraw-submit");
    if (btn) {
      var d = state.diamonds || 0;
      if (d < minReq) {
        btn.disabled = true;
        btn.textContent = t("withdrawNeedMore", { n: (minReq - d).toLocaleString("en-US").replace(/,/g, " ") });
      } else if (!calc.valid) {
        btn.disabled = true;
        btn.textContent = t("withdrawBtn", { net: "0.00" });
      } else {
        btn.disabled = false;
        if (withdrawAdsWatched < 2) {
          var adBtnTxt = state.lang === "en"
            ? ("📺 Watch ad to withdraw (" + withdrawAdsWatched + "/2)")
            : (state.lang === "ru"
              ? ("📺 Реклама для вывода (" + withdrawAdsWatched + "/2)")
              : ("📺 Pul yechish • Reklama (" + withdrawAdsWatched + "/2)"));
          btn.textContent = adBtnTxt;
        } else {
          btn.textContent = t("withdrawBtn", { net: calc.netStr });
        }
      }
    }
  }
  var CONVERT_CASH_STEP = 100;
  var CONVERT_DIAMONDS_PER_STEP = 10;
  var convertSelection = 100;
  var withdrawMethod = "humo";
  var withdrawAdsWatched = 0;

  function getSelectedConvertAmount() {
    var maxUnits = Math.floor((state.coins || 0) / CONVERT_CASH_STEP);
    var maxCash = maxUnits * CONVERT_CASH_STEP;
    if (convertSelection === "max") {
      return maxCash >= CONVERT_CASH_STEP ? maxCash : CONVERT_CASH_STEP;
    }
    return Number(convertSelection) || CONVERT_CASH_STEP;
  }

  function renderConvertCard() {
    var amt = getSelectedConvertAmount();
    var dia = Math.floor(amt / CONVERT_CASH_STEP) * CONVERT_DIAMONDS_PER_STEP;
    var canConvert = (state.coins || 0) >= amt && amt >= CONVERT_CASH_STEP;
    setText("convert-title", t("convertTitle"));
    setText("convert-rate", t("convertRate"));
    setText("convert-chip-max", t("convertMax"));
    setText("convert-cash-val", amt.toLocaleString("en-US").replace(/,/g, " ") + " 💵");
    setText("convert-diamond-val", dia.toLocaleString("en-US").replace(/,/g, " ") + " 💎");
    var btn = $("btn-convert-submit");
    if (btn) {
      btn.disabled = !canConvert;
      btn.textContent = (state.coins || 0) < CONVERT_CASH_STEP
        ? t("convertNeedMin")
        : t("convertBtn", { dia: dia.toLocaleString("en-US").replace(/,/g, " ") });
    }
    document.querySelectorAll(".convert-chip").forEach(function (chip) {
      var val = chip.getAttribute("data-amt");
      chip.classList.toggle("active", String(convertSelection) === val);
    });
  }

  function updateWithdrawMethodUI() {
    var map = [
      { id: "btn-method-humo", key: "humo", label: "withdrawMethodHumo" },
      { id: "btn-method-uzcard", key: "uzcard", label: "withdrawMethodUzcard" },
      { id: "btn-method-visa", key: "visa", label: "withdrawMethodVisa" },
      { id: "btn-method-usdt", key: "usdt_ton", label: "withdrawMethodUsdt" }
    ];
    map.forEach(function (item) {
      var el = $(item.id);
      if (el) {
        el.textContent = t(item.label);
        el.classList.toggle("active", withdrawMethod === item.key);
      }
    });
    var dest = $("withdraw-dest-input");
    if (dest) {
      if (withdrawMethod === "humo") dest.placeholder = t("withdrawPhHumo");
      else if (withdrawMethod === "uzcard") dest.placeholder = t("withdrawPhUzcard");
      else if (withdrawMethod === "visa") dest.placeholder = t("withdrawPhVisa");
      else dest.placeholder = t("withdrawPhUsdt");
      dest.inputMode = withdrawMethod === "usdt_ton" ? "text" : "numeric";
    }
  }

  function renderWithdrawModal() {
    var d = state.diamonds || 0;
    var minReq = getMinWithdrawDiamonds();
    var usd = ((d * MIN_WITHDRAW_USD) / MIN_WITHDRAW_DIAMONDS).toFixed(2);
    var pct = Math.min(100, Math.round((d / minReq) * 100));
    setText("withdraw-title", t("withdrawTitle"));
    setText("withdraw-rate", t("withdrawRate"));
    setText("withdraw-balance-diamonds", "💎 " + d.toLocaleString("en-US").replace(/,/g, " "));
    setText("withdraw-balance-usd", "≈ $" + usd);
    setText("withdraw-progress-label", t("withdrawMinLabel"));
    setText("withdraw-progress-pct", pct + "%");
    setText("withdraw-history-title", t("withdrawHistoryTitle"));
    setText("withdraw-note", t("withdrawNote"));
    setText("diamond-info-title", t("diamondInfoTitle"));
    setText("diamond-info-game", t("diamondInfoGame"));
    setText("diamond-info-stage", t("diamondInfoStage"));
    setText("diamond-info-wheel", t("diamondInfoWheel"));
    setText("diamond-info-gift", t("diamondInfoGift"));
    setText("diamond-info-starter", t("diamondInfoStarter"));
    setText("diamond-info-rate", t("withdrawRate"));
    setText("btn-diamond-info-close", t("diamondInfoOk"));
    updateStarterBonusBanner();
    renderConvertCard();
    updateWithdrawMethodUI();
    var bar = $("withdraw-progress-bar");
    if (bar) bar.style.width = pct + "%";
    updateWithdrawFeeUI();
    var hWrap = $("withdraw-history-wrap");
    var hList = $("withdraw-history-list");
    if (hWrap && hList) {
      var list = state.withdrawHistory || [];
      hWrap.classList.toggle("hidden", list.length === 0);
      hList.innerHTML = "";
      list.slice(0, 5).forEach(function (item) {
        var row = document.createElement("div");
        row.className = "withdraw-history-item";
        var stText = t("withdrawPending");
        var stStyle = "";
        if (item.status === "paid") {
          stText = state.lang === "en" ? "✓ Paid" : (state.lang === "ru" ? "✓ Оплачено" : "✓ To‘landi");
          stStyle = "color:#059669;";
        } else if (item.status === "rejected") {
          stText = state.lang === "en" ? "✕ Rejected (refunded)" : (state.lang === "ru" ? "✕ Отклонено (возврат)" : "✕ Rad etildi (qaytarildi)");
          stStyle = "color:#dc2626;";
        }
        row.innerHTML = "<span>$" + item.usd + " • " + (item.methodLabel ? item.methodLabel + " " : "") + item.dest + "</span><span class='withdraw-history-status' style='" + stStyle + "'>" + stText + "</span>";
        hList.appendChild(row);
      });
    }
  }

  function openWithdrawModal() {
    switchTab("withdraw");
  }

  function closeWithdrawModal() {
    switchTab("game");
  }

  $("btn-open-letter-shop").addEventListener("click", function () {
    SoundFX.tap(4);
    renderProfile();
    $("modal-letter-shop").classList.add("open");
  });

  $("btn-close-letter-shop").addEventListener("click", function () {
    $("modal-letter-shop").classList.remove("open");
  });

  $("modal-letter-shop").addEventListener("click", function (e) {
    if (e.target === $("modal-letter-shop")) $("modal-letter-shop").classList.remove("open");
  });

  var _autoRefClaiming = false;
  function maybeAutoClaimMyReferralBonus() {
    if (!state.referredByCode || state.myReferralBonusClaimed || _autoRefClaiming) return;
    var myLp = getLangProg();
    var myGames = Math.max(myLp.completedLevels || 0, myLp.currentLevelIdx || 0);
    if (typeof state.referralStartGames !== "number" || state.referralStartGames < 0) {
      state.referralStartGames = myGames;
      saveState();
    }
    var mySinceRef = Math.max(0, myGames - (Number(state.referralStartGames) || 0));
    if (mySinceRef < 3) return;
    if (window.WoWFirebase && typeof window.WoWFirebase.isSyncLocked === "function" && window.WoWFirebase.isSyncLocked()) return;
    _autoRefClaiming = true;
    var finishAutoClaim = function (res) {
      _autoRefClaiming = false;
      if (state.myReferralBonusClaimed) return;
      var dAward = (res && res.diamonds) ? Number(res.diamonds) : 200;
      state.myReferralBonusClaimed = true;
      addDiamonds(dAward);
      addCoins(500);
      saveState();
      if (window.WoWFirebase && typeof window.WoWFirebase.flushSyncNow === "function") {
        window.WoWFirebase.flushSyncNow(state);
      }
      SoundFX.win();
      Haptic.win();
      launchConfetti();
      showToast("🎉 +" + dAward + " 💎 • +500 💵 • 🎁");
      var invM = $("modal-invite");
      if (invM && invM.classList.contains("open")) invM.classList.remove("open");
      if (typeof openReferralGiftBox === "function") openReferralGiftBox();
    };
    if (window.WoWFirebase && typeof window.WoWFirebase.claimPromoReferralBonus === "function") {
      window.WoWFirebase.claimPromoReferralBonus(state.referredByCode)
        .then(finishAutoClaim)
        .catch(function () { finishAutoClaim({ diamonds: 200 }); });
    } else {
      finishAutoClaim({ diamonds: 200 });
    }
  }

  function renderInviteFriendsList(list) {
    var box = $("invite-friends-list");
    if (!box) return;
    box.innerHTML = "";
    var claimLbl = state.lang === "en" ? "Claim" : (state.lang === "ru" ? "Забрать" : "Olish");
    var claimedLbl = state.lang === "en" ? "✓ Claimed" : (state.lang === "ru" ? "✓ Получено" : "✓ Olindi");
    if (!Array.isArray(state.claimedReferralUids)) state.claimedReferralUids = [];

    // Show claim button for the INVITED friend ONLY after 3 NEW games played AFTER entering the code
    var myLp = getLangProg();
    var myGames = Math.max(myLp.completedLevels || 0, myLp.currentLevelIdx || 0);
    if (state.referredByCode && (typeof state.referralStartGames !== "number" || state.referralStartGames < 0)) {
      state.referralStartGames = myGames;
      saveState();
    }
    var mySinceRef = Math.max(0, myGames - (Number(state.referralStartGames) || 0));
    if (state.referredByCode && mySinceRef >= 3 && !state.myReferralBonusClaimed) {
      maybeAutoClaimMyReferralBonus();
    }
    if (false && state.referredByCode && mySinceRef >= 3 && !state.myReferralBonusClaimed) {
      var selfRow = document.createElement("div");
      selfRow.className = "invite-friend-row";
      var selfNm = document.createElement("span");
      selfNm.className = "invite-friend-name";
      selfNm.textContent = "🎁 " + (state.lang === "en" ? "Your referral bonus" : (state.lang === "ru" ? "Ваш реферальный бонус" : "Sizning referal bonusingiz"));
      var selfBtn = document.createElement("button");
      selfBtn.type = "button";
      selfBtn.className = "quest-claim-btn";
      selfBtn.textContent = claimLbl;
      selfBtn.addEventListener("click", function () {
        if (state.myReferralBonusClaimed || selfBtn.disabled) return;
        selfBtn.disabled = true;
        var finishSelfClaim = function (res) {
          var dAward = (res && res.diamonds) ? Number(res.diamonds) : 200;
          state.myReferralBonusClaimed = true;
          addDiamonds(dAward);
          addCoins(500);
          saveState();
          if (window.WoWFirebase && typeof window.WoWFirebase.flushSyncNow === "function") {
            window.WoWFirebase.flushSyncNow(state);
          }
          SoundFX.win();
          Haptic.win();
          launchConfetti();
          showToast("+" + dAward + " 💎 • +500 💵 • 🎁");
          $("modal-invite").classList.remove("open");
          if (typeof openReferralGiftBox === "function") openReferralGiftBox();
        };
        if (window.WoWFirebase && typeof window.WoWFirebase.claimPromoReferralBonus === "function") {
          window.WoWFirebase.claimPromoReferralBonus(state.referredByCode)
            .then(finishSelfClaim)
            .catch(function () { finishSelfClaim({ diamonds: 200 }); });
        } else {
          finishSelfClaim({ diamonds: 200 });
        }
      });
      selfRow.appendChild(selfNm);
      selfRow.appendChild(selfBtn);
      box.appendChild(selfRow);
    }

    if (!Array.isArray(list) || !list.length) {
      if (!box.children.length) {
        var empty = document.createElement("div");
        empty.className = "lb-empty";
        empty.textContent = state.lang === "en" ? "No friends joined yet" : (state.lang === "ru" ? "Пока нет приглашённых друзей" : "Hali do‘stlar qo‘shilmagan");
        box.appendChild(empty);
      }
      return;
    }

    list.forEach(function (item) {
      var g = (typeof item.gamesSinceRef === "number" && item.gamesSinceRef >= 0)
        ? item.gamesSinceRef
        : 0;
      var done = g >= 3;
      var fUid = String(item.uid || item.playerName || "");
      var alreadyClaimed = fUid && state.claimedReferralUids.indexOf(fUid) !== -1;

      var row = document.createElement("div");
      row.className = "invite-friend-row";
      var nm = document.createElement("span");
      nm.className = "invite-friend-name";
      nm.textContent = "👤 " + (item.playerName || "O‘yinchi");
      row.appendChild(nm);

      if (done && !alreadyClaimed) {
        var cBtn = document.createElement("button");
        cBtn.type = "button";
        cBtn.className = "quest-claim-btn";
        cBtn.textContent = claimLbl;
        cBtn.addEventListener("click", function () {
          if (state.claimedReferralUids.indexOf(fUid) !== -1) return;
          state.claimedReferralUids.push(fUid);
          addDiamonds(200);
          addCoins(500);
          saveState();
          if (window.WoWFirebase && typeof window.WoWFirebase.flushSyncNow === "function") {
            window.WoWFirebase.flushSyncNow(state);
          }
          SoundFX.win();
          Haptic.win();
          launchConfetti();
          showToast("+200 💎 • +500 💵 • 🎁");
          renderInviteFriendsList(list);
          if (typeof openReferralGiftBox === "function") {
            $("modal-invite").classList.remove("open");
            openReferralGiftBox();
          }
        });
        row.appendChild(cBtn);
      } else if (alreadyClaimed) {
        var cDone = document.createElement("span");
        cDone.className = "invite-friend-status";
        cDone.textContent = claimedLbl;
        row.appendChild(cDone);
      } else {
        var st = document.createElement("span");
        st.className = "invite-friend-status pending";
        st.textContent = g + "/3 " + (state.lang === "en" ? "games" : (state.lang === "ru" ? "игр" : "o‘yin"));
        row.appendChild(st);
      }
      box.appendChild(row);
    });
  }

  $("btn-open-invite").addEventListener("click", function () {
    SoundFX.tap(4);
    if (!state.referralCode) {
      state.referralCode = "WOW-" + String(Math.floor(100000 + Math.random() * 900000));
      saveState();
    }
    setText("invite-code-val", state.referralCode);
    setText("invite-stat-row", t("inviteStat", { n: state.invitedCount || 0 }));
    var friendsBox = $("invite-friends-list");
    if (friendsBox) friendsBox.innerHTML = "<div class='lb-empty'>Yuklanmoqda...</div>";
    $("modal-invite").classList.add("open");
    if (window.WoWFirebase) {
      // Ensure this player's own code is published in Firestore referrals/{code}
      if (typeof window.WoWFirebase.registerReferralCode === "function") {
        window.WoWFirebase.registerReferralCode(state.referralCode, state);
      }
      if (typeof window.WoWFirebase.fetchMyReferrals === "function") {
        window.WoWFirebase.fetchMyReferrals(state.referralCode).then(function (list) {
          if (Array.isArray(list)) {
            state.invitedCount = list.length;
            saveState();
            setText("invite-stat-row", t("inviteStat", { n: list.length }));
          }
          renderInviteFriendsList(list);
        });
      }
    }
  });

  $("btn-close-invite").addEventListener("click", function () {
    $("modal-invite").classList.remove("open");
  });

  $("modal-invite").addEventListener("click", function (e) {
    if (e.target === $("modal-invite")) $("modal-invite").classList.remove("open");
  });

  function copyInviteCode() {
    var code = String(state.referralCode || "WOW-000000").replace(/^WOW-/i, "");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(function () {});
    }
    SoundFX.good();
    showToast(t("inviteCopied"));
  }

  $("btn-copy-invite").addEventListener("click", copyInviteCode);

  // Cross-platform 6-digit account link (Telegram Mini App <-> Play Market APK)
  (function initLinkAccountUI() {
    var isTg = function () {
      return !!(window.WoWTelegram && typeof window.WoWTelegram.isMiniApp === "function" && window.WoWTelegram.isMiniApp());
    };
    var openBtn = $("btn-open-link-account");
    if (!openBtn) return;
    var updateLabels = function () {
      var tgMode = isTg();
      setText("link-menu-title", tgMode
        ? (state.lang === "en" ? "Link to Play Market" : (state.lang === "ru" ? "Привязать к Play Market" : "Play Market’ga ulash"))
        : (state.lang === "en" ? "Restore from Telegram" : (state.lang === "ru" ? "Перенести из Telegram" : "Telegram’dan tiklash")));
      setText("link-menu-sub", tgMode
        ? (state.lang === "en" ? "Get 6-digit transfer code" : (state.lang === "ru" ? "Получить 6-значный код переноса" : "6 xonali ko‘chirish kodini olish"))
        : (state.lang === "en" ? "Enter 6-digit code from Telegram" : (state.lang === "ru" ? "Введите 6-значный код из Telegram" : "Telegram’dagi 6 xonali kodni kiriting")));
      setText("link-modal-title", tgMode
        ? (state.lang === "en" ? "Transfer to Play Market" : (state.lang === "ru" ? "Перенос в Play Market" : "Play Market’ga ko‘chirish"))
        : (state.lang === "en" ? "Restore Telegram Progress" : (state.lang === "ru" ? "Восстановление из Telegram" : "Telegram progressni tiklash")));
      setText("link-modal-text", tgMode
        ? (state.lang === "en" ? "Generate a one-time 6-digit code and enter it in the Play Market app to transfer your diamonds, VIP, levels, and stars." : (state.lang === "ru" ? "Создайте одноразовый 6-значный код и введите его в приложении Play Market для переноса алмазов, VIP, уровней и звёзд." : "Bir martalik 6 xonali kod oling va Play Market ilovasiga kiriting — barcha olmos, VIP, bosqich va yulduzlaringiz ko‘chadi."))
        : (state.lang === "en" ? "Enter the 6-digit code generated inside Telegram Mini App to restore your progress here." : (state.lang === "ru" ? "Введите 6-значный код из Telegram Mini App, чтобы перенести прогресс сюда." : "Telegram Mini App ichida olingan 6 xonali kodni kiriting — barcha progress shu yerga tiklanadi.")));
      setText("btn-gen-link-code", state.lang === "en" ? "Generate 6-digit code" : (state.lang === "ru" ? "Получить 6-значный код" : "6 xonali kod olish"));
      setText("btn-copy-link-code", t("copy"));
      setText("btn-apply-link-code", state.lang === "en" ? "Restore Progress" : (state.lang === "ru" ? "Перенести прогресс" : "Progressni tiklash"));
      if ($("link-code-input")) $("link-code-input").placeholder = state.lang === "en" ? "6-digit code" : (state.lang === "ru" ? "6-значный код" : "6 xonali kod");
    };
    openBtn.addEventListener("click", function () {
      SoundFX.tap(3);
      updateLabels();
      var tgMode = isTg();
      if ($("link-tg-gen-box")) $("link-tg-gen-box").classList.toggle("hidden", !tgMode);
      if ($("link-app-enter-box")) $("link-app-enter-box").classList.toggle("hidden", tgMode);
      if ($("link-code-display")) $("link-code-display").textContent = "------";
      if ($("btn-copy-link-code")) $("btn-copy-link-code").classList.add("hidden");
      if ($("link-code-input")) $("link-code-input").value = "";
      if ($("modal-link-account")) $("modal-link-account").classList.add("open");
    });
    if ($("btn-close-link-account")) {
      $("btn-close-link-account").addEventListener("click", function () {
        if ($("modal-link-account")) $("modal-link-account").classList.remove("open");
      });
    }
    if ($("modal-link-account")) {
      $("modal-link-account").addEventListener("click", function (e) {
        if (e.target === $("modal-link-account")) $("modal-link-account").classList.remove("open");
      });
    }
    if ($("btn-gen-link-code")) {
      $("btn-gen-link-code").addEventListener("click", function () {
        var gb = $("btn-gen-link-code");
        gb.disabled = true;
        window.WoWFirebase.createLinkCode(state).then(function (res) {
          gb.disabled = false;
          if (res && res.ok && res.code) {
            if ($("link-code-display")) $("link-code-display").textContent = res.code;
            if ($("btn-copy-link-code")) $("btn-copy-link-code").classList.remove("hidden");
            SoundFX.good();
            showToast(state.lang === "en" ? "✓ Code created (valid 24h)" : (state.lang === "ru" ? "✓ Код создан (действует 24ч)" : "✓ Kod yaratildi (24 soat amal qiladi)"));
          } else {
            SoundFX.bad();
            showToast(state.lang === "en" ? "Could not create code. Check internet" : (state.lang === "ru" ? "Не удалось создать код" : "Kod yaratib bo‘lmadi. Internetni tekshiring"));
          }
        });
      });
    }
    if ($("btn-copy-link-code")) {
      $("btn-copy-link-code").addEventListener("click", function () {
        var c = ($("link-code-display") && $("link-code-display").textContent || "").trim();
        if (!/^\d{6}$/.test(c)) return;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).catch(function () {});
        SoundFX.tap(4);
        showToast("✓ " + c);
      });
    }
    if ($("btn-apply-link-code")) {
      $("btn-apply-link-code").addEventListener("click", function () {
        var inp = $("link-code-input");
        var code = String((inp && inp.value) || "").replace(/\D/g, "");
        if (code.length !== 6) {
          SoundFX.bad();
          showToast(state.lang === "en" ? "Enter 6 digits" : (state.lang === "ru" ? "Введите 6 цифр" : "6 ta raqam kiriting"));
          return;
        }
        var ab = $("btn-apply-link-code");
        ab.disabled = true;
        window.WoWFirebase.consumeLinkCode(code).then(function (res) {
          ab.disabled = false;
          if (!res || !res.ok || !res.data) {
            SoundFX.bad();
            var reason = (res && res.reason) || "";
            if (reason === "used") showToast(state.lang === "en" ? "Code already used" : (state.lang === "ru" ? "Код уже использован" : "Bu kod allaqachon ishlatilgan"));
            else if (reason === "expired") showToast(state.lang === "en" ? "Code expired" : (state.lang === "ru" ? "Срок кода истёк" : "Kod muddati tugagan"));
            else showToast(state.lang === "en" ? "Invalid code" : (state.lang === "ru" ? "Неверный код" : "Noto‘g‘ri kod"));
            return;
          }
          var d = res.data;
          state.coins = Math.max(Number(state.coins) || 0, Number(d.coins) || 0);
          state.diamonds = Math.max(Number(state.diamonds) || 0, Number(d.diamonds) || 0);
          state.stars = Math.max(Number(state.stars) || 0, Number(d.stars) || 0);
          state.totalWordsFound = Math.max(Number(state.totalWordsFound) || 0, Number(d.totalWordsFound) || 0);
          var lp = getLangProg();
          if ((Number(d.currentLevelIdx) || 0) > (lp.currentLevelIdx || 0)) lp.currentLevelIdx = Number(d.currentLevelIdx);
          if ((Number(d.completedCount) || 0) > (lp.completedLevels || 0)) lp.completedLevels = Number(d.completedCount);
          if ((Number(d.vipUntil) || 0) > (state.vipUntil || 0)) state.vipUntil = Number(d.vipUntil);
          if ((Number(d.vipPlusUntil) || 0) > (state.vipPlusUntil || 0)) state.vipPlusUntil = Number(d.vipPlusUntil);
          if ((Number(d.vipProUntil) || 0) > (state.vipProUntil || 0)) state.vipProUntil = Number(d.vipProUntil);
          if (d.myReferralBonusClaimed === true) state.myReferralBonusClaimed = true;
          if (Array.isArray(d.claimedReferralUids)) {
            if (!Array.isArray(state.claimedReferralUids)) state.claimedReferralUids = [];
            d.claimedReferralUids.forEach(function (u) {
              if (u && state.claimedReferralUids.indexOf(u) === -1) state.claimedReferralUids.push(String(u));
            });
          }
          if (d.referredByCode && !state.referredByCode) state.referredByCode = String(d.referredByCode);
          saveState();
          if (window.WoWFirebase && typeof window.WoWFirebase.flushSyncNow === "function") window.WoWFirebase.flushSyncNow(state);
          updateHeader();
          updateVipUI();
          loadLevel(lp.currentLevelIdx || 0, false);
          if ($("modal-link-account")) $("modal-link-account").classList.remove("open");
          SoundFX.win();
          launchConfetti();
          showToast(state.lang === "en" ? "✓ Telegram progress restored!" : (state.lang === "ru" ? "✓ Прогресс из Telegram перенесён!" : "✓ Telegram progress muvaffaqiyatli tiklandi!"));
        });
      });
    }
    updateLabels();
  })();

  $("btn-redeem-invite").addEventListener("click", function () {
    if (state.referredByCode) {
      SoundFX.bad();
      showToast(t("inviteRedeemAlready", { code: state.referredByCode }));
      return;
    }
    var val = normalizeReferralInput($("invite-redeem-input").value);
    if (!/^WOW-\d{4,6}$/.test(val)) {
      SoundFX.bad();
      showToast(t("inviteRedeemBad"));
      return;
    }
    if (val === state.referralCode) {
      SoundFX.bad();
      showToast(t("inviteRedeemSelf"));
      return;
    }
    var redeemBtn = $("btn-redeem-invite");
    if (redeemBtn) redeemBtn.disabled = true;
    processVerifiedReferral(val, function (ok) {
      if (redeemBtn) redeemBtn.disabled = false;
      if (ok && $("invite-redeem-input")) $("invite-redeem-input").value = "";
    });
  });

  $("btn-share-invite").addEventListener("click", function () {
    // Inside Telegram Mini App: open native Telegram chat picker with ?startapp=WOW-XXXXXX
    if (window.WoWTelegram && typeof window.WoWTelegram.isMiniApp === "function" && window.WoWTelegram.isMiniApp()) {
      if (window.WoWTelegram.shareReferral(state.referralCode || "WOW-000000", "Worlld_of_Words_bot")) {
        return;
      }
    }
    var text = t("inviteShareText", { code: state.referralCode || "WOW-0000" });
    if (navigator.share) {
      navigator.share({ title: "World of Words", text: text }).catch(function () {});
    } else {
      copyInviteCode();
    }
  });

  $("btn-withdraw-info").addEventListener("click", function () {
    SoundFX.tap(4);
    renderWithdrawModal();
    $("modal-diamond-info").classList.add("open");
  });

  $("btn-diamond-info-close").addEventListener("click", function () {
    $("modal-diamond-info").classList.remove("open");
  });

  $("modal-diamond-info").addEventListener("click", function (e) {
    if (e.target === $("modal-diamond-info")) $("modal-diamond-info").classList.remove("open");
  });

  $("top-diamond-pill").addEventListener("click", function () {
    SoundFX.tap(4);
    switchTab("withdraw");
  });

  document.querySelectorAll(".convert-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var val = chip.getAttribute("data-amt");
      convertSelection = val === "max" ? "max" : Number(val);
      SoundFX.tap(3);
      renderConvertCard();
    });
  });

  $("btn-convert-submit").addEventListener("click", function () {
    var amt = getSelectedConvertAmount();
    if (amt < CONVERT_CASH_STEP || (state.coins || 0) < amt) {
      SoundFX.bad();
      showToast(t("convertNeedMin"));
      return;
    }
    var dia = Math.floor(amt / CONVERT_CASH_STEP) * CONVERT_DIAMONDS_PER_STEP;
    state.coins -= amt;
    state.diamonds = (state.diamonds || 0) + dia;
    saveState();
    updateHeader();
    renderWithdrawModal();
    SoundFX.win();
    Haptic.good();
    launchConfetti();
    showToast(t("convertSuccess", {
      cash: amt.toLocaleString("en-US").replace(/,/g, " "),
      dia: dia.toLocaleString("en-US").replace(/,/g, " ")
    }));
  });

  [
    { id: "btn-method-humo", key: "humo" },
    { id: "btn-method-uzcard", key: "uzcard" },
    { id: "btn-method-visa", key: "visa" },
    { id: "btn-method-usdt", key: "usdt_ton" }
  ].forEach(function (item) {
    var btn = $(item.id);
    if (btn) {
      btn.addEventListener("click", function () {
        withdrawMethod = item.key;
        SoundFX.tap(3);
        updateWithdrawMethodUI();
      });
    }
  });

  var wAmtInput = $("withdraw-amt-input");
  if (wAmtInput) {
    wAmtInput.addEventListener("input", updateWithdrawFeeUI);
  }

  var wMaxBtn = $("btn-withdraw-max");
  if (wMaxBtn) {
    wMaxBtn.addEventListener("click", function () {
      var amtEl = $("withdraw-amt-input");
      if (amtEl) amtEl.value = String(Math.max(0, state.diamonds || 0));
      SoundFX.tap(3);
      updateWithdrawFeeUI();
    });
  }

  $("btn-withdraw-submit").addEventListener("click", function () {
    var calc = calcWithdrawPreview();
    if (!calc.valid) {
      SoundFX.bad();
      showToast(t("withdrawBadAmt"));
      return;
    }
    var raw = ($("withdraw-dest-input").value || "").trim();
    var digits = raw.replace(/\D/g, "");
    var masked = raw;
    var methodLabel = "HUMO";
    if (withdrawMethod === "humo") {
      if (digits.length !== 16 || digits.indexOf("9860") !== 0) {
        SoundFX.bad();
        showToast(t("withdrawBadHumo"));
        return;
      }
      masked = "9860 •••• " + digits.slice(-4);
      methodLabel = "HUMO";
    } else if (withdrawMethod === "uzcard") {
      if (digits.length !== 16 || (digits.indexOf("8600") !== 0 && digits.indexOf("5614") !== 0)) {
        SoundFX.bad();
        showToast(t("withdrawBadUzcard"));
        return;
      }
      masked = digits.slice(0, 4) + " •••• " + digits.slice(-4);
      methodLabel = "UZCARD";
    } else if (withdrawMethod === "visa") {
      if (digits.length !== 16 || digits.indexOf("4") !== 0) {
        SoundFX.bad();
        showToast(t("withdrawBadVisa"));
        return;
      }
      masked = "4••• •••• " + digits.slice(-4);
      methodLabel = "VISA";
    } else {
      if (raw.length < 32) {
        SoundFX.bad();
        showToast(t("withdrawBadUsdt"));
        return;
      }
      masked = raw.slice(0, 6) + "..." + raw.slice(-4);
      methodLabel = "USDT-TON";
    }
    if (withdrawAdsWatched < 2) {
      var stepNum = withdrawAdsWatched + 1;
      var wAdLabel = state.lang === "en"
        ? ("Withdrawal verification (" + stepNum + "/2)")
        : (state.lang === "ru"
          ? ("Подтверждение вывода (" + stepNum + "/2)")
          : ("Pul yechishni tasdiqlash (" + stepNum + "/2)"));
      showSimulatedAd(wAdLabel, function () {
        withdrawAdsWatched = Math.min(2, withdrawAdsWatched + 1);
        SoundFX.good();
        if (withdrawAdsWatched < 2) {
          showToast(state.lang === "en"
            ? "✓ Ad 1/2 watched — watch 1 more ad"
            : (state.lang === "ru"
              ? "✓ Реклама 1/2 — посмотрите ещё 1"
              : "✓ Reklama 1/2 ko‘rildi — yana 1 ta reklama ko‘ring"));
        } else {
          showToast(state.lang === "en"
            ? "✓ 2/2 ads watched! Tap Withdraw to submit"
            : (state.lang === "ru"
              ? "✓ 2/2 рекламы просмотрены! Нажмите для вывода"
              : "✓ 2/2 reklama ko‘rildi! Pul yechish tugmasini bosing"));
        }
        renderWithdrawModal();
      }, "rewarded");
      return;
    }
    withdrawAdsWatched = 0;
    state.diamonds -= calc.amt;
    state.withdrawHistory = state.withdrawHistory || [];
    var withdrawRec = {
      usd: calc.netStr,
      grossUsd: calc.grossStr,
      feeUsd: calc.feeStr,
      diamonds: calc.amt,
      method: withdrawMethod,
      methodLabel: methodLabel,
      dest: masked,
      date: todayKey()
    };
    state.withdrawHistory.unshift(withdrawRec);
    if (window.WoWFirebase && typeof window.WoWFirebase.submitWithdraw === "function") {
      var payloadRec = Object.assign({}, withdrawRec, {
        destFull: withdrawMethod === "usdt_ton" ? raw : digits
      });
      window.WoWFirebase.submitWithdraw(payloadRec, state);
    }
    if ($("withdraw-amt-input")) $("withdraw-amt-input").value = "";
    $("withdraw-dest-input").value = "";
    saveState();
    updateHeader();
    renderWithdrawModal();
    SoundFX.win();
    launchConfetti();
    showToast(t("withdrawSuccess", { net: calc.netStr }));
  });

  $("top-coin-btn").addEventListener("click", triggerAdCoins);
  $("btn-ad-coins").addEventListener("click", triggerAdCoins);

  /* ===== Scenic Background Cross-Fade ===== */
  var activeSceneLayer = "a";
  var currentBgImage = "";

  function updateLevelBackground(level) {
    if (!level || !level.bgImage) return;
    if (currentBgImage === level.bgImage) return;
    currentBgImage = level.bgImage;

    var layerA = $("scene-layer-a");
    var layerB = $("scene-layer-b");
    if (!layerA || !layerB) return;

    var nextId = activeSceneLayer === "a" ? "b" : "a";
    var nextEl = nextId === "a" ? layerA : layerB;
    var currEl = activeSceneLayer === "a" ? layerA : layerB;

    nextEl.style.backgroundImage = "url('" + level.bgImage + "')";
    nextEl.classList.add("active");
    currEl.classList.remove("active");
    activeSceneLayer = nextId;
  }

  /* ===== WORD GAME ENGINE ===== */
  var wheelLetters = [];
  var selectedIndices = [];
  var wheelNodeCoords = [];
  var isDragging = false;
  var levelCompleteLock = false;
  var targetModeActive = false;
  var pendingRevealWords = {};
  var comboCount = 0;

  function updateComboUI() {
    var pill = $("combo-pill");
    if (!pill) return;
    if (comboCount >= 2) {
      var mult = comboCount >= 3 ? 3 : 2;
      pill.textContent = "🔥 ×" + mult;
      pill.classList.remove("hidden");
    } else {
      pill.classList.add("hidden");
    }
  }

  function getBoosterMeta(id) {
    for (var i = 0; i < BASE.BOOSTERS.length; i++) {
      if (BASE.BOOSTERS[i].id === id) return BASE.BOOSTERS[i];
    }
    return BASE.BOOSTERS[0];
  }

  function getBoosterLabel(id) {
    var d = getDict();
    return (d.boosters && d.boosters[id]) || getBoosterMeta(id).name;
  }

  function updateBoosterUI() {
    BASE.BOOSTERS.forEach(function (b) {
      var stock = state.boosters[b.id] || 0;
      var btn = $("btn-booster-" + b.id);
      var badge = $("badge-booster-" + b.id);
      var cost = $("cost-booster-" + b.id);
      if (!btn || !badge || !cost) return;

      btn.classList.toggle("has-stock", stock > 0);
      btn.classList.toggle("active-mode", b.id === "target" && targetModeActive);
      if (stock > 0) {
        badge.textContent = "x" + stock;
        badge.classList.remove("hidden");
        cost.textContent = t("free");
      } else {
        badge.classList.add("hidden");
        cost.textContent = b.price + " 💵";
      }
    });
    var board = $("word-board");
    var banner = $("target-mode-banner");
    if (board) board.classList.toggle("target-mode", targetModeActive);
    if (banner) banner.classList.toggle("hidden", !targetModeActive);
  }

  function setTargetMode(active) {
    targetModeActive = !!active;
    updateBoosterUI();
  }

  var pendingBoosterAdId = null;

  function openBoosterAdPrompt(id) {
    var meta = getBoosterMeta(id);
    pendingBoosterAdId = id;
    setText("booster-ad-icon", meta.icon);
    setText("booster-ad-title", t("boosterAdTitle"));
    setText("booster-ad-text", t("boosterAdText", { name: getBoosterLabel(id) }));
    $("modal-booster-ad").classList.add("open");
  }

  $("btn-booster-ad-cancel").addEventListener("click", function () {
    pendingBoosterAdId = null;
    $("modal-booster-ad").classList.remove("open");
  });

  $("btn-booster-ad-watch").addEventListener("click", function () {
    var id = pendingBoosterAdId;
    pendingBoosterAdId = null;
    $("modal-booster-ad").classList.remove("open");
    if (!id) return;
    var meta = getBoosterMeta(id);
    showSimulatedAd("+1 " + meta.icon + " " + getBoosterLabel(id), function () {
      state.boosters[id] = (state.boosters[id] || 0) + 1;
      saveState();
      updateBoosterUI();
      SoundFX.win();
      showToast(t("boosterAdGot", { icon: meta.icon, name: getBoosterLabel(id) }));
    });
  });

  function chargeBooster(id) {
    var meta = getBoosterMeta(id);
    var stock = state.boosters[id] || 0;
    if (stock > 0) {
      state.boosters[id] = stock - 1;
      saveState();
      updateBoosterUI();
      return true;
    }
    if (state.coins < meta.price) {
      SoundFX.bad();
      openBoosterAdPrompt(id);
      return false;
    }
    state.coins -= meta.price;
    saveState();
    updateHeader();
    updateBoosterUI();
    return true;
  }

  function revealSingleTile(word, index) {
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);
    if (!prog.revealedMap[word]) prog.revealedMap[word] = [];
    if (prog.revealedMap[word].indexOf(index) === -1) {
      prog.revealedMap[word].push(index);
    }
    if (prog.revealedMap[word].length >= word.length) {
      if (prog.found.indexOf(word) === -1) {
        prog.found.push(word);
        state.totalWordsFound += 1;
      }
      return true;
    }
    return false;
  }

  function getUnrevealedCandidates() {
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);
    var candidates = [];
    level.words.forEach(function (word) {
      if (prog.found.indexOf(word) !== -1) return;
      var revealed = prog.revealedMap[word] || [];
      for (var i = 0; i < word.length; i++) {
        if (revealed.indexOf(i) === -1) {
          candidates.push({ word: word, index: i });
        }
      }
    });
    return candidates;
  }

  function getCurrentLevel() {
    var pack = getActivePack();
    var lp = getLangProg();
    return pack.LEVELS[lp.currentLevelIdx] || pack.LEVELS[0];
  }

  function getChapter(chapterId) {
    var pack = getActivePack();
    for (var i = 0; i < pack.CHAPTERS.length; i++) {
      if (pack.CHAPTERS[i].id === chapterId) return pack.CHAPTERS[i];
    }
    return pack.CHAPTERS[0];
  }

  function getLevelProg(levelId) {
    var lp = getLangProg();
    if (!lp.levelProgress[levelId]) {
      lp.levelProgress[levelId] = { found: [], bonus: [], revealedMap: {} };
    }
    return lp.levelProgress[levelId];
  }

  var IDLE_HINT_MS = 10000;
  var lastPlayerActionAt = Date.now();
  var pianoHintTimers = [];
  var pianoHintRunning = false;

  function clearPianoHintTimers() {
    while (pianoHintTimers.length > 0) {
      clearTimeout(pianoHintTimers.pop());
    }
    pianoHintRunning = false;
    var wheel = $("letter-wheel");
    if (wheel) {
      wheel.querySelectorAll(".wheel-node.piano-hint").forEach(function (n) {
        n.classList.remove("piano-hint");
      });
    }
  }

  function resetIdleHint() {
    lastPlayerActionAt = Date.now();
    if (pianoHintRunning || pianoHintTimers.length > 0) {
      clearPianoHintTimers();
    }
  }

  function playPianoHint() {
    var lvl = getCurrentLevel();
    if (!lvl || !lvl.words || levelCompleteLock) return;
    var prog = getLevelProg(lvl.id);
    var targetWord = null;
    for (var w = 0; w < lvl.words.length; w++) {
      var wStr = typeof lvl.words[w] === "string" ? lvl.words[w] : lvl.words[w].word;
      if (wStr && prog.found.indexOf(wStr) === -1) {
        targetWord = wStr;
        break;
      }
    }
    if (!targetWord) return;

    // Map each letter of targetWord to a unique wheel index
    var used = {};
    var seq = [];
    for (var c = 0; c < targetWord.length; c++) {
      var ch = targetWord[c];
      var foundIdx = -1;
      for (var i = 0; i < wheelLetters.length; i++) {
        if (!used[i] && wheelLetters[i] === ch) {
          foundIdx = i;
          used[i] = true;
          break;
        }
      }
      if (foundIdx === -1) return;
      seq.push(foundIdx);
    }

    var wheel = $("letter-wheel");
    if (!wheel) return;
    var nodes = wheel.querySelectorAll(".wheel-node");
    pianoHintRunning = true;
    lastPlayerActionAt = Date.now();

    seq.forEach(function (nodeIdx, step) {
      var tOn = setTimeout(function () {
        if (selectedIndices.length > 0 || currentTab !== "game" || levelCompleteLock) {
          clearPianoHintTimers();
          return;
        }
        var el = nodes[nodeIdx];
        if (!el) return;
        el.classList.remove("piano-hint");
        void el.offsetWidth;
        el.classList.add("piano-hint");
        SoundFX.tap(step % 7);
        var tOff = setTimeout(function () {
          el.classList.remove("piano-hint");
        }, 500);
        pianoHintTimers.push(tOff);
      }, step * 300);
      pianoHintTimers.push(tOn);
    });

    var tEnd = setTimeout(function () {
      pianoHintRunning = false;
      lastPlayerActionAt = Date.now();
    }, seq.length * 300 + 520);
    pianoHintTimers.push(tEnd);
  }

  function maybePlayPianoHint() {
    if (pianoHintRunning || levelCompleteLock) return;
    if (currentTab !== "game") {
      lastPlayerActionAt = Date.now();
      return;
    }
    var splash = $("splash-screen");
    if (!splash || !splash.classList.contains("hidden")) {
      lastPlayerActionAt = Date.now();
      return;
    }
    if (document.querySelector(".modal-backdrop.open")) {
      lastPlayerActionAt = Date.now();
      return;
    }
    if (selectedIndices.length > 0) {
      lastPlayerActionAt = Date.now();
      return;
    }
    if (Date.now() - lastPlayerActionAt >= IDLE_HINT_MS) {
      playPianoHint();
    }
  }

  function loadLevel(idx, keepOrder) {
    resetIdleHint();
    var pack = getActivePack();
    var lp = getLangProg();
    levelCompleteLock = false;
    targetModeActive = false;
    pendingRevealWords = {};
    comboCount = 0;
    updateComboUI();
    var safeIdx = ((idx % pack.LEVELS.length) + pack.LEVELS.length) % pack.LEVELS.length;
    // Skip levels already 100% solved in this language so players never get stuck
    var checked = 0;
    while (checked < pack.LEVELS.length) {
      var cand = pack.LEVELS[safeIdx];
      var candProg = lp.levelProgress[cand.id];
      if (!candProg || !candProg.found || candProg.found.length < cand.words.length) break;
      safeIdx = (safeIdx + 1) % pack.LEVELS.length;
      checked++;
    }
    if (checked >= pack.LEVELS.length) {
      lp.levelProgress = {};
      safeIdx = 0;
    }
    lp.currentLevelIdx = safeIdx;
    saveState();
    var level = getCurrentLevel();
    var ch = getChapter(level.chapter);
    var prog = getLevelProg(level.id);

    setText("chapter-emoji", ch.emoji);
    setText("chapter-label", t("chapterLabel", {
      ch: ch.name,
      bg: level.bgLabel || ch.subtitle,
      game: level.gameNum || level.id
    }));
    setText("level-hint", level.hint);
    setText("bonus-counter", "⭐ " + (Number(state.stars) || 0));

    updateLevelBackground(level);

    if (!keepOrder || wheelLetters.length !== level.letters.length) {
      wheelLetters = shuffleArray(level.letters);
    }
    selectedIndices = [];
    renderWordBoard();
    renderWheel();
    updateInputPreview();
    updateHeader();
    updateBoosterUI();
  }

  function renderWordBoard() {
    var board = $("word-board");
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);
    board.innerHTML = "";

    level.words.forEach(function (word) {
      var isSolved = prog.found.indexOf(word) !== -1 && !pendingRevealWords[word];
      var hintedIndices = prog.revealedMap[word] || [];
      var row = document.createElement("div");
      row.className = "word-row" + (isSolved ? " solved" : "");
      row.setAttribute("data-word", word);

      for (var i = 0; i < word.length; i++) {
        var tile = document.createElement("div");
        tile.className = "letter-tile";
        if (isSolved) {
          tile.classList.add("revealed");
          tile.textContent = word[i];
        } else if (hintedIndices.indexOf(i) !== -1) {
          tile.classList.add("hinted");
          tile.textContent = word[i];
        } else {
          tile.textContent = word[i];
          (function (w, idx) {
            tile.addEventListener("click", function () {
              if (!targetModeActive || levelCompleteLock) return;
              if (!chargeBooster("target")) {
                setTargetMode(false);
                return;
              }
              var completed = revealSingleTile(w, idx);
              setTargetMode(false);
              SoundFX.good();
              showToast(completed ? t("toastHintWord", { word: w }) : t("toastHintOne"));
              saveState();
              renderWordBoard();
              checkLevelComplete();
            });
          })(word, i);
        }
        row.appendChild(tile);
      }
      board.appendChild(row);
    });
  }

  function renderWheel() {
    var wheel = $("letter-wheel");
    wheel.querySelectorAll(".wheel-node").forEach(function (n) {
      n.parentNode.removeChild(n);
    });
    wheelNodeCoords = [];

    var count = wheelLetters.length;
    var startAngle = -Math.PI / 2;
    for (var i = 0; i < count; i++) {
      var angle = startAngle + (i * Math.PI * 2) / count;
      var x = WHEEL_CENTER + Math.cos(angle) * MAX_WHEEL_RADIUS;
      var y = WHEEL_CENTER + Math.sin(angle) * MAX_WHEEL_RADIUS;
      wheelNodeCoords.push({ x: x, y: y });

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wheel-node" + (selectedIndices.indexOf(i) !== -1 ? " selected" : "");
      btn.textContent = wheelLetters[i];
      btn.style.left = x + "px";
      btn.style.top = y + "px";
      btn.setAttribute("data-index", String(i));
      wheel.appendChild(btn);
    }
    drawWheelLines();
  }

  function drawWheelLines() {
    var svg = $("wheel-svg");
    svg.innerHTML = "";
    if (selectedIndices.length < 2) return;

    var ns = "http://www.w3.org/2000/svg";
    var points = selectedIndices.map(function (idx) {
      var c = wheelNodeCoords[idx];
      return c.x + "," + c.y;
    }).join(" ");

    var polyline = document.createElementNS(ns, "polyline");
    polyline.setAttribute("points", points);
    polyline.setAttribute("fill", "none");
    polyline.setAttribute("stroke", "var(--accent)");
    polyline.setAttribute("stroke-width", "9");
    polyline.setAttribute("stroke-linecap", "round");
    polyline.setAttribute("stroke-linejoin", "round");
    polyline.setAttribute("opacity", "0.52");
    svg.appendChild(polyline);
  }

  function updateWheelSelectionUI() {
    var wheel = $("letter-wheel");
    wheel.querySelectorAll(".wheel-node").forEach(function (node) {
      var idx = Number(node.getAttribute("data-index"));
      node.classList.toggle("selected", selectedIndices.indexOf(idx) !== -1);
    });
    drawWheelLines();
    updateInputPreview();
  }

  function currentWordString() {
    return selectedIndices.map(function (i) {
      return wheelLetters[i];
    }).join("");
  }

  function updateInputPreview(feedbackClass) {
    var el = $("input-preview");
    var word = currentWordString();
    el.classList.remove("empty", "shake", "success");
    if (!word) {
      el.textContent = t("inputPlaceholder");
      el.classList.add("empty");
    } else {
      el.textContent = word;
    }
    if (feedbackClass) {
      void el.offsetWidth;
      el.classList.add(feedbackClass);
    }
  }

  function selectWheelIndex(idx) {
    resetIdleHint();
    if (levelCompleteLock) return;
    var existingPos = selectedIndices.indexOf(idx);
    if (existingPos === -1) {
      selectedIndices.push(idx);
      SoundFX.tap(selectedIndices.length - 1);
      Haptic.tap();
      updateWheelSelectionUI();
    } else if (existingPos === selectedIndices.length - 2 && isDragging) {
      selectedIndices.pop();
      updateWheelSelectionUI();
    } else if (!isDragging && existingPos === selectedIndices.length - 1) {
      selectedIndices.pop();
      updateWheelSelectionUI();
    }
  }

  function hitTestWheelNode(clientX, clientY) {
    var rect = $("letter-wheel").getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    var scaleX = 244 / rect.width;
    var scaleY = 244 / rect.height;
    var px = (clientX - rect.left) * scaleX;
    var py = (clientY - rect.top) * scaleY;
    for (var i = 0; i < wheelNodeCoords.length; i++) {
      var c = wheelNodeCoords[i];
      var dx = px - c.x;
      var dy = py - c.y;
      if (Math.sqrt(dx * dx + dy * dy) <= 34) return i;
    }
    return -1;
  }

  var wheelEl = $("letter-wheel");
  var dragMoved = false;
  var startDragCount = 0;

  wheelEl.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.id === "wheel-shuffle-center") return;
    var idx = hitTestWheelNode(e.clientX, e.clientY);
    if (idx === -1) return;
    e.preventDefault();
    isDragging = true;
    dragMoved = false;
    startDragCount = selectedIndices.length;
    if (wheelEl.setPointerCapture) {
      try { wheelEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    selectWheelIndex(idx);
  });

  wheelEl.addEventListener("pointermove", function (e) {
    if (!isDragging) return;
    var idx = hitTestWheelNode(e.clientX, e.clientY);
    if (idx !== -1 && idx !== selectedIndices[selectedIndices.length - 1]) {
      dragMoved = true;
      selectWheelIndex(idx);
    }
  });

  function endWheelDrag() {
    if (!isDragging) return;
    isDragging = false;
    if (dragMoved && selectedIndices.length >= 2 && selectedIndices.length > startDragCount) {
      submitWord();
    }
  }

  wheelEl.addEventListener("pointerup", endWheelDrag);
  wheelEl.addEventListener("pointercancel", endWheelDrag);

  function clearSelection() {
    selectedIndices = [];
    updateWheelSelectionUI();
    resetIdleHint();
  }

  function shuffleWheel() {
    wheelLetters = shuffleArray(wheelLetters);
    selectedIndices = [];
    renderWheel();
    updateInputPreview();
    SoundFX.tap(2);
    resetIdleHint();
  }

  function animateWordToBoard(word, onLanded) {
    var row = document.querySelector('.word-row[data-word="' + word + '"]');
    var preview = $("input-preview");
    if (!row || !preview) {
      if (typeof onLanded === "function") onLanded();
      return;
    }
    var tiles = row.querySelectorAll(".letter-tile");
    if (!tiles || tiles.length !== word.length) {
      if (typeof onLanded === "function") onLanded();
      return;
    }

    var startRect = preview.getBoundingClientRect();
    var startCenterX = startRect.left + startRect.width / 2;
    var startCenterY = startRect.top + startRect.height / 2;
    var spread = 28;
    var landedCount = 0;

    for (var i = 0; i < word.length; i++) {
      (function (idx) {
        var targetTile = tiles[idx];
        var targetRect = targetTile.getBoundingClientRect();
        var fly = document.createElement("div");
        fly.className = "flying-tile";
        fly.textContent = word[idx];

        var offsetX = (idx - (word.length - 1) / 2) * spread;
        var originLeft = startCenterX + offsetX - 17;
        var originTop = startCenterY - 18;
        fly.style.left = originLeft + "px";
        fly.style.top = originTop + "px";
        fly.style.transform = "translate3d(0, 0, 0) scale(1.12)";
        document.body.appendChild(fly);

        var dx = targetRect.left - originLeft;
        var dy = targetRect.top - originTop;
        var delay = idx * 48;

        setTimeout(function () {
          requestAnimationFrame(function () {
            fly.style.transition = "transform 0.5s cubic-bezier(0.22, 1.15, 0.36, 1)";
            fly.style.transform = "translate3d(" + dx + "px, " + dy + "px, 0) scale(1)";
          });
        }, delay);

        setTimeout(function () {
          if (fly.parentNode) fly.parentNode.removeChild(fly);
          targetTile.classList.remove("hinted");
          targetTile.classList.add("revealed", "landing-glow");
          targetTile.textContent = word[idx];
          landedCount += 1;
          if (landedCount === word.length) {
            row.classList.add("solved");
            if (typeof onLanded === "function") onLanded();
          }
        }, delay + 510);
      })(i);
    }
  }

  function submitWord() {
    if (levelCompleteLock) return;
    var word = currentWordString();
    if (!word) {
      showToast(t("toastNoLetters"));
      return;
    }
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);

    if (level.words.indexOf(word) !== -1) {
      if (prog.found.indexOf(word) !== -1) {
        updateInputPreview("shake");
        showToast(t("toastAlreadyFound"));
        SoundFX.bad();
        setTimeout(clearSelection, 340);
        return;
      }
      prog.found.push(word);
      pendingRevealWords[word] = true;
      state.totalWordsFound += 1;
      addStars(1);
      if (typeof trackDailyQuest === "function") trackDailyQuest("words", 1);
      comboCount += 1;
      var mult = comboCount >= 3 ? 3 : (comboCount === 2 ? 2 : 1);
      var baseEarned = word.length >= 5 ? 5 : 3;
      var earned = baseEarned * mult;
      addCoins(earned);
      saveState();
      SoundFX.good();
      Haptic.good();
      updateComboUI();
      updateInputPreview("success");
      showToast(mult >= 2 ? t("comboToast", { n: mult, val: earned }) : t("toastGoodWord", { val: earned }));

      animateWordToBoard(word, function () {
        delete pendingRevealWords[word];
        checkLevelComplete();
      });
      setTimeout(clearSelection, 140);
      return;
    }

    if (level.bonusWords && level.bonusWords.indexOf(word) !== -1) {
      if (prog.bonus.indexOf(word) !== -1) {
        updateInputPreview("shake");
        showToast(t("toastBonusTaken"));
        SoundFX.bad();
      } else {
        prog.bonus.push(word);
        state.totalWordsFound += 1;
        addStars(2);
        if (typeof trackDailyQuest === "function") trackDailyQuest("words", 1);
        addCoins(2);
        saveState();
        SoundFX.good();
        setText("bonus-counter", "⭐ " + (Number(state.stars) || 0));
        updateInputPreview("success");
        showToast(t("toastBonusWord"));
      }
      setTimeout(clearSelection, 360);
      return;
    }

    comboCount = 0;
    updateComboUI();
    updateInputPreview("shake");
    SoundFX.bad();
    Haptic.bad();
    showToast(t("toastNotFound"));
    setTimeout(clearSelection, 360);
  }

  function useBoosterLetter() {
    if (levelCompleteLock) return;
    setTargetMode(false);
    var candidates = getUnrevealedCandidates();
    if (candidates.length === 0) return;
    if (!chargeBooster("letter")) return;

    var pick = candidates[Math.floor(Math.random() * candidates.length)];
    var completed = revealSingleTile(pick.word, pick.index);
    SoundFX.tap(5);
    showToast(completed ? t("toastHintWord", { word: pick.word }) : t("toastHintOne"));
    saveState();
    renderWordBoard();
    checkLevelComplete();
  }

  function toggleBoosterTarget() {
    if (levelCompleteLock) return;
    if (targetModeActive) {
      setTargetMode(false);
      return;
    }
    var candidates = getUnrevealedCandidates();
    if (candidates.length === 0) return;
    var stock = state.boosters.target || 0;
    var meta = getBoosterMeta("target");
    if (stock <= 0 && state.coins < meta.price) {
      SoundFX.bad();
      openBoosterAdPrompt("target");
      return;
    }
    setTargetMode(true);
    SoundFX.tap(3);
    showToast(t("toastTargetPick"));
  }

  function useBoosterMulti() {
    if (levelCompleteLock) return;
    setTargetMode(false);
    var candidates = shuffleArray(getUnrevealedCandidates());
    if (candidates.length === 0) return;
    if (!chargeBooster("multi")) return;

    var count = Math.min(3, candidates.length);
    var openedWords = [];
    for (var i = 0; i < count; i++) {
      var pick = candidates[i];
      if (revealSingleTile(pick.word, pick.index)) {
        openedWords.push(pick.word);
      }
    }
    SoundFX.good();
    launchConfetti();
    showToast(openedWords.length > 0 ? t("toastHintMultiWord", { n: count }) : t("toastHintMulti", { n: count }));
    saveState();
    renderWordBoard();
    checkLevelComplete();
  }

  function useBoosterWord() {
    if (levelCompleteLock) return;
    setTargetMode(false);
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);
    var remaining = level.words.filter(function (w) {
      return prog.found.indexOf(w) === -1;
    });
    if (remaining.length === 0) return;
    if (!chargeBooster("word")) return;

    var word = remaining[Math.floor(Math.random() * remaining.length)];
    prog.found.push(word);
    state.totalWordsFound += 1;
    if (typeof trackDailyQuest === "function") trackDailyQuest("words", 1);
    SoundFX.win();
    launchConfetti();
    showToast(t("toastFullWord", { word: word }));
    saveState();
    renderWordBoard();
    checkLevelComplete();
  }

  function checkLevelComplete() {
    var pack = getActivePack();
    var lp = getLangProg();
    var level = getCurrentLevel();
    var prog = getLevelProg(level.id);
    if (prog.found.length < level.words.length) return;
    if (levelCompleteLock) return;
    levelCompleteLock = true;
    setTargetMode(false);

    var count = 0;
    pack.LEVELS.forEach(function (lvl) {
      var p = lp.levelProgress[lvl.id];
      if (p && p.found && p.found.length >= lvl.words.length) count++;
    });
    lp.completedLevels = Math.max(lp.completedLevels || 0, lp.currentLevelIdx || 0, count);

    var isLast = lp.currentLevelIdx >= pack.LEVELS.length - 1;
    var isStageEnd = !isLast && (level.gameNum === 24);
    var nextLevel = !isLast ? pack.LEVELS[lp.currentLevelIdx + 1] : null;
    var nextCh = nextLevel ? getChapter(nextLevel.chapter) : null;
    var reward = isLast ? 100 : (isStageEnd ? 40 : 10);
    var starter = isStarterBonusActive();
    var gameDiamond = starter ? 3 : 1;
    var stageDiamondBonus = starter ? 30 : 10;
    var diamondReward = (isLast || isStageEnd) ? (gameDiamond + stageDiamondBonus) : gameDiamond;
    addCoins(reward);
    addDiamonds(diamondReward);
    addStars(3);
    if (typeof trackDailyQuest === "function") trackDailyQuest("games", 1);
    if (typeof maybeAutoClaimMyReferralBonus === "function") maybeAutoClaimMyReferralBonus();
    SoundFX.win();
    Haptic.win();
    launchConfetti();

    if (isLast) {
      setText("modal-win-emoji", "👑");
      setText("modal-win-title", t("winAllTitle"));
      setText("modal-win-text", t("winAllText", { total: pack.LEVELS.length }));
      setText("btn-next-level", t("winAllBtn"));
    } else if (isStageEnd) {
      setText("modal-win-emoji", "🏆");
      setText("modal-win-title", t("winStageTitle", { stage: level.stageNum }));
      setText("modal-win-text", t("winStageText", { ch: nextCh ? nextCh.name : "", bg: nextLevel && nextLevel.bgLabel ? nextLevel.bgLabel : "" }));
      setText("btn-next-level", t("winStageBtn"));
    } else {
      setText("modal-win-emoji", "🎉");
      setText("modal-win-title", t("winGameTitle", { game: level.gameNum }));
      setText("modal-win-text", t("winGameText", { stage: level.stageNum, ch: getChapter(level.chapter).name, game: level.gameNum }));
      setText("btn-next-level", t("winGameBtn", { next: level.gameNum + 1 }));
    }
    setText("modal-win-reward", "+" + reward + " 💵  •  +" + diamondReward + " 💎");
    $("modal-level-complete").classList.add("open");
  }

  $("btn-next-level").addEventListener("click", function () {
    $("modal-level-complete").classList.remove("open");
    var pack = getActivePack();
    var lp = getLangProg();
    var nextIdx = lp.currentLevelIdx + 1;
    if (nextIdx >= pack.LEVELS.length) {
      nextIdx = 0;
      lp.levelProgress = {};
    }
    state.gamesSinceAd = (state.gamesSinceAd || 0) + 1;
    var shouldShowAd = !isVipActive() && state.gamesSinceAd >= 2;
    if (shouldShowAd) state.gamesSinceAd = 0;
    saveState();
    if (shouldShowAd) {
      showSimulatedAd(t("interstitialAdLabel"), function () {
        loadLevel(nextIdx, false);
      }, "interstitial");
    } else {
      loadLevel(nextIdx, false);
    }
  });

  $("wheel-shuffle-center").addEventListener("click", shuffleWheel);
  $("btn-clear").addEventListener("click", clearSelection);
  $("btn-booster-letter").addEventListener("click", useBoosterLetter);
  $("btn-booster-target").addEventListener("click", toggleBoosterTarget);
  $("btn-booster-multi").addEventListener("click", useBoosterMulti);
  $("btn-booster-word").addEventListener("click", useBoosterWord);
  $("btn-cancel-target").addEventListener("click", function () {
    setTargetMode(false);
  });
  $("btn-submit-word").addEventListener("click", submitWord);

  // Desktop keyboard support (Latin A-Z and Cyrillic А-Я / Ё->Е)
  document.addEventListener("keydown", function (e) {
    if (currentTab !== "game") return;
    if (document.activeElement && document.activeElement.tagName === "INPUT") return;
    if ($("modal-level-complete").classList.contains("open") || $("modal-ad").classList.contains("open")) return;
    if (!$("splash-screen").classList.contains("hidden")) return;

    if (e.key === "Backspace") {
      e.preventDefault();
      if (selectedIndices.length > 0) {
        selectedIndices.pop();
        updateWheelSelectionUI();
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      submitWord();
      return;
    }
    var key = e.key.toUpperCase().replace("Ё", "Е");
    if (/^[A-ZА-Я]$/.test(key)) {
      for (var i = 0; i < wheelLetters.length; i++) {
        if (wheelLetters[i] === key && selectedIndices.indexOf(i) === -1) {
          resetIdleHint();
          selectedIndices.push(i);
          SoundFX.tap(selectedIndices.length - 1);
          updateWheelSelectionUI();
          break;
        }
      }
    }
  });

  /* ===== SPIN WHEEL & DAILY BONUS ===== */
  var wheelRotation = 0;
  var isSpinning = false;
  var WHEEL_COLORS = [
    "#34d399", "#38bdf8", "#fbbf24", "#10b981", "#818cf8", "#f472b6", "#4ade80",
    "#facc15", "#60a5fa", "#f59e0b", "#fb7185", "#c084fc", "#a78bfa", "#2dd4bf"
  ];

  function renderWheelRimLights() {
    var rim = $("wheel-rim-lights");
    if (!rim || rim.children.length > 0) return;
    var count = 12;
    var radius = 131;
    for (var i = 0; i < count; i++) {
      var angle = (i * Math.PI * 2) / count - Math.PI / 2;
      var bulb = document.createElement("span");
      bulb.className = "rim-bulb";
      bulb.style.left = (139 + Math.cos(angle) * radius) + "px";
      bulb.style.top = (139 + Math.sin(angle) * radius) + "px";
      rim.appendChild(bulb);
    }
  }

  var WHEEL_DARK_COLORS = [
    "#047857", "#0284c7", "#b45309", "#065f46", "#4f46e5", "#be185d", "#15803d",
    "#a16207", "#1d4ed8", "#c2410c", "#be123c", "#7e22ce", "#6d28d9", "#0f766e"
  ];

  function drawSpinWheel() {
    renderWheelRimLights();
    var canvas = $("spin-canvas");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    var size = canvas.width;
    var center = size / 2;
    var radius = center - 8;
    var prizes = BASE.WHEEL_PRIZES;
    var arc = (Math.PI * 2) / prizes.length;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(center, center);
    ctx.rotate(wheelRotation);

    for (var i = 0; i < prizes.length; i++) {
      var start = i * arc - Math.PI / 2;
      var end = start + arc;

      var grad = ctx.createRadialGradient(0, 0, 24, 0, 0, radius);
      grad.addColorStop(0, WHEEL_COLORS[i % WHEEL_COLORS.length]);
      grad.addColorStop(1, WHEEL_DARK_COLORS[i % WHEEL_DARK_COLORS.length]);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255,250,235,0.88)";
      ctx.stroke();

      ctx.save();
      ctx.rotate(start + arc / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(15,23,42,0.45)";
      ctx.shadowBlur = 7;
      var text = typeof prizes[i] === "object" ? prizes[i].label : ("💵+" + prizes[i]);
      var fontSize = text.length >= 7 ? 17 : (text.length >= 6 ? 19 : (text.length >= 5 ? 21 : 23));
      ctx.font = "900 " + fontSize + "px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(text, radius - 18, 7);
      ctx.restore();
    }
    ctx.restore();

    // Inner metallic gold bevel ring
    ctx.beginPath();
    ctx.arc(center, center, radius - 2, 0, Math.PI * 2);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(254, 240, 138, 0.72)";
    ctx.stroke();

    // Glossy 3D top glass highlight arc
    var shine = ctx.createLinearGradient(0, 0, 0, center);
    shine.addColorStop(0, "rgba(255,255,255,0.38)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.arc(center, center, radius - 10, Math.PI * 1.05, Math.PI * 1.95);
    ctx.closePath();
    ctx.fillStyle = shine;
    ctx.fill();
  }

  var SPIN_AD_DAILY_LIMIT = 20;

  function getSpinAdDailyLimit() {
    if (isVipProActive()) return 40;
    return isVipPlusActive() ? 25 : SPIN_AD_DAILY_LIMIT;
  }

  function getSpinAdRemaining() {
    var limit = getSpinAdDailyLimit();
    if (state.spinAdDate !== todayKey()) return limit;
    return Math.max(0, limit - (state.spinAdCount || 0));
  }

  function updateWheelButtons() {
    var usedFree = state.lastSpinDate === todayKey();
    var freeBtn = $("btn-spin-free");
    freeBtn.disabled = isSpinning || usedFree;
    freeBtn.textContent = usedFree ? t("spinUsed") : t("spinFree");
    var adBtn = $("btn-spin-ad");
    if (adBtn) {
      var limit = getSpinAdDailyLimit();
      var rem = getSpinAdRemaining();
      if (isVipActive()) {
        adBtn.textContent = t("vipFreeWheelLabel") + " (" + rem + "/" + limit + ")";
      } else {
        adBtn.innerHTML = "<span class=\"ad-tag\">AD</span> " + t("spinAd").replace(/^🎬\s*/, "") + " (" + rem + "/" + limit + ")";
      }
      adBtn.disabled = isSpinning || rem <= 0;
    }
  }

  function spinWheel(isFree) {
    if (isSpinning) return;
    if (isFree && state.lastSpinDate === todayKey()) {
      showToast(t("toastSpinLater"));
      return;
    }

    isSpinning = true;
    updateWheelButtons();

    var prizes = BASE.WHEEL_PRIZES;
    var targetIdx = pickWeightedWheelIndex(prizes);
    var arc = (Math.PI * 2) / prizes.length;

    var targetAngleOffset = -(targetIdx + 0.5) * arc;
    var currentMod = ((wheelRotation % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var desiredMod = ((targetAngleOffset % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var delta = desiredMod - currentMod;
    if (delta < 0) delta += Math.PI * 2;
    var totalSpin = Math.PI * 2 * 5 + delta;

    var startRot = wheelRotation;
    var startTime = performance.now();
    var duration = 4000;
    var lastSliceTick = -1;

    function animate(now) {
      var tProg = Math.min(1, (now - startTime) / duration);
      var eased = 1 - Math.pow(1 - tProg, 3);
      wheelRotation = startRot + totalSpin * eased;
      drawSpinWheel();

      var sliceNow = Math.floor(Math.abs(wheelRotation) / arc);
      if (sliceNow !== lastSliceTick) {
        lastSliceTick = sliceNow;
        SoundFX.tick();
      }

      if (tProg < 1) {
        requestAnimationFrame(animate);
      } else {
        isSpinning = false;
        if (isFree) state.lastSpinDate = todayKey();
        if (typeof trackDailyQuest === "function") trackDailyQuest("spins", 1);
        var prize = prizes[targetIdx];
        if (prize && typeof prize === "object" && prize.type === "booster") {
          state.boosters[prize.booster] = (state.boosters[prize.booster] || 0) + prize.amount;
          saveState();
          updateBoosterUI();
          SoundFX.win();
          launchConfetti();
          var meta = getBoosterMeta(prize.booster);
          showToast(t("toastWheelBoost", { val: prize.amount, icon: meta.icon, name: getBoosterLabel(prize.booster) }));
        } else if (prize && typeof prize === "object" && prize.type === "diamonds") {
          var dMult = isStarterBonusActive() ? 3 : 1;
          var dWin = prize.amount * dMult;
          addDiamonds(dWin);
          SoundFX.win();
          launchConfetti();
          showToast(t("toastWheelDiamond", { val: dWin }));
        } else {
          var coinVal = typeof prize === "object" ? prize.amount : prize;
          addCoins(coinVal);
          SoundFX.win();
          launchConfetti();
          showToast(t("toastWheelCash", { val: coinVal }));
        }
        updateWheelButtons();
      }
    }
    requestAnimationFrame(animate);
  }

  $("btn-spin-free").addEventListener("click", function () {
    spinWheel(true);
  });

  $("btn-spin-ad").addEventListener("click", function () {
    if (isSpinning) return;
    if (getSpinAdRemaining() <= 0) {
      SoundFX.bad();
      showToast(t("spinAdLimitReached"));
      return;
    }
    var runSpin = function () {
      var today = todayKey();
      if (state.spinAdDate !== today) {
        state.spinAdDate = today;
        state.spinAdCount = 0;
      }
      state.spinAdCount += 1;
      saveState();
      updateWheelButtons();
      spinWheel(false);
    };
    if (isVipActive()) {
      runSpin();
    } else {
      showSimulatedAd(t("adExtraSpin"), runSpin);
    }
  });

  var giftOpened = false;
  var giftMode = "daily";
  var FLOATING_GIFT_COOLDOWN_MS = 6 * 60 * 60 * 1000;

  function getFloatingGiftCooldownMs() {
    return isVipProActive() ? (3 * 60 * 60 * 1000) : FLOATING_GIFT_COOLDOWN_MS;
  }

  function formatCountdown(ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function updateFloatingGiftUI() {
    var btn = $("floating-gift-btn");
    var timerEl = $("floating-gift-timer");
    if (!btn || !timerEl) return;

    var splashHidden = $("splash-screen") && $("splash-screen").classList.contains("hidden");
    var show = splashHidden && currentTab === "game";
    btn.classList.toggle("hidden", !show);
    if (show) {
      var remaining = (state.floatingGiftNextAt || 0) - Date.now();
      if (remaining > 0) {
        btn.classList.add("cooldown");
        timerEl.classList.remove("hidden");
        timerEl.textContent = formatCountdown(remaining);
      } else {
        btn.classList.remove("cooldown");
        timerEl.classList.add("hidden");
      }
    }
    var vipBtn = $("floating-vip-btn");
    if (vipBtn) vipBtn.classList.toggle("hidden", !show);
    var tournBtn = $("floating-tourn-btn");
    if (tournBtn) tournBtn.classList.toggle("hidden", !show);
  }

  function openFloatingGiftModal() {
    giftMode = "floating";
    giftOpened = false;
    var hero = $("gift-hero-icon");
    hero.textContent = "🎁";
    hero.classList.remove("opening");
    setText("gift-modal-title", t("floatGiftTitle"));
    var textEl = $("gift-modal-text");
    if (textEl) textEl.classList.add("hidden");
    var list = $("gift-rewards-list");
    list.innerHTML = "";
    list.classList.add("hidden");
    setText("btn-open-gift", t("floatGiftOpenBtn"));
    $("btn-open-gift").disabled = false;
    $("modal-gift-box").classList.add("open");
  }

  function openReferralGiftBox() {
    giftMode = "referral";
    giftOpened = false;
    var hero = $("gift-hero-icon");
    hero.textContent = "🎁";
    hero.classList.remove("opening");
    setText("gift-modal-title", t("inviteModalTitle") + " • 🎁");
    var textEl = $("gift-modal-text");
    if (textEl) textEl.classList.add("hidden");
    var list = $("gift-rewards-list");
    list.innerHTML = "";
    list.classList.add("hidden");
    setText("btn-open-gift", t("floatGiftOpenBtn"));
    $("btn-open-gift").disabled = false;
    $("modal-gift-box").classList.add("open");
  }

  function rollReferralGiftItems() {
    var items = [];
    // Cash (always included, weighted)
    var cashRoll = Math.random();
    var cash = cashRoll < 0.45 ? 20 : (cashRoll < 0.78 ? 35 : (cashRoll < 0.94 ? 50 : 100));
    items.push({ type: "coins", amount: cash });

    // Diamonds (weighted, higher rarer)
    var dRoll = Math.random();
    var dia = dRoll < 0.50 ? 5 : (dRoll < 0.80 ? 10 : (dRoll < 0.95 ? 25 : 50));
    items.push({ type: "diamonds", amount: dia });

    // Random booster (1..2)
    var bRoll = Math.random();
    var bId = bRoll < 0.40 ? "letter" : (bRoll < 0.70 ? "target" : (bRoll < 0.90 ? "multi" : "word"));
    var bAmt = Math.random() < 0.25 ? 2 : 1;
    items.push({ type: "booster", id: bId, amount: bAmt });

    // Rare 8% chance to unlock a locked 3D letter style
    if (Math.random() < 0.08 && BASE.LETTER_STYLES) {
      var locked = BASE.LETTER_STYLES.filter(function (s) {
        return state.unlockedLetterStyles.indexOf(s.id) === -1;
      });
      if (locked.length > 0) {
        var pick = locked[Math.floor(Math.random() * locked.length)];
        items.push({ type: "style", id: pick.id, icon: pick.icon });
      }
    }
    return items;
  }

  function revealGiftRewards(isFloating) {
    giftOpened = true;
    var hero = $("gift-hero-icon");
    hero.textContent = "🎁";
    hero.classList.add("opening");
    $("btn-open-gift").disabled = true;
    $("modal-gift-box").classList.add("open");

    setTimeout(function () {
      var list = $("gift-rewards-list");
      list.innerHTML = "";

      if (giftMode === "referral") {
        var rItems = rollReferralGiftItems();
        rItems.forEach(function (it) {
          if (it.type === "coins") {
            addCoins(it.amount);
            list.innerHTML += "<div class='gift-reward-pill'>+" + it.amount + " 💵 " + t("cashWord") + "</div>";
          } else if (it.type === "diamonds") {
            addDiamonds(it.amount);
            var rdPill = document.createElement("div");
            rdPill.className = "gift-reward-pill diamond";
            rdPill.textContent = "+" + it.amount + " 💎 " + t("diamondWord");
            list.appendChild(rdPill);
          } else if (it.type === "booster") {
            state.boosters[it.id] = (state.boosters[it.id] || 0) + it.amount;
            var rm = getBoosterMeta(it.id);
            var rbPill = document.createElement("div");
            rbPill.className = "gift-reward-pill booster";
            rbPill.textContent = "+" + it.amount + " " + rm.icon + " " + getBoosterLabel(it.id);
            list.appendChild(rbPill);
          } else if (it.type === "style") {
            if (state.unlockedLetterStyles.indexOf(it.id) === -1) {
              state.unlockedLetterStyles.push(it.id);
            }
            var rsPill = document.createElement("div");
            rsPill.className = "gift-reward-pill";
            var stInfo = (getDict().styles && getDict().styles[it.id]) ? getDict().styles[it.id].name : it.id;
            rsPill.textContent = "🎨 " + stInfo;
            list.appendChild(rsPill);
          }
        });
      } else if (isFloating) {
        // Modest random reward + weighted 1..10 diamonds (higher amounts rarer) + 6h cooldown
        var cashOptions = [5, 8, 10, 12];
        var roll = Math.random();
        var cashAward = 0;
        var diamondAward = 0;
        var boosterAward = null;

        if (roll < 0.35) {
          cashAward = cashOptions[Math.floor(Math.random() * cashOptions.length)];
        } else if (roll < 0.65) {
          var rBoost = Math.random();
          if (rBoost < 0.55) boosterAward = { id: "letter", amount: 1 };
          else if (rBoost < 0.82) boosterAward = { id: "target", amount: 1 };
          else if (rBoost < 0.96) boosterAward = { id: "multi", amount: 1 };
          else boosterAward = { id: "word", amount: 1 };
        } else if (roll < 0.90) {
          diamondAward = rollWeightedDiamonds();
        } else {
          cashAward = 5;
          diamondAward = Math.min(3, rollWeightedDiamonds());
        }

        if (cashAward > 0) {
          addCoins(cashAward);
          list.innerHTML += "<div class='gift-reward-pill'>+" + cashAward + " 💵 " + t("cashWord") + "</div>";
        }
        if (diamondAward > 0) {
          var giftDiamondFinal = diamondAward * (isStarterBonusActive() ? 3 : 1);
          addDiamonds(giftDiamondFinal);
          var dPill = document.createElement("div");
          dPill.className = "gift-reward-pill diamond";
          dPill.textContent = "+" + giftDiamondFinal + " 💎 " + t("diamondWord");
          list.appendChild(dPill);
        }
        if (boosterAward) {
          state.boosters[boosterAward.id] = (state.boosters[boosterAward.id] || 0) + boosterAward.amount;
          var bMeta = getBoosterMeta(boosterAward.id);
          var bPill = document.createElement("div");
          bPill.className = "gift-reward-pill booster";
          bPill.textContent = "+" + boosterAward.amount + " " + bMeta.icon + " " + getBoosterLabel(boosterAward.id);
          list.appendChild(bPill);
        }
        var giftCdMs = getFloatingGiftCooldownMs();
        state.floatingGiftNextAt = Date.now() + giftCdMs;
        scheduleGiftNotification();
      } else {
        var coinBonus = 60 + Math.floor(Math.random() * 3) * 20;
        var boosterPrizes = [
          { id: "letter", amount: 2 },
          Math.random() > 0.5 ? { id: "target", amount: 1 } : { id: "multi", amount: 1 }
        ];
        if (Math.random() > 0.35) {
          boosterPrizes.push({ id: "word", amount: 1 });
        }

        addCoins(coinBonus);
        addDiamonds(50);
        list.innerHTML = "<div class='gift-reward-pill'>+" + coinBonus + " 💵 " + t("cashWord") + "</div>";
        var d7Pill = document.createElement("div");
        d7Pill.className = "gift-reward-pill diamond";
        d7Pill.textContent = "+50 💎 " + t("diamondWord");
        list.appendChild(d7Pill);

        boosterPrizes.forEach(function (bp) {
          state.boosters[bp.id] = (state.boosters[bp.id] || 0) + bp.amount;
          var meta = getBoosterMeta(bp.id);
          var pill = document.createElement("div");
          pill.className = "gift-reward-pill booster";
          pill.textContent = "+" + bp.amount + " " + meta.icon + " " + getBoosterLabel(bp.id);
          list.appendChild(pill);
        });
      }

      saveState();
      updateBoosterUI();
      updateFloatingGiftUI();
      hero.textContent = "🎊";
      hero.classList.remove("opening");
      setText("gift-modal-title", t("giftOpenedTitle"));
      var textEl = $("gift-modal-text");
      if (textEl) textEl.classList.remove("hidden");
      setText("gift-modal-text", t("giftOpenedText"));
      list.classList.remove("hidden");
      setText("btn-open-gift", t("giftAwesome"));
      $("btn-open-gift").disabled = false;
      SoundFX.win();
      launchConfetti();
    }, 620);
  }

  $("floating-gift-btn").addEventListener("click", function () {
    var remaining = (state.floatingGiftNextAt || 0) - Date.now();
    if (remaining > 0) {
      SoundFX.bad();
      showToast(t("floatGiftCooldown", { time: formatCountdown(remaining) }));
      return;
    }
    SoundFX.tap(4);
    openFloatingGiftModal();
  });

  var VIP_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  var VIP_PLUS_MS = 20 * 24 * 60 * 60 * 1000;
  var VIP_PRO_MS = 45 * 24 * 60 * 60 * 1000;

  function isVipProActive() {
    return (state.vipProUntil || 0) > Date.now();
  }

  function isVipPlusActive() {
    return (state.vipPlusUntil || 0) > Date.now() || isVipProActive();
  }

  function isVipActive() {
    return (state.vipUntil || 0) > Date.now() || isVipPlusActive();
  }

  function formatRemainingDHMS(ms) {
    var totalSec = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(totalSec / 86400);
    var h = Math.floor((totalSec % 86400) / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    var clock = String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    return d > 0 ? (d + "k " + clock) : clock;
  }

  function updateVipUI() {
    var active = isVipActive();
    var btn = $("floating-vip-btn");
    var badge = $("floating-vip-badge");
    if (btn) {
      var splashHidden = $("splash-screen") && $("splash-screen").classList.contains("hidden");
      btn.classList.toggle("hidden", !(splashHidden && currentTab === "game"));
      btn.classList.toggle("active", active);
    }
    if (badge) badge.classList.toggle("hidden", !active);

    var starterDays = isStarterDaysActive();
    var starterPill = $("vip-starter-pill");
    if (starterPill) {
      starterPill.classList.toggle("hidden", !starterDays);
      if (starterDays) {
        starterPill.textContent = t("vipStarterPill", { time: getStarterBonusRemainingText() });
      }
    }
    ["vip-bonus-chip-1", "vip-bonus-chip-2", "vip-bonus-chip-3"].forEach(function (id) {
      var chip = $(id);
      if (chip) chip.classList.toggle("hidden", !starterDays);
    });

    setText("vip-modal-title", t("vipTitle"));
    setText("vip-plan-week-name", t("vipPlanWeekName"));
    setText("vip-perk-noads", t("vipPerkNoAds"));
    setText("vip-perk-wheel", t("vipPerkWheel"));
    setText("vip-perk-duration", t("vipPerkDuration"));
    setText("vip-perk-diamonds", t(starterDays ? "vipPerkDiamondsBonus" : "vipPerkDiamonds"));
    setText("vip-plan-plus-name", t("vipPlusName"));
    setText("vip-plus-perk-noads", t("vipPlusPerkNoAds"));
    setText("vip-plus-perk-wheel", t("vipPlusPerkWheel"));
    setText("vip-plus-perk-duration", t("vipPlusPerkDuration"));
    setText("vip-plus-perk-diamonds", t(starterDays ? "vipPlusPerkDiamondsBonus" : "vipPlusPerkDiamonds"));
    setText("vip-plan-pro-name", t("vipProName"));
    setText("vip-pro-perk-noads", t("vipProPerkNoAds"));
    setText("vip-pro-perk-wheel", t("vipProPerkWheel"));
    setText("vip-pro-perk-gift", t("vipProPerkGift"));
    setText("vip-pro-perk-duration", t("vipProPerkDuration"));
    setText("vip-pro-perk-diamonds", t(starterDays ? "vipProPerkDiamondsBonus" : "vipProPerkDiamonds"));
    setText("vip-note", t("vipNote"));
    setText("btn-close-vip", t("close"));

    var statusPill = $("vip-status-pill");
    if (statusPill) {
      statusPill.classList.toggle("hidden", !active);
      if (active) {
        var maxUntil = Math.max(state.vipUntil || 0, state.vipPlusUntil || 0, state.vipProUntil || 0);
        statusPill.textContent = t("vipActiveStatus", { time: formatRemainingDHMS(maxUntil - Date.now()) });
      }
    }
    setText("btn-buy-vip-week", (state.vipUntil || 0) > Date.now() ? t("vipExtendBtn") : t("vipBuyBtn"));
    setText("btn-buy-vip-plus", (state.vipPlusUntil || 0) > Date.now() ? t("vipPlusExtendBtn") : t("vipPlusBuyBtn"));
    setText("btn-buy-vip-pro", isVipProActive() ? t("vipProExtendBtn") : t("vipProBuyBtn"));
  }

  $("floating-vip-btn").addEventListener("click", function () {
    SoundFX.vipReveal();
    updateVipUI();
    $("modal-vip").classList.add("open");
  });

  var pendingAutoTourn = false;
  var pendingAutoLb = false;

  function maybeOpenAutoLeaderboard() {
    if (!pendingAutoLb) return;
    pendingAutoLb = false;
    setTimeout(function () {
      var splash = $("splash-screen");
      if (!splash || !splash.classList.contains("hidden")) return;
      if (document.querySelector(".modal-backdrop.open")) return;
      if (typeof openDailyLeaderboardModal === "function") openDailyLeaderboardModal();
    }, 280);
  }

  function maybeOpenAutoTournament() {
    if (!pendingAutoTourn) return;
    pendingAutoTourn = false;
    setTimeout(function () {
      var splash = $("splash-screen");
      if (!splash || !splash.classList.contains("hidden")) return;
      if (document.querySelector(".modal-backdrop.open")) return;
      updateTournamentUI();
      if (pendingAuthReferralCode) {
        var pendingRefAfter = pendingAuthReferralCode;
        pendingAuthReferralCode = "";
        processVerifiedReferral(pendingRefAfter);
      }
      syncTournamentFromCloud();
      $("modal-tournament").classList.add("open");
      SoundFX.tap(4);
    }, 240);
  }

  function closeVipModal() {
    $("modal-vip").classList.remove("open");
    maybeOpenAutoTournament();
  }

  $("btn-close-vip").addEventListener("click", closeVipModal);

  var vipCloseX = $("btn-close-vip-x");
  if (vipCloseX) {
    vipCloseX.addEventListener("click", closeVipModal);
  }

  $("modal-vip").addEventListener("click", function (e) {
    if (e.target === $("modal-vip")) closeVipModal();
  });

  var activeTgVipPlan = null;
  var tgVipReceiptBase64 = "";

  function getTgVipPriceLabel(usd) {
    if (state.lang === "en" || state.lang === "ru") return "$" + usd.toFixed(2);
    var uzs = Math.round(usd * 12900 / 100) * 100;
    return uzs.toLocaleString("ru-RU") + " so‘m ($" + usd.toFixed(2) + ")";
  }

  function openTgVipPayModal(planKey) {
    var starter = isStarterDaysActive();
    var plans = {
      vip1: { key: "vip1", label: "VIP1", days: 7, usd: 0.99, diamonds: starter ? 450 : 300 },
      vip2: { key: "vip2", label: "VIP2", days: 20, usd: 3.99, diamonds: starter ? 1950 : 1500 },
      vip3: { key: "vip3", label: "VIP3", days: 45, usd: 8.99, diamonds: starter ? 7700 : 7000 }
    };
    var p = plans[planKey] || plans.vip1;
    activeTgVipPlan = p;
    tgVipReceiptBase64 = "";
    var visa = (window.WOW_TG_VISA) || { number: "4000 0000 0000 0000", holder: "SHOXJAHON MUSAHONOV" };
    var daysWord = state.lang === "en" ? "days" : (state.lang === "ru" ? "дней" : "kun");
    setText("tg-pay-title", state.lang === "en" ? "VIP Subscription — Visa" : (state.lang === "ru" ? "VIP Подписка — Visa" : "VIP Obuna — Visa to‘lov"));
    setText("tg-pay-plan", p.label + " (" + p.days + " " + daysWord + ")");
    setText("tg-pay-amount", getTgVipPriceLabel(p.usd));
    setText("tg-pay-diamonds", "+" + p.diamonds.toLocaleString("ru-RU") + " 💎");
    setText("tg-pay-card-label", state.lang === "en" ? "Visa card number:" : (state.lang === "ru" ? "Номер карты Visa:" : "Visa karta raqami:"));
    setText("tg-pay-card-num", visa.number);
    setText("tg-pay-holder", visa.holder);
    setText("tg-pay-currency-note", state.lang === "en"
      ? "⚠️ Only UZS and USD transfers are supported on this card. Transfers in other currencies may be lost."
      : (state.lang === "ru"
        ? "⚠️ На эту карту можно переводить только UZS и USD. При переводе в другой валюте средства могут быть утеряны."
        : "⚠️ Kartaga faqat UZS va USD o‘tkazish mumkin. Boshqa pul birliklarida to‘lov qilinsa, mablag‘ingiz yo‘qolishi mumkin."));
    setText("btn-tg-pay-copy", state.lang === "en" ? "Copy" : (state.lang === "ru" ? "Копировать" : "Nusxalash"));
    setText("tg-pay-upload-label", state.lang === "en" ? "📎 Upload receipt screenshot" : (state.lang === "ru" ? "📎 Загрузить чек оплаты" : "📎 Chek skrinshotini yuklash"));
    setText("btn-tg-pay-submit", state.lang === "en" ? "Send Request" : (state.lang === "ru" ? "Отправить заявку" : "So‘rov yuborish"));
    var nameInp = $("tg-pay-name-input");
    if (nameInp) {
      nameInp.placeholder = state.lang === "en" ? "Your full name" : (state.lang === "ru" ? "Ваше имя и фамилия" : "Ism va familiyangiz");
      if (!nameInp.value && state.playerName && state.playerName !== "O‘yinchi") nameInp.value = state.playerName;
    }
    var prev = $("tg-pay-preview");
    if (prev) { prev.src = ""; prev.classList.add("hidden"); }
    var fileInp = $("tg-pay-receipt-input");
    if (fileInp) fileInp.value = "";
    if ($("modal-vip")) $("modal-vip").classList.remove("open");
    if ($("modal-tg-vip-pay")) $("modal-tg-vip-pay").classList.add("open");
  }

  function getVipPendingMsg() {
    if (state.lang === "en") return "Your request is under review and will be approved by the admin shortly.";
    if (state.lang === "ru") return "Ваша заявка на проверке и скоро будет подтверждена администратором.";
    return "Sizning so‘rovingiz tekshirilmoqda va admin tomonidan tez orada tasdiqlanadi.";
  }

  function openVipPendingModal(customTitle, customText) {
    setText("tg-vip-pending-title", customTitle || (state.lang === "en" ? "Request Under Review" : (state.lang === "ru" ? "Заявка на проверке" : "So‘rov tekshirilmoqda")));
    setText("tg-vip-pending-text", customText || getVipPendingMsg());
    setText("btn-close-tg-vip-pending", state.lang === "en" ? "Got it" : (state.lang === "ru" ? "Понятно" : "Tushunarli"));
    if ($("modal-vip")) $("modal-vip").classList.remove("open");
    if ($("modal-tg-vip-pay")) $("modal-tg-vip-pay").classList.remove("open");
    if ($("modal-tg-vip-pending")) $("modal-tg-vip-pending").classList.add("open");
  }

  function applyApprovedVipLocally(info) {
    if (!info || !info.id) return;
    if (!Array.isArray(state.appliedVipReqIds)) state.appliedVipReqIds = [];
    if (state.appliedVipReqIds.indexOf(info.id) !== -1) return;
    state.appliedVipReqIds.push(info.id);
    var days = Number(info.days) || 7;
    var field = info.plan === "vip3" ? "vipProUntil" : (info.plan === "vip2" ? "vipPlusUntil" : "vipUntil");
    var base = Math.max(Date.now(), Number(state[field]) || 0);
    state[field] = base + days * 24 * 60 * 60 * 1000;
    if (Number(info.diamonds) > 0) addDiamonds(Number(info.diamonds));
    saveState();
    updateVipUI();
    updateWheelButtons();
    updateFloatingGiftUI();
  }

  function handleVipBuyClick(planKey) {
    if (window.WoWTelegram && typeof window.WoWTelegram.isMiniApp === "function" && window.WoWTelegram.isMiniApp()) {
      if (isVipActive()) {
        var maxUntil = Math.max(state.vipUntil || 0, state.vipPlusUntil || 0, state.vipProUntil || 0);
        SoundFX.good();
        openVipPendingModal(
          state.lang === "en" ? "VIP Active" : (state.lang === "ru" ? "VIP активен" : "VIP obunangiz faol"),
          t("vipActiveStatus", { time: formatRemainingDHMS(maxUntil - Date.now()) })
        );
        return;
      }
      var checkReqId = state.pendingVipReqId || "";
      if (!checkReqId) {
        try { checkReqId = localStorage.getItem("wow_pending_vip_id") || ""; } catch (e) {}
      }
      var runCheck = function (reqId) {
        if (reqId && window.WoWFirebase && typeof window.WoWFirebase.getVipRequestStatus === "function") {
          window.WoWFirebase.getVipRequestStatus(reqId).then(function (info) {
            if (!info || info.status === "pending") {
              SoundFX.tap(2);
              openVipPendingModal();
              return;
            }
            state.pendingVipReqId = "";
            try { localStorage.removeItem("wow_pending_vip_id"); } catch (e) {}
            if (window.WoWTelegram && typeof window.WoWTelegram.cloudSet === "function") {
              window.WoWTelegram.cloudSet("wow_pending_vip", "");
            }
            if (info.status === "approved") {
              applyApprovedVipLocally(info);
              SoundFX.win();
              launchConfetti();
              openVipPendingModal(
                state.lang === "en" ? "VIP Approved!" : (state.lang === "ru" ? "VIP подтверждён!" : "VIP tasdiqlandi!"),
                "🎉 " + (info.planLabel || "VIP") + " • +" + (Number(info.diamonds) || 0) + " 💎"
              );
              return;
            }
            // rejected: allow submitting a new request
            saveState();
            openTgVipPayModal(planKey);
          });
          return;
        }
        openTgVipPayModal(planKey);
      };
      if (!checkReqId && window.WoWTelegram && typeof window.WoWTelegram.cloudGet === "function") {
        window.WoWTelegram.cloudGet("wow_pending_vip", function (savedId) {
          if (savedId) {
            state.pendingVipReqId = String(savedId);
            saveState();
          }
          runCheck(state.pendingVipReqId || "");
        });
        return;
      }
      runCheck(checkReqId);
      return;
    }
    SoundFX.bad();
    showToast(t("serviceComingSoon"));
  }

  $("btn-buy-vip-week").addEventListener("click", function () { handleVipBuyClick("vip1"); });
  $("btn-buy-vip-plus").addEventListener("click", function () { handleVipBuyClick("vip2"); });
  $("btn-buy-vip-pro").addEventListener("click", function () { handleVipBuyClick("vip3"); });

  if ($("btn-close-tg-vip-pay")) {
    $("btn-close-tg-vip-pay").addEventListener("click", function () {
      if ($("modal-tg-vip-pay")) $("modal-tg-vip-pay").classList.remove("open");
    });
  }
  if ($("modal-tg-vip-pay")) {
    $("modal-tg-vip-pay").addEventListener("click", function (e) {
      if (e.target === $("modal-tg-vip-pay")) $("modal-tg-vip-pay").classList.remove("open");
    });
  }
  if ($("btn-tg-pay-copy")) {
    $("btn-tg-pay-copy").addEventListener("click", function () {
      var raw = ((window.WOW_TG_VISA && window.WOW_TG_VISA.number) || "").replace(/\s+/g, "");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(raw).catch(function () {});
      }
      SoundFX.tap(4);
      showToast(state.lang === "en" ? "✓ Card copied" : (state.lang === "ru" ? "✓ Карта скопирована" : "✓ Karta raqami nusxalandi"));
    });
  }
  if ($("tg-pay-receipt-input")) {
    $("tg-pay-receipt-input").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var maxW = 880;
          var sc = img.width > maxW ? (maxW / img.width) : 1;
          var cw = Math.max(1, Math.round(img.width * sc));
          var ch = Math.max(1, Math.round(img.height * sc));
          var cv = document.createElement("canvas");
          cv.width = cw; cv.height = ch;
          cv.getContext("2d").drawImage(img, 0, 0, cw, ch);
          tgVipReceiptBase64 = cv.toDataURL("image/jpeg", 0.68);
          var prev = $("tg-pay-preview");
          if (prev) { prev.src = tgVipReceiptBase64; prev.classList.remove("hidden"); }
          setText("tg-pay-upload-label", state.lang === "en" ? "✓ Receipt attached (change)" : (state.lang === "ru" ? "✓ Чек прикреплён (изменить)" : "✓ Chek yuklandi (almashtirish)"));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(f);
    });
  }
  if ($("btn-close-tg-vip-pending")) {
    $("btn-close-tg-vip-pending").addEventListener("click", function () {
      if ($("modal-tg-vip-pending")) $("modal-tg-vip-pending").classList.remove("open");
    });
  }
  if ($("modal-tg-vip-pending")) {
    $("modal-tg-vip-pending").addEventListener("click", function (e) {
      if (e.target === $("modal-tg-vip-pending")) $("modal-tg-vip-pending").classList.remove("open");
    });
  }
  if ($("btn-tg-pay-submit")) {
    $("btn-tg-pay-submit").addEventListener("click", function () {
      var nameVal = ($("tg-pay-name-input") && $("tg-pay-name-input").value.trim()) || "";
      if (nameVal.length < 2) {
        SoundFX.bad();
        showToast(state.lang === "en" ? "Enter your full name" : (state.lang === "ru" ? "Введите имя и фамилию" : "Ism va familiyangizni kiriting"));
        return;
      }
      if (!tgVipReceiptBase64) {
        SoundFX.bad();
        showToast(state.lang === "en" ? "Please upload payment receipt" : (state.lang === "ru" ? "Загрузите чек оплаты" : "Iltimos, chek skrinshotini yuklang"));
        return;
      }
      var sb = $("btn-tg-pay-submit");
      sb.disabled = true;
      var p = activeTgVipPlan || { key: "vip1", label: "VIP1", days: 7, usd: 0.99, diamonds: 300 };
      window.WoWFirebase.submitVipRequest({
        playerName: nameVal,
        plan: p.key,
        planLabel: p.label,
        days: p.days,
        usd: p.usd.toFixed(2),
        amountLabel: getTgVipPriceLabel(p.usd),
        diamonds: p.diamonds,
        receiptBase64: tgVipReceiptBase64
      }, state).then(function (res) {
        sb.disabled = false;
        if (res && res.ok) {
          if (res.id) {
            state.pendingVipReqId = String(res.id);
            try { localStorage.setItem("wow_pending_vip_id", String(res.id)); } catch (e) {}
            saveState();
            if (window.WoWTelegram && typeof window.WoWTelegram.cloudSet === "function") {
              window.WoWTelegram.cloudSet("wow_pending_vip", String(res.id));
            }
          }
          SoundFX.win();
          launchConfetti();
          openVipPendingModal();
        } else {
          SoundFX.bad();
          showToast(state.lang === "en" ? "Could not send. Check internet" : (state.lang === "ru" ? "Ошибка отправки. Проверьте интернет" : "Yuborib bo‘lmadi. Internetni tekshiring"));
        }
      });
    });
  }

  var AUTO_AD_INTERVAL_MS = 15 * 60 * 1000;
  var lastAutoAdAt = Date.now();

  function maybeShowAutoAd() {
    if (isVipPlusActive()) {
      lastAutoAdAt = Date.now();
      return;
    }
    var splash = $("splash-screen");
    if (!splash || !splash.classList.contains("hidden")) {
      lastAutoAdAt = Date.now();
      return;
    }
    if (Date.now() - lastAutoAdAt < AUTO_AD_INTERVAL_MS) return;
    if (isSpinning) return;
    if (document.querySelector(".modal-backdrop.open")) return;
    lastAutoAdAt = Date.now();
    showSimulatedAd(t("autoAdLabel"), function () {}, "interstitial");
  }

  var TOURN_TICKET_PRICE = 50;
  var TOURN_MAX_TICKETS = 20;
  var TOURN_MIN_PLAYERS = 50;
  var TOURN_CYCLE_MS = 7 * 24 * 60 * 60 * 1000;
  var TOURN_DRAW_MS = 5 * 60 * 1000;

  function formatMMSS(ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function buildTournamentWinners(pool, players) {
    var payouts = [];
    if (players >= 250) {
      payouts.push(Math.floor(pool * 0.30));
      payouts.push(Math.floor(pool * 0.15));
      payouts.push(Math.floor(pool * 0.10));
      var midBig = Math.floor((pool * 0.25) / 47);
      for (var i = 4; i <= 50; i++) payouts.push(midBig);
      var restBig = Math.floor((pool * 0.20) / 50);
      for (var j = 51; j <= 100; j++) payouts.push(restBig);
    } else if (players >= 100) {
      payouts.push(Math.floor(pool * 0.30));
      payouts.push(Math.floor(pool * 0.15));
      payouts.push(Math.floor(pool * 0.10));
      var mid = Math.floor((pool * 0.25) / 22);
      for (var a = 4; a <= 25; a++) payouts.push(mid);
      var rest = Math.floor((pool * 0.20) / 25);
      for (var b = 26; b <= 50; b++) payouts.push(rest);
    } else {
      payouts.push(Math.floor(pool * 0.30));
      payouts.push(Math.floor(pool * 0.15));
      payouts.push(Math.floor(pool * 0.15));
      var small = Math.floor((pool * 0.40) / 7);
      for (var k = 4; k <= 10; k++) payouts.push(small);
    }

    var poolNames = [];
    var rivalList = (BASE.RIVAL_NAMES || ["Aziz", "Madina", "Jasur", "Malika", "Sardor", "Dilnoza", "Bekzod", "Zarina"]);
    for (var p = 0; p < Math.max(players, payouts.length); p++) {
      poolNames.push({ name: rivalList[p % rivalList.length] + " #" + (100 + p), isMe: false });
    }
    if ((state.tournament.myTickets || 0) > 0) {
      poolNames[0] = { name: state.playerName || "Siz", isMe: true };
    }
    var shuffled = shuffleArray(poolNames);
    var winners = [];
    for (var w = 0; w < payouts.length; w++) {
      winners.push({
        rank: w + 1,
        name: shuffled[w].name,
        prize: payouts[w],
        isMe: shuffled[w].isMe
      });
    }
    return winners;
  }

  function getGlobalWeeklyCycle() {
    var UZT_OFFSET = 5 * 3600 * 1000;
    var shifted = new Date(Date.now() + UZT_OFFSET);
    var day = shifted.getUTCDay(); // 0=Sun, 1=Mon, ...
    var daysSinceMon = (day + 6) % 7;
    var monUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate() - daysSinceMon, 0, 0, 0, 0);
    var startedAt = monUtc - UZT_OFFSET;
    var endsAt = startedAt + (7 * 24 * 3600 * 1000);
    return { startedAt: startedAt, endsAt: endsAt };
  }

  function ensureTournamentCycle() {
    var cycle = getGlobalWeeklyCycle();
    if (!state.tournament || typeof state.tournament !== "object") {
      state.tournament = { pool: 0, players: 0, myTickets: 0, startedAt: cycle.startedAt, endsAt: cycle.endsAt, phase: "active", drawEndsAt: 0, winners: [] };
    }
    var tn = state.tournament;
    if (!tn.phase) tn.phase = "active";
    // Keep active cycle aligned to the shared global Uzbekistan week
    if (tn.phase === "active" && (!tn.endsAt || tn.endsAt > cycle.endsAt || (tn.startedAt && tn.startedAt !== cycle.startedAt && tn.endsAt > Date.now()))) {
      tn.startedAt = cycle.startedAt;
      tn.endsAt = cycle.endsAt;
      saveState();
    }

    if (tn.phase === "active" && (!tn.endsAt || tn.endsAt <= Date.now())) {
      if ((tn.players || 0) < TOURN_MIN_PLAYERS) {
        // Wait for Google cloud restore before refunding so watchProfile never overwrites the refunded diamonds!
        var waitForCloud = state.account && state.account.type === "google" && state.account.uid &&
          window.WoWFirebase && typeof window.WoWFirebase.isSyncLocked === "function" && window.WoWFirebase.isSyncLocked();
        if (waitForCloud && (tn.myTickets || 0) > 0) {
          return;
        }
        var didRefund = false;
        if ((tn.myTickets || 0) > 0) {
          var refund = tn.myTickets * TOURN_TICKET_PRICE;
          state.diamonds = (state.diamonds || 0) + refund;
          didRefund = true;
          showToast(t("tournRefundToast", { val: refund }));
        }
        tn.pool = 0;
        tn.players = 0;
        tn.myTickets = 0;
        tn.startedAt = cycle.startedAt;
        tn.endsAt = cycle.endsAt;
        tn.phase = "active";
        tn.winners = [];
        saveState();
        if (didRefund && window.WoWFirebase && typeof window.WoWFirebase.flushSyncNow === "function") {
          window.WoWFirebase.flushSyncNow(state);
        }
        updateHeader();
      } else {
        // Enough players joined: start 5-minute suspense drawing countdown
        tn.phase = "drawing";
        tn.drawEndsAt = Date.now() + TOURN_DRAW_MS;
        tn.winners = [];
        saveState();
      }
    }

    if (tn.phase === "drawing" && tn.drawEndsAt && tn.drawEndsAt <= Date.now()) {
      var winners = buildTournamentWinners(tn.pool || 0, tn.players || TOURN_MIN_PLAYERS);
      // Save results into lastWinners history
      tn.lastWinners = winners.slice();
      var myWin = null;
      for (var i = 0; i < winners.length; i++) {
        if (winners[i].isMe) { myWin = winners[i]; break; }
      }
      if (myWin && myWin.prize > 0) {
        state.diamonds = (state.diamonds || 0) + myWin.prize;
        updateHeader();
        showTournamentWinModal(myWin);
      }
      // Automatically restart the next 7-day cycle non-stop!
      tn.phase = "active";
      tn.drawEndsAt = 0;
      tn.myTickets = 0;
      tn.players = 0;
      tn.pool = 0;
      tn.endsAt = Date.now() + TOURN_CYCLE_MS;
      tn.winners = [];
      saveState();
    }
  }

  function showTournamentWinModal(myWin) {
    var medal = myWin.rank === 1 ? "🥇" : (myWin.rank === 2 ? "🥈" : (myWin.rank === 3 ? "🥉" : "🏆"));
    setText("tourn-win-medal", medal);
    setText("tourn-win-title", t("tournWinModalTitle"));
    setText("tourn-win-text", t("tournWinModalText", { rank: myWin.rank }));
    setText("tourn-win-prize", "+" + myWin.prize.toLocaleString("en-US").replace(/,/g, " ") + " 💎");
    setText("btn-tourn-win-ok", t("tournWinModalBtn"));
    $("modal-tourn-win").classList.add("open");
    SoundFX.win();
    Haptic.win();
    launchConfetti();
  }

  function openTournamentHistoryModal() {
    setText("tourn-history-title", t("tournHistoryTitle"));
    setText("btn-close-tourn-history", t("close"));
    var hList = $("tourn-history-list");
    if (hList) {
      hList.innerHTML = "";
      var hist = (state.tournament && state.tournament.lastWinners) || [];
      if (hist.length === 0) {
        hList.innerHTML = "<div class='tourn-winner-row' style='justify-content:center;color:#cbd5e1;'>" + t("tournHistoryEmpty") + "</div>";
      } else {
        hist.forEach(function (w) {
          var row = document.createElement("div");
          row.className = "tourn-winner-row" + (w.isMe ? " me" : "");
          var medal = w.rank === 1 ? "🥇" : (w.rank === 2 ? "🥈" : (w.rank === 3 ? "🥉" : ("#" + w.rank)));
          row.innerHTML = "<span>" + medal + " " + w.name + "</span><span class='tourn-winner-prize'>+" + w.prize.toLocaleString("en-US").replace(/,/g, " ") + " 💎</span>";
          hList.appendChild(row);
        });
      }
    }
    $("modal-tourn-history").classList.add("open");
  }

  function updateTournamentUI() {
    ensureTournamentCycle();
    var tn = state.tournament;
    var splashHidden = $("splash-screen") && $("splash-screen").classList.contains("hidden");
    var tBtn = $("floating-tourn-btn");
    if (tBtn) {
      tBtn.classList.toggle("hidden", !(splashHidden && currentTab === "game"));
      var lbl = tBtn.querySelector(".floating-tourn-label");
      if (lbl) lbl.textContent = t("tournLabel");
    }
    var badge = $("floating-tourn-badge");
    if (badge) {
      badge.textContent = String(tn.myTickets || 0);
      badge.classList.toggle("hidden", (tn.myTickets || 0) <= 0);
    }

    setText("tourn-modal-title", t("tournTitle"));
    setText("tourn-pool-label", t("tournPoolLabel"));
    var msLeftForPool = Math.max(0, (tn.endsAt || 0) - Date.now());
    var hidePool = tn.phase === "active" && msLeftForPool > (24 * 3600 * 1000);
    if (hidePool) {
      setText("tourn-pool-val", "🔒 💎 ???");
      setText("tourn-pool-label", state.lang === "en" ? "Prize pool reveals on the final day" : (state.lang === "ru" ? "Призовой фонд откроется в последний день" : "Umumiy fond oxirgi kunda ochiladi"));
    } else {
      setText("tourn-pool-label", t("tournPoolLabel"));
      setText("tourn-pool-val", "💎 " + (tn.pool || 0).toLocaleString("en-US").replace(/,/g, " "));
    }
    setText("tourn-timer-pill", "⏳ " + formatRemainingDHMS(tn.endsAt - Date.now()));
    setText("tourn-players-label", t("tournPlayersLabel", { n: tn.players || 0, min: TOURN_MIN_PLAYERS }));
    var pBar = $("tourn-progress-bar");
    if (pBar) pBar.style.width = Math.min(100, Math.round(((tn.players || 0) / TOURN_MIN_PLAYERS) * 100)) + "%";

    var tierText = t("tournTierWait");
    if ((tn.players || 0) >= 250) tierText = t("tournTierBig");
    else if ((tn.players || 0) >= 100) tierText = t("tournTierMid");
    else if ((tn.players || 0) >= 50) tierText = t("tournTierSmall");
    setText("tourn-tier-badge", tierText);

    setText("tourn-ticket-label", t("tournTicketLabel"));
    setText("tourn-my-tickets", t("tournMyTickets", { n: tn.myTickets || 0 }));
    var totalTickets = Math.max(1, Math.round((tn.pool || 0) / TOURN_TICKET_PRICE));
    var chancePct = (tn.myTickets || 0) > 0 ? Math.min(100, ((tn.myTickets / totalTickets) * 100)).toFixed(1) : "0";
    setText("tourn-chance-badge", chancePct + "%");

    var buyBtn = $("btn-buy-ticket");
    if (buyBtn) {
      if ((tn.myTickets || 0) >= TOURN_MAX_TICKETS) {
        buyBtn.disabled = true;
        buyBtn.textContent = t("tournMaxReached");
      } else {
        buyBtn.disabled = (state.diamonds || 0) < TOURN_TICKET_PRICE;
        buyBtn.textContent = t("tournBuyBtn");
      }
    }

    setText("tourn-note", t("tournNote"));
    setText("btn-tourn-last-winners", t("tournLastWinnersBtn"));
    setText("btn-close-tourn", t("close"));
    setText("tourn-info-title", t("tournInfoTitle"));
    setText("tourn-info-ticket", t("tournInfoTicket"));
    setText("tourn-info-cycle", t("tournInfoCycle"));
    setText("tourn-info-t1", t("tournInfoT1"));
    setText("tourn-info-t2", t("tournInfoT2"));
    setText("tourn-info-t3", t("tournInfoT3"));
    setText("tourn-info-random", t("tournInfoRandom"));
    setText("tourn-info-refund", t("tournInfoRefund"));
    setText("btn-close-tourn-info", t("diamondInfoOk"));

    // Phase UI toggle (active vs 5-minute drawing vs winners list)
    var ticketBox = $("tourn-ticket-box");
    var drawBox = $("tourn-drawing-box");
    var winBox = $("tourn-winners-box");
    var phase = tn.phase || "active";
    if (ticketBox) ticketBox.classList.toggle("hidden", phase !== "active");
    if (drawBox) drawBox.classList.toggle("hidden", phase !== "drawing");
    if (winBox) winBox.classList.toggle("hidden", phase !== "results");

    if (phase === "drawing") {
      setText("tourn-drawing-title", t("tournDrawingTitle"));
      setText("tourn-drawing-sub", t("tournDrawingSub"));
      setText("tourn-drawing-timer", formatMMSS(tn.drawEndsAt - Date.now()));
      setText("tourn-timer-pill", "🎲 " + formatMMSS(tn.drawEndsAt - Date.now()));
    } else if (phase === "results") {
      setText("tourn-winners-title", t("tournWinnersTitle"));
      setText("btn-tourn-new-cycle", t("tournNewCycleBtn"));
      setText("tourn-timer-pill", "✓ " + t("tournWinnersTitle").replace(/^🎉\s*/, ""));
      var wList = $("tourn-winners-list");
      if (wList) {
        wList.innerHTML = "";
        (tn.winners || []).forEach(function (w) {
          var row = document.createElement("div");
          row.className = "tourn-winner-row" + (w.isMe ? " me" : "");
          var medal = w.rank === 1 ? "🥇" : (w.rank === 2 ? "🥈" : (w.rank === 3 ? "🥉" : ("#" + w.rank)));
          row.innerHTML = "<span>" + medal + " " + w.name + "</span><span class='tourn-winner-prize'>+" + w.prize.toLocaleString("en-US").replace(/,/g, " ") + " 💎</span>";
          wList.appendChild(row);
        });
      }
    }
  }

  var newCycleBtn = $("btn-tourn-new-cycle");
  if (newCycleBtn) {
    newCycleBtn.addEventListener("click", function () {
      state.tournament = {
        pool: 0,
        players: 0,
        myTickets: 0,
        endsAt: Date.now() + TOURN_CYCLE_MS,
        phase: "active",
        drawEndsAt: 0,
        winners: []
      };
      saveState();
      updateTournamentUI();
      SoundFX.tap(4);
    });
  }

  $("btn-tourn-win-ok").addEventListener("click", function () {
    $("modal-tourn-win").classList.remove("open");
  });

  $("modal-tourn-win").addEventListener("click", function (e) {
    if (e.target === $("modal-tourn-win")) $("modal-tourn-win").classList.remove("open");
  });

  $("btn-tourn-last-winners").addEventListener("click", function () {
    SoundFX.tap(3);
    openTournamentHistoryModal();
  });

  $("btn-close-tourn-history").addEventListener("click", function () {
    $("modal-tourn-history").classList.remove("open");
  });

  $("btn-close-tourn-history-x").addEventListener("click", function () {
    $("modal-tourn-history").classList.remove("open");
  });

  $("modal-tourn-history").addEventListener("click", function (e) {
    if (e.target === $("modal-tourn-history")) $("modal-tourn-history").classList.remove("open");
  });

  $("floating-tourn-btn").addEventListener("click", function () {
    SoundFX.tap(4);
    updateTournamentUI();
    syncTournamentFromCloud();
    $("modal-tournament").classList.add("open");
  });

  $("btn-close-tourn").addEventListener("click", function () {
    $("modal-tournament").classList.remove("open");
    maybeOpenAutoLeaderboard();
  });

  $("btn-close-tourn-x").addEventListener("click", function () {
    $("modal-tournament").classList.remove("open");
    maybeOpenAutoLeaderboard();
  });

  $("modal-tournament").addEventListener("click", function (e) {
    if (e.target === $("modal-tournament")) {
      $("modal-tournament").classList.remove("open");
      maybeOpenAutoLeaderboard();
    }
  });

  $("btn-tourn-info").addEventListener("click", function () {
    SoundFX.tap(3);
    updateTournamentUI();
    $("modal-tournament-info").classList.add("open");
  });

  $("btn-close-tourn-info").addEventListener("click", function () {
    $("modal-tournament-info").classList.remove("open");
  });

  $("modal-tournament-info").addEventListener("click", function (e) {
    if (e.target === $("modal-tournament-info")) $("modal-tournament-info").classList.remove("open");
  });

  $("btn-buy-ticket").addEventListener("click", function () {
    ensureTournamentCycle();
    var tn = state.tournament;
    if ((tn.myTickets || 0) >= TOURN_MAX_TICKETS) {
      SoundFX.bad();
      showToast(t("tournMaxReached"));
      return;
    }
    if ((state.diamonds || 0) < TOURN_TICKET_PRICE) {
      SoundFX.bad();
      showToast(t("tournNoDiamonds"));
      return;
    }
    state.diamonds -= TOURN_TICKET_PRICE;
    if ((tn.myTickets || 0) === 0) tn.players = (tn.players || 0) + 1;
    tn.myTickets = (tn.myTickets || 0) + 1;
    tn.pool = (tn.pool || 0) + TOURN_TICKET_PRICE;
    saveState();
    if (window.WoWFirebase && typeof window.WoWFirebase.syncTournamentTicket === "function") {
      window.WoWFirebase.syncTournamentTicket(tn, state);
    }
    updateHeader();
    updateTournamentUI();
    SoundFX.win();
    Haptic.win();
    launchConfetti();
    showToast(t("tournBoughtToast", { n: tn.myTickets }));
  });

  setInterval(function () {
    if (document.hidden) return;
    var nowKey = todayKey();
    if (nowKey !== lastCheckedDayKey) {
      lastCheckedDayKey = nowKey;
      updateAdCoinsUI();
      updateWheelButtons();
      renderDailyRewards();
    }
    if (currentTab === "game") updateFloatingGiftUI();
    if (currentTab === "withdraw") {
      updateStarterBonusBanner();
      renderConvertCard();
    }
    if ($("modal-vip") && $("modal-vip").classList.contains("open")) {
      updateVipUI();
    }
    if ($("modal-tournament") && $("modal-tournament").classList.contains("open")) {
      updateTournamentUI();
    }
    maybeShowAutoAd();
    maybePlayPianoHint();
  }, 1000);

  // Immediately stop all audio when user presses Home / switches away from app
  function handleAppBackground() {
    try {
      SoundFX.stopMusic();
      SoundFX.stopTrain();
    } catch (e) { /* ignore */ }
  }
  function handleAppForeground() {
    if (document.hidden) return;
    if (state.soundOn && state.musicOn) {
      SoundFX.unlockAndRun(function () {
        if (!document.hidden && state.soundOn && state.musicOn && !SoundFX.isMusicPlaying()) {
          SoundFX.startMusic(selectedMusicTrack);
        }
      });
    }
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) handleAppBackground();
    else handleAppForeground();
  });
  window.addEventListener("pagehide", handleAppBackground);
  window.addEventListener("blur", handleAppBackground);
  window.addEventListener("pageshow", handleAppForeground);

  function renderDailyRewards() {
    var grid = $("daily-grid");
    grid.innerHTML = "";
    var claimedToday = state.lastDailyDate === todayKey();
    var activeDayIdx = claimedToday ? state.dailyStreak - 1 : state.dailyStreak % 7;

    setText("daily-streak-badge", t("dayLabel", { n: claimedToday ? state.dailyStreak : (state.dailyStreak % 7) + 1 }));

    BASE.DAILY_REWARDS.forEach(function (val, idx) {
      var box = document.createElement("div");
      var isGiftDay = idx === 6;
      box.className = "daily-day" + (isGiftDay ? " gift-box" : "");
      if (idx < state.dailyStreak && (claimedToday || idx < (state.dailyStreak % 7))) {
        box.classList.add("claimed");
      } else if (!claimedToday && idx === activeDayIdx) {
        box.classList.add("today");
      }
      if (isGiftDay) {
        box.innerHTML =
          "<span class='gift-icon'>🎁</span>" +
          "<span class='gift-meta'><span class='day-val'>" + t("giftBoxTitle") + "</span>" +
          "<span class='gift-sub'>" + t("giftBoxSub") + "</span></span>";
      } else {
        box.innerHTML = "<span>" + t("dayLabel", { n: idx + 1 }) + "</span><span class='day-val'>💵 " + val + "</span>";
      }
      grid.appendChild(box);
    });

    var claimBtn = $("btn-claim-daily");
    var nextDayIdx = state.dailyStreak % 7;
    claimBtn.disabled = claimedToday;
    if (claimedToday) {
      claimBtn.textContent = t("claimClaimed");
    } else if (nextDayIdx === 6) {
      claimBtn.textContent = t("claimGift");
    } else {
      claimBtn.textContent = t("claimDay", { val: BASE.DAILY_REWARDS[nextDayIdx] });
    }
  }

  function openDay7GiftModal() {
    giftMode = "daily";
    giftOpened = false;
    var hero = $("gift-hero-icon");
    hero.textContent = "🎁";
    hero.classList.remove("opening");
    setText("gift-modal-title", t("giftModalTitle"));
    var textEl = $("gift-modal-text");
    if (textEl) textEl.classList.remove("hidden");
    setText("gift-modal-text", t("giftModalText"));
    var list = $("gift-rewards-list");
    list.innerHTML = "";
    list.classList.add("hidden");
    setText("btn-open-gift", t("giftOpenBtn"));
    $("btn-open-gift").disabled = false;
    $("modal-gift-box").classList.add("open");
  }

  $("btn-open-gift").addEventListener("click", function () {
    if (giftOpened) {
      $("modal-gift-box").classList.remove("open");
      return;
    }
    if (giftMode === "referral") {
      revealGiftRewards(false);
      return;
    }
    if (giftMode === "floating") {
      $("modal-gift-box").classList.remove("open");
      showSimulatedAd(t("floatGiftAdLabel"), function () {
        revealGiftRewards(true);
      });
      return;
    }
    revealGiftRewards(false);
  });

  $("btn-claim-daily").addEventListener("click", function () {
    if (state.lastDailyDate === todayKey()) return;
    var dayIdx = state.dailyStreak % 7;
    state.dailyStreak = dayIdx + 1;
    state.lastDailyDate = todayKey();
    saveState();

    if (dayIdx === 6) {
      renderDailyRewards();
      openDay7GiftModal();
      return;
    }

    var reward = BASE.DAILY_REWARDS[dayIdx];
    addCoins(reward);
    SoundFX.win();
    Haptic.win();
    launchConfetti();
    showToast(t("toastDaily", { val: reward }));
    renderDailyRewards();
  });

  /* ===== DUEL / MUSOBAQA ===== */
  var duel = {
    active: false,
    timerId: null,
    rivalId: null,
    timeLeft: 60,
    playerScore: 0,
    rivalScore: 0,
    rivalName: "Aziz",
    roundIdx: 0,
    rounds: [],
    currentLetters: [],
    pickedIndices: [],
    roomLabel: ""
  };

  var createdCode = "";
  $("btn-create-room").addEventListener("click", function () {
    createdCode = generateRoomCode();
    setText("created-room-code", createdCode);
    $("created-room-box").classList.remove("hidden");
    showToast(t("roomCreated", { code: createdCode }));
  });

  $("btn-copy-room").addEventListener("click", function () {
    if (!createdCode) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(createdCode).then(function () {
        showToast(t("copied"));
      }).catch(function () {
        showToast(createdCode);
      });
    } else {
      showToast(createdCode);
    }
  });

  $("btn-join-room").addEventListener("click", function () {
    var code = $("join-room-input").value.trim().toUpperCase();
    if (code.length < 4) {
      showToast(t("joinNeedCode"));
      return;
    }
    startDuel(t("roomTag", { code: code }));
  });

  $("btn-start-duel").addEventListener("click", function () {
    startDuel(createdCode ? t("roomTag", { code: createdCode }) : t("quickMatch"));
  });

  function startDuel(roomLabel) {
    stopDuel();
    var pack = getActivePack();
    duel.active = true;
    duel.timeLeft = 60;
    duel.playerScore = 0;
    duel.rivalScore = 0;
    duel.roundIdx = 0;
    duel.roomLabel = roomLabel || t("quickMatch");
    duel.rounds = shuffleArray(pack.DUEL_ROUNDS);
    var rivals = pack.RIVAL_NAMES || BASE.RIVAL_NAMES;
    duel.rivalName = rivals[Math.floor(Math.random() * rivals.length)];

    $("duel-lobby").classList.add("hidden");
    $("duel-arena").classList.remove("hidden");
    setText("duel-room-label", duel.roomLabel);
    setText("duel-player-name", state.playerName + " " + t("youSuffix"));
    setText("duel-rival-name", duel.rivalName);

    updateDuelScoreUI();
    loadDuelRound();

    duel.timerId = setInterval(function () {
      duel.timeLeft -= 1;
      var tEl = $("duel-timer");
      tEl.textContent = duel.timeLeft + "s";
      tEl.classList.toggle("urgent", duel.timeLeft <= 10);
      if (duel.timeLeft <= 0) {
        finishDuel();
      }
    }, 1000);

    scheduleRivalTick();
  }

  function scheduleRivalTick() {
    if (!duel.active) return;
    var delay = 3600 + Math.floor(Math.random() * 2800);
    duel.rivalId = setTimeout(function () {
      if (!duel.active) return;
      duel.rivalScore += Math.random() > 0.45 ? 15 : 20;
      updateDuelScoreUI();
      if (duel.rivalScore >= 100) {
        finishDuel();
        return;
      }
      scheduleRivalTick();
    }, delay);
  }

  function updateDuelScoreUI() {
    setText("duel-player-score", t("scorePts", { n: duel.playerScore }));
    setText("duel-rival-score", t("scorePts", { n: duel.rivalScore }));
    $("duel-player-bar").style.width = Math.min(100, duel.playerScore) + "%";
    $("duel-rival-bar").style.width = Math.min(100, duel.rivalScore) + "%";
    setText("duel-timer", duel.timeLeft + "s");
  }

  function loadDuelRound() {
    var round = duel.rounds[duel.roundIdx % duel.rounds.length];
    duel.currentLetters = shuffleArray(round.letters);
    duel.pickedIndices = [];
    setText("duel-hint", "💡 " + round.hint);
    renderDuelBoard();
  }

  function renderDuelBoard() {
    var round = duel.rounds[duel.roundIdx % duel.rounds.length];
    var slots = $("duel-word-slots");
    slots.innerHTML = "";
    for (var i = 0; i < round.word.length; i++) {
      var slot = document.createElement("div");
      var picked = duel.pickedIndices[i];
      slot.className = "duel-slot" + (picked !== undefined ? " filled" : "");
      slot.textContent = picked !== undefined ? duel.currentLetters[picked] : "";
      slots.appendChild(slot);
    }

    var keys = $("duel-letters");
    keys.innerHTML = "";
    duel.currentLetters.forEach(function (ch, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "duel-key" + (duel.pickedIndices.indexOf(idx) !== -1 ? " used" : "");
      btn.textContent = ch;
      btn.addEventListener("click", function () {
        pickDuelLetter(idx);
      });
      keys.appendChild(btn);
    });
  }

  function pickDuelLetter(idx) {
    if (!duel.active) return;
    if (duel.pickedIndices.indexOf(idx) !== -1) return;
    var round = duel.rounds[duel.roundIdx % duel.rounds.length];
    duel.pickedIndices.push(idx);
    SoundFX.tap(duel.pickedIndices.length - 1);
    renderDuelBoard();

    if (duel.pickedIndices.length === round.word.length) {
      var built = duel.pickedIndices.map(function (i) {
        return duel.currentLetters[i];
      }).join("");
      if (built === round.word) {
        var pts = round.word.length >= 6 ? 20 : 15;
        duel.playerScore += pts;
        SoundFX.good();
        showToast(t("toastDuelRight", { val: pts }));
        updateDuelScoreUI();
        if (duel.playerScore >= 100) {
          finishDuel();
          return;
        }
        duel.roundIdx += 1;
        setTimeout(loadDuelRound, 280);
      } else {
        SoundFX.bad();
        showToast(t("toastDuelWrong"));
        setTimeout(function () {
          duel.pickedIndices = [];
          renderDuelBoard();
        }, 280);
      }
    }
  }

  function stopDuel() {
    duel.active = false;
    clearInterval(duel.timerId);
    clearTimeout(duel.rivalId);
    $("duel-arena").classList.add("hidden");
    $("duel-lobby").classList.remove("hidden");
  }

  function finishDuel() {
    if (!duel.active) return;
    var p = duel.playerScore;
    var r = duel.rivalScore;
    var rName = duel.rivalName;
    stopDuel();

    var emoji, title, desc, reward;
    if (p > r) {
      emoji = "🏆";
      title = t("duelWinTitle");
      desc = t("duelWinDesc", { rival: rName, p: p, r: r });
      reward = 20;
      state.duelWins += 1;
      SoundFX.win();
      launchConfetti();
    } else if (p === r) {
      emoji = "🤝";
      title = t("duelDrawTitle");
      desc = t("duelDrawDesc", { rival: rName, p: p, r: r });
      reward = 8;
      SoundFX.good();
    } else {
      emoji = "💪";
      title = t("duelLoseTitle");
      desc = t("duelLoseDesc", { rival: rName, p: p, r: r });
      reward = 5;
      SoundFX.bad();
    }

    addCoins(reward);
    setText("duel-result-emoji", emoji);
    setText("duel-result-title", title);
    setText("duel-result-text", desc);
    setText("duel-result-reward", "+" + reward + " 💵");
    $("modal-duel-result").classList.add("open");
  }

  $("btn-duel-clear").addEventListener("click", function () {
    duel.pickedIndices = [];
    renderDuelBoard();
  });

  $("btn-duel-exit").addEventListener("click", function () {
    stopDuel();
    showToast(t("duelEnded"));
  });

  $("btn-duel-modal-close").addEventListener("click", function () {
    $("modal-duel-result").classList.remove("open");
  });

  $("btn-duel-rematch").addEventListener("click", function () {
    $("modal-duel-result").classList.remove("open");
    startDuel(duel.roomLabel);
  });

  /* ===== PROFILE & 3D LETTER STYLES SHOP ===== */
  function getRankInfo() {
    var lp = getLangProg();
    var lvl = Math.max(lp.completedLevels || 0, lp.currentLevelIdx || 0);
    var dict = getDict();
    var rankNames = dict.ranks || BASE.RANKS.map(function (r) { return r.name; });
    var current = BASE.RANKS[0];
    var currentIdx = 0;
    var next = null;
    var nextIdx = -1;
    for (var i = 0; i < BASE.RANKS.length; i++) {
      if (lvl >= BASE.RANKS[i].minLevels) {
        current = BASE.RANKS[i];
        currentIdx = i;
        next = BASE.RANKS[i + 1] || null;
        nextIdx = next ? i + 1 : -1;
      }
    }
    return {
      current: current,
      currentName: rankNames[currentIdx] || current.name,
      next: next,
      nextName: next ? (rankNames[nextIdx] || next.name) : "",
      completed: lvl
    };
  }

  function renderProfile() {
    var info = getRankInfo();
    var pack = getActivePack();
    setText("profile-badge", info.current.badge);
    setText("profile-rank", t("rankPrefix", { rank: info.currentName }));
    $("profile-name-input").value = state.playerName;

    if (info.next) {
      setText("rank-progress-label", t("nextRank", { rank: info.nextName }));
      setText("rank-progress-count", info.completed + " / " + info.next.minLevels);
      var span = info.next.minLevels - info.current.minLevels;
      var pct = Math.min(100, ((info.completed - info.current.minLevels) / span) * 100);
      $("rank-progress-bar").style.width = Math.max(0, pct) + "%";
    } else {
      setText("rank-progress-label", t("maxRank"));
      setText("rank-progress-count", info.completed + " / " + pack.LEVELS.length);
      $("rank-progress-bar").style.width = "100%";
    }

    setText("stat-levels", String(info.completed));
    setText("stat-words", String(state.totalWordsFound));
    setText("stat-wins", String(state.duelWins));

    renderLetterStyleShop();
    if (typeof updateQuestBadge === "function") updateQuestBadge();
  }

  /* ===== Daily Quests (Har kuni har xil — Oson / O‘rta / Qiyin) & Top-10 Leaderboard ===== */
  var QUEST_POOL = {
    easy: [
      { id: "e_games2", kind: "games", tier: "Oson", ico: "🎮", target: 2, title: "2 ta o‘yin tugatish", rewardType: "coins", rewardVal: 25, rewardLabel: "+25 💵" },
      { id: "e_spins1", kind: "spins", tier: "Oson", ico: "🎡", target: 1, title: "1 marta baraban aylantirish", rewardType: "booster", booster: "letter", rewardVal: 1, rewardLabel: "+1 💡" },
      { id: "e_words5", kind: "words", tier: "Oson", ico: "🧩", target: 5, title: "5 ta so‘z topish", rewardType: "diamonds", rewardVal: 3, rewardLabel: "+3 💎" },
      { id: "e_words3", kind: "words", tier: "Oson", ico: "✨", target: 3, title: "3 ta so‘z topish", rewardType: "coins", rewardVal: 20, rewardLabel: "+20 💵" }
    ],
    medium: [
      { id: "m_games4", kind: "games", tier: "O‘rta", ico: "🔥", target: 4, title: "4 ta o‘yin tugatish", rewardType: "coins", rewardVal: 60, rewardLabel: "+60 💵" },
      { id: "m_spins3", kind: "spins", tier: "O‘rta", ico: "🎰", target: 3, title: "3 marta baraban aylantirish", rewardType: "booster", booster: "target", rewardVal: 1, rewardLabel: "+1 🎯" },
      { id: "m_words10", kind: "words", tier: "O‘rta", ico: "📚", target: 10, title: "10 ta so‘z topish", rewardType: "diamonds", rewardVal: 7, rewardLabel: "+7 💎" },
      { id: "m_words8", kind: "words", tier: "O‘rta", ico: "🌟", target: 8, title: "8 ta so‘z topish", rewardType: "diamonds", rewardVal: 5, rewardLabel: "+5 💎" }
    ],
    hard: [
      { id: "h_games7", kind: "games", tier: "Qiyin", ico: "👑", target: 7, title: "7 ta o‘yin tugatish", rewardType: "diamonds", rewardVal: 12, rewardLabel: "+12 💎" },
      { id: "h_spins5", kind: "spins", tier: "Qiyin", ico: "🚀", target: 5, title: "5 marta baraban aylantirish", rewardType: "coins", rewardVal: 100, rewardLabel: "+100 💵" },
      { id: "h_words18", kind: "words", tier: "Qiyin", ico: "🏆", target: 18, title: "18 ta so‘z topish", rewardType: "diamonds", rewardVal: 15, rewardLabel: "+15 💎" },
      { id: "h_games6", kind: "games", tier: "Qiyin", ico: "⚡", target: 6, title: "6 ta o‘yin tugatish", rewardType: "booster", booster: "multi", rewardVal: 1, rewardLabel: "+1 ⚡" }
    ]
  };

  function dateHash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function getTodayQuestDefs(dateStr) {
    var h = dateHash(dateStr || todayKey());
    var e = QUEST_POOL.easy[h % QUEST_POOL.easy.length];
    var m = QUEST_POOL.medium[(Math.floor(h / 7)) % QUEST_POOL.medium.length];
    var hd = QUEST_POOL.hard[(Math.floor(h / 31)) % QUEST_POOL.hard.length];
    return [e, m, hd];
  }

  function ensureDailyQuests() {
    var today = todayKey();
    if (!state.dailyQuests || state.dailyQuests.date !== today) {
      state.dailyQuests = {
        date: today,
        progress: { games: 0, spins: 0, words: 0 },
        claimed: {},
        bonusClaimed: false
      };
    }
    if (!state.dailyQuests.claimed || typeof state.dailyQuests.claimed !== "object") {
      state.dailyQuests.claimed = {};
    }
    return state.dailyQuests;
  }

  function trackDailyQuest(kind, delta) {
    var q = ensureDailyQuests();
    q.progress[kind] = (q.progress[kind] || 0) + (delta || 1);
    saveState();
    updateQuestBadge();
  }

  function getReadyQuestCount() {
    var q = ensureDailyQuests();
    var defs = getTodayQuestDefs(q.date);
    var ready = 0;
    defs.forEach(function (def) {
      if (!q.claimed[def.id] && (q.progress[def.kind] || 0) >= def.target) ready++;
    });
    var allClaimed = defs.every(function (def) { return !!q.claimed[def.id]; });
    if (allClaimed && !q.bonusClaimed) ready++;
    return ready;
  }

  function updateQuestBadge() {
    var badge = $("quests-ready-badge");
    var n = getReadyQuestCount();
    if (badge) {
      badge.classList.toggle("hidden", n <= 0);
      badge.textContent = String(n);
    }
    var progEl = $("quests-top-prog");
    if (progEl) {
      var q = ensureDailyQuests();
      var defs = getTodayQuestDefs(q.date);
      var doneCnt = defs.filter(function (def) { return !!q.claimed[def.id]; }).length;
      progEl.textContent = q.bonusClaimed ? "✓ 3/3" : (doneCnt + "/3");
    }
  }

  var QUEST_I18N = {
    uz: {
      menuTitle: "Kunlik vazifalar",
      modalTitle: "Kunlik vazifalar",
      claim: "Olish",
      claimed: "✓ Olindi",
      bonusBtn: "Bonusni olish (+15 💎)",
      bonusDone: "✓ 3/3 bonus olindi!",
      bonusLabel: "{n}/3 bonus: +15 💎",
      close: "Yopish",
      tiers: { easy: "Oson", medium: "O‘rta", hard: "Qiyin" },
      games: "{n} ta o‘yin tugatish",
      spins: "{n} marta baraban aylantirish",
      words: "{n} ta so‘z topish",
      lbTitle: "Top-10 reyting",
      lbSub: "Eng kuchli o‘yinchilar ro‘yxati"
    },
    en: {
      menuTitle: "Daily Quests",
      modalTitle: "Daily Quests",
      claim: "Claim",
      claimed: "✓ Claimed",
      bonusBtn: "Claim Bonus (+15 💎)",
      bonusDone: "✓ 3/3 bonus claimed!",
      bonusLabel: "{n}/3 bonus: +15 💎",
      close: "Close",
      tiers: { easy: "Easy", medium: "Medium", hard: "Hard" },
      games: "Complete {n} games",
      spins: "Spin the wheel {n} times",
      words: "Find {n} words",
      lbTitle: "Top-10 Ranking",
      lbSub: "Top players leaderboard"
    },
    ru: {
      menuTitle: "Ежедневные задания",
      modalTitle: "Ежедневные задания",
      claim: "Забрать",
      claimed: "✓ Получено",
      bonusBtn: "Забрать бонус (+15 💎)",
      bonusDone: "✓ Бонус 3/3 получен!",
      bonusLabel: "Бонус {n}/3: +15 💎",
      close: "Закрыть",
      tiers: { easy: "Лёгкое", medium: "Среднее", hard: "Сложное" },
      games: "Пройти игр: {n}",
      spins: "Крутить барабан: {n}",
      words: "Найти слов: {n}",
      lbTitle: "Топ-10 рейтинг",
      lbSub: "Список лучших игроков"
    }
  };

  function getQuestLang() {
    return QUEST_I18N[state.lang] || QUEST_I18N.uz;
  }

  function applyQuestTranslations() {
    var ql = getQuestLang();
    setText("quests-menu-title", ql.menuTitle);
    setText("quests-modal-title", ql.modalTitle);
    setText("btn-claim-quest-bonus", ql.bonusBtn);
    setText("btn-close-quests", ql.close);
    setText("lb-menu-title", ql.lbTitle);
    setText("lb-menu-sub", ql.lbSub);
    setText("lb-modal-title", ql.lbTitle);
    setText("btn-close-lb", ql.close);
  }

  function renderDailyQuestsModal() {
    var ql = getQuestLang();
    applyQuestTranslations();
    var q = ensureDailyQuests();
    var defs = getTodayQuestDefs(q.date);
    var box = $("quests-list");
    if (!box) return;
    box.innerHTML = "";
    defs.forEach(function (def) {
      var cur = Math.min(def.target, q.progress[def.kind] || 0);
      var pct = Math.round((cur / def.target) * 100);
      var claimed = !!q.claimed[def.id];
      var canClaim = !claimed && cur >= def.target;
      var tierKey = def.id.charAt(0) === "e" ? "easy" : (def.id.charAt(0) === "m" ? "medium" : "hard");
      var qTitle = (ql[def.kind] || def.title).replace("{n}", String(def.target));
      var qTier = (ql.tiers && ql.tiers[tierKey]) || def.tier;

      var row = document.createElement("div");
      row.className = "quest-row";
      row.innerHTML =
        "<span class='quest-row-ico'>" + def.ico + "</span>" +
        "<div class='quest-row-info'>" +
          "<div class='quest-row-title'>" + qTitle + " <span style='font-size:10px;opacity:0.7;'>(" + qTier + ")</span></div>" +
          "<div class='quest-row-meta'>" + cur + " / " + def.target + " • " + def.rewardLabel + "</div>" +
          "<div class='quest-mini-track'><div class='quest-mini-fill' style='width:" + pct + "%'></div></div>" +
        "</div>";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quest-claim-btn" + (claimed || !canClaim ? " done" : "");
      btn.disabled = !canClaim;
      btn.textContent = claimed ? ql.claimed : (canClaim ? ql.claim : def.rewardLabel);
      if (canClaim) {
        btn.addEventListener("click", function () {
          q.claimed[def.id] = true;
          if (def.rewardType === "coins") addCoins(def.rewardVal);
          else if (def.rewardType === "diamonds") addDiamonds(def.rewardVal);
          else if (def.rewardType === "booster") {
            state.boosters[def.booster] = (state.boosters[def.booster] || 0) + def.rewardVal;
            updateBoosterUI();
          }
          saveState();
          SoundFX.win();
          Haptic.good();
          showToast(def.rewardLabel);
          renderDailyQuestsModal();
          updateQuestBadge();
        });
      }
      row.appendChild(btn);
      box.appendChild(row);
    });

    var allClaimed = defs.every(function (def) { return !!q.claimed[def.id]; });
    var bonusBtn = $("btn-claim-quest-bonus");
    if (bonusBtn) {
      bonusBtn.classList.toggle("hidden", !(allClaimed && !q.bonusClaimed));
    }
    var pill = $("quests-bonus-pill");
    if (pill) {
      var doneCnt = defs.filter(function (def) { return !!q.claimed[def.id]; }).length;
      pill.textContent = q.bonusClaimed ? ql.bonusDone : ql.bonusLabel.replace("{n}", String(doneCnt));
    }
  }

  if ($("btn-open-quests")) {
    $("btn-open-quests").addEventListener("click", function () {
      SoundFX.tap(4);
      renderDailyQuestsModal();
      $("modal-quests").classList.add("open");
    });
  }
  if ($("btn-claim-quest-bonus")) {
    $("btn-claim-quest-bonus").addEventListener("click", function () {
      var q = ensureDailyQuests();
      if (q.bonusClaimed) return;
      var defs = getTodayQuestDefs(q.date);
      var allClaimed = defs.every(function (def) { return !!q.claimed[def.id]; });
      if (!allClaimed) return;
      q.bonusClaimed = true;
      addDiamonds(15);
      saveState();
      SoundFX.win();
      Haptic.win();
      launchConfetti();
      showToast("+15 💎 bonus!");
      renderDailyQuestsModal();
      updateQuestBadge();
    });
  }
  ["btn-close-quests", "btn-close-quests-x"].forEach(function (id) {
    if ($(id)) $(id).addEventListener("click", function () { $("modal-quests").classList.remove("open"); });
  });
  if ($("modal-quests")) {
    $("modal-quests").addEventListener("click", function (e) {
      if (e.target === $("modal-quests")) $("modal-quests").classList.remove("open");
    });
  }

  function renderLeaderboardList(list) {
    var box = $("lb-list");
    if (!box) return;
    box.innerHTML = "";
    var myUid = (window.WoWFirebase && window.WoWFirebase.getUser && window.WoWFirebase.getUser()) ? window.WoWFirebase.getUser().uid : "";
    var myTodayStars = (state.dailyStarsDate === todayKey()) ? (Number(state.dailyStars) || 0) : 0;
    var rows = Array.isArray(list) ? list.filter(function (r) { return (Number(r.stars) || 0) > 0; }) : [];
    if (!rows.length && myTodayStars > 0) {
      rows = [{
        uid: myUid || "me",
        name: state.playerName || "Siz",
        stars: myTodayStars,
        completedCount: Array.isArray(state.completedLevels) ? state.completedLevels.length : 0
      }];
    }
    if (!rows.length) {
      var emptyLb = document.createElement("div");
      emptyLb.className = "lb-empty";
      emptyLb.textContent = state.lang === "en"
        ? "No players have earned stars today yet. Play to take 1st place!"
        : (state.lang === "ru"
          ? "Сегодня пока никто не набрал звёзд. Сыграйте, чтобы занять 1-е место!"
          : "Bugun hali hech kim yulduz yig‘magan. 1-o‘rinni olish uchun o‘ynang!");
      box.appendChild(emptyLb);
      return;
    }
    var medals = ["🥇", "🥈", "🥉"];
    rows.forEach(function (r, idx) {
      var el = document.createElement("div");
      var isMe = (myUid && r.uid === myUid) || r.uid === "me";
      el.className = "lb-row" + (isMe ? " me" : "");
      var rk = document.createElement("span");
      rk.className = "lb-rank";
      rk.textContent = medals[idx] || String(idx + 1);
      var nm = document.createElement("span");
      nm.className = "lb-name";
      nm.textContent = (r.name || "O‘yinchi") + (isMe ? " (Siz)" : "");
      var st = document.createElement("span");
      st.className = "lb-stars";
      st.textContent = "⭐ " + (Number(r.stars) || 0);
      var pzVal = idx === 0 ? 80 : (idx === 1 ? 50 : (idx === 2 ? 30 : 13));
      var pz = document.createElement("span");
      pz.className = "lb-prize-pill";
      pz.textContent = "+" + pzVal + " 💎";
      el.appendChild(rk);
      el.appendChild(nm);
      el.appendChild(st);
      el.appendChild(pz);
      box.appendChild(el);
    });

    // Daily Top-10 rewards are distributed AUTOMATICALLY after 00:00 (no instant claim button during the day!)
    var claimBtn = $("btn-claim-daily-lb");
    if (claimBtn) claimBtn.classList.add("hidden");

    var today = todayKey();
    if (!state.lastDailyLbSeenDate) {
      state.lastDailyLbSeenDate = today;
      saveState();
    } else if (state.lastDailyLbSeenDate < today && state.lastDailyLbClaimDate !== today) {
      // New day started: auto-award previous day's Top-10 rank reward once!
      var myIdx = -1;
      for (var i = 0; i < rows.length; i++) {
        if ((myUid && rows[i].uid === myUid) || rows[i].uid === "me") { myIdx = i; break; }
      }
      state.lastDailyLbSeenDate = today;
      state.lastDailyLbClaimDate = today;
      if (myIdx >= 0 && myIdx < 10 && (Number(state.stars) || 0) > 0) {
        var autoPrize = myIdx === 0 ? 80 : (myIdx === 1 ? 50 : (myIdx === 2 ? 30 : 13));
        addDiamonds(autoPrize);
        saveState();
        SoundFX.win();
        Haptic.win();
        launchConfetti();
        showToast("🎉 Kunlik Top-10 (" + (myIdx + 1) + "-o‘rin): +" + autoPrize + " 💎");
      } else {
        saveState();
      }
    }
  }

  var lbTimerInt = null;
  function updateLbTimer() {
    var el = $("lb-timer-pill");
    if (!el) return;
    var UZT = 5 * 3600 * 1000;
    var now = new Date(Date.now() + UZT);
    var nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0) - UZT;
    var diff = Math.max(0, nextMidnight - Date.now());
    var hh = Math.floor(diff / 3600000);
    var mm = Math.floor((diff % 3600000) / 60000);
    var ss = Math.floor((diff % 60000) / 1000);
    el.textContent = "⏳ " + (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
  }

  function applyLbPromoTranslations() {
    if (state.lang === "en") {
      setText("lb-modal-title", "Daily Top-10 Ranking");
      setText("lb-promo-text", "Join Daily Top-10! Rewards are automatically distributed after 00:00.");
      setText("lb-reward-strip", "🥇 +80 💎 • 🥈 +50 💎 • 🥉 +30 💎 • 4–10: +13 💎");
    } else if (state.lang === "ru") {
      setText("lb-modal-title", "Ежедневный Топ-10");
      setText("lb-promo-text", "Попадайте в ежедневный Топ-10! Награды автоматически выдаются после 00:00.");
      setText("lb-reward-strip", "🥇 +80 💎 • 🥈 +50 💎 • 🥉 +30 💎 • 4–10: +13 💎");
    } else {
      setText("lb-modal-title", "Kunlik Top-10 reyting");
      setText("lb-promo-text", "Kunlik Top-10 ga kiring! Mukofotlar vaqt tugagach (00:00) avtomatik beriladi.");
      setText("lb-reward-strip", "🥇 +80 💎 • 🥈 +50 💎 • 🥉 +30 💎 • 4–10: +13 💎");
    }
  }

  function openDailyLeaderboardModal() {
    SoundFX.tap(4);
    applyLbPromoTranslations();
    updateLbTimer();
    clearInterval(lbTimerInt);
    lbTimerInt = setInterval(updateLbTimer, 1000);
    var box = $("lb-list");
    if (box) box.innerHTML = "<div class='lb-empty'>Yuklanmoqda...</div>";
    $("modal-leaderboard").classList.add("open");
    if (window.WoWFirebase && typeof window.WoWFirebase.fetchLeaderboard === "function") {
      window.WoWFirebase.fetchLeaderboard(10, todayKey()).then(function (list) {
        renderLeaderboardList(list);
      });
    } else {
      renderLeaderboardList([]);
    }
  }

  if ($("btn-claim-daily-lb")) {
    $("btn-claim-daily-lb").addEventListener("click", function () {
      var today = todayKey();
      if (state.lastDailyLbClaimDate === today) return;
      var pz = Number($("btn-claim-daily-lb").getAttribute("data-prize")) || 0;
      if (pz <= 0) return;
      state.lastDailyLbClaimDate = today;
      addDiamonds(pz);
      saveState();
      SoundFX.win();
      Haptic.win();
      launchConfetti();
      showToast("+" + pz + " 💎");
      $("btn-claim-daily-lb").classList.add("hidden");
    });
  }

  if ($("btn-open-leaderboard")) {
    $("btn-open-leaderboard").addEventListener("click", openDailyLeaderboardModal);
  }
  if ($("floating-lb-btn")) {
    $("floating-lb-btn").addEventListener("click", openDailyLeaderboardModal);
  }
  ["btn-close-lb", "btn-close-lb-x"].forEach(function (id) {
    if ($(id)) $(id).addEventListener("click", function () {
      clearInterval(lbTimerInt);
      $("modal-leaderboard").classList.remove("open");
    });
  });
  if ($("modal-leaderboard")) {
    $("modal-leaderboard").addEventListener("click", function (e) {
      if (e.target === $("modal-leaderboard")) {
        clearInterval(lbTimerInt);
        $("modal-leaderboard").classList.remove("open");
      }
    });
  }

  function renderLetterStyleShop() {
    var grid = $("letter-style-grid");
    grid.innerHTML = "";
    var dict = getDict();
    var stylesText = dict.styles || {};

    BASE.LETTER_STYLES.forEach(function (style) {
      var owned = state.unlockedLetterStyles.indexOf(style.id) !== -1;
      var active = state.letterStyle === style.id;
      var meta = stylesText[style.id] || {};
      var sName = meta.name || style.name;
      var sTier = meta.tier || style.tier || "3D";
      var sDesc = meta.desc || style.desc;

      var card = document.createElement("div");
      card.className = "letter-style-card glass-card" + (active ? " active" : "");

      var statusClass = active ? "style-status owned" : (owned ? "style-status" : "style-status price");
      var statusText = active ? t("selected") : (owned ? t("equip") : "💵 " + style.price);

      var stageClass = "letter-preview-strip preview-style-" + style.id + (style.darkStage ? " dark-stage" : "");
      card.innerHTML =
        "<div class='style-card-top'>" +
          "<span class='style-card-icon'>" + (style.icon || "✨") + "</span>" +
          "<span class='style-tier " + (style.tierClass || "") + "'>" + sTier + "</span>" +
        "</div>" +
        "<div class='" + stageClass + "'>" +
          "<span class='mini-letter-tile'>S</span>" +
          "<span class='mini-letter-tile hero'>O</span>" +
          "<span class='mini-letter-tile'>Z</span>" +
        "</div>" +
        "<div class='style-name'>" + sName + "</div>" +
        "<div class='style-desc'>" + sDesc + "</div>" +
        "<div class='" + statusClass + "'>" + statusText + "</div>";

      card.addEventListener("click", function () {
        if (owned) {
          applyLetterStyle(style.id);
          saveState();
          SoundFX.tap(4);
          showToast(t("styleApplied", { name: sName }));
          renderLetterStyleShop();
          return;
        }
        if (state.coins < style.price) {
          SoundFX.bad();
          showToast(t("toastNoMoney", { price: style.price }));
          return;
        }
        state.coins -= style.price;
        state.unlockedLetterStyles.push(style.id);
        applyLetterStyle(style.id);
        saveState();
        updateHeader();
        SoundFX.win();
        launchConfetti();
        showToast(t("styleUnlocked", { name: sName }));
        renderLetterStyleShop();
      });

      grid.appendChild(card);
    });
  }

  $("btn-save-name").addEventListener("click", function () {
    var val = $("profile-name-input").value.trim();
    if (!val) {
      showToast(t("nameEmpty"));
      return;
    }
    state.playerName = val;
    saveState();
    SoundFX.good();
    showToast(t("nameSaved", { name: val }));
  });

  /* ===== Splash / Entry Animation ===== */
  var splashActive = true;
  var returnToSplashAuth = null;

  function initSplashScreen() {
    var splash = $("splash-screen");
    var fill = $("splash-progress-fill");
    var loadText = $("splash-loading-text");
    var tipText = $("splash-tip");
    var loaderWrap = $("splash-loader");
    var levelPill = $("splash-level-pill");
    var authActions = $("splash-auth-actions");
    var playBtn = $("btn-splash-play");
    if (!splash) return;
    if (levelPill) levelPill.classList.add("hidden");

    var tips = (getDict().splashTips) || [t("splashPreparing")];
    var pct = 0;
    var tipIdx = 0;
    if (tipText) tipText.textContent = tips[0];
    loadText.textContent = "0%";

    // Periodic animated 3D letter-train locked pixel-accurately onto the seasonal stone bridge rails
    var railwayEl = $("splash-railway");
    var trainEl = $("splash-train");
    var trainStartTimer = null;
    var trainLoopTimer = null;

    function stopSplashTrainTimers() {
      clearTimeout(trainStartTimer);
      clearInterval(trainLoopTimer);
      trainStartTimer = null;
      trainLoopTimer = null;
    }

    function scheduleSplashTrain() {
      stopSplashTrainTimers();
      if (!trainEl) return;
      trainStartTimer = setTimeout(function () {
        if (!splashActive) return;
        triggerTrainPass();
        trainLoopTimer = setInterval(triggerTrainPass, 30000);
      }, 10000);
    }

    function alignTrainToRails() {
      if (!railwayEl || !splash) return;
      var rect = splash.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var imgW = 756;
      var imgH = 1344;
      var season = getActiveSeason();
      var railY = SEASON_RAIL_Y[season] || 855;
      var scale = Math.max(rect.width / imgW, rect.height / imgH);
      var offsetY = (rect.height - imgH * scale) / 2;
      var railBottomPx = rect.height - (offsetY + railY * scale) - 1;
      railwayEl.style.bottom = Math.round(railBottomPx) + "px";
    }

    alignTrainToRails();
    window.addEventListener("resize", alignTrainToRails);

    var trainPassCount = 0;

    function scrambleTrainLetters() {
      if (!trainEl) return;
      trainPassCount += 1;
      var useRussian = (trainPassCount % 2 === 0);
      var alphabet = useRussian
        ? "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЮЯ"
        : "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      var letters = shuffleArray(alphabet.split(""));
      var nodes = trainEl.querySelectorAll(".train-3d-cube");
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].textContent = letters[i % letters.length];
      }
    }

    var lastTrainStartAt = 0;

    function triggerTrainPass() {
      if (!splashActive || !trainEl || splash.classList.contains("hidden")) return;
      alignTrainToRails();
      scrambleTrainLetters();
      trainEl.classList.remove("passing");
      void trainEl.offsetWidth;
      trainEl.classList.add("passing");
      lastTrainStartAt = Date.now();
      SoundFX.startTrainPass(8500, 1.0);
    }

    function maybePlayActiveTrain() {
      if (!splashActive || !trainEl || !lastTrainStartAt) return;
      var elapsed = Date.now() - lastTrainStartAt;
      var remaining = 8500 - elapsed;
      if (remaining > 1200 && !SoundFX.isTrainPlaying()) {
        SoundFX.startTrainPass(remaining, elapsed < 2500 ? 0.25 : 0.05);
      }
    }

    function unlockSplashAudio() {
      if (!splashActive || !state.soundOn) return;
      SoundFX.unlockAndRun(function () {
        if (!splashActive) return;
        if (state.musicOn && !SoundFX.isMusicPlaying()) {
          SoundFX.startMusic(selectedMusicTrack);
        }
        maybePlayActiveTrain();
      });
    }

    // Reliably unlock browser AudioContext on any tap on splash screen
    splash.addEventListener("pointerdown", function (e) {
      if (e.target && (e.target.id === "btn-splash-play" || e.target.closest("#splash-lang-switch"))) return;
      unlockSplashAudio();
    });

    var splashLangSwitchEl = $("splash-lang-switch");
    if (splashLangSwitchEl) {
      splashLangSwitchEl.querySelectorAll(".splash-lang-opt").forEach(function (btnEl) {
        btnEl.addEventListener("click", function (e) {
          e.stopPropagation();
          var picked = btnEl.getAttribute("data-lang");
          if (!picked) return;
          SoundFX.tap(2);
          state.langChosen = true;
          setLanguage(picked, true);
        });
      });
    }

    // Auto-sign-in when launched as a Telegram Mini App (zero effect on Android APK / Chrome)
    if (window.WoWTelegram && typeof window.WoWTelegram.isMiniApp === "function" && window.WoWTelegram.isMiniApp()) {
      var tgUser = window.WoWTelegram.getUser();
      if (tgUser && tgUser.id && (!state.account || state.account.type === "guest")) {
        if (!state.langChosen && tgUser.lang) {
          state.lang = tgUser.lang;
          state.langChosen = true;
          setLanguage(tgUser.lang, false);
        }
        state.account = {
          type: "telegram",
          name: tgUser.name || "Player",
          email: tgUser.username ? ("@" + tgUser.username) : ("tg:" + tgUser.id),
          uid: tgUser.uid
        };
        state.playerName = state.account.name;
        saveState();
        updateAccountUI();
        if (window.WoWFirebase && typeof window.WoWFirebase.setUid === "function") {
          window.WoWFirebase.setUid(tgUser.uid);
        }
        var spParam = window.WoWTelegram.getStartParam();
        if (spParam && /^WOW-\d{4,6}$/i.test(spParam) && !state.referredByCode) {
          pendingAuthReferralCode = spParam.toUpperCase();
        }
      }
      // Authenticate Telegram user with Firebase via Render backend (/api/tg-auth) when configured
      if (typeof window.WoWTelegram.authFirebase === "function") {
        var runTgAuth = function (attempt) {
          window.WoWTelegram.authFirebase(function (ok, authedUid, reason) {
            if (ok && authedUid) {
              if (!state.account || state.account.uid !== authedUid) {
                if (!state.account) state.account = { type: "telegram", name: state.playerName || "Player", email: "", uid: authedUid };
                else state.account.uid = authedUid;
                saveState();
                updateAccountUI();
              }
              if (window.WoWFirebase && typeof window.WoWFirebase.setUid === "function") {
                window.WoWFirebase.setUid(authedUid);
              }
              if (typeof restoreCloudProfile === "function") restoreCloudProfile(authedUid, { silentError: true });
              if (typeof syncTournamentFromCloud === "function") syncTournamentFromCloud();
              var lbM = $("modal-leaderboard");
              if (lbM && lbM.classList.contains("open") && window.WoWFirebase && typeof window.WoWFirebase.fetchLeaderboard === "function") {
                window.WoWFirebase.fetchLeaderboard(10, todayKey()).then(function (list) { renderLeaderboardList(list); });
              }
            } else if (attempt < 1) {
              setTimeout(function () { runTgAuth(attempt + 1); }, 2500);
            } else if (reason && typeof showToast === "function") {
              showToast("TG-AUTH: " + reason);
            }
          });
        };
        runTgAuth(0);
      }
      // Telegram Mini App: NEVER show Google / Guest login buttons; show optional referral input above Play
      var tgAuthBox = $("splash-auth-actions");
      var tgPlayBtn = $("btn-splash-play");
      var tgLvlPill = $("splash-level-pill");
      var tgRefWrap = $("tg-splash-ref");
      var tgRefInp = $("tg-referral-input");
      var tgRefBadge = $("tg-ref-badge");
      var tgRefStatus = $("tg-ref-status");
      var tgRefState = "";
      var tgRefSeq = 0;
      var tgRefTimer = null;
      if (tgAuthBox) tgAuthBox.classList.add("hidden");
      if (tgLvlPill) tgLvlPill.classList.remove("hidden");
      if (tgPlayBtn) tgPlayBtn.classList.remove("hidden");
      if (tgRefWrap) tgRefWrap.classList.toggle("hidden", !!state.referredByCode);
      var setTgRefUI = function (mode, txt) {
        tgRefState = mode || "";
        if (tgRefBadge) {
          tgRefBadge.className = "ref-check-badge" + (mode ? (" " + mode) : " hidden");
          tgRefBadge.textContent = mode === "valid" ? "✓" : (mode === "invalid" ? "✕" : (mode === "checking" ? "…" : (mode === "error" ? "!" : "")));
        }
        if (tgRefStatus) {
          tgRefStatus.className = "auth-ref-status" + (mode && txt ? (" " + mode) : " hidden");
          tgRefStatus.textContent = txt || "";
        }
      };
      if (tgRefInp && !tgRefInp._wowBound) {
        tgRefInp._wowBound = true;
        if (pendingAuthReferralCode && /^WOW-\d{6}$/.test(pendingAuthReferralCode)) {
          tgRefInp.value = pendingAuthReferralCode.slice(4);
        }
        tgRefInp.addEventListener("input", function () {
          var digits = String(tgRefInp.value || "").replace(/\D/g, "").slice(0, 6);
          if (tgRefInp.value !== digits) tgRefInp.value = digits;
          if (tgRefTimer) clearTimeout(tgRefTimer);
          tgRefSeq++;
          if (digits.length < 6) { setTgRefUI("", ""); return; }
          var seq = tgRefSeq;
          setTgRefUI("checking", t("authRefChecking"));
          tgRefTimer = setTimeout(function () {
            if (!window.WoWFirebase || typeof window.WoWFirebase.checkReferralExists !== "function") {
              if (seq === tgRefSeq) setTgRefUI("error", t("authRefError"));
              return;
            }
            window.WoWFirebase.checkReferralExists("WOW-" + digits).then(function (res) {
              if (seq !== tgRefSeq) return;
              if (res && res.exists) setTgRefUI("valid", t("authRefValid") + (res.ownerName ? (" • " + res.ownerName) : ""));
              else if (res && res.reason === "not_found") setTgRefUI("invalid", t("authRefInvalid"));
              else setTgRefUI("error", t("authRefError"));
            });
          }, 250);
        });
      }
      if (tgPlayBtn && !tgPlayBtn._wowTgRefBound) {
        tgPlayBtn._wowTgRefBound = true;
        tgPlayBtn.addEventListener("click", function (e) {
          if (!tgRefInp || state.referredByCode) return;
          var val = normalizeReferralInput(tgRefInp.value);
          if (!val) return;
          if (!/^WOW-\d{6}$/.test(val) || tgRefState === "invalid") {
            e.stopImmediatePropagation();
            SoundFX.bad();
            setTgRefUI("invalid", t("authRefInvalid"));
            showToast(t("authRefInvalid"));
            return;
          }
          pendingAuthReferralCode = val;
          if (tgRefWrap) tgRefWrap.classList.add("hidden");
        }, true);
      }
    }

    // Splash screen Google / Guest login buttons
    $("btn-splash-google").addEventListener("click", function () {
      unlockSplashAudio();
      $("modal-auth").classList.add("open");
    });

    $("btn-splash-guest").addEventListener("click", function () {
      unlockSplashAudio();
      openGuestWarning();
    });

    scheduleSplashTrain();

    returnToSplashAuth = function () {
      splashActive = true;
      var giftBtn = $("floating-gift-btn");
      if (giftBtn) giftBtn.classList.add("hidden");
      var vipBtn = $("floating-vip-btn");
      if (vipBtn) vipBtn.classList.add("hidden");
      var tournBtn = $("floating-tourn-btn");
      if (tournBtn) tournBtn.classList.add("hidden");
      document.documentElement.classList.add("app-booting");
      splash.classList.remove("hidden", "exiting");
      if (loaderWrap) loaderWrap.classList.add("hidden");
      if (levelPill) levelPill.classList.add("hidden");
      if (playBtn) playBtn.classList.add("hidden");
      if (authActions) authActions.classList.remove("hidden");
      if (trainEl) trainEl.classList.remove("passing");
      window.removeEventListener("resize", alignTrainToRails);
      window.addEventListener("resize", alignTrainToRails);
      alignTrainToRails();
      scheduleSplashTrain();
    };

    var timer = setInterval(function () {
      pct = Math.min(100, pct + 10);
      fill.style.width = pct + "%";
      loadText.textContent = pct + "%";
      var nextTipIdx = Math.min(tips.length - 1, Math.floor((pct / 100) * tips.length));
      if (nextTipIdx !== tipIdx && tipText) {
        tipIdx = nextTipIdx;
        tipText.textContent = tips[tipIdx];
      }
      if (pct >= 100) {
        clearInterval(timer);
        loadText.textContent = t("splashReady");
        setTimeout(function () {
          loaderWrap.classList.add("hidden");
          var hasRealAccount = state.account && state.account.type !== "guest";
          if (!hasRealAccount && authActions) {
            if (levelPill) levelPill.classList.add("hidden");
            authActions.classList.remove("hidden");
          } else {
            if (levelPill) levelPill.classList.remove("hidden");
            playBtn.classList.remove("hidden");
          }
        }, 200);
      }
    }, 145);

    playBtn.addEventListener("click", function () {
      splashActive = false;
      clearTimeout(trainStartTimer);
      clearInterval(trainLoopTimer);
      window.removeEventListener("resize", alignTrainToRails);
      SoundFX.stopTrain();
      SoundFX.good();
      if (state.soundOn && state.musicOn && !SoundFX.isMusicPlaying()) {
        SoundFX.startMusic(selectedMusicTrack);
      }
      document.documentElement.classList.remove("app-booting");
      splash.classList.add("exiting");
      var gameView = $("view-game");
      gameView.classList.remove("game-enter");
      void gameView.offsetWidth;
      gameView.classList.add("game-enter");
      setTimeout(function () {
        splash.classList.add("hidden");
        updateFloatingGiftUI();
        pendingAutoTourn = true;
        pendingAutoLb = true;
        if (!isVipActive()) {
          updateVipUI();
          $("modal-vip").classList.add("open");
          SoundFX.vipReveal();
        } else {
          maybeOpenAutoTournament();
        }
      }, 600);
    });
  }

  /* ===== Init ===== */
  // Rotate ambient background music track on every app launch (0 -> 1 -> 2 -> 0)
  var selectedMusicTrack = (state.lastMusicTrack + 1) % 8;
  state.lastMusicTrack = selectedMusicTrack;
  saveState();

  applySeason();
  applyLetterStyle(state.letterStyle);
  applyTranslations();
  updateHeader();
  loadLevel(getLangProg().currentLevelIdx, false);
  drawSpinWheel();
  /* ===== Internet Connection Requirement ===== */
  function updateOfflineOverlay() {
    var ov = $("offline-overlay");
    if (!ov) return;
    var online = navigator.onLine !== false;
    ov.classList.toggle("open", !online);
    if (!online) {
      if (state.lang === "en") {
        setText("offline-title", "Internet Required");
        setText("offline-text", "Please connect to the internet to continue playing.");
        setText("btn-retry-internet", "Retry");
      } else if (state.lang === "ru") {
        setText("offline-title", "Требуется интернет");
        setText("offline-text", "Подключитесь к интернету, чтобы продолжить игру.");
        setText("btn-retry-internet", "Повторить");
      } else {
        setText("offline-title", "Internet talab qilinadi");
        setText("offline-text", "O‘yinni davom ettirish uchun internetga ulaning.");
        setText("btn-retry-internet", "Qayta tekshirish");
      }
    }
  }
  window.addEventListener("online", updateOfflineOverlay);
  window.addEventListener("offline", updateOfflineOverlay);
  if ($("btn-retry-internet")) {
    $("btn-retry-internet").addEventListener("click", function () {
      updateOfflineOverlay();
      if (navigator.onLine === false) {
        SoundFX.bad();
      } else {
        SoundFX.good();
        if (state.account && state.account.type === "google" && state.account.uid && typeof restoreCloudProfile === "function") {
          restoreCloudProfile(state.account.uid);
        }
      }
    });
  }
  updateOfflineOverlay();

  renderDailyRewards();
  initSplashScreen();
  if (state.account && state.account.type === "google" && state.account.uid && window.WoWFirebase && window.WoWFirebase.isReady()) {
    if (typeof window.WoWFirebase.setUid === "function") window.WoWFirebase.setUid(state.account.uid);
    restoreCloudProfile(state.account.uid);
  }
})();
