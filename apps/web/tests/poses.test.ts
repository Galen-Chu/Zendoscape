/** 階段 5：姿勢數學（含 IK 手算對照）、收縮標示、資料不變量 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { useViewerStore } from '../src/state/viewerStore';
import { eulerDegToQuaternion, interpolatePose, poseTransformPoint } from '../src/scene/posing';
import type { Manifest, PosesDoc, StructuresDoc } from '../src/data/types';

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const doc = JSON.parse(readFileSync(join(repoRoot, 'data', 'structures.json'), 'utf8')) as StructuresDoc;
const manifest = JSON.parse(
  readFileSync(join(repoRoot, 'assets', 'models', 'manifest.json'), 'utf8'),
) as Manifest;
const posesDoc = JSON.parse(readFileSync(join(repoRoot, 'data', 'poses.json'), 'utf8')) as PosesDoc;

function stubFetch() {
  const urls: Record<string, unknown> = {
    '/data/structures.json': doc,
    '/assets/models/manifest.json': manifest,
    '/data/poses.json': posesDoc,
    '/data/scan-routes.json': { version: '', routes: [] },
    '/data/fascia-lines.json': { version: '', lines: [] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: url in urls,
      status: url in urls ? 200 : 404,
      json: async () => {
        if (!(url in urls)) throw new Error('404');
        return urls[url];
      },
    })),
  );
}

const poseById = (id: string) => posesDoc.poses.find((p) => p.id === id)!;
const transformOf = (poseId: string, structureId: string) =>
  poseById(poseId).transforms.find((t) => t.structure_id === structureId)!;

describe('姿勢資料不變量（FR-19）', () => {
  it('至少 3 個姿勢，含中立站姿（空變換），全部結構存在', () => {
    expect(posesDoc.poses.length).toBeGreaterThanOrEqual(3);
    const neutral = posesDoc.poses.find((p) => p.transforms.length === 0);
    expect(neutral).toBeTruthy();
    const ids = new Set(doc.structures.map((s) => s.id));
    for (const pose of posesDoc.poses) {
      for (const tr of pose.transforms) {
        expect(ids.has(tr.structure_id)).toBe(true);
      }
    }
  });

  it('深蹲有股骨與脛骨變換；手臂上舉有手臂鏈', () => {
    const squat = poseById('EX-POSE-deep-squat');
    expect(squat.transforms.some((t) => t.structure_id === 'EX-DEV-femur-R')).toBe(true);
    expect(squat.transforms.some((t) => t.structure_id === 'EX-DEV-tibia-R')).toBe(true);
    const arms = poseById('EX-POSE-arms-overhead');
    expect(arms.transforms.some((t) => t.structure_id === 'EX-DEV-hand-bones-R')).toBe(true);
    expect(arms.transforms.some((t) => t.structure_id === 'EX-DEV-humerus-L')).toBe(true);
  });
});

describe('姿勢數學（posing.ts）', () => {
  it('純平移：任何點加上 offset', () => {
    const out = poseTransformPoint([1, 2, 3], {
      structure_id: 'x',
      pivot: [0, 0, 0],
      rotate: [0, 0, 0],
      offset: [0.1, 0.2, 0.3],
    });
    expect(out).toEqual([1.1, 2.2, 3.3]);
  });

  it('繞 z 軸 90°：x 軸上的點轉到 y 軸', () => {
    const out = poseTransformPoint([1, 0, 0], {
      structure_id: 'x',
      pivot: [0, 0, 0],
      rotate: [0, 0, 90],
      offset: [0, 0, 0],
    });
    expect(out[0]).toBeCloseTo(0, 6);
    expect(out[1]).toBeCloseTo(1, 6);
  });

  it('樞紐平移：繞非原點樞紐旋轉，樞紐本身不動', () => {
    const out = poseTransformPoint([5, 5, 0], {
      structure_id: 'x',
      pivot: [5, 5, 0],
      rotate: [0, 0, 37],
      offset: [0, 0, 0],
    });
    expect(out[0]).toBeCloseTo(5, 6);
    expect(out[1]).toBeCloseTo(5, 6);
  });

  it('深蹲（IK 對照）：股骨膝端前移上抬至 0.469/0.177；脛骨踝端留在原地', () => {
    // 股骨（右）：原膝端 (0.09, 0.60, 0) → (0.09, 0.4687, 0.1766)
    const knee = poseTransformPoint([0.09, 0.6, 0], transformOf('EX-POSE-deep-squat', 'EX-DEV-femur-R'));
    expect(knee[0]).toBeCloseTo(0.09, 3);
    expect(knee[1]).toBeCloseTo(0.4687, 3);
    expect(knee[2]).toBeCloseTo(0.1766, 3);
    // 脛骨（右）：原踝端 (0.085, 0.175, 0) → 留在 (0.09, 0.175, 0.05)＝腳不離地
    const ankle = poseTransformPoint([0.085, 0.175, 0], transformOf('EX-POSE-deep-squat', 'EX-DEV-tibia-R'));
    expect(ankle[0]).toBeCloseTo(0.09, 3);
    expect(ankle[1]).toBeCloseTo(0.175, 3);
    expect(ankle[2]).toBeCloseTo(0.05, 3);
    // 足骨無變換：踩地不動
    expect(transformOf('EX-POSE-deep-squat', 'EX-DEV-foot-bones-R')).toBeUndefined();
  });

  it('手臂上舉：手骨中心移到頭頂上方（y≈1.746 > 顱頂 1.72）', () => {
    const hand = poseTransformPoint(
      [0.252, 0.98, 0.01],
      transformOf('EX-POSE-arms-overhead', 'EX-DEV-hand-bones-R'),
    );
    expect(hand[1]).toBeCloseTo(1.7459, 3);
    expect(hand[1]).toBeGreaterThan(1.72);
  });

  it('髖鉸鏈：頭前傾下移（y≈1.434, z≈0.474）', () => {
    const head = poseTransformPoint([0, 1.63, 0], transformOf('EX-POSE-hip-hinge', 'EX-DEV-cranium'));
    expect(head[1]).toBeCloseTo(1.4338, 3);
    expect(head[2]).toBeCloseTo(0.4738, 3);
  });

  it('補間：單位→90° 的中點為 45°（slerp）', () => {
    const from = new THREE.Quaternion();
    const to = eulerDegToQuaternion([0, 90, 0]);
    const mid = interpolatePose(
      new THREE.Vector3(0, 0, 0),
      from,
      new THREE.Vector3(1, 0, 0),
      to,
      0.5,
    );
    const expected = eulerDegToQuaternion([0, 45, 0]);
    // 以旋轉角比較（四元數雙覆蓋，取較小夾角）
    const angle = 2 * Math.acos(Math.min(1, Math.abs(mid.quat.dot(expected))));
    expect(angle).toBeCloseTo(0, 3);
    expect(mid.pos.x).toBeCloseTo(0.5, 6);
  });
});

describe('store：姿勢與收縮（FR-19/20）', () => {
  beforeEach(() => {
    useViewerStore.setState({
      poses: [],
      activePoseId: null,
      poseCmd: null,
      contractedIds: new Set<string>(),
      byId: Object.fromEntries(doc.structures.map((s) => [s.id, s])),
    });
    stubFetch();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('init：載入姿勢，預設＝第一個（站姿）', async () => {
    await useViewerStore.getState().init();
    const s = useViewerStore.getState();
    expect(s.poses.length).toBe(posesDoc.poses.length);
    expect(s.activePoseId).toBe(posesDoc.poses[0]!.id);
  });

  it('setPose：未知 id 或重複 id 無效；有效 id 發出指令且 nonce 遞增', async () => {
    await useViewerStore.getState().init();
    useViewerStore.getState().setPose('no-such-pose');
    expect(useViewerStore.getState().poseCmd).toBeNull();
    useViewerStore.getState().setPose('EX-POSE-arms-overhead');
    const cmd1 = useViewerStore.getState().poseCmd!;
    expect(cmd1.poseId).toBe('EX-POSE-arms-overhead');
    useViewerStore.getState().setPose('EX-POSE-arms-overhead'); // 重複：無新指令
    expect(useViewerStore.getState().poseCmd).toBe(cmd1);
    useViewerStore.getState().setPose('EX-POSE-deep-squat');
    expect(useViewerStore.getState().poseCmd!.nonce).toBeGreaterThan(cmd1.nonce);
  });

  it('toggleContraction：僅肌肉可標示；可切換可清除（FR-20）', () => {
    const muscle = doc.structures.find((s) => s.layer === 'muscle')!;
    const bone = doc.structures.find((s) => s.layer === 'bone')!;
    useViewerStore.getState().toggleContraction(muscle.id);
    expect(useViewerStore.getState().contractedIds.has(muscle.id)).toBe(true);
    useViewerStore.getState().toggleContraction(bone.id);
    expect(useViewerStore.getState().contractedIds.has(bone.id)).toBe(false); // 骨骼不可
    useViewerStore.getState().toggleContraction(muscle.id);
    expect(useViewerStore.getState().contractedIds.has(muscle.id)).toBe(false);
  });
});
