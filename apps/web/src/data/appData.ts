/** 應用資料載入：structures.json、manifest.json、fascia-lines.json（階段 3 起） */
import type { FasciaLinesDoc, Manifest, StructuresDoc } from './types';

export const DATA_URLS = {
  structures: '/data/structures.json',
  manifest: '/assets/models/manifest.json',
  fasciaLines: '/data/fascia-lines.json',
  attribution: '/ATTRIBUTION.md',
} as const;

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`載入失敗：${url}（HTTP ${res.status}）`);
  return res.json() as Promise<T>;
}

export interface AppData {
  doc: StructuresDoc;
  manifest: Manifest;
  fasciaLines: FasciaLinesDoc;
}

export async function loadAppData(): Promise<AppData> {
  const [doc, manifest, fasciaLines] = await Promise.all([
    fetchJson<StructuresDoc>(DATA_URLS.structures),
    fetchJson<Manifest>(DATA_URLS.manifest),
    // 舊版資料（dev-2 以前）沒有筋膜線：視為空集合，介面自動不出現（NFR-09）
    fetchJson<FasciaLinesDoc>(DATA_URLS.fasciaLines).catch(() => ({ version: '', lines: [] })),
  ]);
  return { doc, manifest, fasciaLines };
}

/** manifest 中屬於指定介面層的檔案 */
export function filesForUiLayer(manifest: Manifest, layer: string): string[] {
  return manifest.files
    .filter(
      (f) => (f.layer === 'bone' || f.layer === 'muscle' ? f.layer : 'fascia_nerve') === layer,
    )
    .map((f) => f.path);
}

/** manifest 中屬於指定區域（任一層）的檔案 */
export function filesForRegion(manifest: Manifest, regionTop: string): string[] {
  return manifest.files.filter((f) => f.region === regionTop).map((f) => f.path);
}

/** 某檔案包含哪些結構 id */
export function structureIdsOfFile(manifest: Manifest, path: string): string[] {
  return manifest.files.find((f) => f.path === path)?.structure_ids ?? [];
}
