import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const paquete = JSON.parse(readFileSync('./package.json', 'utf8')) as {
  version: string;
};
const VERSION = paquete.version;

// Publica /version.json con la versión compilada, para avisar de versiones nuevas.
function versionJson(): Plugin {
  return {
    name: 'version-json',
    apply: 'build',
    closeBundle() {
      mkdirSync('dist', { recursive: true });
      writeFileSync('dist/version.json', JSON.stringify({ version: VERSION }));
    },
  };
}

const ruta = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  define: { __VERSION_APP__: JSON.stringify(VERSION) },
  resolve: {
    alias: {
      '@shared': ruta('./shared'),
      '@common': ruta('./src/app/common'),
      '@components': ruta('./src/app/components'),
      '@layout': ruta('./src/app/layout'),
      '@modules': ruta('./src/app/modules'),
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icono.svg'],
      manifest: {
        name: 'Generador de rutas UTCD',
        short_name: 'Rutas',
        lang: 'es',
        start_url: '/',
        display: 'standalone',
        background_color: '#f8fafc',
        theme_color: '#0f766e',
        icons: [
          { src: '/icono.svg', sizes: 'any', type: 'image/svg+xml' },
          { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/],
        runtimeCaching: [],
      },
    }),
    versionJson(),
  ],
  server: {
    proxy: { '/api': 'http://localhost:8788' },
  },
});
