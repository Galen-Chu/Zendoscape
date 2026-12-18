/** Box3 → 包圍球（store.boxes 的型狀）；ModelFile 與 PoseDriver 共用 */
import * as THREE from 'three';
import type { Box3Like } from '../data/types';

export function box3ToSphere(box: THREE.Box3): Box3Like {
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const radius = Math.hypot(size.x, size.y, size.z) / 2 || 0.01;
  return { center: [center.x, center.y, center.z], radius };
}
