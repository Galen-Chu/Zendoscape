/** 呼吸動畫（FR-17）：參與結構的登錄檔＋相位與變換計算（純函式可單元測試）。
 *
 * ModelFile 載入時依 structure.motion 註冊 mesh；Breath 元件每幀套用相位。
 * 變換只動 instance 的 position／scale，不改幾何資料（NFR-06）。
 */
import type * as THREE from 'three';
import type { Structure } from '../data/types';

export type BreathMotion = NonNullable<Structure['motion']>;

export interface BreathEntry {
  motion: BreathMotion;
  object: THREE.Object3D;
  basePosition: THREE.Vector3;
  baseScale: THREE.Vector3;
}

const entries = new Map<string, BreathEntry>();

export function registerBreathObject(id: string, motion: BreathMotion, object: THREE.Object3D) {
  entries.set(id, {
    motion,
    object,
    basePosition: object.position.clone(),
    baseScale: object.scale.clone(),
  });
}

export function unregisterBreathObject(id: string) {
  entries.delete(id);
}

export function breathEntryList(): BreathEntry[] {
  return [...entries.values()];
}

/** 姿勢補間期間懸置呼吸（避免兩個驅動同時寫 position） */
let suspended = false;

export function suspendBreath(flag: boolean): void {
  suspended = flag;
}

export function isBreathSuspended(): boolean {
  return suspended;
}

/** 姿勢定位完成後重捕基準（呼吸幅度疊加在新姿勢之上） */
export function recaptureBreathBases(): void {
  for (const e of entries.values()) {
    e.basePosition.copy(e.object.position);
    e.baseScale.copy(e.object.scale);
  }
}

/**
 * 呼吸相位：0（吐氣底）→ 1（吸滿）→ 0。吸氣段前 15% 略作停頓前的緩啟，
 * 兩段皆用餘弦緩動，節奏可調（吸／吐秒數獨立，FR-17）。
 */
export function breathPhase(tSec: number, inhaleSec: number, exhaleSec: number): number {
  const inhale = Math.max(0.5, inhaleSec);
  const exhale = Math.max(0.5, exhaleSec);
  const cycle = inhale + exhale;
  const t = ((tSec % cycle) + cycle) % cycle;
  if (t < inhale) {
    return 0.5 - 0.5 * Math.cos(Math.PI * (t / inhale));
  }
  return 0.5 + 0.5 * Math.cos(Math.PI * ((t - inhale) / exhale));
}

/** 吸氣幅度（相位 1 時的外觀）：橫膈下移 18mm＋輕微變扁；肋骨擴張 3.5% */
export const BREATH_AMPLITUDE = {
  diaphragmDescend: 0.018,
  diaphragmFlatten: 0.12,
  ribExpand: 0.035,
  ribLift: 0.012,
} as const;

export function applyBreathTransforms(list: BreathEntry[], phase: number): void {
  for (const e of list) {
    if (e.motion === 'breath-diaphragm') {
      e.object.position.y = e.basePosition.y - BREATH_AMPLITUDE.diaphragmDescend * phase;
      e.object.scale.set(
        e.baseScale.x * (1 + 0.02 * phase),
        e.baseScale.y * (1 - BREATH_AMPLITUDE.diaphragmFlatten * phase),
        e.baseScale.z * (1 + 0.02 * phase),
      );
    } else {
      e.object.scale.set(
        e.baseScale.x * (1 + BREATH_AMPLITUDE.ribExpand * phase),
        e.baseScale.y * (1 + BREATH_AMPLITUDE.ribLift * phase),
        e.baseScale.z * (1 + BREATH_AMPLITUDE.ribExpand * phase),
      );
    }
  }
}

export function resetBreathTransforms(list: BreathEntry[]): void {
  for (const e of list) {
    e.object.position.copy(e.basePosition);
    e.object.scale.copy(e.baseScale);
  }
}
