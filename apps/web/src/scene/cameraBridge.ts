/** UI ↔ 相機的唯讀橋（FR-15 收藏視角需要讀取／還原鏡頭位置）。
 *
 * CameraRig 掛載時註冊 camera＋controls；ViewShelf（UI）經 getCameraSnapshot
 * 讀取目前鏡頭，還原則走 store 的 'restore' CameraCmd（仍由 CameraRig 執行）。
 * 場景邏輯留在 scene/，UI 不直接觸碰 Three 物件。
 */
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js';

export interface CameraSnapshot {
  position: [number, number, number];
  target: [number, number, number];
}

let cameraRef: THREE.Camera | null = null;
let controlsRef: OrbitControlsImpl | null = null;

export function registerCameraHandle(
  camera: THREE.Camera | null,
  controls: OrbitControlsImpl | null,
): void {
  cameraRef = camera;
  controlsRef = controls;
}

export function getCameraSnapshot(): CameraSnapshot | null {
  if (!cameraRef) return null;
  const target = controlsRef ? controlsRef.target : null;
  return {
    position: [cameraRef.position.x, cameraRef.position.y, cameraRef.position.z],
    target: target ? [target.x, target.y, target.z] : [0, 0.98, 0],
  };
}

/** 第一人稱（FR-18）進出時直接套用快照（不經 tween，避免穿越模型） */
export function applyCameraSnapshotDirectly(snap: CameraSnapshot): boolean {
  if (!cameraRef) return false;
  cameraRef.position.set(...snap.position);
  if (controlsRef) {
    controlsRef.target.set(...snap.target);
    controlsRef.update();
  } else {
    cameraRef.lookAt(...snap.target);
  }
  return true;
}
