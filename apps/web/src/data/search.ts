/** 名稱搜尋（FR-08）：中／英／拉丁與別名的部分字串比對，大小寫不分 */
import { displayName } from './regionTree';
import type { Structure } from './types';

function normalize(s: string): string {
  return s.toLowerCase().replace(/[\s\-_]/g, '');
}

export interface SearchHit {
  structure: Structure;
  /** 命中欄位，用於結果清單提示 */
  field: 'name_zh' | 'alias_zh' | 'name_en' | 'name_la';
}

export function searchStructures(
  structures: Structure[],
  rawQuery: string,
  limit = 20,
): SearchHit[] {
  const query = normalize(rawQuery.trim());
  if (!query) return [];
  const hits: Array<SearchHit & { rank: number }> = [];
  for (const s of structures) {
    let rank = -1;
    let field: SearchHit['field'] = 'name_zh';
    if (s.name_zh) {
      const zh = normalize(s.name_zh);
      if (zh === query) rank = 0;
      else if (zh.startsWith(query)) rank = 1;
      else if (zh.includes(query)) rank = 2;
    }
    if (rank === -1) {
      for (const a of s.aliases_zh ?? []) {
        const al = normalize(a);
        if (al === query) rank = 0;
        else if (al.startsWith(query)) rank = 1;
        else if (al.includes(query)) rank = 2;
        if (rank !== -1) {
          field = 'alias_zh';
          break;
        }
      }
    }
    if (rank === -1) {
      const en = normalize(s.name_en);
      if (en === query) rank = 3;
      else if (en.startsWith(query)) rank = 4;
      else if (en.includes(query)) rank = 5;
      else field = 'name_en';
    }
    if (rank === -1 && s.name_la) {
      const la = normalize(s.name_la);
      if (la.includes(query)) {
        rank = 6;
        field = 'name_la';
      }
    }
    if (rank >= 0) hits.push({ structure: s, field, rank });
  }
  hits.sort((a, b) =>
    a.rank !== b.rank
      ? a.rank - b.rank
      : displayName(a.structure).localeCompare(displayName(b.structure), 'zh-Hant'),
  );
  return hits.slice(0, limit);
}
