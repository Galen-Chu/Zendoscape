/** 顯示狀態的純函式計算：圖層開關、透明度、左右側篩選、聚焦、隔離、區域淡化 */
import { uiLayerOf, type Box3Like, type SideFilter, type Structure, type UiLayer } from './types';

export interface VisibilityInput {
  layerVisible: Record<UiLayer, boolean>;
  layerOpacity: Record<UiLayer, number>;
  sideFilter: SideFilter;
  selectedId: string | null;
  mode: 'normal' | 'focus' | 'isolate';
  isolateSet: ReadonlySet<string>;
  focusRegion: string | null;
}

export interface StructureAppearance {
  visible: boolean;
  opacity: number;
  highlighted: boolean;
}

/** 其他結構在聚焦模式下淡化的目標值（FR-06：其他結構降為 15%） */
export const FOCUS_DIM = 0.15;
/** 區域選取時，其他區域淡化的乘數（FR-04：其他部位淡化） */
export const REGION_DIM = 0.15;

export function appearanceOf(s: Structure, input: VisibilityInput): StructureAppearance {
  const layer = uiLayerOf(s.layer);
  if (!input.layerVisible[layer]) return { visible: false, opacity: 0, highlighted: false };

  if (input.sideFilter !== 'both' && s.side !== 'midline' && s.side !== input.sideFilter) {
    return { visible: false, opacity: 0, highlighted: false };
  }

  const isSelected = input.selectedId === s.id;

  if (input.mode === 'isolate') {
    if (!input.isolateSet.has(s.id)) return { visible: false, opacity: 0, highlighted: false };
    return { visible: true, opacity: input.layerOpacity[layer], highlighted: isSelected };
  }

  let opacity = input.layerOpacity[layer];
  if (input.focusRegion && !s.region.startsWith(input.focusRegion)) {
    opacity = Math.min(opacity, REGION_DIM);
  }
  if (input.mode === 'focus' && input.selectedId && !isSelected) {
    opacity = FOCUS_DIM;
  }
  if (isSelected) opacity = Math.max(opacity, 0.9);
  return { visible: opacity > 0.001, opacity, highlighted: isSelected };
}

/** 隔離集合（FR-07）：選中結構＋adjacent_ids＋同一 parent_id 的兄弟 */
export function computeIsolateSet(structures: Structure[], id: string): Set<string> {
  const set = new Set<string>([id]);
  const target = structures.find((s) => s.id === id);
  if (!target) return set;
  for (const a of target.adjacent_ids ?? []) set.add(a);
  if (target.parent_id) {
    for (const s of structures) if (s.parent_id === target.parent_id) set.add(s.id);
  }
  return set;
}

/** 由多個包圍球求聯合包圍球（相機對焦用） */
export function unionBox(boxes: Box3Like[]): Box3Like | null {
  if (boxes.length === 0) return null;
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.center[0] - b.radius);
    minY = Math.min(minY, b.center[1] - b.radius);
    minZ = Math.min(minZ, b.center[2] - b.radius);
    maxX = Math.max(maxX, b.center[0] + b.radius);
    maxY = Math.max(maxY, b.center[1] + b.radius);
    maxZ = Math.max(maxZ, b.center[2] + b.radius);
  }
  const center: [number, number, number] = [
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2,
  ];
  const radius = Math.hypot(maxX - center[0], maxY - center[1], maxZ - center[2]);
  return { center, radius };
}
