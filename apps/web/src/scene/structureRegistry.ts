/** 已載入結構的 Object3D 登錄檔：ModelFile 載入時註冊，PoseDriver 等場景功能查用 */
import type * as THREE from 'three';

const objects = new Map<string, THREE.Object3D>();

export function registerStructureObject(id: string, object: THREE.Object3D): void {
  objects.set(id, object);
}

export function unregisterStructureObject(id: string): void {
  objects.delete(id);
}

export function getStructureObject(id: string): THREE.Object3D | undefined {
  return objects.get(id);
}

export function structureObjectIds(): string[] {
  return [...objects.keys()];
}
