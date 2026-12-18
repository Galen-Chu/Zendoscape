#!/usr/bin/env node
/**
 * 開發用示意模型產生器（dev proxy models）
 *
 * 產出：
 *   - assets/models/{region}_{layer}.glb   開發用示意網格（EX-DEV- 節點）
 *   - assets/models/manifest.json          通過 schemas/manifest.schema.json
 *   - data/structures.json                 通過 schemas/structure.schema.json
 *   - apps/web/public/icons/*.png          PWA 圖示
 *
 * 這些模型是「幾何示意」：以簡單幾何形（球、膠囊、盒、環）擺出人形，
 * 只用於開發與驗收透視檢視、圖層、拾取等機制，不含任何真實解剖形狀
 * （NFR-06 的真實模型由 pipeline/blender/ + pipeline/compress/ 從
 * Z-Anatomy 產出後取代本產物）。
 *
 * 確定性：不輸出時間戳、排序固定，同輸入同輸出，可重複執行。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { deflateSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..');
const modelsDir = join(repoRoot, 'assets', 'models');
const dataDir = join(repoRoot, 'data');
const iconsDir = join(repoRoot, 'apps', 'web', 'public', 'icons');

// ---------------------------------------------------------------------------
// 向量與矩陣
// ---------------------------------------------------------------------------

function rotMatXYZ(rx, ry, rz) {
  // 以歐拉 XYZ（弧度）建立 3x3 旋轉矩陣（列主儲存 rows）
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) =>
    A.map((row) => row.map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
  return mul(mul(Rz, Ry), Rx);
}

function applyMat(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

// ---------------------------------------------------------------------------
// 幾何 primitives：回傳 { positions: number[][], normals: number[][], indices: number[] }
// ---------------------------------------------------------------------------

function buildGrid(uSeg, vSeg, fn) {
  // fn(u01, v01) -> [position, normal]
  const positions = [];
  const normals = [];
  const indices = [];
  for (let i = 0; i <= uSeg; i++) {
    for (let j = 0; j <= vSeg; j++) {
      const [p, n] = fn(i / uSeg, j / vSeg);
      positions.push(p);
      normals.push(n);
    }
  }
  const idx = (i, j) => i * (vSeg + 1) + j;
  for (let i = 0; i < uSeg; i++) {
    for (let j = 0; j < vSeg; j++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  return { positions, normals, indices };
}

function spherePrimitive({ radius = 1, scale = [1, 1, 1], uSeg = 28, vSeg = 20 }) {
  const s2 = scale.map((s) => s * s);
  return buildGrid(uSeg, vSeg, (u, v) => {
    const phi = u * Math.PI * 2;
    const theta = v * Math.PI;
    const dir = [
      Math.sin(theta) * Math.cos(phi),
      Math.cos(theta),
      Math.sin(theta) * Math.sin(phi),
    ];
    const p = [dir[0] * radius * scale[0], dir[1] * radius * scale[1], dir[2] * radius * scale[2]];
    // 非等向縮放的 法線 = normalize(dir / s^2)
    const n = normalize([dir[0] / s2[0], dir[1] / s2[1], dir[2] / s2[2]]);
    return [p, n];
  });
}

function capsulePrimitive({ radius = 1, length = 1, uSeg = 24, vSeg = 14 }) {
  // 沿 Y 軸：上半球 + 圓柱 + 下半球，length 為圓柱段長
  return buildGrid(uSeg, vSeg, (u, v) => {
    const phi = u * Math.PI * 2;
    // v: 0(下極) -> 1(上極)，中段為圓柱
    const t = v * (Math.PI + (length / radius)) ;
    let y, r, ny;
    const cylAngle = length / radius;
    if (t <= Math.PI / 2) {
      const th = -Math.PI / 2 + t; // -90..0（下半球）
      ny = Math.sin(th);
      y = -length / 2 + radius * ny;
      r = radius * Math.cos(th);
    } else if (t >= Math.PI / 2 + cylAngle) {
      const th = t - cylAngle - Math.PI / 2; // 0..90（上半球）
      ny = Math.sin(th);
      y = length / 2 + radius * ny;
      r = radius * Math.cos(th);
    } else {
      ny = 0;
      y = -length / 2 + radius * 0 + (t - Math.PI / 2) * radius;
      r = radius;
    }
    const p = [r * Math.cos(phi), y, r * Math.sin(phi)];
    const n = [Math.cos(phi) * Math.sqrt(1 - ny * ny), ny, Math.sin(phi) * Math.sqrt(1 - ny * ny)];
    return [p, normalize(n)];
  });
}

function boxPrimitive({ size = [1, 1, 1] }) {
  const [x, y, z] = size.map((s) => s / 2);
  const faces = [
    { n: [0, 0, 1], c: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
    { n: [0, 0, -1], c: [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]] },
    { n: [1, 0, 0], c: [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]] },
    { n: [-1, 0, 0], c: [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]] },
    { n: [0, 1, 0], c: [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]] },
    { n: [0, -1, 0], c: [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]] },
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    f.c.forEach((p) => positions.push(p));
    for (let k = 0; k < 4; k++) normals.push(f.n);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return { positions, normals, indices };
}

function torusPrimitive({ major = 1, minor = 0.2, arc = Math.PI * 2, uSeg = 36, vSeg = 14 }) {
  // 環面在 XZ 平面（Y 為軸），u 沿主環由 0..arc，v 繞管
  return buildGrid(uSeg, vSeg, (u, v) => {
    const a = u * arc;
    const b = v * Math.PI * 2;
    const R = major + minor * Math.cos(b);
    const p = [R * Math.cos(a), minor * Math.sin(b), R * Math.sin(a)];
    const n = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)];
    return [p, n];
  });
}

function transformGeom(geom, { position = [0, 0, 0], rotation = [0, 0, 0] }) {
  const m = rotMatXYZ(rotation[0], rotation[1], rotation[2]);
  return {
    positions: geom.positions.map((p) => {
      const r = applyMat(m, p);
      return [r[0] + position[0], r[1] + position[1], r[2] + position[2]];
    }),
    normals: geom.normals.map((n) => normalize(applyMat(m, n))),
    indices: geom.indices,
  };
}

// ---------------------------------------------------------------------------
// 階段 3（FR-13）幾何：包絡 loft 筋膜殼、取樣與合併
// ---------------------------------------------------------------------------

/** 把三角形網格以重心細分取樣成密集點雲（包絡計算用；box 只有角點，必須細分） */
function sampleGeom(geom, step = 0.02) {
  const positions = [];
  const normals = [];
  for (let t = 0; t < geom.indices.length; t += 3) {
    const ia = geom.indices[t], ib = geom.indices[t + 1], ic = geom.indices[t + 2];
    const A = geom.positions[ia], B = geom.positions[ib], C = geom.positions[ic];
    const na = geom.normals[ia], nb = geom.normals[ib], nc = geom.normals[ic];
    const edge = Math.max(
      Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]),
      Math.hypot(B[0] - C[0], B[1] - C[1], B[2] - C[2]),
      Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]),
    );
    const n = Math.max(1, Math.ceil(edge / step));
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const a = i / n, b = j / n, c = 1 - a - b;
        positions.push([
          A[0] * a + B[0] * b + C[0] * c,
          A[1] * a + B[1] * b + C[1] * c,
          A[2] * a + B[2] * b + C[2] * c,
        ]);
        normals.push(normalize([
          na[0] * a + nb[0] * b + nc[0] * c,
          na[1] * a + nb[1] * b + nc[1] * c,
          na[2] * a + nb[2] * b + nc[2] * c,
        ]));
      }
    }
  }
  return { positions, normals };
}

/**
 * 包絡 loft 殼（FR-13）：對每個 y 切片，取來源幾何在 x 槽上的背/前側極值 z，
 * 內部缺口線性插補、端點以外延伸，再往法方向偏移 offset，織成網格。
 * 由於殼 = 包絡 + 偏移，構造上即在所有來源之外（不穿出或嵌入肌肉，FR-13）。
 */
function loftedShell(sourceGeoms, { yMin, yMax, slices = 14, xMin, xMax, bins = 28, side, offset }) {
  const dir = side === 'back' ? -1 : 1; // back：往 -z 偏；front：offset 正為往外、負為往內
  const sliceStep = (yMax - yMin) / (slices - 1);
  const band = sliceStep * 0.75 + 0.005;
  const rings = [];
  for (let si = 0; si < slices; si++) {
    const y = yMin + sliceStep * si;
    const best = new Array(bins).fill(null);
    for (const g of sourceGeoms) {
      for (const p of g.positions) {
        if (Math.abs(p[1] - y) > band) continue;
        if (p[0] < xMin || p[0] > xMax) continue;
        if (side === 'back' ? p[2] > 0.005 : p[2] < 0.005) continue; // 只取目標半側
        const bi = Math.min(bins - 1, Math.floor(((p[0] - xMin) / (xMax - xMin)) * bins));
        if (best[bi] === null) best[bi] = p[2];
        else best[bi] = side === 'back' ? Math.min(best[bi], p[2]) : Math.max(best[bi], p[2]);
      }
    }
    // 移動窗極值（3 槽）：消除 bin 邊界的鋸齒（如球面 x≈0 深點因浮點落到隔壁槽）；
    // 取鄰窗極值只會把包絡往外推，仍保守安全。
    const smoothed = best.map((_, j) => {
      let v = null;
      for (let k = Math.max(0, j - 1); k <= Math.min(bins - 1, j + 1); k++) {
        if (best[k] === null) continue;
        if (v === null) v = best[k];
        else v = side === 'back' ? Math.min(v, best[k]) : Math.max(v, best[k]);
      }
      return v;
    });
    // 內部缺口：以最近兩個有值槽線性插補；頭尾空槽：延伸端點值
    const first = smoothed.findIndex((v) => v !== null);
    if (first === -1) throw new Error(`loft 切片 y=${y.toFixed(3)} 完全沒有來源點`);
    let last = -1;
    for (let i = bins - 1; i >= 0; i--) if (smoothed[i] !== null) { last = i; break; }
    for (let i = first; i <= last; i++) {
      if (smoothed[i] !== null) continue;
      let l = i - 1;
      while (smoothed[l] === null) l--;
      let r = i + 1;
      while (smoothed[r] === null) r++;
      const t = (i - l) / (r - l);
      smoothed[i] = smoothed[l] * (1 - t) + smoothed[r] * t;
    }
    for (let i = 0; i < first; i++) smoothed[i] = smoothed[first];
    for (let i = last + 1; i < bins; i++) smoothed[i] = smoothed[last];
    rings.push(smoothed.map((z, bi) => [xMin + ((bi + 0.5) / bins) * (xMax - xMin), y, z + dir * offset]));
  }
  // 法線：以相鄰槽的 z 斜率近似（back：(slope,0,-1)；front：(-slope,0,1)）
  const positions = [];
  const normals = [];
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < bins; j++) {
      positions.push(rings[i][j]);
      const zL = rings[i][Math.max(0, j - 1)][2];
      const zR = rings[i][Math.min(bins - 1, j + 1)][2];
      const xL = xMin + ((Math.max(0, j - 1) + 0.5) / bins) * (xMax - xMin);
      const xR = xMin + ((Math.min(bins - 1, j + 1) + 0.5) / bins) * (xMax - xMin);
      const slope = (zR - zL) / (xR - xL || 1e-6);
      normals.push(side === 'back' ? normalize([slope, 0, -1]) : normalize([-slope, 0, 1]));
    }
  }
  const indices = [];
  const idx = (i, j) => i * bins + j;
  for (let i = 0; i < slices - 1; i++) {
    for (let j = 0; j < bins - 1; j++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }
  return { positions, normals, indices };
}

