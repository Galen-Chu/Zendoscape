/** 姿勢驅動（FR-19）：切換姿勢時對所有姿勢涉及的結構做 600ms 補間
 * （位置 lerp＋姿態 slerp＝平滑過渡）；期間懸置呼吸，結束後重捕呼吸基準
 * 並重算包圍球——姿勢下掃描對焦、FP 錨點仍然正確。
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useViewerStore } from '../state/viewerStore';
import { getStructureObject } from './structureRegistry';
import { box3ToSphere } from './boxes';
import { recaptureBreathBases, suspendBreath } from './breathMotion';
import { easeInOutQuad, eulerDegToQuaternion, interpolatePose } from './posing';

interface TweenItem {
  id: string;
  obj: THREE.Object3D;
  fromPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  toPos: THREE.Vector3;
  toQuat: THREE.Quaternion;
}

interface PoseTween {
  startMs: number;
  durationMs: number;
  items: TweenItem[];
}

/** 目標節點變換：g → R·(g−pivot) + pivot + offset ⇒ position = pivot + offset − R·pivot */
function targetNodeTransform(tr: {
  pivot: [number, number, number];
  rotate: [number, number, number];
  offset: [number, number, number];
}): { pos: THREE.Vector3; quat: THREE.Quaternion } {
  const quat = eulerDegToQuaternion(tr.rotate);
  const rotatedPivot = new THREE.Vector3(...tr.pivot).applyQuaternion(quat);
  const pos = new THREE.Vector3(...tr.pivot).sub(rotatedPivot).add(new THREE.Vector3(...tr.offset));
  return { pos, quat };
}

export function PoseDriver() {
  const poseCmd = useViewerStore((s) => s.poseCmd);
  const poses = useViewerStore((s) => s.poses);
  const tweenRef = useRef<PoseTween | null>(null);
  const lastNonce = useRef(0);

  useEffect(() => {
    if (!poseCmd || poseCmd.nonce === lastNonce.current) return;
    lastNonce.current = poseCmd.nonce;
    const pose = poses.find((p) => p.id === poseCmd.poseId) ?? null;
    // 聯集：任一姿勢提到的結構都要參與補間（未在目標姿勢者回到單位變換）
    const union = new Set<string>();
    for (const p of poses) for (const t of p.transforms) union.add(t.structure_id);
    const items: TweenItem[] = [];
    for (const id of union) {
      const obj = getStructureObject(id);
      if (!obj) continue; // 檔案未載入：跳過（姿勢只在已載入結構上生效）
      const tr = pose?.transforms.find((t) => t.structure_id === id);
      const target = tr ? targetNodeTransform(tr) : { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
      items.push({
        id,
        obj,
        fromPos: obj.position.clone(),
        fromQuat: obj.quaternion.clone(),
        toPos: target.pos,
        toQuat: target.quat,
      });
    }
    if (items.length === 0) return;
    suspendBreath(true);
    tweenRef.current = { startMs: performance.now(), durationMs: 600, items };
  }, [poseCmd, poses]);

  useFrame(() => {
    const tw = tweenRef.current;
    if (!tw) return;
    const raw = Math.min(1, (performance.now() - tw.startMs) / tw.durationMs);
    const k = easeInOutQuad(raw);
    for (const it of tw.items) {
      const { pos, quat } = interpolatePose(it.fromPos, it.fromQuat, it.toPos, it.toQuat, k);
      it.obj.position.copy(pos);
      it.obj.quaternion.copy(quat);
    }
    if (raw >= 1) {
      tweenRef.current = null;
      suspendBreath(false);
      recaptureBreathBases();
      const store = useViewerStore.getState();
      for (const it of tw.items) {
        it.obj.updateMatrixWorld(true);
        store.setBox(it.id, box3ToSphere(new THREE.Box3().setFromObject(it.obj)));
      }
    }
  });

  return null;
}
