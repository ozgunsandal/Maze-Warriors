// Kalıcı ayar ve ilerleme deposu (dil, ayarlar, ses tercihleri, Hangar ilerlemesi).
//
// Varsayılan: tarayıcının localStorage'ı. Playgama build'inde Bridge storage kullanılır:
// Playgama oyuncu verisinin doğrudan localStorage'a yazılmasını yasaklar (bulut kayıtlarına
// ulaşmaz). Bridge okuması asenkron olduğundan değerler açılışta bir kez belleğe alınır,
// oyun kodu eşzamanlı okur; yazmalar kısa bir gecikmeyle tek çağrıda toplu gönderilir.

export const STORE_KEYS = ['mw.garage', 'mw.lang', 'mw.settings', 'mw.sfx', 'mw.music'];

const cache = new Map();
let bridgeStorage = null; // Playgama Bridge storage modülü (varsa)
const dirty = new Set();
let flushTimer = null;

function localGet(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function localSet(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* depolama yok: değer bu oturumda bellekte kalır */ }
}

function flush() {
  clearTimeout(flushTimer);
  flushTimer = null;
  if (!bridgeStorage || !dirty.size) return;
  const keys = [...dirty];
  dirty.clear();
  const sets = keys.filter((k) => cache.has(k));
  const dels = keys.filter((k) => !cache.has(k));
  try {
    if (sets.length) bridgeStorage.set(sets, sets.map((k) => cache.get(k)))?.catch?.(() => {});
    if (dels.length) bridgeStorage.delete(dels)?.catch?.(() => {});
  } catch { /* kayıt başarısız: bir sonraki yazmada yeniden denenir */ }
}

export const store = {
  // Yerel depoyu ya da (verilirse) Bridge storage'ı belleğe yükler. Oyun başlamadan çağrılır.
  async init(bridge = null) {
    cache.clear();
    if (bridge?.storage) {
      try {
        const values = await bridge.storage.get(STORE_KEYS, false);
        bridgeStorage = bridge.storage;
        STORE_KEYS.forEach((k, i) => {
          if (values?.[i] != null) cache.set(k, String(values[i]));
        });
        return;
      } catch {
        bridgeStorage = null; // Bridge kaydı açılamadı: yerel depoya düş
      }
    }
    for (const k of STORE_KEYS) {
      const v = localGet(k);
      if (v != null) cache.set(k, v);
    }
  },

  get(key) {
    return cache.has(key) ? cache.get(key) : localGetFallback(key);
  },

  set(key, value) {
    const v = value == null ? null : String(value);
    if (v === null) cache.delete(key);
    else cache.set(key, v);
    if (bridgeStorage) {
      dirty.add(key);
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, 250);
    } else {
      localSet(key, v);
    }
  },

  // Bekleyen yazmaları hemen gönderir (sayfa gizlenirken / kapanırken)
  flush,
};

// init() çağrılmadan okunursa (headless araçlar) yerel depoya bak
function localGetFallback(key) {
  return bridgeStorage ? null : localGet(key);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
}
