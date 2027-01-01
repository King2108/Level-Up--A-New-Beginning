import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const versionCode = Number(process.env.VITE_APP_VERSION_CODE || process.env.GITHUB_RUN_NUMBER || 1) || 1;
  const appVersion = process.env.VITE_APP_VERSION || `1.0.${versionCode}`;
  const builtAt = new Date().toISOString();
  const buildId =
    process.env.VITE_APP_BUILD_ID ||
    `${appVersion}-${process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : Date.now().toString(36)}`;
  const updateManifestUrl = (process.env.VITE_UPDATE_MANIFEST_URL || '').trim();
  const buildMeta = {
    version: appVersion,
    versionCode,
    buildId,
    builtAt,
    updateManifestUrl,
  };

  return {
    define: {
      __LEVELUP_BUILD__: JSON.stringify(buildMeta),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'LEVEL UP — Personal Development Ecosystem',
          short_name: 'LEVEL UP',
          description:
            'Personal development ecosystem for study, GATE prep, reading, running, gym, planning, AI coaching, and private health tracking.',
          theme_color: '#08090C',
          background_color: '#08090C',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          globIgnores: ['**/version.json', '**/mediapipe/**', '**/ocr/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /\/version\.json$/],
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/ocr\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'levelup-offline-ocr-cache',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\/mediapipe\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'mediapipe-pose-cache',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 180 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/(cdn\.jsdelivr\.net\/npm\/@mediapipe|storage\.googleapis\.com\/mediapipe-models)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'mediapipe-cdn-pose-cache',
                expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 180 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      {
        name: 'emit-version-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          const manifestPayload = {
            version: appVersion,
            versionCode,
            buildId,
            builtAt,
            releaseNotes: 'Performance improvements, fixes, and latest features.',
            apkUrl: process.env.VITE_APK_DOWNLOAD_URL || undefined,
          };
          fs.writeFileSync(
            path.join(distDir, 'version.json'),
            JSON.stringify(manifestPayload, null, 2),
            'utf8'
          );
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          // Never bundle chat attachment screenshots into production web or Android APK builds
          const aistudioAssets = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(aistudioAssets)) {
            fs.rmSync(aistudioAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
