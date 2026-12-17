/** 依 structures.json 的 region 欄位自動建立部位樹（FR-04：不硬寫在程式中） */
import { TOP_REGION_ORDER, type SideFilter, type Structure } from './types';

export interface RegionTreeNode {
  /** 完整路徑，如 trunk/chest */
  path: string;
  /** 這一段的代碼，如 chest */
  code: string;
  children: RegionTreeNode[];
  structures: Structure[];
}

export function buildRegionTree(structures: Structure[]): RegionTreeNode[] {
  const root: RegionTreeNode = { path: '', code: '', children: [], structures: [] };
  for (const s of structures) {
    const parts = s.region.split('/');
    let node = root;
    let path = '';
    for (const part of parts) {
      path = path ? `${path}/${part}` : part;
      let next = node.children.find((c) => c.code === part);
      if (!next) {
        next = { path, code: part, children: [], structures: [] };
        node.children.push(next);
      }
      node = next;
    }
    node.structures.push(s);
  }
  sortTree(root);
  return root.children;
}

function sortTree(node: RegionTreeNode): void {
  node.children.sort((a, b) => {
    const ai = TOP_REGION_ORDER.indexOf(a.code as (typeof TOP_REGION_ORDER)[number]);
    const bi = TOP_REGION_ORDER.indexOf(b.code as (typeof TOP_REGION_ORDER)[number]);
    // 第一層依固定順序（頭頸→軀幹→上肢→下肢），其餘依代碼字母序（確定性）
    if (ai !== -1 || bi !== -1) {
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    }
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });
  node.structures.sort((a, b) => displayName(a).localeCompare(displayName(b), 'zh-Hant'));
  for (const c of node.children) sortTree(c);
}

/** 顯示名：中文名優先，缺漏時退回英文名（terminology.md 第 5 步） */
export function displayName(s: Structure): string {
  return s.name_zh || s.name_en;
}

/** 區域路徑下（含子區域）的所有結構 */
export function structuresUnder(node: RegionTreeNode): Structure[] {
  const all = [...node.structures];
  for (const c of node.children) all.push(...structuresUnder(c));
  return all;
}

/** FR-09：依左右側篩選樹——midline 永遠保留，篩完沒有結構的區域整枝移除 */
export function filterTreeBySide(roots: RegionTreeNode[], side: SideFilter): RegionTreeNode[] {
  if (side === 'both') return roots;
  const prune = (nodes: RegionTreeNode[]): RegionTreeNode[] =>
    nodes
      .map((n) => ({
        ...n,
        children: prune(n.children),
        structures: n.structures.filter((s) => s.side === side || s.side === 'midline'),
      }))
      .filter((n) => n.children.length > 0 || n.structures.length > 0);
  return prune(roots);
}

/** 找出某個區域路徑的節點 */
export function findRegionNode(roots: RegionTreeNode[], path: string): RegionTreeNode | null {
  for (const r of roots) {
    if (r.path === path) return r;
    const hit = findRegionNode(r.children, path);
    if (hit) return hit;
  }
  return null;
}
