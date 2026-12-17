/** 左側部位樹（FR-04）：全身 → 區域 → 子區域 → 結構；左右側篩選（FR-09） */
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore, type SideFilter } from '../state/viewerStore';
import {
  buildRegionTree,
  displayName,
  filterTreeBySide,
  findRegionNode,
  structuresUnder,
  type RegionTreeNode,
} from '../data/regionTree';
import { zhTW } from '../i18n/zh-TW';
import { sideZh } from './InfoPanel';

export function RegionTree() {
  const structures = useViewerStore((s) => s.structures);
  const { focusRegion, selectedId } = useViewerStore(
    useShallow((s) => ({ focusRegion: s.focusRegion, selectedId: s.selectedId })),
  );
  const focusRegionPath = useViewerStore((s) => s.focusRegionPath);
  const selectStructure = useViewerStore((s) => s.selectStructure);
  const sideFilter = useViewerStore((s) => s.sideFilter);
  const setSideFilter = useViewerStore((s) => s.setSideFilter);

  const fullTree = useMemo(() => buildRegionTree(structures), [structures]);
  const tree = useMemo(() => filterTreeBySide(fullTree, sideFilter), [fullTree, sideFilter]);

  return (
    <div className="region-tree">
      <div className="side-filter" role="group" aria-label={zhTW.side.label}>
        {(['both', 'left', 'right'] as SideFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            className={`chip chip-sm ${sideFilter === f ? 'chip-active' : ''}`}
            aria-pressed={sideFilter === f}
            onClick={() => setSideFilter(f)}
          >
            {zhTW.side[f]}
          </button>
        ))}
      </div>
      <ul className="tree-root">
        <li>
          <button
            type="button"
            className={`tree-row ${focusRegion === null ? 'tree-row-active' : ''}`}
            onClick={() => focusRegionPath(null)}
          >
            <span className="tree-icon" aria-hidden="true">
              ◈
            </span>
            {zhTW.regions.wholeBody}
          </button>
        </li>
        {tree.map((node) => (
          <RegionNode
            key={node.path}
            node={node}
            depth={0}
            focusRegion={focusRegion}
            selectedId={selectedId}
            onRegion={focusRegionPath}
            onStructure={selectStructure}
          />
        ))}
      </ul>
    </div>
  );
}

function RegionNode({
  node,
  depth,
  focusRegion,
  selectedId,
  onRegion,
  onStructure,
}: {
  node: RegionTreeNode;
  depth: number;
  focusRegion: string | null;
  selectedId: string | null;
  onRegion: (path: string | null) => void;
  onStructure: (id: string) => void;
}) {
  const active = focusRegion === node.path;
  const childActive = focusRegion !== null && focusRegion.startsWith(`${node.path}/`);
  const structures = structuresUnder(node);
  return (
    <li>
      <button
        type="button"
        className={`tree-row ${active || childActive ? 'tree-row-active' : ''}`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => onRegion(active ? null : node.path)}
      >
        <span className="tree-icon" aria-hidden="true">
          ▸
        </span>
        {zhTW.regions.names[node.code] ?? node.code}
        <span className="tree-count">{structures.length}</span>
      </button>
      <ul>
        {node.children.map((c) => (
          <RegionNode
            key={c.path}
            node={c}
            depth={depth + 1}
            focusRegion={focusRegion}
            selectedId={selectedId}
            onRegion={onRegion}
            onStructure={onStructure}
          />
        ))}
        {node.structures.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className={`tree-row tree-leaf ${selectedId === s.id ? 'tree-row-selected' : ''}`}
              style={{ paddingLeft: `${8 + (depth + 1) * 14}px` }}
              onClick={() => onStructure(s.id)}
            >
              <span className="tree-dot" data-side={s.side} aria-hidden="true" />
              {displayName(s)}
              {s.side !== 'midline' && <span className="tree-side">{sideZh(s.side)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </li>
  );
}

export { findRegionNode };
