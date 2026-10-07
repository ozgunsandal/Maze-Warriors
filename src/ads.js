// Portal reklam katmanı: GameDistribution (gd), Y8 (y8) ve Playgama (playgama, Bridge SDK).
// Hedef portal build sırasında VITE_PORTAL ile seçilir (npm run build:gd / build:y8 / build:playgama);
// her portal yalnızca kendi SDK'sını yükler. Portal yoksa (geliştirme, kendi sitemiz) reklam gösterilmez.
//
// Playgama farkları: oyun başında (Deploy) reklam yok, yalnızca doğal molalarda geçiş reklamı;
// platformun ses/duraklatma istekleri dinlenir; menü hazır olunca 'game_ready' gönderilir.
//
// Yerleşim (GD ve Y8 inceleme kuralları):
//  - Preroll: oynat butonunda (menüdeki "Deploy"), oyun başlamadan önce  → ads.show('start')
//  - Midroll: oyun dışı butonlarda (Tekrar savaş / Yeniden konuşlan)       → ads.show('next')
//             ve menüye dönüşte (Karargâha dön)                            → ads.show('browse')
//  - Reklamlar yalnızca kullanıcı tıklamasıyla, oyun oynanmıyorken çağrılır.
//  - Reklam boyunca oyun durur ve ses tamamen kapanır (onPause / onResume).
//  - Reklam çıkmazsa (engelleyici, frekans sınırı, SDK hatası) oyun beklemeden devam eder.

// Geliştirme modunda ?ads=mock ile sahte reklamlar (garaj kilit açma akışını test etmek için).
// import.meta.env.DEV üretim build'lerinde false olduğundan bu yol build'e girmez.
const MOCK = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ads') === 'mock';
const PORTAL = MOCK ? 'mock' : import.meta.env.VITE_PORTAL || 'none';

const GD_GAME_ID = 'a9b2ba3469e742449ab303618528ad39';
const Y8_APP_ID = '6abc3421d76b3115c87f4d4a';
const Y8_GAME_ID = '285233';
const PLAYGAMA_BRIDGE_URL = 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';

// Reklam hiç başlamazsa bu süre sonunda oyuna dönülür (ms)
const START_TIMEOUT = 8000;

let hooks = { onPause() {}, onResume() {}, onPlatformAudio() {}, onPlatformPause() {} };
let adPlaying = false; // reklam ekranda (oyun durdurulmuş, ses kapalı)
let pending = null; // bekleyen reklam isteğinin bitiş fonksiyonu
let y8Sdk = null;
let rewardEarned = false; // GD: SDK_REWARDED_WATCH_COMPLETE geldi mi
let pg = null; // Playgama Bridge (başlatıldıktan sonra)
let pgPaused = false; // platform oyunu duraklattı mı
const pgAdListener = { interstitial: null, rewarded: null };

function beginAd() {
  if (adPlaying) return;
  adPlaying = true;
  hooks.onPause();
}

function endAd() {
  if (!adPlaying) return;
  adPlaying = false;
  hooks.onResume();
}

function loadScript(src, id) {
  if (document.getElementById(id)) return;
  const s = document.createElement('script');
  s.id = id;
  s.src = src;
  s.async = true;
  document.head.appendChild(s);
}

// ---------- GameDistribution ----------

function initGD() {
  window.GD_OPTIONS = {
    gameId: GD_GAME_ID,
    onEvent(event) {
      switch (event.name) {
        case 'SDK_GAME_PAUSE': // reklam başlıyor: oyunu durdur, sesi kapat
          beginAd();
          break;
        case 'SDK_GAME_START': // reklam bitti: oyuna dön
          endAd();
          pending?.();
          break;
        case 'SDK_REWARDED_WATCH_COMPLETE': // ödüllü reklam sonuna kadar izlendi
          rewardEarned = true;
          break;
        case 'SDK_READY':
          preloadRewardedGD();
          break;
      }
    },
  };
  loadScript('https://html5.api.gamedistribution.com/main.min.js', 'gamedistribution-jssdk');
}

function showGD() {
  const sdk = window.gdsdk;
  if (!sdk || typeof sdk.showAd !== 'function') return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      resolve();
    };
    pending = finish;
    // reklam hiç başlamazsa (dolgu yok, engelleyici) beklemeden devam et
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      sdk.showAd().then(finish, finish);
    } catch {
      finish();
    }
  });
}

function preloadRewardedGD() {
  try {
    window.gdsdk?.preloadAd?.('rewarded')?.catch?.(() => {});
  } catch { /* ödüllü reklam şu an yok */ }
}

