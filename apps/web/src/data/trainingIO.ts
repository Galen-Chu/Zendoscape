/** 筆記匯出／匯入（FR-22）與掃描純邏輯（FR-16）——無副作用，可直接單元測試 */
import type { StructureNote } from './types';

export interface NotesExportFile {
  app: 'zendoscape';
  kind: 'notes';
  version: 1;
  exportedAt: string;
  notes: StructureNote[];
}

export function serializeNotes(notes: StructureNote[]): string {
  const file: NotesExportFile = {
    app: 'zendoscape',
    kind: 'notes',
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: [...notes].sort((a, b) => (a.date < b.date ? 1 : -1)),
  };
  return JSON.stringify(file, null, 2);
}

export function isValidNote(value: unknown): value is StructureNote {
  if (typeof value !== 'object' || value === null) return false;
  const n = value as Partial<StructureNote>;
  return (
    typeof n.id === 'string' &&
    n.id.length > 0 &&
    typeof n.structureId === 'string' &&
    typeof n.date === 'string' &&
    typeof n.content === 'string' &&
    Array.isArray(n.tags) &&
    n.tags.every((t) => typeof t === 'string')
  );
}

export function parseNotesImport(text: string): { notes: StructureNote[]; error: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { notes: [], error: 'JSON 解析失敗' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { notes: [], error: '格式不符（應為 Zendoscape 筆記匯出檔）' };
  }
  const raw = (parsed as { notes?: unknown }).notes;
  if (!Array.isArray(raw)) return { notes: [], error: '格式不符（缺少 notes 陣列）' };
  const notes = raw.filter(isValidNote);
  if (notes.length === 0) return { notes: [], error: '沒有可用的筆記項目' };
  return { notes, error: null };
}

/** 同 id 不重複（FR-22）；其餘按日期新→舊合併 */
export function mergeNotes(
  existing: StructureNote[],
  incoming: StructureNote[],
): { merged: StructureNote[]; added: number; skipped: number } {
  const byId = new Map(existing.map((n) => [n.id, n]));
  let added = 0;
  let skipped = 0;
  for (const n of incoming) {
    if (byId.has(n.id)) {
      skipped++;
      continue;
    }
    byId.set(n.id, n);
    added++;
  }
  const merged = [...byId.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { merged, added, skipped };
}

/** 標籤字串 → 陣列（半形／全形逗號、頓號分隔，去空白、去重） */
export function parseTags(input: string): string[] {
  return [
    ...new Set(
      input
        .split(/[,，、]/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    ),
  ];
}