/** 合併多個幾何（如左右成對的中隔板成為單一結構） */
function mergedGeom(list) {
  const positions = [];
  const normals = [];
  const indices = [];
  let off = 0;
  for (const g of list) {
    positions.push(...g.positions);
    normals.push(...g.normals);
    for (const i of g.indices) indices.push(i + off);
    off += g.positions.length;
  }
  return { positions, normals, indices };
}

/** 頂點層級的最小距離（筋膜殼間隙自檢用；帶包圍盒快速排除）；回傳 [距離, 殼點, 來源點] */
function minVertexDistance(ga, gb, threshold) {
  const boxOf = (g) => {
    const mins = [Infinity, Infinity, Infinity];
    const maxs = [-Infinity, -Infinity, -Infinity];
    for (const p of g.positions)
      for (let k = 0; k < 3; k++) { mins[k] = Math.min(mins[k], p[k]); maxs[k] = Math.max(maxs[k], p[k]); }
    return { mins, maxs };
  };
  const A = boxOf(ga), B = boxOf(gb);
  for (let k = 0; k < 3; k++) {
    if (Math.max(A.mins[k] - B.maxs[k], B.mins[k] - A.maxs[k]) > threshold) return [Infinity, null, null];
  }
  let best = Infinity;
  let bestPair = [null, null];
  for (const p of ga.positions) {
    for (const q of gb.positions) {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (d < best) { best = d; bestPair = [p, q]; }
    }
  }
  return [best, bestPair[0], bestPair[1]];
}

// ---------------------------------------------------------------------------
// GLB 寫出（glTF 2.0，無材質、無貼圖；每結構一個 node，名稱＝結構 id）
// ---------------------------------------------------------------------------