// Ödüllü reklam: { granted, reason } — reason: 'unavailable' | 'dismissed'
function showRewardedGD() {
  const sdk = window.gdsdk;
  if (!sdk || typeof sdk.showAd !== 'function') return Promise.resolve({ granted: false, reason: 'unavailable' });
  return new Promise((resolve) => {
    rewardEarned = false;
    let started = false;
    const finish = (failed) => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      const granted = rewardEarned;
      rewardEarned = false;
      preloadRewardedGD();
      resolve({ granted, reason: granted ? null : started || !failed ? 'dismissed' : 'unavailable' });
    };
    pending = finish;
    const timer = setTimeout(() => {
      if (!adPlaying) finish(true);
    }, START_TIMEOUT);
    const watch = setInterval(() => {
      if (adPlaying) started = true;
      if (!pending) clearInterval(watch);
    }, 100);
    try {
      sdk.showAd('rewarded').then(() => finish(false), () => finish(true));
    } catch {
      finish(true);
    }
  });
}

// ---------- Y8 ----------

function initY8() {
  window.addEventListener(
    'y8sdk.ready',
    () => {
      y8Sdk = window.y8.sdk();
      y8Sdk.init(
        { appId: Y8_APP_ID, autoLogin: true },
        { gameId: Y8_GAME_ID, preloadAdBreaks: 'on', sound: 'on', onReady: () => {} },
      );
      y8Sdk.onAuth(() => {});
    },
    { once: true },
  );
  loadScript('https://cdn.y8.com/minimal-sdk/2-0/y8.min.js', 'y8-minimal-sdk');
  // SDK betiği bizden önce yüklendiyse hazır olayını yeniden tetikle
  if (window.y8 && window.y8.emitReadyEvent) window.y8.emitReadyEvent();
}

function showY8(type, name) {
  if (!y8Sdk) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      resolve();
    };
    pending = finish;
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      const p = y8Sdk.showAd({
        type,
        name,
        beforeAd: beginAd, // oyunu durdur + sesi kapat
        afterAd: endAd, // oyuna dön + sesi aç
        // viewed / dismissed / frequencyCapped / noAdPreloaded / notReady / timeout / error ...
        adBreakDone: finish,
      });
      p?.catch?.(finish);
    } catch {
      finish();
    }
  });
}

function showRewardedY8(name) {
  if (!y8Sdk) return Promise.resolve({ granted: false, reason: 'unavailable' });
  return new Promise((resolve) => {
    let granted = false;
    let offered = false;
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      clearTimeout(timer);
      endAd();
      resolve({ granted, reason: granted ? null : offered ? 'dismissed' : 'unavailable' });
    };
    pending = finish;
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      const p = y8Sdk.showAd({
        type: 'reward',
        name,
        beforeAd: beginAd,
        afterAd: endAd,
        // oyuncu butona zaten bastı: reklamı hemen göster
        beforeReward: (showAdFn) => {
          offered = true;
          showAdFn();
        },
        adDismissed: () => {
          granted = false;
        },
        adViewed: () => {
          granted = true;
        },
        adBreakDone: finish,
      });
      p?.catch?.(finish);
    } catch {
      finish();
    }
  });
}

// ---------- Playgama (Bridge SDK) ----------

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function initPlaygama() {
  // Bridge betiği build sırasında <head>'e konur; yine de yoksa yükle
  if (!window.bridge) {
    await new Promise((resolve) => {
      loadScript(PLAYGAMA_BRIDGE_URL, 'playgama-bridge');
      const s = document.getElementById('playgama-bridge');
      s.addEventListener('load', resolve, { once: true });
      s.addEventListener('error', resolve, { once: true });
      setTimeout(resolve, 8000);
    });
  }
  if (!window.bridge) return null; // engellendi: reklamsız devam
  try {
    await withTimeout(window.bridge.initialize(), 10000);
  } catch {
    return null;
  }
  pg = window.bridge;
  const E = pg.EVENT_NAME;
  pg.advertisement.on(E.INTERSTITIAL_STATE_CHANGED, (state) => pgAdListener.interstitial?.(state));
  pg.advertisement.on(E.REWARDED_STATE_CHANGED, (state) => pgAdListener.rewarded?.(state));
  // platformun ses ve duraklatma istekleri (reklam, sekme değişimi, sistem duraklatması)
  hooks.onPlatformAudio(pg.platform.isAudioEnabled !== false);
  pg.platform.on(E.AUDIO_STATE_CHANGED, (enabled) => hooks.onPlatformAudio(!!enabled));
  const setPaused = (paused) => {
    pgPaused = !!paused;
    hooks.onPlatformPause(pgPaused);
  };
  if (pg.platform.isPaused) setPaused(true);
  pg.platform.on(E.PAUSE_STATE_CHANGED, setPaused);
  return pg;
}

// Geçiş reklamı: yalnızca doğal molalarda (Playgama'da oyun başında reklam yok)
function showPlaygama(type, name) {
  if (type === 'start' || !pg?.advertisement.isInterstitialSupported) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      pgAdListener.interstitial = null;
      clearTimeout(timer);
      endAd();
      resolve();
    };
    pending = finish;
    // 'failed': reklam yok ya da en az 60 sn aralık dolmadı → beklemeden devam
    pgAdListener.interstitial = (state) => {
      if (state === 'opened') beginAd();
      else if (state === 'closed' || state === 'failed') finish();
    };
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      pg.advertisement.showInterstitial(name);
    } catch {
      finish();
    }
  });
}

