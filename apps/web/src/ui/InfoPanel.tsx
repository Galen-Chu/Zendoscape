/** 點選資訊面板（FR-05）：中英拉丁名、層次、區域、左右側；聚焦／隔離模式切換（FR-06/07） */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';
import { displayName } from '../data/regionTree';
import { uiLayerOf } from '../data/types';

export function regionPathZh(path: string): string {
  return path
    .split('/')
    .map((code) => zhTW.regions.names[code] ?? code)
    .join('／');
}

export function sideZh(side: string): string {
  if (side === 'left') return zhTW.side.leftShort;
  if (side === 'right') return zhTW.side.rightShort;
  return zhTW.side.midline;
}

export function InfoPanel() {
  const { selected, mode } = useViewerStore(
    useShallow((s) => ({
      selected: s.selectedId ? s.byId[s.selectedId] : null,
      mode: s.mode,
    })),
  );
  const setMode = useViewerStore((s) => s.setMode);
  const clearSelection = useViewerStore((s) => s.clearSelection);
  const focusOnStructure = useViewerStore((s) => s.focusOnStructure);

  if (!selected) return null;
  return (
    <section className="info-panel" aria-label={zhTW.info.title}>
      <header>
        <h3>
          {displayName(selected)}
          {selected.side !== 'midline' && (
            <span className="side-badge">（{sideZh(selected.side)}）</span>
          )}
          {selected.name_zh_source === 'cnterm-converted' && (
            <span className="source-mark" title={zhTW.info.sourceConverted}>
              ※
            </span>
          )}
        </h3>
        <button
          type="button"
          className="icon-btn"
          onClick={() => clearSelection()}
          aria-label={zhTW.info.close}
        >
          ✕
        </button>
      </header>
      <dl>
        <div>
          <dt>{zhTW.info.nameEn}</dt>
          <dd>{selected.name_en}</dd>
        </div>
        {selected.name_la && (
          <div>
            <dt>{zhTW.info.nameLa}</dt>
            <dd>
              <i>{selected.name_la}</i>
            </dd>
          </div>
        )}
        <div>
          <dt>{zhTW.info.layer}</dt>
          <dd>{zhTW.layers[uiLayerOf(selected.layer)]}</dd>
        </div>
        <div>
          <dt>{zhTW.info.region}</dt>
          <dd>{regionPathZh(selected.region)}</dd>
        </div>
        <div>
          <dt>{zhTW.info.side}</dt>
          <dd>{sideZh(selected.side)}</dd>
        </div>
      </dl>
      {selected.name_zh_source === 'manual' && (
        <p className="manual-note">{zhTW.info.sourceManual}</p>
      )}
      <footer className="mode-buttons">
        <button
          type="button"
          className={`chip ${mode === 'focus' ? 'chip-active' : ''}`}
          onClick={() => setMode(mode === 'focus' ? 'normal' : 'focus')}
        >
          {zhTW.info.focusMode}
        </button>
        <button
          type="button"
          className={`chip ${mode === 'isolate' ? 'chip-active' : ''}`}
          onClick={() => setMode(mode === 'isolate' ? 'normal' : 'isolate')}
        >
          {zhTW.info.isolateMode}
        </button>
        <button type="button" className="chip" onClick={() => focusOnStructure(selected.id)}>
          ↺
        </button>
      </footer>
    </section>
  );
}
