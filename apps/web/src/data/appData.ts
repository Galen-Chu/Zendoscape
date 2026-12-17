/** 應用資料載入：structures.json 與 manifest.json */
import type { Manifest, StructuresDoc } from './types';

export const DATA_URLS = {
  structures: '/data/structures.json',
  manifest: '/assets/models/manifest.json',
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
}

export async function loadAppData(): Promise<AppData> {
  const [doc, manifest] = await Promise.all([
    fetchJson<StructuresDoc>(DATA_URLS.structures),
    fetchJson<Manifest>(DATA_URLS.manifest),
  ]);
  return { doc, manifest };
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
