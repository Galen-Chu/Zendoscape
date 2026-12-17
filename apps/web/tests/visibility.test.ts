import { describe, expect, it } from 'vitest';
import {
  appearanceOf,
  computeIsolateSet,
  FOCUS_DIM,
  unionBox,
  type VisibilityInput,
} from '../src/data/visibility';
import type { Structure } from '../src/data/types';

const baseInput: VisibilityInput = {
  layerVisible: { bone: true, muscle: true, fascia_nerve: true },
  layerOpacity: { bone: 1, muscle: 0.4, fascia_nerve: 0.3 },
  sideFilter: 'both',
  selectedId: null,
  mode: 'normal',
  isolateSet: new Set<string>(),
  focusRegion: null,
};

const femurL: Structure = {
  id: 'femur-L',
  name_zh: '股骨',
  name_zh_source: 'naer',
  name_en: 'Femur',
  layer: 'bone',
  region: 'lower_limb/thigh',
  side: 'left',
  parent_id: null,
  mesh: 'lower_limb_bone.glb#femur-L',
};
const femurR: Structure = {
  ...femurL,
  id: 'femur-R',
  side: 'right',
  mesh: 'lower_limb_bone.glb#femur-R',
};
const spine: Structure = {
  ...femurL,
  id: 'spine',
  name_zh: '脊柱',
  side: 'midline',
  region: 'trunk/back',
  layer: 'bone',
  mesh: 'trunk_bone.glb#spine',
};
const quadL: Structure = {
  ...femurL,
  id: 'quad-L',
  layer: 'muscle',
  mesh: 'lower_limb_muscle.glb#quad-L',
};

describe('appearanceOf（FR-02/03/06/07/09）', () => {
  it('圖層關閉 → 隱藏', () => {
    const out = appearanceOf(femurL, {
      ...baseInput,
      layerVisible: { ...baseInput.layerVisible, bone: false },
    });
    expect(out.visible).toBe(false);
  });

  it('透明度沿用該層滑桿值', () => {
    expect(appearanceOf(quadL, baseInput).opacity).toBe(0.4);
    expect(appearanceOf(femurL, baseInput).opacity).toBe(1);
  });

  it('聚焦模式：其他結構降為 15%，選中結構保持高亮不透明（FR-06）', () => {
    const input: VisibilityInput = { ...baseInput, mode: 'focus', selectedId: 'quad-L' };
    expect(appearanceOf(quadL, input).highlighted).toBe(true);
    expect(appearanceOf(quadL, input).opacity).toBeGreaterThanOrEqual(0.9);
    expect(appearanceOf(femurL, input).opacity).toBe(FOCUS_DIM);
  });

  it('隔離模式：集合外隱藏（FR-07）', () => {
    const isolate = new Set(['quad-L', 'femur-L']);
    const input: VisibilityInput = {
      ...baseInput,
      mode: 'isolate',
      selectedId: 'quad-L',
      isolateSet: isolate,
    };
    expect(appearanceOf(quadL, input).visible).toBe(true);
    expect(appearanceOf(femurR, input).visible).toBe(false);
    expect(appearanceOf(femurL, input).visible).toBe(true);
  });

  it('左右側篩選：midline 永遠顯示（FR-09）', () => {
    const input: VisibilityInput = { ...baseInput, sideFilter: 'right' };
    expect(appearanceOf(femurL, input).visible).toBe(false);
    expect(appearanceOf(femurR, input).visible).toBe(true);
    expect(appearanceOf(spine, input).visible).toBe(true);
  });

  it('區域選取：其他區域淡化但未消失（FR-04）', () => {
    const input: VisibilityInput = { ...baseInput, focusRegion: 'lower_limb' };
    expect(appearanceOf(femurL, input).opacity).toBe(1);
    expect(appearanceOf(spine, input).opacity).toBeLessThanOrEqual(0.15);
  });

  it('透明度 0 → visible false', () => {
    const input: VisibilityInput = {
      ...baseInput,
      layerOpacity: { ...baseInput.layerOpacity, muscle: 0 },
    };
    expect(appearanceOf(quadL, input).visible).toBe(false);
  });
});

describe('computeIsolateSet（FR-07：相鄰＋同一上層）', () => {
  const ribs: Structure = { ...spine, id: 'rib-L', parent_id: 'spine', region: 'trunk/chest' };
  const rib2: Structure = { ...ribs, id: 'rib2-L' };
  const structures = [spine, ribs, rib2, femurL, femurR];

  it('含自身與 adjacent_ids', () => {
    const iliopsoas: Structure = {
      ...quadL,
      id: 'iliopsoas-L',
      adjacent_ids: ['femur-L', 'pelvis'],
    };
    const set = computeIsolateSet([...structures, iliopsoas], 'iliopsoas-L');
    expect(set.has('iliopsoas-L')).toBe(true);
    expect(set.has('femur-L')).toBe(true);
  });

  it('同一 parent_id 的兄弟一併顯示', () => {
    const set = computeIsolateSet(structures, 'rib-L');
    expect(set.has('rib2-L')).toBe(true); // 同 parent
    expect(set.has('femurR-not')).toBe(false);
    expect(set.has('femur-L')).toBe(false); // 無關結構不顯示
  });

  it('找不到的 id → 只含自身', () => {
    expect(computeIsolateSet(structures, 'ghost')).toEqual(new Set(['ghost']));
  });
});

describe('unionBox', () => {
  it('空集合 → null', () => {
    expect(unionBox([])).toBeNull();
  });

  it('涵蓋所有輸入球', () => {
    const box = unionBox([
      { center: [0, 0, 0], radius: 1 },
      { center: [4, 0, 0], radius: 1 },
    ]);
    expect(box).not.toBeNull();
    expect(box!.center[0]).toBeCloseTo(2);
    expect(box!.radius).toBeGreaterThanOrEqual(3);
  });
});
