/** 點選資訊面板（FR-05）：結構資訊；FR-14：筋膜線資訊（線名、經過結構、實證、出處） */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';
import { displayName } from '../data/regionTree';
import { uiLayerOf } from '../data/types';
import { lineStructureNames } from '../data/fasciaLines';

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

function lineSideZh(side: string): string {
  if (side === 'left') return zhTW.side.left;
  if (side === 'right') return zhTW.side.right;
  if (side === 'bilateral') return zhTW.fascia.sideBilateral;
  return zhTW.side.midline;
}

function LineInfoCard() {
  const { line, byId } = useViewerStore(
    useShallow((s) => ({
      line: s.fasciaLines.find((l) => l.id === s.selectedLineId) ?? null,
      byId: s.byId,
    })),
  );
  const selectLine = useViewerStore((s) => s.selectLine);
  if (!line) return null;
  const names = lineStructureNames(line, byId);
  return (
    <section className="info-panel line-info" aria-label={zhTW.fascia.infoTitle}>
      <header>
        <h3>
          <span className="line-dot" style={{ backgroundColor: line.color }} />
          {line.name_zh}
          <span className="line-name-en">{line.name_en}</span>
        </h3>
        <button
          type="button"
          className="icon-btn"
          onClick={() => selectLine(null)}
          aria-label={zhTW.info.close}
        >
          ✕
        </button>
      </header>
      <dl>
        <div>
          <dt>{zhTW.fascia.framework}</dt>
          <dd>{zhTW.fascia.frameworks[line.framework]}</dd>
        </div>
        <div>
          <dt>{zhTW.info.side}</dt>
          <dd>{lineSideZh(line.side)}</dd>
        </div>
        <div>
          <dt>{zhTW.fascia.structures}</dt>
          <dd>{names.join('、')}</dd>
        </div>
      </dl>
      <div className="line-evidence">
        <h4>{zhTW.fascia.evidenceLabel}</h4>
        <ol>
          {line.anchors.slice(0, -1).map((a, i) => {
            const from = byId[a.structure_id];
            const to = byId[line.anchors[i + 1]!.structure_id];
            const label =
              from && to ? `${displayName(from)} → ${displayName(to)}` : a.structure_id;
            return (
              <li key={i}>
                <span>{label}</span>
                <span className={`ev-badge ev-${a.evidence_to_next}`}>
                  {zhTW.fascia.evidence[a.evidence_to_next ?? 'not-reviewed']}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {line.references && line.references.length > 0 && (
        <div className="line-refs">
          <h4>{zhTW.fascia.references}</h4>
          <ul>
            {line.references.map((ref, i) => (
              <li key={i}>
                {ref.url ? (
                  <a href={ref.url} target="_blank" rel="noreferrer">
                    {ref.title}
                  </a>
                ) : (
                  ref.title
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** FR-22：選中結構的筆記數＋最新一則（完整編輯在底部筆記面板） */
function NoteSummary({ structureId }: { structureId: string }) {
  const notes = useViewerStore(useShallow((s) => s.notes.filter((n) => n.structureId === structureId)));
  const setNotesPanelOpen = useViewerStore((s) => s.setNotesPanelOpen);
  const t = zhTW.training.notes;
  const latest = notes[0];
  return (
    <div className="note-summary">
      <span className="note-summary-count">{t.count(notes.length)}</span>
      {latest && (
        <span className="note-summary-latest">
          {t.latestLabel}：{latest.content}
        </span>
      )}
      <button type="button" className="chip" onClick={() => setNotesPanelOpen(true)}>
        {t.button}
      </button>
    </div>
  );
}

export function InfoPanel() {
  const { selected, mode, selectedLineId } = useViewerStore(
    useShallow((s) => ({
      selected: s.selectedId ? s.byId[s.selectedId] : null,
      mode: s.mode,
      selectedLineId: s.selectedLineId,
    })),
  );
  const setMode = useViewerStore((s) => s.setMode);
  const clearSelection = useViewerStore((s) => s.clearSelection);
  const focusOnStructure = useViewerStore((s) => s.focusOnStructure);
  const contractedIds = useViewerStore((s) => s.contractedIds);
  const toggleContraction = useViewerStore((s) => s.toggleContraction);

  if (!selected && selectedLineId) return <LineInfoCard />;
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
      <NoteSummary structureId={selected.id} />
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
        {selected.layer === 'muscle' && (
          <button
            type="button"
            className={`chip ${contractedIds.has(selected.id) ? 'chip-contracted' : ''}`}
            aria-pressed={contractedIds.has(selected.id)}
            onClick={() => toggleContraction(selected.id)}
          >
            {contractedIds.has(selected.id)
              ? zhTW.training.poses.unmark
              : zhTW.training.poses.mark}
          </button>
        )}
        <button type="button" className="chip" onClick={() => focusOnStructure(selected.id)}>
          ↺
        </button>
      </footer>
    </section>
  );
}
