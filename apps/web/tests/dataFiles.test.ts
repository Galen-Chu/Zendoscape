/**
 * 提交在 repo 中的資料與模型一致性（asset-pipeline.md 步驟 8）：
 * structures.json ↔ manifest.json ↔ glb 節點三方一致，且 glb 可被 three 的
 * GLTFLoader 解析。
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Object3D } from 'three';
import type { Manifest, StructuresDoc } from '../src/data/types';

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const dataDir = join(repoRoot, 'data');
const modelsDir = join(repoRoot, 'assets', 'models');

const doc = JSON.parse(readFileSync(join(dataDir, 'structures.json'), 'utf8')) as StructuresDoc;
const manifest = JSON.parse(readFileSync(join(modelsDir, 'manifest.json'), 'utf8')) as Manifest;

function loadGlb(absPath: string): Promise<Object3D> {
  const buf = readFileSync(absPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  return new Promise<Object3D>((res, rej) => {
    new GLTFLoader().parse(
      ab,
      '',
      (gltf) => res(gltf.scene),
      (err) => rej(err),
    );
  });
}

function meshNames(root: Object3D): string[] {
  const names: string[] = [];
  root.traverse((o) => {
    if ((o as { isMesh?: boolean }).isMesh && o.name) names.push(o.name);
  });
  return names;
}

describe('提交的資料檔（asset-pipeline 步驟 8）', () => {
  it('manifest 每個檔案的 bytes 與實際檔案大小一致', () => {
    for (const f of manifest.files) {
      const abs = join(modelsDir, f.path);
      expect(existsSync(abs), `${f.path} 存在`).toBe(true);
      expect(readFileSync(abs).length, `${f.path} bytes`).toBe(f.bytes);
    }
  });

  it.each(manifest.files.map((f) => [f.path, f] as const))(
    '%s 可被 GLTFLoader 解析且節點＝structure_ids',
    async (path, f) => {
      const scene = await loadGlb(join(modelsDir, path));
      const names = meshNames(scene).sort();
      expect(names).toEqual([...f.structure_ids].sort());
      expect(names.length).toBeGreaterThan(0);
    },
  );

  it('structures.json 每筆 mesh 都指向 manifest 檔案且節點名＝id', () => {
    const paths = new Set(manifest.files.map((f) => f.path));
    for (const s of doc.structures) {
      const [file, node] = s.mesh.split('#');
      expect(paths.has(file), `${s.id} → ${file}`).toBe(true);
      expect(node).toBe(s.id);
    }
  });

  it('manifest 的 structure_ids 都存在於 structures.json', () => {
    const ids = new Set(doc.structures.map((s) => s.id));
    for (const f of manifest.files) {
      for (const id of f.structure_ids) expect(ids.has(id), id).toBe(true);
    }
  });

  it('glb 檔頭是 glTF binary magic', () => {
    for (const f of manifest.files) {
      const head = readFileSync(join(modelsDir, f.path)).subarray(0, 4).toString('ascii');
      expect(head).toBe('glTF');
    }
  });
});
