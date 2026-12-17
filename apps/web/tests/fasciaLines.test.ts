/** 筋膜線（FR-14）：資料檔不變式與純函式（側篩、實證摘要、結構名稱、包圍球） */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evidenceSummary,
  lineBoundingSphere,
  lineStructureNames,
  lineVisibleForSide,
} from '../src/data/fasciaLines';
import type { FasciaLine, FasciaLinesDoc, StructuresDoc } from '../src/data/types';

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const linesDoc = JSON.parse(
  readFileSync(join(repoRoot, 'data', 'fascia-lines.json'), 'utf8'),
) as FasciaLinesDoc;
const structuresDoc = JSON.parse(
  readFileSync(join(repoRoot, 'data', 'structures.json'), 'utf8'),
) as StructuresDoc;
const byId = Object.fromEntries(structuresDoc.structures.map((s) => [s.id, s]));

describe('fascia-lines.json 資料不變式', () => {
  it('13 條線：7 條經線（bilateral）＋6 條吊帶（左右）', () => {
    expect(linesDoc.lines).toHaveLength(13);
    const at = linesDoc.lines.filter((l) => l.framework === 'anatomy-trains');
    const slings = linesDoc.lines.filter((l) => l.framework === 'vleeming-sling');
    expect(at).toHaveLength(7);
    expect(slings).toHaveLength(6);
    expect(at.every((l) => l.side === 'bilateral')).toBe(true);
    expect(slings.filter((l) => l.side === 'left')).toHaveLength(3);
    expect(slings.filter((l) => l.side === 'right')).toHaveLength(3);
  });

  it('錨點都參考存在的結構、座標有限、≥2 個', () => {
    for (const line of linesDoc.lines) {
      expect(line.anchors.length).toBeGreaterThanOrEqual(2);
      for (const a of line.anchors) {
        expect(byId[a.structure_id]).toBeTruthy();
        expect(a.position).toHaveLength(3);
        for (const v of a.position) expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it('每段連接都有實證等級；最後一錨點沒有', () => {
    for (const line of linesDoc.lines) {
      line.anchors.slice(0, -1).forEach((a) => {
        expect(a.evidence_to_next).toBeTruthy();
      });
      expect(line.anchors.at(-1)!.evidence_to_next).toBeUndefined();
    }
  });

  it('Wilke 2016 等級對文件：淺背/前後功能線=強、淺前=無證據、其餘經線=部分或未審查', () => {
    const level = (id: string) => evidenceSummary(lineById(id));
    expect(level('EX-LINE-sbl')).toBe('strong');
    expect(level('EX-LINE-ffl')).toBe('strong');
    expect(level('EX-LINE-bfl')).toBe('strong');
    expect(level('EX-LINE-sfl')).toBe('none');
    expect(['partial', 'not-reviewed']).toContain(level('EX-LINE-ll'));
    expect(level('EX-LINE-po-L')).toBe('not-reviewed');
  });

  it('吊帶與經線都帶出處（FR-14：顯示等級與出處）', () => {
    for (const line of linesDoc.lines) {
      expect(line.references?.length ?? 0).toBeGreaterThan(0);
    }
  });
});

describe('lineVisibleForSide（FR-09 一致語意）', () => {
  const left = { ...lineById('EX-LINE-po-L') } as FasciaLine;
  const right = { ...lineById('EX-LINE-po-R') } as FasciaLine;
  const mid = { ...lineById('EX-LINE-sbl') } as FasciaLine;

  it('雙側篩選全部顯示', () => {
    expect(lineVisibleForSide(left, 'both')).toBe(true);
    expect(lineVisibleForSide(right, 'both')).toBe(true);
    expect(lineVisibleForSide(mid, 'both')).toBe(true);
  });

  it('右側篩選保留右線、隱藏左線；bilateral 永遠顯示', () => {
    expect(lineVisibleForSide(right, 'right')).toBe(true);
    expect(lineVisibleForSide(left, 'right')).toBe(false);
    expect(lineVisibleForSide(mid, 'right')).toBe(true);
  });

  it('左側篩選對稱', () => {
    expect(lineVisibleForSide(left, 'left')).toBe(true);
    expect(lineVisibleForSide(right, 'left')).toBe(false);
  });
});

describe('evidenceSummary / lineStructureNames / lineBoundingSphere', () => {
  it('全段同級 → 該級；混和 → mixed', () => {
    expect(evidenceSummary(lineById('EX-LINE-sbl'))).toBe('strong');
    const mixed: FasciaLine = {
      ...lineById('EX-LINE-sbl'),
      anchors: [
        { structure_id: 'x', position: [0, 0, 0], evidence_to_next: 'strong' },
        { structure_id: 'y', position: [0, 1, 0], evidence_to_next: 'partial' },
        { structure_id: 'z', position: [0, 2, 0] },
      ],
    };
    expect(evidenceSummary(mixed)).toBe('mixed');
  });

  it('經過的結構名稱依序且去重', () => {
    const names = lineStructureNames(lineById('EX-LINE-sbl'), byId);
    expect(names[0]).toContain('顱骨');
    expect(names.length).toBeLessThan(lineById('EX-LINE-sbl').anchors.length); // erector 重複被去重
    expect(new Set(names).size).toBe(names.length);
  });

  it('包圍球中心在錨點範圍內、半徑涵蓋全部錨點', () => {
    const line = lineById('EX-LINE-po-L');
    const { center, radius } = lineBoundingSphere(line);
    for (const a of line.anchors) {
      expect(Math.hypot(a.position[0] - center[0], a.position[1] - center[1], a.position[2] - center[2])).toBeLessThanOrEqual(radius + 1e-9);
    }
    expect(radius).toBeGreaterThan(0);
  });
});

function lineById(id: string): FasciaLine {
  const line = linesDoc.lines.find((l) => l.id === id);
  if (!line) throw new Error(`line not found: ${id}`);
  return line;
}
