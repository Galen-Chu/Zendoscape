import { describe, expect, it } from 'vitest';
import { searchStructures } from '../src/data/search';
import type { Structure } from '../src/data/types';

const s = (partial: Partial<Structure> & Pick<Structure, 'id' | 'name_en'>): Structure => ({
  name_zh: '',
  name_zh_source: 'naer',
  layer: 'muscle',
  region: 'lower_limb/hip',
  side: 'right',
  parent_id: null,
  mesh: `lower_limb_muscle.glb#${partial.id}`,
  ...partial,
});

const structures = [
  s({
    id: 'iliopsoas-L',
    name_zh: '髂腰肌',
    name_en: 'Iliopsoas',
    name_la: 'Musculus iliopsoas',
    side: 'left',
  }),
  s({ id: 'iliopsoas-R', name_zh: '髂腰肌', name_en: 'Iliopsoas', name_la: 'Musculus iliopsoas' }),
  s({
    id: 'hamstrings-L',
    name_zh: '腿後肌群',
    aliases_zh: ['膕旁肌'],
    name_en: 'Hamstrings',
    side: 'left',
  }),
  s({ id: 'hamstrings-R', name_zh: '腿後肌群', aliases_zh: ['膕旁肌'], name_en: 'Hamstrings' }),
  s({
    id: 'hand-bones-L',
    name_en: 'Bones of hand',
    name_la: 'Ossa manus',
    side: 'left',
    layer: 'bone',
  }),
  s({ id: 'hip-bone-R', name_zh: '髖骨', name_en: 'Hip bone', name_la: 'Os coxae', layer: 'bone' }),
];

describe('searchStructures（FR-08）', () => {
  it('中文部分字串：髂腰 → 左右髂腰肌', () => {
    const hits = searchStructures(structures, '髂腰');
    expect(hits.map((h) => h.structure.id).sort()).toEqual(['iliopsoas-L', 'iliopsoas-R']);
  });

  it('英文不分大小寫、忽略連字號與空白：ilio / hip bone', () => {
    expect(searchStructures(structures, 'ILIO').length).toBe(2);
    expect(searchStructures(structures, 'hip bone').map((h) => h.structure.id)).toContain(
      'hip-bone-R',
    );
  });

  it('拉丁學名：可用部分字串命中', () => {
    const hits = searchStructures(structures, 'usculus iliops');
    expect(hits.map((h) => h.structure.id).sort()).toEqual(['iliopsoas-L', 'iliopsoas-R']);
    expect(hits[0]?.field).toBe('name_la');
  });

  it('中文別名：膕旁肌 → 腿後肌群', () => {
    const hits = searchStructures(structures, '膕旁肌');
    expect(hits.map((h) => h.structure.id).sort()).toEqual(['hamstrings-L', 'hamstrings-R']);
    expect(hits[0]?.field).toBe('alias_zh');
  });

  it('name_zh 缺漏時仍可用英文名搜尋（hand）', () => {
    const hits = searchStructures(structures, 'hand');
    expect(hits.map((h) => h.structure.id)).toContain('hand-bones-L');
  });

  it('空查詢與純空白 → 無結果', () => {
    expect(searchStructures(structures, '')).toEqual([]);
    expect(searchStructures(structures, '   ')).toEqual([]);
  });

  it('完全匹配排序在部分匹配之前：髖骨 vs 髖', () => {
    const hits = searchStructures(structures, '髖');
    expect(hits.map((h) => h.structure.id)).toContain('hip-bone-R');
    const exact = searchStructures(structures, '髖骨');
    expect(exact[0]?.structure.id).toBe('hip-bone-R');
  });

  it('限制筆數', () => {
    expect(searchStructures(structures, 'iliopsoas', 1).length).toBe(1);
  });
});
