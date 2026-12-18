/** 呼吸動畫驅動（FR-17）：每幀依 store 的節奏套用相位；關閉時復原基準變換 */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useViewerStore } from '../state/viewerStore';
import {
  applyBreathTransforms,
  breathEntryList,
  breathPhase,
  isBreathSuspended,
  resetBreathTransforms,
} from './breathMotion';

export function Breath() {
  const breath = useViewerStore((s) => s.breath);
  const startedAtRef = useRef(performance.now());
  const dirtyRef = useRef(false);

  // 節奏變更時重新起算（維持單調時鐘，只重設相位起點）
  useEffect(() => {
    startedAtRef.current = performance.now();
  }, [breath.inhaleSec, breath.exhaleSec]);

  useFrame(() => {
    const entries = breathEntryList();
    if (entries.length === 0) return;
    if (isBreathSuspended()) return; // 姿勢補間中（PoseDriver 負責）
    if (!breath.enabled) {
      if (dirtyRef.current) {
        resetBreathTransforms(entries);
        dirtyRef.current = false;
      }
      return;
    }
    const t = (performance.now() - startedAtRef.current) / 1000;
    applyBreathTransforms(entries, breathPhase(t, breath.inhaleSec, breath.exhaleSec));
    dirtyRef.current = true;
  });

  return null;
}
