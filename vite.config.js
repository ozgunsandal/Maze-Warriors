import { defineConfig } from 'vite';

// Hedef portal build modundan gelir:
//   npm run build      → kendi sitemiz (reklamsız, "More Games" var)      → dist/
//   npm run build:gd   → GameDistribution SDK'sı                          → dist-gd/
//   npm run build:y8   → Y8 SDK'sı                                        → dist-y8/
const PORTALS = ['gd', 'y8'];

// Portal build'lerinde bulunmaması gereken, dışarı giden bağlantı izleri
const FORBIDDEN = [
  { re: /happykidgames/i, why: 'More Games adresi' },
  { re: /more-?games/i, why: 'More Games butonu' },
  { re: /<a\s[^>]*href=["']https?:/i, why: 'dış bağlantı (<a href>)' },
  { re: /window\.open\s*\(/, why: 'window.open' },
  { re: /fonts\.(googleapis|gstatic)\.com/, why: 'Google Fonts (yazı tipleri oyuna gömülü olmalı)' },
];

export default defineConfig(({ mode }) => {
  const portal = PORTALS.includes(mode) ? mode : 'none';
  return {
    // Portallar oyunu bir alt klasörden sunar (ör. html5.gamedistribution.com/<id>/): göreli yollar şart
    base: './',
    define: {
      'import.meta.env.VITE_PORTAL': JSON.stringify(portal),
    },
    build: {
      outDir: portal === 'none' ? 'dist' : `dist-${portal}`,
      emptyOutDir: true,
    },
    plugins: [
      {
        // Güvenlik ağı: portal build'inde dışarı giden bağlantı izi kalırsa build'i durdur
        name: 'no-outgoing-links',
        apply: 'build',
        generateBundle(_, bundle) {
          if (portal === 'none') return;
          for (const [file, out] of Object.entries(bundle)) {
            const code = out.type === 'chunk' ? out.code : String(out.source);
            for (const f of FORBIDDEN) {
              if (f.re.test(code)) this.error(`[${portal}] ${file} içinde ${f.why} bulundu: portal build'i dış bağlantı içeremez.`);
            }
          }
        },
      },
    ],
  };
});
