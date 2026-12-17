import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const appDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(appDir, '../..');

/**
 * 把 repo 層級的資料（data/、assets/models/、ATTRIBUTION.md）與 three 的
 * Draco 解碼器接進開發伺服器與建置產物——單一資料來源在 repo 根目錄（NFR-09）。
 */
function findDracoDir(): string {
  const candidates = [
    resolve(appDir, 'node_modules/three/examples/jsm/libs/draco/gltf'),
    resolve(repoRoot, 'node_modules/three/examples/jsm/libs/draco/gltf'),
  ];
  try {
    const require = createRequire(import.meta.url);
    const entry = require.resolve('three');
    candidates.unshift(resolve(dirname(entry), '../examples/jsm/libs/draco/gltf'));
  } catch {
    // 用其餘候選路徑
  }
  const hit = candidates.find(
    (c) => existsSync(join(c, 'draco_wasm_wrapper.js')) || existsSync(join(c, 'draco_decoder.wasm')),
  );
  if (!hit) throw new Error('找不到 three 的 Draco 解碼器（node_modules/three/examples/jsm/libs/draco/gltf）');
  return hit;
}

function repoAssets(): Plugin {
  const dataDir = resolve(repoRoot, 'data');
  const modelsDir = resolve(repoRoot, 'assets', 'models');
  const attribution = resolve(repoRoot, 'ATTRIBUTION.md');
  const dracoDir = findDracoDir();

  const mapUrl = (url: string): string | null => {
    const rel = decodeURIComponent(url.split('?')[0].replace(/^\//, ''));
    const candidates = [
      resolve(dataDir, rel.replace(/^data\//, '')),
      resolve(modelsDir, rel.replace(/^assets\/models\//, '')),
      resolve(dracoDir, rel.replace(/^draco\/gltf\//, '')),
      rel === 'ATTRIBUTION.md' ? attribution : null,
    ];
    for (const c of candidates) {
      if (c && existsSync(c) && statSync(c).isFile()) return c;
    }
    return null;
  };

  const collect = (dir: string, prefix: string): Array<[string, string]> => {
    const out: Array<[string, string]> = [];
    for (const name of readdirSync(dir)) {
      const abs = resolve(dir, name);
      if (statSync(abs).isDirectory()) out.push(...collect(abs, `${prefix}/${name}`));
      else out.push([`${prefix}/${name}`, abs]);
    }
    return out;
  };

  return {
    name: 'zendoscape-repo-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();
        const abs = mapUrl(req.url);
        if (!abs) return next();
        res.setHeader('Content-Type', contentType(abs));
        res.end(readFileSync(abs));
      });
    },
    buildStart() {
      const emit = (outPath: string, abs: string) => {
        this.emitFile({ type: 'asset', fileName: outPath, source: readFileSync(abs) });
      };
      for (const [outPath, abs] of collect(dataDir, 'data')) emit(outPath, abs);
      for (const [outPath, abs] of collect(modelsDir, 'assets/models')) emit(outPath, abs);
      for (const name of readdirSync(dracoDir)) {
        if (name.startsWith('draco_encoder')) continue; // 只需要解碼器
        emit(`draco/gltf/${name}`, resolve(dracoDir, name));
      }
      emit('ATTRIBUTION.md', attribution);
    },
  };
}

function contentType(abs: string): string {
  if (abs.endsWith('.json')) return 'application/json';
  if (abs.endsWith('.glb')) return 'model/gltf-binary';
  if (abs.endsWith('.wasm')) return 'application/wasm';
  if (abs.endsWith('.js')) return 'text/javascript';
  if (abs.endsWith('.md')) return 'text/markdown; charset=utf-8';
  return 'application/octet-stream';
}

export default defineConfig({
  plugins: [
    react(),
    repoAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Zendoscape 人體透視檢視器',
        short_name: 'Zendoscape',
        description: '3D 人體透視解剖檢視器：意象動作訓練與經驗解剖學',
        lang: 'zh-TW',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#0F2E38',
        theme_color: '#0F2E38',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}'],
        globIgnores: ['draco/**'], // Draco 解碼器由 runtime cache 處理（載入模型時才需要）
        navigateFallback: 'index.html',
        // 模型與資料採執行期快取：載入過的部位離線可用（NFR-05），不預快取全量
        runtimeCaching: [
          {
            urlPattern: /\/assets\/models\/.*\.glb$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'zendoscape-models',
              expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/data\/.*\.json$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'zendoscape-data',
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/draco\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'zendoscape-draco',
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
