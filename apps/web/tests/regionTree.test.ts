import { describe, expect, it } from 'vitest';
import {
  buildRegionTree,
  displayName,
  filterTreeBySide,
  findRegionNode,
  structuresUnder,
} from '../src/data/regionTree';
import type { Side, Structure } from '../src/data/types';

const s = (
  id: string,
  region: string,
  name_zh = '',
  name_en = id,
  side: Side = 'midline',
): Structure => ({
  id,
  name_zh,
  name_zh_source: 'naer',
  name_en,
  layer: 'bone',
  region,
  side,
  parent_id: null,
  mesh: `trunk_bone.glb#${id}`,
});

describe('buildRegionTree', () => {
  const structures = [
    s('a', 'trunk/back', '豎脊肌'),
    s('b', 'head_neck/head', '顱骨'),
    s('c', 'trunk/chest', '胸骨'),
    s('d', 'lower_limb/thigh', '股骨'),
    s('e', 'upper_limb/arm', '肱骨'),
    s('f', 'lower_limb/foot', '足骨'),
    s('g', 'head_neck/neck', '頸椎'),
  ];
  const tree = buildRegionTree(structures);

  it('第一層依頭頸→軀幹→上肢→下肢排序', () => {
    expect(tree.map((n) => n.code)).toEqual(['head_neck', 'trunk', 'upper_limb', 'lower_limb']);
  });

  it('子區域正確巢狀', () => {
    const trunk = tree[1];
    expect(trunk.children.map((c) => c.code)).toEqual(['back', 'chest']);
    const lower = tree[3];
    expect(lower.children.map((c) => c.code)).toEqual(['foot', 'thigh']);
  });

  it('結構落在對應葉節點', () => {
    const head = findRegionNode(tree, 'head_neck/head');
    expect(head?.structures.map((x) => x.id)).toEqual(['b']);
  });

  it('structuresUnder 含所有子樹結構', () => {
    const headNeck = tree[0];
    expect(
      structuresUnder(headNeck)
        .map((x) => x.id)
        .sort(),
    ).toEqual(['b', 'g']);
    expect(structuresUnder(tree[3]).length).toBe(2);
  });

  it('findRegionNode 找不到回 null', () => {
    expect(findRegionNode(tree, 'trunk/nope')).toBeNull();
  });

  it('displayName：中文名優先，缺漏退英文名', () => {
    expect(displayName(s('x', 'trunk', '胸骨'))).toBe('胸骨');
    expect(displayName(s('x', 'trunk', ''))).toBe('x');
  });

  it('空的結構表 → 空樹', () => {
    expect(buildRegionTree([])).toEqual([]);
  });
});

describe('filterTreeBySide（FR-09）', () => {
  const structures = [
    s('skull', 'head_neck/head', '顱骨'), // midline
    s('neckL', 'head_neck/neck', '胸鎖乳突肌', 'SCM', 'left'),
    s('sternum', 'trunk/chest', '胸骨'), // midline
    s('pecL', 'trunk/chest', '胸大肌', 'Pec major', 'left'),
    s('pecR', 'trunk/chest', '胸大肌（右）', 'Pec major', 'right'),
  ];
  const tree = buildRegionTree(structures);

  it('both → 原樹不變', () => {
    expect(filterTreeBySide(tree, 'both')).toBe(tree);
  });

  it('left → 只留左側＋midline，右側結構被濾掉', () => {
    const left = filterTreeBySide(tree, 'left');
    expect(structuresUnder(left[1]).map((x) => x.id).sort()).toEqual(['pecL', 'sternum']);
  });

  it('right → 該區只剩右側結構（midline 仍在其他區）', () => {
    const right = filterTreeBySide(tree, 'right');
    const chest = findRegionNode(right, 'trunk/chest');
    expect(
      (chest?.structures ?? []).map((x) => x.id).sort(),
    ).toEqual(['pecR', 'sternum']);
    expect(findRegionNode(right, 'head_neck/neck')).toBeNull();
  });

  it('整個子區域無符合結構 → 該子區域整枝移除', () => {
    const right = filterTreeBySide(tree, 'right');
    expect(findRegionNode(right, 'head_neck/neck')).toBeNull();
    expect(findRegionNode(right, 'head_neck/head')).not.toBeNull();
  });

  it('不改動原樹（純函式）', () => {
    filterTreeBySide(tree, 'left');
    expect(structuresUnder(tree[1]).length).toBe(3);
  });
});
