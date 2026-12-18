/** 姿勢數學（FR-19）：繞樞紐旋轉＋平移；補間工具。純函式可單元測試。
 * 模型幾何為世界座標烘焙（節點變換＝單位），故：
 *   finalPos = pivot + R·(orig − pivot) + offset
 *   finalQuat = R（節點姿態由單位旋轉到 R）
 */
import * as THREE from 'three';
import type { PoseTransform } from '../data/types';

/** 歐拉角（度，XYZ）→ 四元數 */
export function eulerDegToQuaternion(rotate: readonly [number, number, number]): THREE.Quaternion {
  const d2r = Math.PI / 180;
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotate[0] * d2r, rotate[1] * d2r, rotate[2] * d2r, 'XYZ'),
  );
}

/** 姿勢變換後的目標位置（原座標 orig → 姿勢座標） */
export function poseTransformPoint(
  orig: readonly [number, number, number],
  tr: PoseTransform,
): [number, number, number] {
  const q = eulerDegToQuaternion(tr.rotate);
  const v = new THREE.Vector3(orig[0] - tr.pivot[0], orig[1] - tr.pivot[1], orig[2] - tr.pivot[2]);
  v.applyQuaternion(q);
  return [v.x + tr.pivot[0] + tr.offset[0], v.y + tr.pivot[1] + tr.offset[1], v.z + tr.pivot[2] + tr.offset[2]];
}

/** 補間（FR-19 平滑過渡）：位置 lerp＋姿態 slerp，k∈[0,1] */
export function interpolatePose(
  fromPos: THREE.Vector3,
  fromQuat: THREE.Quaternion,
  toPos: THREE.Vector3,
  toQuat: THREE.Quaternion,
  k: number,
): { pos: THREE.Vector3; quat: THREE.Quaternion } {
  const pos = fromPos.clone().lerp(toPos, k);
  const quat = new THREE.Quaternion().slerpQuaternions(fromQuat, toQuat, k);
  return { pos, quat };
}

export function easeInOutQuad(k: number): number {
  return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
}
