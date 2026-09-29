import { defineConfig } from 'vite';

// Hedef portal build modundan gelir:
//   npm run build      → kendi sitemiz (reklamsız, "More Games" var)      → dist/
//   npm run build:gd   → GameDistribution SDK'sı                          → dist-gd/
//   npm run build:y8   → Y8 SDK'sı                                        → dist-y8/
const PORTALS = ['gd', 'y8'];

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
        // Portallar oyun içinde dış bağlantıya izin vermez: "More Games" bağlantılarını HTML'den çıkar
        name: 'strip-more-games',
        transformIndexHtml(html) {
          if (portal === 'none') return html;
          return html.replace(/\s*<!-- more-games -->[\s\S]*?<!-- \/more-games -->/g, '');
        },
      },
    ],
  };
});
