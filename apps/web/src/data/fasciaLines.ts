/** 筋膜線（FR-14）：載入與純函式計算（側篩、實證摘要、經過結構名稱） */
import type { EvidenceLevel, FasciaLine, FasciaLinesDoc } from './types';
import type { SideFilter } from '../state/viewerStore';
import { fetchJson } from './appData';

export async function loadFasciaLines(): Promise<FasciaLinesDoc> {
  return fetchJson<FasciaLinesDoc>('/data/fascia-lines.json');
}

/** 側篩（FR-09 一致語意）：left/right 的線在對側篩選時隱藏；bilateral/midline 永遠顯示 */
export function lineVisibleForSide(line: FasciaLine, sideFilter: SideFilter): boolean {
  if (sideFilter === 'both') return true;
  if (line.side === 'left' || line.side === 'right') return line.side === sideFilter;
  return true;
}

/** 實證摘要：全段同級回該級；混和回 'mixed'（FR-14：避免把假說當解剖事實） */
export function evidenceSummary(line: FasciaLine): EvidenceLevel | 'mixed' {
  const levels = new Set(
    line.anchors.slice(0, -1).map((a) => a.evidence_to_next).filter(Boolean),
  );
  if (levels.size === 1) return [...levels][0]!;
  return 'mixed';
}

/** 經過的結構名稱（依錨點順序、去重） */
export function lineStructureNames(
  line: FasciaLine,
  byId: Record<string, { name_zh: string; name_en: string; side: string }>,
): string[] {
  const names: string[] = [];
  for (const a of line.anchors) {
    const s = byId[a.structure_id];
    if (!s) continue;
    const name = s.name_zh || s.name_en;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** 由錨點求包圍球（選取線時相機對焦用） */
export function lineBoundingSphere(line: FasciaLine): {
  center: [number, number, number];
  radius: number;
} {
  const pts = line.anchors.map((a) => a.position);
  const center: [number, number, number] = [
    pts.reduce((s, p) => s + p[0], 0) / pts.length,
    pts.reduce((s, p) => s + p[1], 0) / pts.length,
    pts.reduce((s, p) => s + p[2], 0) / pts.length,
  ];
  const radius = Math.max(...pts.map((p) => Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2])));
  return { center, radius };
}
