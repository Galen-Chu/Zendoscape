/**
 * 剖面切割（FR-11）：三個固定解剖平面，用常數位移開關／拖曳，不重編著色器
 *
 * three.js 的 clipping 需求：renderer.localClippingEnabled＝true、
 * material.clippingPlanes 指向本模組的共用陣列。平面關閉時把常數移到
 * 遠離身體的位置（模型半徑 <1m）→ 不裁切任何東西；平面數固定為 3，
 * 著色器只編譯一次，切換與拖曳都不觸發重編（避免閃爍）。
 *
 * 語意：three 保留「有符號距離 ≥ 0」＝＋法線側。法線取負軸、常數＝pos，
 * 得到「保留該軸座標 ≤ pos 的部分」：矢狀面保留 x≤pos（左半）、冠狀面保留
 * z≤pos（後半）、水平面保留 y≤pos（下半）；滑桿往正值拉＝切面向對側移動。
 */
import * as THREE from 'three';
import type { ClipPlaneId, ClipState } from '../data/types';

export const CLIP_NORMALS: Record<ClipPlaneId, THREE.Vector3> = {
  sagittal: new THREE.Vector3(-1, 0, 0),
  coronal: new THREE.Vector3(0, 0, -1),
  axial: new THREE.Vector3(0, -1, 0),
};

/** 關閉時的常數：負軸法線配 +5 → 距離 = -x + 5 > 0，全部保留 */
export const CLIP_OFF_CONSTANT = 5;

export const CLIP_PLANES: Record<ClipPlaneId, THREE.Plane> = {
  sagittal: new THREE.Plane(CLIP_NORMALS.sagittal.clone(), CLIP_OFF_CONSTANT),
  coronal: new THREE.Plane(CLIP_NORMALS.coronal.clone(), CLIP_OFF_CONSTANT),
  axial: new THREE.Plane(CLIP_NORMALS.axial.clone(), CLIP_OFF_CONSTANT),
};

/** 所有分層材質共用的裁切平面陣列（內容物固定三個，常數隨狀態變動） */
export const activeClipPlanes: THREE.Plane[] = [
  CLIP_PLANES.sagittal,
  CLIP_PLANES.coronal,
  CLIP_PLANES.axial,
];

/** 依 store 狀態更新三個平面的常數（軸座標 ≤ pos 的部分保留） */
export function applyClipState(state: ClipState): void {
  for (const id of Object.keys(CLIP_PLANES) as ClipPlaneId[]) {
    const { on, pos } = state[id];
    CLIP_PLANES[id].constant = on ? pos : CLIP_OFF_CONSTANT;
  }
}
