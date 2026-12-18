#!/usr/bin/env node
/**
 * 資料檔 JSON Schema 驗證（CI 必跑；對應 AGENTS.md「資料檔以 JSON Schema 驗證並納入 CI」）
 *
 * 驗證：
 *   1. data/structures.json          ↔ schemas/structure.schema.json
 *   2. assets/models/manifest.json   ↔ schemas/manifest.schema.json
 *   3. data/fascia-lines.json        ↔ schemas/fascia-line.schema.json（存在才驗）
 *      data/scan-routes.json         ↔ schemas/scan-route.schema.json（存在才驗）
 *   4. 交叉一致性：structures.json 的 mesh 檔名必須出現在 manifest；
 *      manifest 的 structure_ids 必須都存在於 structures.json；
 *      id 重複檢查；adjacent_ids / parent_id 參照檢查。
 *   5. 模型總量（NFR-03）：manifest bytes 總和 ≤ 60 MB。
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);

let failures = 0;
const fail = (msg) => { console.error(`  ✗ ${msg}`); failures++; };

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function validate(name, dataPath, schemaPath) {
  if (!existsSync(dataPath)) {
    fail(`${name}：檔案不存在（${dataPath}）`);
    return null;
  }
  const schema = loadJson(schemaPath);
  const validateFn = ajv.compile(schema);
  const data = loadJson(dataPath);
  if (!validateFn(data)) {
    for (const err of validateFn.errors ?? []) {
      fail(`${name}${err.instancePath} ${err.message}`);
    }
    return null;
  }
  console.log(`✓ ${name} 通過 ${schemaPath.split(/[\\/]/).pop()}`);
  return data;
}

console.log('== JSON Schema 驗證 ==');
const structuresDoc = validate(
  'data/structures.json',
  join(repoRoot, 'data', 'structures.json'),
  join(repoRoot, 'schemas', 'structure.schema.json'),
);
const manifest = validate(
  'assets/models/manifest.json',
  join(repoRoot, 'assets', 'models', 'manifest.json'),
  join(repoRoot, 'schemas', 'manifest.schema.json'),
);
let fasciaLinesDoc = null;
if (existsSync(join(repoRoot, 'data', 'fascia-lines.json'))) {
  fasciaLinesDoc = validate(
    'data/fascia-lines.json',
    join(repoRoot, 'data', 'fascia-lines.json'),
    join(repoRoot, 'schemas', 'fascia-line.schema.json'),
  );
} else {
  console.log('– data/fascia-lines.json 尚未建立（階段 3 產出），跳過');
}
let scanRoutesDoc = null;
if (existsSync(join(repoRoot, 'data', 'scan-routes.json'))) {
  scanRoutesDoc = validate(
    'data/scan-routes.json',
    join(repoRoot, 'data', 'scan-routes.json'),
    join(repoRoot, 'schemas', 'scan-route.schema.json'),
  );
} else {
  console.log('– data/scan-routes.json 尚未建立（階段 4 產出），跳過');
}
let posesDoc = null;
if (existsSync(join(repoRoot, 'data', 'poses.json'))) {
  posesDoc = validate(
    'data/poses.json',
    join(repoRoot, 'data', 'poses.json'),
    join(repoRoot, 'schemas', 'pose.schema.json'),
  );
} else {
  console.log('– data/poses.json 尚未建立（階段 5 產出），跳過');
}

if (structuresDoc && manifest) {
  console.log('== 交叉一致性 ==');
  const structures = structuresDoc.structures;
  const byId = new Map();
  let dup = 0;
  for (const s of structures) {
    if (byId.has(s.id)) { fail(`結構 id 重複：${s.id}`); dup++; }
    byId.set(s.id, s);
  }
  if (dup === 0) console.log(`✓ ${structures.length} 個結構 id 無重複`);

  const manifestIds = new Set(manifest.files.flatMap((f) => f.structure_ids));
  for (const f of manifest.files) {
    for (const id of f.structure_ids) {
      if (!byId.has(id)) fail(`manifest 引用了不存在的結構：${id}（${f.path}）`);
    }
  }
  let meshMissing = 0;
  for (const s of structures) {
    const glb = s.mesh.split('#')[0];
    if (!manifest.files.some((f) => f.path === glb)) {
      fail(`結構 ${s.id} 的 mesh 檔 ${glb} 不在 manifest`);
      meshMissing++;
    }
    if (s.mesh.split('#')[1] !== s.id) {
      fail(`結構 ${s.id} 的 mesh 節點名稱不等於 id：${s.mesh}`);
      meshMissing++;
    }
    if (!manifestIds.has(s.id)) {
      fail(`結構 ${s.id} 未列於任何 manifest 檔案的 structure_ids`);
      meshMissing++;
    }
  }
  if (meshMissing === 0) console.log('✓ structures ↔ manifest 對應完整');

  let refBad = 0;
  for (const s of structures) {
    if (s.parent_id && !byId.has(s.parent_id)) { fail(`${s.id} parent_id 不存在：${s.parent_id}`); refBad++; }
    for (const a of s.adjacent_ids ?? []) {
      if (!byId.has(a)) { fail(`${s.id} adjacent_ids 不存在：${a}`); refBad++; }
    }
  }
  if (refBad === 0) console.log('✓ parent_id / adjacent_ids 參照皆有效');

  const totalBytes = manifest.files.reduce((sum, f) => sum + f.bytes, 0);
  const limit = 60 * 1024 * 1024;
  console.log(`✓ 模型總量 ${(totalBytes / 1024).toFixed(1)} KB / 60 MB（NFR-03）`);
  if (totalBytes > limit) fail(`模型總量超過 NFR-03 上限 60MB：${totalBytes}`);
}

if (fasciaLinesDoc && structuresDoc) {
  console.log('== 筋膜線交叉一致性 ==');
  const byId = new Map(structuresDoc.structures.map((s) => [s.id, s]));
  let lineBad = 0;
  const lineIds = new Set();
  for (const line of fasciaLinesDoc.lines) {
    if (lineIds.has(line.id)) { fail(`筋膜線 id 重複：${line.id}`); lineBad++; }
    lineIds.add(line.id);
    line.anchors.forEach((a, i) => {
      if (!byId.has(a.structure_id)) {
        fail(`${line.id} 錨點 ${i+1} 參考不存在的結構：${a.structure_id}`);
        lineBad++;
      }
      if (a.position.some((v) => !Number.isFinite(v))) {
        fail(`${line.id} 錨點 ${i+1} 座標非有限值`);
        lineBad++;
      }
      if (i < line.anchors.length - 1 && !a.evidence_to_next) {
        fail(`${line.id} 錨點 ${i+1} 缺少 evidence_to_next（每段連接都需標註）`);
        lineBad++;
      }
      if (i === line.anchors.length - 1 && a.evidence_to_next) {
        fail(`${line.id} 最後錨點不應有 evidence_to_next`);
        lineBad++;
      }
    });
  }
  if (lineBad === 0) {
    console.log(
      `✓ ${fasciaLinesDoc.lines.length} 條筋膜線：id 無重複、錨點結構皆存在、逐段實證標註完整`,
    );
  }
}

if (scanRoutesDoc && structuresDoc) {
  console.log('== 掃描路線交叉一致性 ==');
  const byId = new Set(structuresDoc.structures.map((s) => s.id));
  let routeBad = 0;
  const routeIds = new Set();
  for (const route of scanRoutesDoc.routes) {
    if (routeIds.has(route.id)) { fail(`掃描路線 id 重複：${route.id}`); routeBad++; }
    routeIds.add(route.id);
    for (const st of route.stations) {
      if (!byId.has(st.structure_id)) {
        fail(`${route.id} 站點參考不存在的結構：${st.structure_id}`);
        routeBad++;
      }
    }
  }
  if (routeBad === 0) {
    console.log(`✓ ${scanRoutesDoc.routes.length} 條掃描路線：id 無重複、站點結構皆存在`);
  }
}

if (posesDoc && structuresDoc) {
  console.log('== 姿勢交叉一致性 ==');
  const byId = new Set(structuresDoc.structures.map((s) => s.id));
  let poseBad = 0;
  const poseIds = new Set();
  for (const pose of posesDoc.poses) {
    if (poseIds.has(pose.id)) { fail(`姿勢 id 重複：${pose.id}`); poseBad++; }
    poseIds.add(pose.id);
    const seen = new Set();
    for (const tr of pose.transforms) {
      if (!byId.has(tr.structure_id)) {
        fail(`${pose.id} 引用不存在的結構：${tr.structure_id}`);
        poseBad++;
      }
      if (seen.has(tr.structure_id)) {
        fail(`${pose.id} 重複列出結構：${tr.structure_id}`);
        poseBad++;
      }
      seen.add(tr.structure_id);
      if (tr.pivot.length !== 3 || tr.pivot.some((v) => !Number.isFinite(v))) {
        fail(`${pose.id} 的 ${tr.structure_id} pivot 非有限值`);
        poseBad++;
      }
    }
  }
  if (posesDoc.poses.length < 3) {
    fail(`姿勢數 ${posesDoc.poses.length} < 3（FR-19）`);
    poseBad++;
  }
  if (poseBad === 0) {
    console.log(`✓ ${posesDoc.poses.length} 個姿勢：id 無重複、結構皆存在、樞紐有限`);
  }
}

if (failures > 0) {
  console.error(`\n驗證失敗：${failures} 項`);
  process.exit(1);
}
console.log('\n全部通過。');