// Ödüllü reklam: ödül yalnızca 'rewarded' durumunda (kapatınca değil)
function showRewardedPlaygama(name) {
  if (!pg?.advertisement.isRewardedSupported) return Promise.resolve({ granted: false, reason: 'unavailable' });
  return new Promise((resolve) => {
    let granted = false;
    let opened = false;
    const finish = () => {
      if (pending !== finish) return;
      pending = null;
      pgAdListener.rewarded = null;
      clearTimeout(timer);
      endAd();
      resolve({ granted, reason: granted ? null : opened ? 'dismissed' : 'unavailable' });
    };
    pending = finish;
    pgAdListener.rewarded = (state) => {
      if (state === 'opened') {
        opened = true;
        beginAd();
      } else if (state === 'rewarded') granted = true;
      else if (state === 'closed' || state === 'failed') finish();
    };
    const timer = setTimeout(() => {
      if (!adPlaying) finish();
    }, START_TIMEOUT);
    try {
      pg.advertisement.showRewarded(name);
    } catch {
      finish();
    }
  });
}

// ---------- geliştirme: sahte reklam ----------

function showMock(kind) {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(0,0,0,.85);color:#fff;font:700 22px system-ui;text-align:center';
    let left = kind === 'reward' ? 3 : 2;
    const draw = () => {
      el.innerHTML = `MOCK ${kind.toUpperCase()} AD<br>${left}s<br><button id="mock-skip" style="margin-top:14px;font:600 14px system-ui;padding:6px 14px">skip</button>`;
      el.querySelector('#mock-skip').onclick = () => done(false);
    };
    const done = (watched) => {
      if (pending !== done) return;
      pending = null;
      clearInterval(iv);
      el.remove();
      endAd();
      resolve(kind === 'reward' ? { granted: watched, reason: watched ? null : 'dismissed' } : undefined);
    };
    pending = done;
    beginAd();
    document.body.appendChild(el);
    draw();
    const iv = setInterval(() => {
      left--;
      if (left <= 0) done(true);
      else draw();
    }, 1000);
  });
}

// ---------- ortak arayüz ----------

export const ads = {
  portal: PORTAL,
  enabled: PORTAL === 'gd' || PORTAL === 'y8' || PORTAL === 'playgama' || PORTAL === 'mock',

  get busy() {
    return pending !== null;
  },

  // reklam ekranda ya da platform oyunu duraklattı: oyun döngüsü durur
  get playing() {
    return adPlaying || pgPaused;
  },

  // Ödüllü reklam bu platformda var mı? (yoksa Hangar tankları ücretsiz açılır)
  get rewardedSupported() {
    if (PORTAL === 'playgama') return !!pg?.advertisement.isRewardedSupported;
    return this.enabled;
  },

  // SDK'yı yükler. Playgama'da Bridge başlatılana kadar bekler ve bridge'i döndürür
  // (kayıtlar Bridge storage'dan okunacağı için oyun ondan sonra başlar). Diğerlerinde hemen döner.
  async init(h) {
    hooks = { ...hooks, ...h };
    if (PORTAL === 'gd') initGD();
    else if (PORTAL === 'y8') initY8();
    else if (PORTAL === 'playgama') return initPlaygama();
    return null;
  },

  // Menü oynanabilir hale geldiğinde (ilk oynanabilir kare)
  // Platformun bildirdiği oyuncu dili (yalnızca Playgama), yoksa null
  get platformLanguage() {
    try {
      return pg?.platform.language || null;
    } catch {
      return null;
    }
  },

  gameReady() {
    try {
      pg?.platform.sendMessage('game_ready')?.catch?.(() => {});
    } catch { /* platform desteklemiyor */ }
  },

  // type: 'start' (preroll) | 'next' (midroll) | 'browse' (menüye dönüş)
  // Kullanıcı tıklamasının içinden çağrılmalı. Reklam bitince / gösterilemezse çözülür.
  show(type, name = type) {
    if (pending) return Promise.resolve(); // önceki reklam sürerken yeni istek yok
    if (PORTAL === 'gd') return showGD();
    if (PORTAL === 'y8') return showY8(type, name);
    if (PORTAL === 'playgama') return showPlaygama(type, name);
    if (PORTAL === 'mock') return showMock(type);
    return Promise.resolve();
  },

  // Ödüllü reklam. Kullanıcı tıklamasının içinden çağrılmalı.
  // Sonuç: { granted: true } yalnızca reklam sonuna kadar izlendiyse;
  // değilse reason: 'unavailable' (reklam yok) | 'dismissed' (erken kapatıldı).
  showRewarded(name = 'reward') {
    if (pending) return Promise.resolve({ granted: false, reason: 'unavailable' });
    if (PORTAL === 'gd') return showRewardedGD();
    if (PORTAL === 'y8') return showRewardedY8(name);
    if (PORTAL === 'playgama') return showRewardedPlaygama(name);
    if (PORTAL === 'mock') return showMock('reward');
    return Promise.resolve({ granted: false, reason: 'unavailable' });
  },
};
