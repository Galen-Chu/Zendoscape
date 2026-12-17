/**
 * 步驟 6：Draco 壓縮＋產出 assets/models/manifest.json（asset-pipeline.md）
 *
 * 執行（Node ≥ 22；會經 npx 使用 @gltf-transform/cli，首次會下載）：
 *   node pipeline/compress/compress.mjs [--staging pipeline/staging] [--version v1.0.0]
 *
 * 輸入：pipeline/staging/{region}_{layer}.glb（由 pipeline/blender/export_glb.py 產出）
 * 輸出：assets/models/{region}_{layer}.glb（Draco 壓縮）
 *       assets/models/manifest.json（schemas/manifest.schema.json）
 *       pipeline/compress-report.csv（各檔壓縮前後大小）
 *
 * 注意：目前 repo 內的 assets/models 是開發示意模型（見 pipeline/README.md）。
 *       跑真實管線前請先確認要覆蓋它們。
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(new URL('../../', import.meta.url))));
const args = process.argv.slice(2);
const pick = (flag, def) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : def);
const STAGING = pick('--staging', 'pipeline/staging');
const VERSION = pick('--version', 'v1.0.0');
const OUT_DIR = join(repoRoot, 'assets', 'models');
const TOP_REGIONS = new Set(['head_neck', 'trunk', 'upper_limb', 'lower_limb']);
const LAYERS = new Set(['bone', 'muscle', 'nerve', 'fascia_shell']);

/** 讀 glb 的 JSON chunk（不需任何相依套件） */
function glbJsonChunk(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: 非 glb 檔`);
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
}

/** 取得每個節點名稱與三角面數（供 manifest.triangles / structure_ids） */
function inspectGlb(path) {
  const gltf = glbJsonChunk(path);
  const names = (gltf.nodes ?? []).map((n) => n.name).filter(Boolean);
  let triangles = 0;
  for (const mesh of gltf.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const idx = prim.indices;
      if (idx === undefined) {
        const posAcc = mesh.primitives[0].attributes.POSITION;
        triangles += gltf.accessors[posAcc].count / 3;
      } else {
        triangles += gltf.accessors[idx].count / 3;
      }
    }
  }
  return { names, triangles: Math.round(triangles) };
}

mkdirSync(OUT_DIR, { recursive: true });
const stagingDir = join(repoRoot, STAGING);
const files = readdirSync(stagingDir).filter((f) => f.endsWith('.glb'));
if (files.length === 0) {
  console.error(`找不到 ${STAGING}/*.glb。請先執行 pipeline/blender/export_glb.py。`);
  process.exit(1);
}

const report = ['file,bytes_before,bytes_after,triangles'];
const manifest = { version: VERSION, license: 'CC-BY-SA-4.0', files: [] };

for (const file of files) {
  const m = basename(file, '.glb').match(/^([a-z0-9_]+)_(bone|muscle|nerve|fascia_shell)$/);
  if (!m) {
    console.warn(`跳過（命名不符 {region}_{layer}.glb）：${file}`);
    continue;
  }
  const [, region, layer] = m;
  if (!TOP_REGIONS.has(region)) throw new Error(`${file}: region 不在四個部位內`);

  const src = join(stagingDir, file);
  const dst = join(OUT_DIR, file);
  const bytesBefore = statSync(src).size;

  // Draco 壓縮（gltf-transform：quantize 位置 14bit、法線 10bit、UV 12bit）
  execFileSync(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['--yes', '@gltf-transform/cli', 'draco', src, dst, '--method', 'default'],
    { stdio: 'inherit', shell: false },
  );

  const bytes = statSync(dst).size;
  const { names, triangles } = inspectGlb(dst);
  manifest.files.push({ path: file, region, layer, bytes, triangles, structure_ids: names });
  report.push(`${file},${bytesBefore},${bytes},${triangles}`);
}

writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(join(repoRoot, 'pipeline', 'compress-report.csv'), report.join('\n') + '\n');

const total = manifest.files.reduce((s, f) => s + f.bytes, 0);
console.log(`manifest：${manifest.files.length} 檔 / ${(total / 1024 / 1024).toFixed(1)} MB → assets/models/manifest.json`);
if (total > 60 * 1024 * 1024) {
  console.error('❌ 超過 NFR-03 的 60 MB 上限，請回到步驟 4 加強減面。');
  process.exit(1);
}

// 記錄內容雜湊，讓管線可重複驗證（同輸入→同輸出）
const digest = createHash('sha256')
  .update(manifest.files.map((f) => `${f.path}:${f.bytes}`).join('|'))
  .digest('hex')
  .slice(0, 16);
console.log(`內容指紋：${digest}`);
