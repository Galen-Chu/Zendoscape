/**
 * 場景事件傳遞（React context）：
 * 拾取判定（點擊 vs 拖曳旋轉）與懸停回饋只在場景內部傳遞，不進 store。
 */
import { createContext, useContext } from 'react';

export interface ScenePointerState {
  /** 最近一次 pointerdown 的螢幕座標（判定點擊 vs 拖曳） */
  downAt: { x: number; y: number } | null;
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
}

export const ScenePointerContext = createContext<ScenePointerState | null>(null);

export function useScenePointer(): ScenePointerState {
  const ctx = useContext(ScenePointerContext);
  if (!ctx) throw new Error('useScenePointer 必須在 ScenePointerContext 內使用');
  return ctx;
}

/** 螢幕位移小於此值視為點選而非拖曳（px） */
export const PICK_TOLERANCE_PX = 6;
