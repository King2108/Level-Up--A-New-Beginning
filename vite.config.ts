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
          theme_color: '#090A0F',
          background_color: '#090A0F',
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
          globIgnores: ['**/version.json', '**/mediapipe/**', '**/assets/aistudio/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /\/version\.json$/],
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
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
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
              filter: (src) => !src.includes(`${path.sep}aistudio`) && !path.basename(src).startsWith('.'),
            });
          }
          // Never allow conversation/workspace attachments from public/assets/aistudio into dist or APKs
          if (fs.existsSync(distDir)) {
            const distAistudio = path.join(distDir, 'assets', 'aistudio');
            if (fs.existsSync(distAistudio)) {
              fs.rmSync(distAistudio, { recursive: true, force: true });
            }
          }
          // Ensure required MediaPipe vision WASM binaries exist in dist/mediapipe/wasm
          const mpSrcDir = path.resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
          const mpDistDir = path.resolve(distDir, 'mediapipe/wasm');
          if (fs.existsSync(distDir) && fs.existsSync(mpSrcDir)) {
            fs.mkdirSync(mpDistDir, { recursive: true });
            for (const name of [
              'vision_wasm_internal.js',
              'vision_wasm_internal.wasm',
              'vision_wasm_module_internal.js',
              'vision_wasm_module_internal.wasm',
            ]) {
              const s = path.join(mpSrcDir, name);
              const d = path.join(mpDistDir, name);
              if (fs.existsSync(s) && (!fs.existsSync(d) || fs.statSync(d).size !== fs.statSync(s).size)) {
                fs.copyFileSync(s, d);
              }
            }
          }
        },
      },
      {
        name: 'strip-aistudio-chat-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distChatAssets = path.resolve(import.meta.dirname, 'dist', 'assets', 'aistudio');
          if (fs.existsSync(distChatAssets)) {
            fs.rmSync(distChatAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('@mediapipe')) return 'vendor-mediapipe';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
