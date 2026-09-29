// Three.js konsol çıktısını susturur (bilgi ve uyarılar hiç gösterilmez).
// Hatalar yalnızca geliştirme modunda görünür (shader derleme hataları vb. için).
// main.js'te ilk içe aktarılan modül olmalı ki renderer oluşmadan önce devreye girsin.
import { setConsoleFunction } from 'three';

setConsoleFunction((type, message, ...params) => {
  if (type === 'error' && import.meta.env?.DEV) console.error(message, ...params);
});

// Three.js'in bıraktığı sürüm global'ini de kaldır
if (typeof window !== 'undefined') delete window.__THREE__;