function buildGlb(namedGeoms) {
  // namedGeoms: [{ name, geom }]
  const json = {
    asset: { version: '2.0', generator: 'zendoscape-dev-gen' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    buffers: [],
    bufferViews: [],
    accessors: [],
  };
  const chunks = []; // {byteOffset, byteLength} per bufferView
  let byteLength = 0;
  const pad4 = (n) => (n % 4 === 0 ? 0 : 4 - (n % 4));

  const addBufferView = (data, target) => {
    const pad = pad4(byteLength);
    if (pad) chunks.push(Buffer.alloc(pad));
    byteLength += pad;
    const view = { buffer: 0, byteOffset: byteLength, byteLength: data.length, target };
    json.bufferViews.push(view);
    chunks.push(data);
    byteLength += data.length;
    return json.bufferViews.length - 1;
  };

  const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);
  const u16 = (arr) => {
    if (arr.some((v) => v > 65535)) throw new Error('index overflows uint16');
    return Buffer.from(new Uint16Array(arr).buffer);
  };

  const addAccessor = (view, componentType, count, type, minMax) => {
    const acc = { bufferView: view, componentType, count, type };
    if (minMax) { acc.min = minMax.min; acc.max = minMax.max; }
    json.accessors.push(acc);
    return json.accessors.length - 1;
  };

  const added = [...namedGeoms].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const { name, geom } of added) {
    const flatPos = geom.positions.flat();
    const flatNor = geom.normals.flat();
    const vCount = geom.positions.length;
    const mins = [Infinity, Infinity, Infinity];
    const maxs = [-Infinity, -Infinity, -Infinity];
    for (const p of geom.positions) {
      for (let k = 0; k < 3; k++) {
        if (p[k] < mins[k]) mins[k] = p[k];
        if (p[k] > maxs[k]) maxs[k] = p[k];
      }
    }
    const posView = addBufferView(f32(flatPos), 34962);
    const norView = addBufferView(f32(flatNor), 34962);
    const idxView = addBufferView(u16(geom.indices), 34963);
    const posAcc = addAccessor(posView, 5126, vCount, 'VEC3', { min: mins, max: maxs });
    const norAcc = addAccessor(norView, 5126, vCount, 'VEC3');
    const idxAcc = addAccessor(idxView, 5123, geom.indices.length, 'SCALAR');
    json.meshes.push({
      primitives: [{ attributes: { POSITION: posAcc, NORMAL: norAcc }, indices: idxAcc }],
    });
    const nodeIdx = json.nodes.length;
    json.nodes.push({ name, mesh: json.meshes.length - 1 });
    json.scenes[0].nodes.push(nodeIdx);
  }

  const pad = pad4(byteLength);
  if (pad) { chunks.push(Buffer.alloc(pad)); byteLength += pad; }
  json.buffers.push({ byteLength });

  const jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = pad4(jsonBuf.length);
  const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binChunk = Buffer.concat(chunks);
  const binPad = pad4(binChunk.length);
  const binChunkPadded = Buffer.concat([binChunk, Buffer.alloc(binPad)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunkPadded.length;

  const glb = Buffer.alloc(total);
  let o = 0;
  glb.writeUInt32LE(0x46546c67, o); o += 4; // 'glTF'
  glb.writeUInt32LE(2, o); o += 4;
  glb.writeUInt32LE(total, o); o += 4;
  glb.writeUInt32LE(jsonChunk.length, o); o += 4;
  glb.writeUInt32LE(0x4e4f534a, o); o += 4; // 'JSON'
  jsonChunk.copy(glb, o); o += jsonChunk.length;
  glb.writeUInt32LE(binChunkPadded.length, o); o += 4;
  glb.writeUInt32LE(0x004e4942, o); o += 4; // 'BIN'
  binChunkPadded.copy(glb, o);
  return { glb, triangles: added.reduce((s, g) => s + g.geom.indices.length / 3, 0) };
}

// ---------------------------------------------------------------------------
// 開發資料集：示意結構（名稱為常見解剖名詞，形狀為幾何示意）
// 骨＋肌 52 筆（階段 1）、神經 16 筆（階段 2, FR-12）
// ---------------------------------------------------------------------------

const D2R = Math.PI / 180;

/** shape: {kind, ...params}, t: {position, rotation} */
const DEV_STRUCTURES = [
  // ---- 頭頸 ----
  { id: 'EX-DEV-cranium', name_zh: '顱骨', name_zh_source: 'naer', name_en: 'Cranium', name_la: 'Cranium', layer: 'bone', region: 'head_neck/head', side: 'midline', mesh: 'head_neck_bone.glb#EX-DEV-cranium', source: 'custom', shape: { kind: 'sphere', radius: 0.09 }, t: { position: [0, 1.63, 0] } },
  { id: 'EX-DEV-mandible', name_zh: '下頜骨', name_zh_source: 'naer', name_en: 'Mandible', name_la: 'Mandibula', layer: 'bone', region: 'head_neck/head', side: 'midline', mesh: 'head_neck_bone.glb#EX-DEV-mandible', source: 'custom', adjacent_ids: ['EX-DEV-cranium'], shape: { kind: 'sphere', radius: 0.05, scale: [1.15, 0.8, 1] }, t: { position: [0, 1.52, 0.035] } },
  { id: 'EX-DEV-cervical-vertebrae', name_zh: '頸椎', name_zh_source: 'naer', name_en: 'Cervical vertebrae', name_la: 'Vertebrae cervicales', layer: 'bone', region: 'head_neck/neck', side: 'midline', parent_id: 'EX-DEV-vertebral-column', mesh: 'head_neck_bone.glb#EX-DEV-cervical-vertebrae', source: 'custom', shape: { kind: 'capsule', radius: 0.03, length: 0.1 }, t: { position: [0, 1.44, -0.01] } },
  { id: 'EX-DEV-sternocleidomastoid-L', name_zh: '胸鎖乳突肌', name_zh_source: 'naer', name_en: 'Sternocleidomastoid', name_la: 'Musculus sternocleidomastoideus', layer: 'muscle', region: 'head_neck/neck', side: 'left', mesh: 'head_neck_muscle.glb#EX-DEV-sternocleidomastoid-L', source: 'custom', adjacent_ids: ['EX-DEV-mandible', 'EX-DEV-clavicle-L'], shape: { kind: 'capsule', radius: 0.016, length: 0.13 }, t: { position: [-0.032, 1.47, 0.02], rotation: [0, 0, -12 * D2R] } },
  { id: 'EX-DEV-sternocleidomastoid-R', name_zh: '胸鎖乳突肌', name_zh_source: 'naer', name_en: 'Sternocleidomastoid', name_la: 'Musculus sternocleidomastoideus', layer: 'muscle', region: 'head_neck/neck', side: 'right', mesh: 'head_neck_muscle.glb#EX-DEV-sternocleidomastoid-R', source: 'custom', adjacent_ids: ['EX-DEV-mandible', 'EX-DEV-clavicle-R'], shape: { kind: 'capsule', radius: 0.016, length: 0.13 }, t: { position: [0.032, 1.47, 0.02], rotation: [0, 0, 12 * D2R] } },
  // ---- 軀幹：骨 ----
  { id: 'EX-DEV-vertebral-column', name_zh: '脊柱', name_zh_source: 'naer', name_en: 'Vertebral column', name_la: 'Columna vertebralis', layer: 'bone', region: 'trunk/back', side: 'midline', mesh: 'trunk_bone.glb#EX-DEV-vertebral-column', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-cranium'], shape: { kind: 'capsule', radius: 0.025, length: 0.5 }, t: { position: [0, 1.32, -0.025] } },
  { id: 'EX-DEV-sternum', name_zh: '胸骨', name_zh_source: 'naer', name_en: 'Sternum', name_la: 'Sternum', layer: 'bone', region: 'trunk/chest', side: 'midline', mesh: 'trunk_bone.glb#EX-DEV-sternum', source: 'custom', adjacent_ids: ['EX-DEV-rib-L', 'EX-DEV-rib-R'], shape: { kind: 'box', size: [0.05, 0.16, 0.02] }, t: { position: [0, 1.29, 0.065] } },
  { id: 'EX-DEV-rib-L', name_zh: '肋骨', name_zh_source: 'naer', name_en: 'Rib', name_la: 'Costa', layer: 'bone', region: 'trunk/chest', side: 'left', parent_id: 'EX-DEV-vertebral-column', mesh: 'trunk_bone.glb#EX-DEV-rib-L', source: 'custom', adjacent_ids: ['EX-DEV-sternum'], motion: 'breath-ribcage', shape: { kind: 'torus', major: 0.115, minor: 0.016, arc: Math.PI * 1.15 }, t: { position: [-0.03, 1.3, 0], rotation: [0, -90 * D2R, 0] } },
  { id: 'EX-DEV-rib-R', name_zh: '肋骨', name_zh_source: 'naer', name_en: 'Rib', name_la: 'Costa', layer: 'bone', region: 'trunk/chest', side: 'right', parent_id: 'EX-DEV-vertebral-column', mesh: 'trunk_bone.glb#EX-DEV-rib-R', source: 'custom', adjacent_ids: ['EX-DEV-sternum'], motion: 'breath-ribcage', shape: { kind: 'torus', major: 0.115, minor: 0.016, arc: Math.PI * 1.15 }, t: { position: [0.03, 1.3, 0], rotation: [0, 90 * D2R, 0] } },
  { id: 'EX-DEV-pelvis', name_zh: '骨盆', name_zh_source: 'naer', name_en: 'Pelvis', name_la: 'Pelvis', layer: 'bone', region: 'trunk/pelvis', side: 'midline', mesh: 'trunk_bone.glb#EX-DEV-pelvis', source: 'custom', adjacent_ids: ['EX-DEV-femur-L', 'EX-DEV-femur-R', 'EX-DEV-vertebral-column'], shape: { kind: 'torus', major: 0.13, minor: 0.045, arc: Math.PI }, t: { position: [0, 1.02, 0] } },
  // ---- 軀幹：肌 ----
  { id: 'EX-DEV-pectoralis-major-L', name_zh: '胸大肌', name_zh_source: 'naer', name_en: 'Pectoralis major', name_la: 'Musculus pectoralis major', layer: 'muscle', region: 'trunk/chest', side: 'left', mesh: 'trunk_muscle.glb#EX-DEV-pectoralis-major-L', source: 'custom', adjacent_ids: ['EX-DEV-sternum', 'EX-DEV-humerus-L'], shape: { kind: 'box', size: [0.13, 0.12, 0.03] }, t: { position: [-0.085, 1.31, 0.07] } },
  { id: 'EX-DEV-pectoralis-major-R', name_zh: '胸大肌', name_zh_source: 'naer', name_en: 'Pectoralis major', name_la: 'Musculus pectoralis major', layer: 'muscle', region: 'trunk/chest', side: 'right', mesh: 'trunk_muscle.glb#EX-DEV-pectoralis-major-R', source: 'custom', adjacent_ids: ['EX-DEV-sternum', 'EX-DEV-humerus-R'], shape: { kind: 'box', size: [0.13, 0.12, 0.03] }, t: { position: [0.085, 1.31, 0.07] } },
  { id: 'EX-DEV-rectus-abdominis', name_zh: '腹直肌', name_zh_source: 'naer', name_en: 'Rectus abdominis', name_la: 'Musculus rectus abdominis', layer: 'muscle', region: 'trunk/abdomen', side: 'midline', mesh: 'trunk_muscle.glb#EX-DEV-rectus-abdominis', source: 'custom', adjacent_ids: ['EX-DEV-pelvis'], shape: { kind: 'box', size: [0.1, 0.3, 0.025] }, t: { position: [0, 1.13, 0.075] } },
  { id: 'EX-DEV-external-oblique-L', name_zh: '腹外斜肌', name_zh_source: 'naer', name_en: 'External oblique', name_la: 'Musculus obliquus externus abdominis', layer: 'muscle', region: 'trunk/abdomen', side: 'left', mesh: 'trunk_muscle.glb#EX-DEV-external-oblique-L', source: 'custom', adjacent_ids: ['EX-DEV-rectus-abdominis'], shape: { kind: 'box', size: [0.04, 0.26, 0.13] }, t: { position: [-0.115, 1.12, 0] } },
  { id: 'EX-DEV-external-oblique-R', name_zh: '腹外斜肌', name_zh_source: 'naer', name_en: 'External oblique', name_la: 'Musculus obliquus externus abdominis', layer: 'muscle', region: 'trunk/abdomen', side: 'right', mesh: 'trunk_muscle.glb#EX-DEV-external-oblique-R', source: 'custom', adjacent_ids: ['EX-DEV-rectus-abdominis'], shape: { kind: 'box', size: [0.04, 0.26, 0.13] }, t: { position: [0.115, 1.12, 0] } },
  { id: 'EX-DEV-erector-spinae-L', name_zh: '豎脊肌', name_zh_source: 'naer', name_en: 'Erector spinae', name_la: 'Musculus erector spinae', layer: 'muscle', region: 'trunk/back', side: 'left', mesh: 'trunk_muscle.glb#EX-DEV-erector-spinae-L', source: 'custom', adjacent_ids: ['EX-DEV-vertebral-column'], shape: { kind: 'capsule', radius: 0.03, length: 0.42 }, t: { position: [-0.035, 1.3, -0.06] } },
  { id: 'EX-DEV-erector-spinae-R', name_zh: '豎脊肌', name_zh_source: 'naer', name_en: 'Erector spinae', name_la: 'Musculus erector spinae', layer: 'muscle', region: 'trunk/back', side: 'right', mesh: 'trunk_muscle.glb#EX-DEV-erector-spinae-R', source: 'custom', adjacent_ids: ['EX-DEV-vertebral-column'], shape: { kind: 'capsule', radius: 0.03, length: 0.42 }, t: { position: [0.035, 1.3, -0.06] } },
  { id: 'EX-DEV-diaphragm', name_zh: '橫膈', name_zh_source: 'naer', aliases_zh: ['橫膈膜', '膈肌'], name_en: 'Diaphragm', name_la: 'Diaphragma', layer: 'muscle', region: 'trunk/chest', side: 'midline', mesh: 'trunk_muscle.glb#EX-DEV-diaphragm', source: 'custom', adjacent_ids: ['EX-DEV-rib-L', 'EX-DEV-rib-R'], motion: 'breath-diaphragm', shape: { kind: 'sphere', radius: 0.135, scale: [1, 0.28, 0.85] }, t: { position: [0, 1.19, 0] } },
  // ---- 上肢：骨 ----
  { id: 'EX-DEV-clavicle-L', name_zh: '鎖骨', name_zh_source: 'naer', name_en: 'Clavicle', name_la: 'Clavicula', layer: 'bone', region: 'upper_limb/shoulder', side: 'left', mesh: 'upper_limb_bone.glb#EX-DEV-clavicle-L', source: 'custom', adjacent_ids: ['EX-DEV-sternum', 'EX-DEV-scapula-L'], shape: { kind: 'capsule', radius: 0.013, length: 0.12 }, t: { position: [-0.075, 1.415, 0.03], rotation: [0, 0, 8 * D2R] } },
  { id: 'EX-DEV-clavicle-R', name_zh: '鎖骨', name_zh_source: 'naer', name_en: 'Clavicle', name_la: 'Clavicula', layer: 'bone', region: 'upper_limb/shoulder', side: 'right', mesh: 'upper_limb_bone.glb#EX-DEV-clavicle-R', source: 'custom', adjacent_ids: ['EX-DEV-sternum', 'EX-DEV-scapula-R'], shape: { kind: 'capsule', radius: 0.013, length: 0.12 }, t: { position: [0.075, 1.415, 0.03], rotation: [0, 0, -8 * D2R] } },
  { id: 'EX-DEV-scapula-L', name_zh: '肩胛骨', name_zh_source: 'naer', name_en: 'Scapula', name_la: 'Scapula', layer: 'bone', region: 'upper_limb/shoulder', side: 'left', mesh: 'upper_limb_bone.glb#EX-DEV-scapula-L', source: 'custom', adjacent_ids: ['EX-DEV-humerus-L', 'EX-DEV-rib-L'], shape: { kind: 'box', size: [0.08, 0.14, 0.015] }, t: { position: [-0.11, 1.31, -0.055], rotation: [0, 10 * D2R, 5 * D2R] } },
  { id: 'EX-DEV-scapula-R', name_zh: '肩胛骨', name_zh_source: 'naer', name_en: 'Scapula', name_la: 'Scapula', layer: 'bone', region: 'upper_limb/shoulder', side: 'right', mesh: 'upper_limb_bone.glb#EX-DEV-scapula-R', source: 'custom', adjacent_ids: ['EX-DEV-humerus-R', 'EX-DEV-rib-R'], shape: { kind: 'box', size: [0.08, 0.14, 0.015] }, t: { position: [0.11, 1.31, -0.055], rotation: [0, -10 * D2R, -5 * D2R] } },
  { id: 'EX-DEV-humerus-L', name_zh: '肱骨', name_zh_source: 'naer', name_en: 'Humerus', name_la: 'Humerus', layer: 'bone', region: 'upper_limb/arm', side: 'left', mesh: 'upper_limb_bone.glb#EX-DEV-humerus-L', source: 'custom', adjacent_ids: ['EX-DEV-scapula-L'], shape: { kind: 'capsule', radius: 0.02, length: 0.28 }, t: { position: [-0.195, 1.22, 0], rotation: [0, 0, 14 * D2R] } },
  { id: 'EX-DEV-humerus-R', name_zh: '肱骨', name_zh_source: 'naer', name_en: 'Humerus', name_la: 'Humerus', layer: 'bone', region: 'upper_limb/arm', side: 'right', mesh: 'upper_limb_bone.glb#EX-DEV-humerus-R', source: 'custom', adjacent_ids: ['EX-DEV-scapula-R'], shape: { kind: 'capsule', radius: 0.02, length: 0.28 }, t: { position: [0.195, 1.22, 0], rotation: [0, 0, -14 * D2R] } },
  { id: 'EX-DEV-hand-bones-L', name_zh: '', name_zh_source: 'manual', name_en: 'Bones of hand', name_la: 'Ossa manus', layer: 'bone', region: 'upper_limb/hand', side: 'left', mesh: 'upper_limb_bone.glb#EX-DEV-hand-bones-L', source: 'custom', adjacent_ids: ['EX-DEV-humerus-L'], shape: { kind: 'box', size: [0.07, 0.16, 0.02] }, t: { position: [-0.252, 0.98, 0.01], rotation: [0, 0, 14 * D2R] } },
  { id: 'EX-DEV-hand-bones-R', name_zh: '', name_zh_source: 'manual', name_en: 'Bones of hand', name_la: 'Ossa manus', layer: 'bone', region: 'upper_limb/hand', side: 'right', mesh: 'upper_limb_bone.glb#EX-DEV-hand-bones-R', source: 'custom', adjacent_ids: ['EX-DEV-humerus-R'], shape: { kind: 'box', size: [0.07, 0.16, 0.02] }, t: { position: [0.252, 0.98, 0.01], rotation: [0, 0, -14 * D2R] } },
  // ---- 上肢：肌 ----
  { id: 'EX-DEV-deltoid-L', name_zh: '三角肌', name_zh_source: 'naer', name_en: 'Deltoid', name_la: 'Musculus deltoideus', layer: 'muscle', region: 'upper_limb/shoulder', side: 'left', mesh: 'upper_limb_muscle.glb#EX-DEV-deltoid-L', source: 'custom', adjacent_ids: ['EX-DEV-humerus-L', 'EX-DEV-clavicle-L'], shape: { kind: 'sphere', radius: 0.055, scale: [1.1, 1.25, 1] }, t: { position: [-0.165, 1.365, 0] } },
  { id: 'EX-DEV-deltoid-R', name_zh: '三角肌', name_zh_source: 'naer', name_en: 'Deltoid', name_la: 'Musculus deltoideus', layer: 'muscle', region: 'upper_limb/shoulder', side: 'right', mesh: 'upper_limb_muscle.glb#EX-DEV-deltoid-R', source: 'custom', adjacent_ids: ['EX-DEV-humerus-R', 'EX-DEV-clavicle-R'], shape: { kind: 'sphere', radius: 0.055, scale: [1.1, 1.25, 1] }, t: { position: [0.165, 1.365, 0] } },
  { id: 'EX-DEV-biceps-brachii-L', name_zh: '肱二頭肌', name_zh_source: 'naer', name_en: 'Biceps brachii', name_la: 'Musculus biceps brachii', layer: 'muscle', region: 'upper_limb/arm', side: 'left', mesh: 'upper_limb_muscle.glb#EX-DEV-biceps-brachii-L', source: 'custom', adjacent_ids: ['EX-DEV-humerus-L'], shape: { kind: 'capsule', radius: 0.026, length: 0.17 }, t: { position: [-0.19, 1.235, 0.025], rotation: [0, 0, 14 * D2R] } },
  { id: 'EX-DEV-biceps-brachii-R', name_zh: '肱二頭肌', name_zh_source: 'naer', name_en: 'Biceps brachii', name_la: 'Musculus biceps brachii', layer: 'muscle', region: 'upper_limb/arm', side: 'right', mesh: 'upper_limb_muscle.glb#EX-DEV-biceps-brachii-R', source: 'custom', adjacent_ids: ['EX-DEV-humerus-R'], shape: { kind: 'capsule', radius: 0.026, length: 0.17 }, t: { position: [0.19, 1.235, 0.025], rotation: [0, 0, -14 * D2R] } },
  { id: 'EX-DEV-triceps-brachii-L', name_zh: '肱三頭肌', name_zh_source: 'naer', name_en: 'Triceps brachii', name_la: 'Musculus triceps brachii', layer: 'muscle', region: 'upper_limb/arm', side: 'left', mesh: 'upper_limb_muscle.glb#EX-DEV-triceps-brachii-L', source: 'custom', adjacent_ids: ['EX-DEV-humerus-L'], shape: { kind: 'capsule', radius: 0.026, length: 0.17 }, t: { position: [-0.19, 1.235, -0.025], rotation: [0, 0, 14 * D2R] } },
  { id: 'EX-DEV-triceps-brachii-R', name_zh: '肱三頭肌', name_zh_source: 'naer', name_en: 'Triceps brachii', name_la: 'Musculus triceps brachii', layer: 'muscle', region: 'upper_limb/arm', side: 'right', mesh: 'upper_limb_muscle.glb#EX-DEV-triceps-brachii-R', source: 'custom', adjacent_ids: ['EX-DEV-humerus-R'], shape: { kind: 'capsule', radius: 0.026, length: 0.17 }, t: { position: [0.19, 1.235, -0.025], rotation: [0, 0, -14 * D2R] } },
  // ---- 下肢：骨 ----
  { id: 'EX-DEV-femur-L', name_zh: '股骨', name_zh_source: 'naer', name_en: 'Femur', name_la: 'Os femoris', layer: 'bone', region: 'lower_limb/thigh', side: 'left', mesh: 'lower_limb_bone.glb#EX-DEV-femur-L', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-patella-L'], shape: { kind: 'capsule', radius: 0.026, length: 0.36 }, t: { position: [-0.09, 0.78, 0], rotation: [0, 0, 4 * D2R] } },
  { id: 'EX-DEV-femur-R', name_zh: '股骨', name_zh_source: 'naer', name_en: 'Femur', name_la: 'Os femoris', layer: 'bone', region: 'lower_limb/thigh', side: 'right', mesh: 'lower_limb_bone.glb#EX-DEV-femur-R', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-patella-R'], shape: { kind: 'capsule', radius: 0.026, length: 0.36 }, t: { position: [0.09, 0.78, 0], rotation: [0, 0, -4 * D2R] } },
  { id: 'EX-DEV-patella-L', name_zh: '髕骨', name_zh_source: 'naer', name_en: 'Patella', name_la: 'Patella', layer: 'bone', region: 'lower_limb/knee', side: 'left', mesh: 'lower_limb_bone.glb#EX-DEV-patella-L', source: 'custom', adjacent_ids: ['EX-DEV-femur-L', 'EX-DEV-tibia-L'], shape: { kind: 'sphere', radius: 0.021, scale: [1, 1.2, 0.7] }, t: { position: [-0.09, 0.53, 0.045] } },
  { id: 'EX-DEV-patella-R', name_zh: '髕骨', name_zh_source: 'naer', name_en: 'Patella', name_la: 'Patella', layer: 'bone', region: 'lower_limb/knee', side: 'right', mesh: 'lower_limb_bone.glb#EX-DEV-patella-R', source: 'custom', adjacent_ids: ['EX-DEV-femur-R', 'EX-DEV-tibia-R'], shape: { kind: 'sphere', radius: 0.021, scale: [1, 1.2, 0.7] }, t: { position: [0.09, 0.53, 0.045] } },
  { id: 'EX-DEV-tibia-L', name_zh: '脛骨', name_zh_source: 'naer', name_en: 'Tibia', name_la: 'Tibia', layer: 'bone', region: 'lower_limb/leg', side: 'left', mesh: 'lower_limb_bone.glb#EX-DEV-tibia-L', source: 'custom', adjacent_ids: ['EX-DEV-femur-L'], shape: { kind: 'capsule', radius: 0.021, length: 0.32 }, t: { position: [-0.085, 0.335, 0] } },
  { id: 'EX-DEV-tibia-R', name_zh: '脛骨', name_zh_source: 'naer', name_en: 'Tibia', name_la: 'Tibia', layer: 'bone', region: 'lower_limb/leg', side: 'right', mesh: 'lower_limb_bone.glb#EX-DEV-tibia-R', source: 'custom', adjacent_ids: ['EX-DEV-femur-R'], shape: { kind: 'capsule', radius: 0.021, length: 0.32 }, t: { position: [0.085, 0.335, 0] } },
  { id: 'EX-DEV-fibula-L', name_zh: '腓骨', name_zh_source: 'naer', name_en: 'Fibula', name_la: 'Fibula', layer: 'bone', region: 'lower_limb/leg', side: 'left', mesh: 'lower_limb_bone.glb#EX-DEV-fibula-L', source: 'custom', adjacent_ids: ['EX-DEV-tibia-L'], shape: { kind: 'capsule', radius: 0.011, length: 0.32 }, t: { position: [-0.115, 0.335, -0.005] } },
  { id: 'EX-DEV-fibula-R', name_zh: '腓骨', name_zh_source: 'naer', name_en: 'Fibula', name_la: 'Fibula', layer: 'bone', region: 'lower_limb/leg', side: 'right', mesh: 'lower_limb_bone.glb#EX-DEV-fibula-R', source: 'custom', adjacent_ids: ['EX-DEV-tibia-R'], shape: { kind: 'capsule', radius: 0.011, length: 0.32 }, t: { position: [0.115, 0.335, -0.005] } },
  { id: 'EX-DEV-foot-bones-L', name_zh: '足骨', name_zh_source: 'naer', name_en: 'Bones of foot', name_la: 'Ossa pedis', layer: 'bone', region: 'lower_limb/foot', side: 'left', mesh: 'lower_limb_bone.glb#EX-DEV-foot-bones-L', source: 'custom', adjacent_ids: ['EX-DEV-tibia-L', 'EX-DEV-fibula-L'], shape: { kind: 'box', size: [0.06, 0.035, 0.2] }, t: { position: [-0.085, 0.03, 0.05] } },
  { id: 'EX-DEV-foot-bones-R', name_zh: '足骨', name_zh_source: 'naer', name_en: 'Bones of foot', name_la: 'Ossa pedis', layer: 'bone', region: 'lower_limb/foot', side: 'right', mesh: 'lower_limb_bone.glb#EX-DEV-foot-bones-R', source: 'custom', adjacent_ids: ['EX-DEV-tibia-R', 'EX-DEV-fibula-R'], shape: { kind: 'box', size: [0.06, 0.035, 0.2] }, t: { position: [0.085, 0.03, 0.05] } },
  // ---- 下肢：肌 ----
  { id: 'EX-DEV-iliopsoas-L', name_zh: '髂腰肌', name_zh_source: 'naer', name_en: 'Iliopsoas', name_la: 'Musculus iliopsoas', layer: 'muscle', region: 'lower_limb/hip', side: 'left', mesh: 'lower_limb_muscle.glb#EX-DEV-iliopsoas-L', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-L'], shape: { kind: 'capsule', radius: 0.022, length: 0.2 }, t: { position: [-0.07, 0.96, 0.04], rotation: [10 * D2R, 0, 6 * D2R] } },
  { id: 'EX-DEV-iliopsoas-R', name_zh: '髂腰肌', name_zh_source: 'naer', name_en: 'Iliopsoas', name_la: 'Musculus iliopsoas', layer: 'muscle', region: 'lower_limb/hip', side: 'right', mesh: 'lower_limb_muscle.glb#EX-DEV-iliopsoas-R', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-R'], shape: { kind: 'capsule', radius: 0.022, length: 0.2 }, t: { position: [0.07, 0.96, 0.04], rotation: [10 * D2R, 0, -6 * D2R] } },
  { id: 'EX-DEV-gluteus-maximus-L', name_zh: '臀大肌', name_zh_source: 'naer', name_en: 'Gluteus maximus', name_la: 'Musculus gluteus maximus', layer: 'muscle', region: 'lower_limb/hip', side: 'left', mesh: 'lower_limb_muscle.glb#EX-DEV-gluteus-maximus-L', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-L'], shape: { kind: 'sphere', radius: 0.088, scale: [1, 0.85, 0.65] }, t: { position: [-0.09, 0.985, -0.075] } },
  { id: 'EX-DEV-gluteus-maximus-R', name_zh: '臀大肌', name_zh_source: 'naer', name_en: 'Gluteus maximus', name_la: 'Musculus gluteus maximus', layer: 'muscle', region: 'lower_limb/hip', side: 'right', mesh: 'lower_limb_muscle.glb#EX-DEV-gluteus-maximus-R', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-R'], shape: { kind: 'sphere', radius: 0.088, scale: [1, 0.85, 0.65] }, t: { position: [0.09, 0.985, -0.075] } },
  { id: 'EX-DEV-quadriceps-femoris-L', name_zh: '股四頭肌', name_zh_source: 'naer', name_en: 'Quadriceps femoris', name_la: 'Musculus quadriceps femoris', layer: 'muscle', region: 'lower_limb/thigh', side: 'left', mesh: 'lower_limb_muscle.glb#EX-DEV-quadriceps-femoris-L', source: 'custom', adjacent_ids: ['EX-DEV-femur-L', 'EX-DEV-patella-L'], shape: { kind: 'capsule', radius: 0.041, length: 0.28 }, t: { position: [-0.088, 0.76, 0.045], rotation: [0, 0, 4 * D2R] } },
  { id: 'EX-DEV-quadriceps-femoris-R', name_zh: '股四頭肌', name_zh_source: 'naer', name_en: 'Quadriceps femoris', name_la: 'Musculus quadriceps femoris', layer: 'muscle', region: 'lower_limb/thigh', side: 'right', mesh: 'lower_limb_muscle.glb#EX-DEV-quadriceps-femoris-R', source: 'custom', adjacent_ids: ['EX-DEV-femur-R', 'EX-DEV-patella-R'], shape: { kind: 'capsule', radius: 0.041, length: 0.28 }, t: { position: [0.088, 0.76, 0.045], rotation: [0, 0, -4 * D2R] } },
  { id: 'EX-DEV-hamstrings-L', name_zh: '腿後肌群', name_zh_source: 'cnterm-converted', aliases_zh: ['膕旁肌', '大腿後側肌群'], name_en: 'Hamstrings', name_la: 'Musculi ischiocrurales', layer: 'muscle', region: 'lower_limb/thigh', side: 'left', mesh: 'lower_limb_muscle.glb#EX-DEV-hamstrings-L', source: 'custom', adjacent_ids: ['EX-DEV-femur-L', 'EX-DEV-tibia-L'], shape: { kind: 'capsule', radius: 0.036, length: 0.28 }, t: { position: [-0.088, 0.76, -0.045], rotation: [0, 0, 4 * D2R] } },
  { id: 'EX-DEV-hamstrings-R', name_zh: '腿後肌群', name_zh_source: 'cnterm-converted', aliases_zh: ['膕旁肌', '大腿後側肌群'], name_en: 'Hamstrings', name_la: 'Musculi ischiocrurales', layer: 'muscle', region: 'lower_limb/thigh', side: 'right', mesh: 'lower_limb_muscle.glb#EX-DEV-hamstrings-R', source: 'custom', adjacent_ids: ['EX-DEV-femur-R', 'EX-DEV-tibia-R'], shape: { kind: 'capsule', radius: 0.036, length: 0.28 }, t: { position: [0.088, 0.76, -0.045], rotation: [0, 0, -4 * D2R] } },
  { id: 'EX-DEV-gastrocnemius-L', name_zh: '腓腸肌', name_zh_source: 'naer', name_en: 'Gastrocnemius', name_la: 'Musculus gastrocnemius', layer: 'muscle', region: 'lower_limb/leg', side: 'left', mesh: 'lower_limb_muscle.glb#EX-DEV-gastrocnemius-L', source: 'custom', adjacent_ids: ['EX-DEV-femur-L', 'EX-DEV-tibia-L'], shape: { kind: 'capsule', radius: 0.043, length: 0.13 }, t: { position: [-0.085, 0.315, -0.03] } },
  { id: 'EX-DEV-gastrocnemius-R', name_zh: '腓腸肌', name_zh_source: 'naer', name_en: 'Gastrocnemius', name_la: 'Musculus gastrocnemius', layer: 'muscle', region: 'lower_limb/leg', side: 'right', mesh: 'lower_limb_muscle.glb#EX-DEV-gastrocnemius-R', source: 'custom', adjacent_ids: ['EX-DEV-femur-R', 'EX-DEV-tibia-R'], shape: { kind: 'capsule', radius: 0.043, length: 0.13 }, t: { position: [0.085, 0.315, -0.03] } },
  // ---- 神經（階段 2, FR-12：中樞＋主要周邊，細管示意） ----
  { id: 'EX-DEV-brain', name_zh: '腦', name_zh_source: 'naer', name_en: 'Brain', name_la: 'Encephalon', layer: 'nerve', region: 'head_neck/head', side: 'midline', mesh: 'head_neck_nerve.glb#EX-DEV-brain', source: 'custom', adjacent_ids: ['EX-DEV-cranium', 'EX-DEV-brainstem'], shape: { kind: 'sphere', radius: 0.072 }, t: { position: [0, 1.635, 0.004] } },
  { id: 'EX-DEV-brainstem', name_zh: '腦幹', name_zh_source: 'naer', name_en: 'Brainstem', name_la: 'Truncus encephali', layer: 'nerve', region: 'head_neck/head', side: 'midline', mesh: 'head_neck_nerve.glb#EX-DEV-brainstem', source: 'custom', adjacent_ids: ['EX-DEV-brain', 'EX-DEV-spinal-cord'], shape: { kind: 'capsule', radius: 0.013, length: 0.09 }, t: { position: [0, 1.53, -0.018] } },
  { id: 'EX-DEV-vagus-nerve-L', name_zh: '迷走神經', name_zh_source: 'naer', name_en: 'Vagus nerve', name_la: 'Nervus vagus', layer: 'nerve', region: 'head_neck/neck', side: 'left', mesh: 'head_neck_nerve.glb#EX-DEV-vagus-nerve-L', source: 'custom', adjacent_ids: ['EX-DEV-brainstem', 'EX-DEV-cervical-vertebrae'], shape: { kind: 'capsule', radius: 0.006, length: 0.18 }, t: { position: [-0.017, 1.4, 0.012], rotation: [0, 0, -4 * D2R] } },
  { id: 'EX-DEV-vagus-nerve-R', name_zh: '迷走神經', name_zh_source: 'naer', name_en: 'Vagus nerve', name_la: 'Nervus vagus', layer: 'nerve', region: 'head_neck/neck', side: 'right', mesh: 'head_neck_nerve.glb#EX-DEV-vagus-nerve-R', source: 'custom', adjacent_ids: ['EX-DEV-brainstem', 'EX-DEV-cervical-vertebrae'], shape: { kind: 'capsule', radius: 0.006, length: 0.18 }, t: { position: [0.017, 1.4, 0.012], rotation: [0, 0, 4 * D2R] } },
  { id: 'EX-DEV-spinal-cord', name_zh: '脊髓', name_zh_source: 'naer', name_en: 'Spinal cord', name_la: 'Medulla spinalis', layer: 'nerve', region: 'trunk/back', side: 'midline', mesh: 'trunk_nerve.glb#EX-DEV-spinal-cord', source: 'custom', adjacent_ids: ['EX-DEV-vertebral-column', 'EX-DEV-brainstem'], shape: { kind: 'capsule', radius: 0.009, length: 0.42 }, t: { position: [0, 1.29, -0.028] } },
  { id: 'EX-DEV-brachial-plexus-L', name_zh: '臂神經叢', name_zh_source: 'naer', name_en: 'Brachial plexus', name_la: 'Plexus brachialis', layer: 'nerve', region: 'upper_limb/shoulder', side: 'left', mesh: 'upper_limb_nerve.glb#EX-DEV-brachial-plexus-L', source: 'custom', adjacent_ids: ['EX-DEV-cervical-vertebrae', 'EX-DEV-clavicle-L'], shape: { kind: 'sphere', radius: 0.026, scale: [0.8, 1, 1] }, t: { position: [-0.125, 1.395, -0.008] } },
  { id: 'EX-DEV-brachial-plexus-R', name_zh: '臂神經叢', name_zh_source: 'naer', name_en: 'Brachial plexus', name_la: 'Plexus brachialis', layer: 'nerve', region: 'upper_limb/shoulder', side: 'right', mesh: 'upper_limb_nerve.glb#EX-DEV-brachial-plexus-R', source: 'custom', adjacent_ids: ['EX-DEV-cervical-vertebrae', 'EX-DEV-clavicle-R'], shape: { kind: 'sphere', radius: 0.026, scale: [0.8, 1, 1] }, t: { position: [0.125, 1.395, -0.008] } },
  { id: 'EX-DEV-median-nerve-L', name_zh: '正中神經', name_zh_source: 'naer', name_en: 'Median nerve', name_la: 'Nervus medianus', layer: 'nerve', region: 'upper_limb/arm', side: 'left', mesh: 'upper_limb_nerve.glb#EX-DEV-median-nerve-L', source: 'custom', adjacent_ids: ['EX-DEV-brachial-plexus-L', 'EX-DEV-humerus-L'], shape: { kind: 'capsule', radius: 0.005, length: 0.4 }, t: { position: [-0.203, 1.11, 0.022], rotation: [0, 0, -13 * D2R] } },
  { id: 'EX-DEV-median-nerve-R', name_zh: '正中神經', name_zh_source: 'naer', name_en: 'Median nerve', name_la: 'Nervus medianus', layer: 'nerve', region: 'upper_limb/arm', side: 'right', mesh: 'upper_limb_nerve.glb#EX-DEV-median-nerve-R', source: 'custom', adjacent_ids: ['EX-DEV-brachial-plexus-R', 'EX-DEV-humerus-R'], shape: { kind: 'capsule', radius: 0.005, length: 0.4 }, t: { position: [0.203, 1.11, 0.022], rotation: [0, 0, 13 * D2R] } },
  { id: 'EX-DEV-sciatic-nerve-L', name_zh: '坐骨神經', name_zh_source: 'naer', name_en: 'Sciatic nerve', name_la: 'Nervus ischiadicus', layer: 'nerve', region: 'lower_limb/thigh', side: 'left', mesh: 'lower_limb_nerve.glb#EX-DEV-sciatic-nerve-L', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-L'], shape: { kind: 'capsule', radius: 0.007, length: 0.34 }, t: { position: [-0.096, 0.77, -0.032], rotation: [0, 0, 4 * D2R] } },
  { id: 'EX-DEV-sciatic-nerve-R', name_zh: '坐骨神經', name_zh_source: 'naer', name_en: 'Sciatic nerve', name_la: 'Nervus ischiadicus', layer: 'nerve', region: 'lower_limb/thigh', side: 'right', mesh: 'lower_limb_nerve.glb#EX-DEV-sciatic-nerve-R', source: 'custom', adjacent_ids: ['EX-DEV-pelvis', 'EX-DEV-femur-R'], shape: { kind: 'capsule', radius: 0.007, length: 0.34 }, t: { position: [0.096, 0.77, -0.032], rotation: [0, 0, -4 * D2R] } },
  { id: 'EX-DEV-femoral-nerve-L', name_zh: '股神經', name_zh_source: 'naer', name_en: 'Femoral nerve', name_la: 'Nervus femoralis', layer: 'nerve', region: 'lower_limb/thigh', side: 'left', mesh: 'lower_limb_nerve.glb#EX-DEV-femoral-nerve-L', source: 'custom', adjacent_ids: ['EX-DEV-iliopsoas-L', 'EX-DEV-femur-L'], shape: { kind: 'capsule', radius: 0.005, length: 0.26 }, t: { position: [-0.072, 0.81, 0.052], rotation: [0, 0, 5 * D2R] } },
  { id: 'EX-DEV-femoral-nerve-R', name_zh: '股神經', name_zh_source: 'naer', name_en: 'Femoral nerve', name_la: 'Nervus femoralis', layer: 'nerve', region: 'lower_limb/thigh', side: 'right', mesh: 'lower_limb_nerve.glb#EX-DEV-femoral-nerve-R', source: 'custom', adjacent_ids: ['EX-DEV-iliopsoas-R', 'EX-DEV-femur-R'], shape: { kind: 'capsule', radius: 0.005, length: 0.26 }, t: { position: [0.072, 0.81, 0.052], rotation: [0, 0, -5 * D2R] } },
  { id: 'EX-DEV-tibial-nerve-L', name_zh: '脛神經', name_zh_source: 'naer', name_en: 'Tibial nerve', name_la: 'Nervus tibialis', layer: 'nerve', region: 'lower_limb/leg', side: 'left', mesh: 'lower_limb_nerve.glb#EX-DEV-tibial-nerve-L', source: 'custom', adjacent_ids: ['EX-DEV-sciatic-nerve-L', 'EX-DEV-tibia-L'], shape: { kind: 'capsule', radius: 0.005, length: 0.3 }, t: { position: [-0.09, 0.34, -0.025] } },
  { id: 'EX-DEV-tibial-nerve-R', name_zh: '脛神經', name_zh_source: 'naer', name_en: 'Tibial nerve', name_la: 'Nervus tibialis', layer: 'nerve', region: 'lower_limb/leg', side: 'right', mesh: 'lower_limb_nerve.glb#EX-DEV-tibial-nerve-R', source: 'custom', adjacent_ids: ['EX-DEV-sciatic-nerve-R', 'EX-DEV-tibia-R'], shape: { kind: 'capsule', radius: 0.005, length: 0.3 }, t: { position: [0.09, 0.34, -0.025] } },
  // ---- 筋膜殼（階段 3, FR-13：軀幹；胸腰筋膜三層＋腹部筋膜＋腹直肌鞘） ----
  // 後層＝包絡 loft（貼合軀幹外包絡外偏 12mm）；中/前層＝豎脊肌兩側的矢狀中隔板；
  // 腹部筋膜＝腹壁前側內襯（往內 30mm）；腹直肌鞘＝腹直肌前側包絡外偏 7mm。
  // 產物通過下方「筋膜殼間隙自檢」（與骨/肌最小頂點距 ≥ 2mm）。
  { id: 'EX-DEV-tlf-posterior', name_zh: '胸腰筋膜後層', name_zh_source: 'naer', name_en: 'Thoracolumbar fascia, posterior layer', name_la: 'Fascia thoracolumbalis (lamina posterior)', layer: 'fascia_shell', region: 'trunk/back', side: 'midline', mesh: 'trunk_fascia_shell.glb#EX-DEV-tlf-posterior', source: 'custom', adjacent_ids: ['EX-DEV-erector-spinae-L', 'EX-DEV-erector-spinae-R'], shape: { kind: 'loft', side: 'back', yMin: 1.08, yMax: 1.45, xMin: -0.15, xMax: 0.15, offset: 0.012, sources: ['EX-DEV-vertebral-column', 'EX-DEV-sternum', 'EX-DEV-rib-L', 'EX-DEV-rib-R', 'EX-DEV-pelvis', 'EX-DEV-pectoralis-major-L', 'EX-DEV-pectoralis-major-R', 'EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R', 'EX-DEV-erector-spinae-L', 'EX-DEV-erector-spinae-R', 'EX-DEV-diaphragm'] } },
  { id: 'EX-DEV-tlf-middle', name_zh: '胸腰筋膜中層', name_zh_source: 'naer', name_en: 'Thoracolumbar fascia, middle layer', name_la: 'Fascia thoracolumbalis (lamina media)', layer: 'fascia_shell', region: 'trunk/back', side: 'midline', mesh: 'trunk_fascia_shell.glb#EX-DEV-tlf-middle', source: 'custom', adjacent_ids: ['EX-DEV-erector-spinae-L', 'EX-DEV-erector-spinae-R', 'EX-DEV-tlf-posterior'], shape: { kind: 'parts', parts: [
    { size: [0.004, 0.06, 0.05], position: [-0.08, 1.115, 0] },
    { size: [0.004, 0.06, 0.05], position: [0.08, 1.115, 0] },
    { size: [0.004, 0.1, 0.05], position: [-0.08, 1.28, 0] },
    { size: [0.004, 0.1, 0.05], position: [0.08, 1.28, 0] },
  ] } },
  { id: 'EX-DEV-tlf-anterior', name_zh: '胸腰筋膜前層', name_zh_source: 'naer', name_en: 'Thoracolumbar fascia, anterior layer', name_la: 'Fascia thoracolumbalis (lamina anterior)', layer: 'fascia_shell', region: 'trunk/back', side: 'midline', mesh: 'trunk_fascia_shell.glb#EX-DEV-tlf-anterior', source: 'custom', adjacent_ids: ['EX-DEV-vertebral-column', 'EX-DEV-tlf-middle'], shape: { kind: 'parts', parts: [
    { size: [0.004, 0.14, 0.05], position: [-0.042, 1.06, 0] },
    { size: [0.004, 0.14, 0.05], position: [0.042, 1.06, 0] },
  ] } },
  { id: 'EX-DEV-abdominal-fascia', name_zh: '腹部筋膜', aliases_zh: ['腹橫筋膜'], name_zh_source: 'naer', name_en: 'Abdominal fascia (transversalis)', name_la: 'Fascia transversalis', layer: 'fascia_shell', region: 'trunk/abdomen', side: 'midline', mesh: 'trunk_fascia_shell.glb#EX-DEV-abdominal-fascia', source: 'custom', adjacent_ids: ['EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R'], shape: { kind: 'loft', side: 'front', yMin: 1.0, yMax: 1.14, xMin: -0.055, xMax: 0.055, offset: -0.03, sources: ['EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R', 'EX-DEV-pectoralis-major-L', 'EX-DEV-pectoralis-major-R'] } },
  { id: 'EX-DEV-rectus-sheath-L', name_zh: '腹直肌鞘', name_zh_source: 'naer', name_en: 'Rectus sheath', name_la: 'Vagina musculi recti abdominis', layer: 'fascia_shell', region: 'trunk/abdomen', side: 'left', mesh: 'trunk_fascia_shell.glb#EX-DEV-rectus-sheath-L', source: 'custom', adjacent_ids: ['EX-DEV-rectus-abdominis'], shape: { kind: 'loft', side: 'front', yMin: 1.07, yMax: 1.145, xMin: -0.06, xMax: -0.002, offset: 0.007, sources: ['EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R', 'EX-DEV-pectoralis-major-L', 'EX-DEV-pectoralis-major-R'] } },
  { id: 'EX-DEV-rectus-sheath-R', name_zh: '腹直肌鞘', name_zh_source: 'naer', name_en: 'Rectus sheath', name_la: 'Vagina musculi recti abdominis', layer: 'fascia_shell', region: 'trunk/abdomen', side: 'right', mesh: 'trunk_fascia_shell.glb#EX-DEV-rectus-sheath-R', source: 'custom', adjacent_ids: ['EX-DEV-rectus-abdominis'], shape: { kind: 'loft', side: 'front', yMin: 1.07, yMax: 1.145, xMin: 0.002, xMax: 0.06, offset: 0.007, sources: ['EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R', 'EX-DEV-pectoralis-major-L', 'EX-DEV-pectoralis-major-R'] } },
];

// ---------------------------------------------------------------------------
// 筋膜線（階段 3, FR-14）：軀幹段；錨點＝結構 id＋表面座標；逐段實證等級
// 依據 docs/fascia-lines.md：Wilke 2016 逐線等級、Vleeming 吊帶另附出處。
// ---------------------------------------------------------------------------

const REF_WILKE = { title: 'Wilke et al. 2016, Arch Phys Med Rehabil 97:454-461（肌筋膜經線系統性回顧）', url: 'https://www.anatomytrains.com/wp-content/uploads/2016/05/wilke-pdf.pdf' };
const REF_AT = { title: 'Anatomy Trains — Myofascial Meridians（肌筋膜經線圖）', url: 'https://watch.anatomytrains.com/anatomy-trains-myofascial-meridians' };
const REF_VLEEMING = { title: 'Vleeming et al. 1995 — 肌筋膜吊帶（physio-pedia 整理）', url: 'https://www.physio-pedia.com/Anatomy_Slings_and_Their_Relationship_to_Low_Back_Pain' };

const FASCIA_LINES = [
  { id: 'EX-LINE-sbl', framework: 'anatomy-trains', name_zh: '淺背線', name_en: 'Superficial Back Line', side: 'bilateral', color: '#f0a35e', region_scope: ['head_neck', 'trunk'], anchors: [
    { structure_id: 'EX-DEV-cranium', position: [0, 1.63, -0.086], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.48, -0.09], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.12, -0.09], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-vertebral-column', position: [0, 1.07, -0.048], evidence_to_next: 'strong' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-sfl', framework: 'anatomy-trains', name_zh: '淺前線', name_en: 'Superficial Front Line', side: 'bilateral', color: '#64b5f6', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-sternum', position: [0, 1.36, 0.075], evidence_to_next: 'none' },
    { structure_id: 'EX-DEV-rectus-abdominis', position: [0, 1.26, 0.0875], evidence_to_next: 'none' },
    { structure_id: 'EX-DEV-rectus-abdominis', position: [0, 1.0, 0.0875], evidence_to_next: 'none' },
    { structure_id: 'EX-DEV-pelvis', position: [0, 1.02, 0.155], evidence_to_next: 'none' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-ll', framework: 'anatomy-trains', name_zh: '體側線', name_en: 'Lateral Line', side: 'bilateral', color: '#81c784', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-rib-L', position: [-0.155, 1.3, 0], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-external-oblique-L', position: [-0.135, 1.22, 0.02], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-external-oblique-L', position: [-0.135, 1.0, 0], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-pelvis', position: [-0.16, 1.02, 0], evidence_to_next: 'partial' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-sl', framework: 'anatomy-trains', name_zh: '螺旋線', name_en: 'Spiral Line', side: 'bilateral', color: '#ba68c8', region_scope: ['head_neck', 'trunk'], anchors: [
    { structure_id: 'EX-DEV-cranium', position: [0.055, 1.65, -0.06], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-rib-R', position: [0.085, 1.31, -0.115], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-external-oblique-L', position: [-0.115, 1.03, 0.065], evidence_to_next: 'partial' },
    { structure_id: 'EX-DEV-pelvis', position: [-0.105, 1.02, 0.105], evidence_to_next: 'partial' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-ffl', framework: 'anatomy-trains', name_zh: '前功能線', name_en: 'Front Functional Line', side: 'bilateral', color: '#e57373', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-pectoralis-major-R', position: [0.06, 1.26, 0.085], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-rectus-abdominis', position: [0, 1.08, 0.0875], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-pelvis', position: [-0.105, 1.02, 0.105], evidence_to_next: 'strong' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-bfl', framework: 'anatomy-trains', name_zh: '後功能線', name_en: 'Back Functional Line', side: 'bilateral', color: '#4db6ac', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.48, -0.09], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-erector-spinae-L', position: [-0.035, 1.15, -0.09], evidence_to_next: 'strong' },
    { structure_id: 'EX-DEV-vertebral-column', position: [0, 1.07, -0.048], evidence_to_next: 'strong' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-dfl', framework: 'anatomy-trains', name_zh: '深前線', name_en: 'Deep Front Line', side: 'bilateral', color: '#ffd54f', region_scope: ['head_neck', 'trunk'], anchors: [
    { structure_id: 'EX-DEV-cervical-vertebrae', position: [0, 1.44, 0.02], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-diaphragm', position: [0, 1.21, 0.097], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-vertebral-column', position: [0, 1.1, 0], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-pelvis', position: [0, 1.02, 0.155], evidence_to_next: 'not-reviewed' },
  ], references: [REF_WILKE, REF_AT] },
  { id: 'EX-LINE-po-L', framework: 'vleeming-sling', name_zh: '後斜吊帶', name_en: 'Posterior oblique sling', side: 'left', color: '#ef6c00', region_scope: ['trunk', 'lower_limb'], anchors: [
    { structure_id: 'EX-DEV-erector-spinae-L', position: [-0.035, 1.46, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.18, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-gluteus-maximus-L', position: [-0.09, 0.985, -0.132], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
  { id: 'EX-LINE-po-R', framework: 'vleeming-sling', name_zh: '後斜吊帶', name_en: 'Posterior oblique sling', side: 'right', color: '#ef6c00', region_scope: ['trunk', 'lower_limb'], anchors: [
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.46, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-erector-spinae-L', position: [-0.035, 1.18, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-gluteus-maximus-R', position: [0.09, 0.985, -0.132], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
  { id: 'EX-LINE-ao-L', framework: 'vleeming-sling', name_zh: '前斜吊帶', name_en: 'Anterior oblique sling', side: 'left', color: '#00897b', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-pectoralis-major-L', position: [-0.06, 1.26, 0.085], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-rectus-abdominis', position: [0, 1.08, 0.0875], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-external-oblique-R', position: [0.115, 1.03, 0.065], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
  { id: 'EX-LINE-ao-R', framework: 'vleeming-sling', name_zh: '前斜吊帶', name_en: 'Anterior oblique sling', side: 'right', color: '#00897b', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-pectoralis-major-R', position: [0.06, 1.26, 0.085], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-rectus-abdominis', position: [0, 1.08, 0.0875], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-external-oblique-L', position: [-0.115, 1.03, 0.065], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
  { id: 'EX-LINE-ls-L', framework: 'vleeming-sling', name_zh: '縱向吊帶', name_en: 'Longitudinal sling', side: 'left', color: '#5c6bc0', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-erector-spinae-L', position: [-0.035, 1.48, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-erector-spinae-L', position: [-0.035, 1.15, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-vertebral-column', position: [0, 1.07, -0.048], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
  { id: 'EX-LINE-ls-R', framework: 'vleeming-sling', name_zh: '縱向吊帶', name_en: 'Longitudinal sling', side: 'right', color: '#5c6bc0', region_scope: ['trunk'], anchors: [
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.48, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-erector-spinae-R', position: [0.035, 1.15, -0.09], evidence_to_next: 'not-reviewed' },
    { structure_id: 'EX-DEV-vertebral-column', position: [0, 1.07, -0.048], evidence_to_next: 'not-reviewed' },
  ], references: [REF_VLEEMING] },
];

function buildGeom(s) {
  const p = s.shape;
  if (p.kind === 'parts') {
    // 多片板組合成單一結構（胸腰筋膜中/前層：左右＋腰胸窗）
    return mergedGeom(
      p.parts.map((part) => transformGeom(boxPrimitive({ size: part.size }), { position: part.position })),
    );
  }
  if (p.kind === 'loft') {
    // 包絡 loft：來源幾何取樣成點雲後織殼（構造上不會嵌入來源）
    const sources = p.sources
      .map((id) => DEV_STRUCTURES.find((e) => e.id === id))
      .filter((e) => e && !('sources' in e.shape))
      .map((e) => ({ name: e.id, ...sampleGeom(buildGeom(e), 0.02) }));
    return loftedShell(sources, p);
  }
  let g;
  if (p.kind === 'sphere') g = spherePrimitive(p);
  else if (p.kind === 'capsule') g = capsulePrimitive(p);
  else if (p.kind === 'box') g = boxPrimitive(p);
  else if (p.kind === 'torus') g = torusPrimitive(p);
  else throw new Error(`unknown shape kind: ${p.kind}`);
  return transformGeom(g, s.t);
}

// ---------------------------------------------------------------------------
// 產出
// ---------------------------------------------------------------------------

const REGIONS = ['head_neck', 'trunk', 'upper_limb', 'lower_limb'];
const LAYERS = ['bone', 'muscle', 'nerve', 'fascia_shell'];
// 內建掃描路線（FR-16）：意象訓練用的站序與提示語（FR-21 朗讀同一份文字）。
// 只引用本資料集的結構 id；寫出前有交叉自檢。
const SCAN_ROUTES = [
  {
    id: 'EX-ROUTE-sole-to-crown',
    name_zh: '足底到頭頂',
    builtin: true,
    stations: [
      { structure_id: 'EX-DEV-foot-bones-R', seconds: 8, prompt_zh: '重量落在腳掌，像大樹的根' },
      { structure_id: 'EX-DEV-gastrocnemius-R', seconds: 8, prompt_zh: '感覺小腿後側的支撐' },
      { structure_id: 'EX-DEV-quadriceps-femoris-R', seconds: 10, prompt_zh: '大腿前側輕輕上提，不用力' },
      { structure_id: 'EX-DEV-pelvis', seconds: 10, prompt_zh: '骨盆像一只碗，安穩放下' },
      { structure_id: 'EX-DEV-rectus-abdominis', seconds: 10, prompt_zh: '腹部柔軟，讓呼吸自然下沉' },
      { structure_id: 'EX-DEV-diaphragm', seconds: 12, prompt_zh: '吸氣時橫膈下降，吐氣時回升' },
      { structure_id: 'EX-DEV-sternum', seconds: 8, prompt_zh: '胸口打開而不用力' },
      { structure_id: 'EX-DEV-rib-L', seconds: 8, prompt_zh: '肋骨隨呼吸微微開合' },
      { structure_id: 'EX-DEV-rib-R', seconds: 8, prompt_zh: '另一側也一樣，兩邊平衡' },
      { structure_id: 'EX-DEV-cranium', seconds: 8, prompt_zh: '頭頂輕輕向天空延伸' },
      { structure_id: 'EX-DEV-brain', seconds: 10, prompt_zh: '安靜地覺察整個身體' },
    ],
  },
  {
    id: 'EX-ROUTE-back-awareness',
    name_zh: '背部覺察',
    builtin: true,
    stations: [
      { structure_id: 'EX-DEV-pelvis', seconds: 8, prompt_zh: '坐骨向下扎根' },
      { structure_id: 'EX-DEV-erector-spinae-L', seconds: 8, prompt_zh: '左側豎脊肌像溫和的支架' },
      { structure_id: 'EX-DEV-erector-spinae-R', seconds: 8, prompt_zh: '右側也一樣，兩邊平衡' },
      { structure_id: 'EX-DEV-vertebral-column', seconds: 12, prompt_zh: '脊柱一節一節向上堆疊' },
      { structure_id: 'EX-DEV-spinal-cord', seconds: 10, prompt_zh: '神經安靜地傳遞訊息' },
      { structure_id: 'EX-DEV-tlf-posterior', seconds: 10, prompt_zh: '背側的筋膜像一件外衣' },
      { structure_id: 'EX-DEV-brainstem', seconds: 8, prompt_zh: '呼吸在這裡自動發生' },
      { structure_id: 'EX-DEV-brain', seconds: 10, prompt_zh: '整個背部安靜而清醒' },
    ],
  },
];

// 預設姿勢（FR-19）：骨骼擺位＝逐結構「繞樞紐旋轉＋平移」。
// 語義：finalPos = pivot + R·(orig − pivot) + offset（pivot 為原始座標系關節位置）。
// 深蹲的股骨 −65.2°／脛骨 +23.3° 由雙連桿 IK 解出（髖下移 34cm 後移 15cm，
// 踝關節保持原位 → 腳不離地）；寫出前有站點存在性自檢。
const TORSO_CHAIN = [
  'EX-DEV-vertebral-column', 'EX-DEV-cervical-vertebrae', 'EX-DEV-cranium', 'EX-DEV-mandible',
  'EX-DEV-sternocleidomastoid-L', 'EX-DEV-sternocleidomastoid-R', 'EX-DEV-sternum',
  'EX-DEV-rib-L', 'EX-DEV-rib-R', 'EX-DEV-pectoralis-major-L', 'EX-DEV-pectoralis-major-R',
  'EX-DEV-rectus-abdominis', 'EX-DEV-external-oblique-L', 'EX-DEV-external-oblique-R',
  'EX-DEV-erector-spinae-L', 'EX-DEV-erector-spinae-R', 'EX-DEV-diaphragm',
  'EX-DEV-clavicle-L', 'EX-DEV-clavicle-R', 'EX-DEV-scapula-L', 'EX-DEV-scapula-R',
  'EX-DEV-deltoid-L', 'EX-DEV-deltoid-R', 'EX-DEV-brachial-plexus-L', 'EX-DEV-brachial-plexus-R',
  'EX-DEV-spinal-cord', 'EX-DEV-brain', 'EX-DEV-brainstem',
  'EX-DEV-vagus-nerve-L', 'EX-DEV-vagus-nerve-R',
  'EX-DEV-tlf-posterior', 'EX-DEV-tlf-middle', 'EX-DEV-tlf-anterior',
  'EX-DEV-abdominal-fascia', 'EX-DEV-rectus-sheath-L', 'EX-DEV-rectus-sheath-R',
];
const ARM_CHAIN = (s) => [
  `EX-DEV-humerus-${s}`, `EX-DEV-biceps-brachii-${s}`, `EX-DEV-triceps-brachii-${s}`,
  `EX-DEV-hand-bones-${s}`, `EX-DEV-median-nerve-${s}`,
];
const LEG_CHAIN = (s) => [
  `EX-DEV-femur-${s}`, `EX-DEV-quadriceps-femoris-${s}`, `EX-DEV-hamstrings-${s}`,
  `EX-DEV-patella-${s}`, `EX-DEV-sciatic-nerve-${s}`, `EX-DEV-femoral-nerve-${s}`,
];
const SHANK_CHAIN = (s) => [
  `EX-DEV-tibia-${s}`, `EX-DEV-gastrocnemius-${s}`, `EX-DEV-tibial-nerve-${s}`,
];
const HIP_PIVOT = [0, 0.96, 0];
const T = (structure_id, pivot, rotate, offset) => ({ structure_id, pivot, rotate, offset });

const POSES = [
  {
    id: 'EX-POSE-neutral',
    name_zh: '站姿',
    builtin: true,
    description_zh: '耳、肩、髖、踝成一直線',
    transforms: [],
  },
  {
    id: 'EX-POSE-arms-overhead',
    name_zh: '手臂上舉',
    builtin: true,
    description_zh: '手臂從肩上延伸，肋骨不外翻',
    transforms: ['L', 'R'].flatMap((s) =>
      ARM_CHAIN(s).map((id) => T(id, [s === 'R' ? 0.165 : -0.165, 1.365, 0], [-170, 0, 0], [0, 0, 0])),
    ),
  },
  {
    id: 'EX-POSE-hip-hinge',
    name_zh: '髖鉸鏈',
    builtin: true,
    description_zh: '髖向後摺，脊柱保持長',
    transforms: [...TORSO_CHAIN, 'EX-DEV-iliopsoas-L', 'EX-DEV-iliopsoas-R', 'EX-DEV-gluteus-maximus-L', 'EX-DEV-gluteus-maximus-R']
      .map((id) => T(id, HIP_PIVOT, [45, 0, 0], [0, 0, 0])),
  },
  {
    id: 'EX-POSE-deep-squat',
    name_zh: '深蹲',
    builtin: true,
    description_zh: '髖膝踝三折疊，腳底均勻踩地',
    transforms: [
      // 軀幹鏈：前傾 12°，跟隨骨盆下移 34cm、後移 15cm
      ...TORSO_CHAIN.map((id) => T(id, HIP_PIVOT, [12, 0, 0], [0, -0.34, -0.15])),
      // 手臂前平舉（肩樞紐隨軀幹變換後的位置差）
      ...['L', 'R'].flatMap((s) =>
        ARM_CHAIN(s).map((id) =>
          T(id, [s === 'R' ? 0.165 : -0.165, 1.365, 0], [-80, 0, 0], [0, -0.349, -0.066]),
        ),
      ),
      // 髖區肌肉：僅跟隨骨盆平移
      ...['EX-DEV-iliopsoas-L', 'EX-DEV-iliopsoas-R', 'EX-DEV-gluteus-maximus-L', 'EX-DEV-gluteus-maximus-R']
        .map((id) => T(id, HIP_PIVOT, [0, 0, 0], [0, -0.34, -0.15])),
      // 大腿鏈：繞髖 −65.2°（膝前移上抬）＋骨盆位移
      ...['L', 'R'].flatMap((s) =>
        LEG_CHAIN(s).map((id) =>
          T(id, [s === 'R' ? 0.09 : -0.09, 0.96, 0], [-65.2, 0, 0], [0, -0.34, -0.15]),
        ),
      ),
      // 小腿鏈：繞膝 +23.3°＋補償平移（踝保持在原位，腳不離地）
      ...['L', 'R'].flatMap((s) => {
        const x = s === 'R' ? 0.085 : -0.085;
        const sx = s === 'R' ? 0.005 : -0.005;
        return [
          ...SHANK_CHAIN(s).map((id) => T(id, [x, 0.495, 0], [23.3, 0, 0], [sx, -0.0263, 0.1766])),
          T(`EX-DEV-fibula-${s}`, [s === 'R' ? 0.115 : -0.115, 0.495, 0], [23.3, 0, 0],
            [s === 'R' ? 0.025 : -0.025, -0.0263, 0.1766]),
        ];
      }),
      // 足骨不動（踩地）
    ],
  },
];

const DATA_VERSION = 'dev-5';

mkdirSync(modelsDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });
mkdirSync(iconsDir, { recursive: true });

// FR-13 間隙自檢：每個筋膜殼與所有軀幹骨/肌（以及殼彼此）的最小頂點距離 ≥ 2mm，
// 違反即中止——「不穿出或嵌入肌肉」以數值保證，不靠目視。
{
  const shells = DEV_STRUCTURES.filter((s) => s.layer === 'fascia_shell');
  const others = DEV_STRUCTURES.filter(
    (s) => s.layer === 'bone' || s.layer === 'muscle' || s.layer === 'nerve',
  );
  for (const shell of shells) {
    const gShell = sampleGeom(buildGeom(shell), 0.015);
    let worst = { id: '(none)', dist: Infinity, p: null, q: null };
    for (const other of [...others, ...shells.filter((x) => x.id !== shell.id)]) {
      const [d, p, q] = minVertexDistance(gShell, sampleGeom(buildGeom(other), 0.015), 0.002);
      if (d < worst.dist) worst = { id: other.id, dist: d, p, q };
    }
    const fmt = (v) => (v ? `(${v.map((x) => x.toFixed(3)).join(', ')})` : '');
    if (worst.dist < 0.002) {
      throw new Error(
        `FR-13 間隙自檢失敗：${shell.id}${fmt(worst.p)} 與 ${worst.id}${fmt(worst.q)} 最小距離 ${(worst.dist * 1000).toFixed(1)}mm < 2mm`,
      );
    }
    console.log(
      `間隙自檢 ${shell.id}: 最小 ${(worst.dist * 1000).toFixed(1)}mm（對 ${worst.id} ${fmt(worst.q)}）✓`,
    );
  }
}

const manifestFiles = [];
for (const region of REGIONS) {
  for (const layer of LAYERS) {
    const path = `${region}_${layer}.glb`;
    const members = DEV_STRUCTURES.filter((s) => s.mesh.startsWith(path + '#'));
    if (members.length === 0) continue;
    const { glb, triangles } = buildGlb(
      members.map((s) => ({ name: s.id, geom: buildGeom(s) })),
    );
    writeFileSync(join(modelsDir, path), glb);
    manifestFiles.push({
      path,
      region,
      layer,
      bytes: glb.length,
      triangles,
      structure_ids: members.map((s) => s.id).sort(),
    });
    console.log(`${path}: ${glb.length} bytes, ${triangles} triangles, ${members.length} structures`);
  }
}

const manifest = {
  version: DATA_VERSION,
  license: 'CC-BY-SA-4.0',
  files: manifestFiles,
};
writeFileSync(join(modelsDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

const structuresDoc = {
  version: DATA_VERSION,
  structures: [...DEV_STRUCTURES]
    .map(({ shape, t, ...record }) => {
      const out = { id: record.id, name_zh: record.name_zh ?? '', name_zh_source: record.name_zh_source, name_en: record.name_en, name_la: record.name_la, layer: record.layer, region: record.region, side: record.side, parent_id: record.parent_id ?? null, adjacent_ids: record.adjacent_ids ?? [], mesh: record.mesh, source: record.source };
      if (record.aliases_zh) out.aliases_zh = record.aliases_zh;
      if (record.motion) out.motion = record.motion; // FR-17 呼吸動畫角色
      return out;
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
};
writeFileSync(join(dataDir, 'structures.json'), JSON.stringify(structuresDoc, null, 2) + '\n');

// 筋膜線資料檔（FR-14）：通過 schemas/fascia-line.schema.json
const fasciaLinesDoc = {
  version: DATA_VERSION,
  lines: [...FASCIA_LINES]
    .map((line) => ({
      ...line,
      anchors: line.anchors.map((a, i) => {
        // 最後一個錨點沒有「到下一個」的連接，不帶 evidence_to_next
        if (i === line.anchors.length - 1) {
          const { evidence_to_next: _drop, ...rest } = a;
          return rest;
        }
        return a;
      }),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
};
writeFileSync(join(dataDir, 'fascia-lines.json'), JSON.stringify(fasciaLinesDoc, null, 2) + '\n');
console.log(`fascia lines: ${fasciaLinesDoc.lines.length}`);

// 掃描導引路線（FR-16）：內建路線隨資料檔發布（NFR-09：id 只存在資料檔）；
// 使用者自訂路線存 IndexedDB（schemas/scan-route.schema.json 同形狀）。
const scanRoutesDoc = {
  version: DATA_VERSION,
  routes: [...SCAN_ROUTES].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
};
{
  // 交叉自檢：站點結構必須存在於本資料集
  const ids = new Set(DEV_STRUCTURES.map((s) => s.id));
  for (const route of SCAN_ROUTES) {
    for (const st of route.stations) {
      if (!ids.has(st.structure_id)) {
        throw new Error(`掃描路線 ${route.id} 站點引用不存在的結構：${st.structure_id}`);
      }
    }
  }
}
writeFileSync(join(dataDir, 'scan-routes.json'), JSON.stringify(scanRoutesDoc, null, 2) + '\n');
console.log(`scan routes: ${scanRoutesDoc.routes.length}`);

// 姿勢資料檔（FR-19）：寫出前自檢（結構存在、每姿勢 id 不重複）
{
  const ids = new Set(DEV_STRUCTURES.map((s) => s.id));
  const poseIds = new Set();
  for (const pose of POSES) {
    if (poseIds.has(pose.id)) throw new Error(`姿勢 id 重複：${pose.id}`);
    poseIds.add(pose.id);
    for (const tr of pose.transforms) {
      if (!ids.has(tr.structure_id)) {
        throw new Error(`姿勢 ${pose.id} 引用不存在的結構：${tr.structure_id}`);
      }
    }
  }
  if (POSES.length < 3) throw new Error(`姿勢數 ${POSES.length} < 3（FR-19 至少 3 個）`);
}
const posesDoc = { version: DATA_VERSION, poses: [...POSES] };
writeFileSync(join(dataDir, 'poses.json'), JSON.stringify(posesDoc, null, 2) + '\n');
console.log(`poses: ${posesDoc.poses.length}`);

// ---------------------------------------------------------------------------
// PWA 圖示（PNG）：深青底 + 圓相（ensō）環，像素級繪製、無外部相依
// ---------------------------------------------------------------------------

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32LE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32LE(crc32(data), 8 + data.length);
  return out;
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const bg = [15, 46, 56]; // #0F2E38
  const ink = [232, 220, 200]; // #E8DCC8
  const cx = size / 2, cy = size / 2;
  const R = size * 0.30; // 環主半徑
  const T = size * 0.075; // 基礎環厚
  const gapA = -0.42; // 開口角度中心（弧度，右下方）
  const gapW = 0.34; // 開口半寬
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      let dAng = Math.abs(ang - gapA);
      if (dAng > Math.PI) dAng = 2 * Math.PI - dAng;
      // ensō：開口附近變細
      const taper = dAng < gapW ? dAng / gapW : 1;
      const thick = T * (0.35 + 0.65 * taper);
      const inRing = dist < R + thick / 2 && dist > R - thick / 2 && dAng > gapW * 0.25;
      const o = (y * size + x) * 4;
      if (inRing) {
        rgba[o] = ink[0]; rgba[o + 1] = ink[1]; rgba[o + 2] = ink[2]; rgba[o + 3] = 255;
      } else {
        rgba[o] = bg[0]; rgba[o + 1] = bg[1]; rgba[o + 2] = bg[2]; rgba[o + 3] = 255;
      }
    }
  }
  return encodePng(size, size, rgba);
}

writeFileSync(join(iconsDir, 'icon-192.png'), drawIcon(192));
writeFileSync(join(iconsDir, 'icon-512.png'), drawIcon(512));
writeFileSync(join(iconsDir, 'icon-maskable-512.png'), drawIcon(512));

console.log(`structures: ${structuresDoc.structures.length}`);
console.log('done.');
