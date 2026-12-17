/**
 * 筋膜線面板（FR-14）：逐條開關（核取方塊）＋點選列顯示資訊卡；
 * 依架構分組（肌筋膜經線／Vleeming 吊帶）；實證等級以徽章標示，
 * 避免把假說當成解剖事實（docs/fascia-lines.md）。
 */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore, type SideFilter } from '../state/viewerStore';
import { evidenceSummary, lineVisibleForSide } from '../data/fasciaLines';
import type { EvidenceLevel, FasciaLine, LineFramework, LineSide } from '../data/types';
import { zhTW } from '../i18n/zh-TW';

const FRAMEWORKS: LineFramework[] = ['anatomy-trains', 'vleeming-sling'];

function sideShort(side: LineSide): string {
  if (side === 'left') return zhTW.side.leftShort;
  if (side === 'right') return zhTW.side.rightShort;
  return '';
}

function EvidenceBadge({ level }: { level: EvidenceLevel | 'mixed' }) {
  const cls =
    level === 'strong'
      ? 'ev-strong'
      : level === 'partial'
        ? 'ev-partial'
        : level === 'mixed'
          ? 'ev-mixed'
          : 'ev-notreviewed';
  return (
    <span className={`ev-badge ${cls}`} title={zhTW.fascia.evidenceTitle[level]}>
      {zhTW.fascia.evidence[level]}
    </span>
  );
}

interface PanelSlice {
  fasciaLines: FasciaLine[];
  lineVisible: Record<string, boolean>;
  selectedLineId: string | null;
  layerOn: boolean;
  sideFilter: SideFilter;
}

export function FasciaLinePanel() {
  const { fasciaLines, lineVisible, selectedLineId, layerOn, sideFilter } = useViewerStore(
    useShallow((s): PanelSlice => ({
      fasciaLines: s.fasciaLines,
      lineVisible: s.lineVisible,
      selectedLineId: s.selectedLineId,
      layerOn: s.layerVisible.fascia_nerve,
      sideFilter: s.sideFilter,
    })),
  );
  const toggleLine = useViewerStore((s) => s.toggleLine);
  const selectLine = useViewerStore((s) => s.selectLine);

  if (fasciaLines.length === 0) return null;

  return (
    <section className="fascia-panel" aria-label={zhTW.fascia.panelTitle}>
      <header className="fascia-header">
        <h4>{zhTW.fascia.panelTitle}</h4>
        {!layerOn && <p className="fascia-hint">{zhTW.fascia.layerOffHint}</p>}
      </header>
      {FRAMEWORKS.map((framework) => {
        const lines = fasciaLines.filter(
          (l) => l.framework === framework && lineVisibleForSide(l, sideFilter),
        );
        if (lines.length === 0) return null;
        return (
          <div key={framework} className="fascia-group">
            <h5>{zhTW.fascia.frameworks[framework]}</h5>
            {lines.map((line) => {
              const visible = lineVisible[line.id] ?? true;
              return (
                <div
                  key={line.id}
                  className={`line-row ${selectedLineId === line.id ? 'line-selected' : ''}`}
                >
                  <label className="line-toggle" title={zhTW.fascia.toggleHint}>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => toggleLine(line.id)}
                      aria-label={`${zhTW.fascia.toggleLine} ${line.name_zh}`}
                    />
                    <span className="line-dot" style={{ backgroundColor: line.color }} />
                    <span className="line-name">
                      {line.name_zh}
                      {sideShort(line.side) && (
                        <span className="line-side">（{sideShort(line.side)}）</span>
                      )}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="line-info-btn"
                    onClick={() => selectLine(selectedLineId === line.id ? null : line.id)}
                    aria-label={`${zhTW.fascia.showInfo} ${line.name_zh}`}
                  >
                    <EvidenceBadge level={evidenceSummary(line)} />
                    <span className="line-en">{line.name_en}</span>
                  </button>
                </div>
              );
            })}
          </div>
        );
      })}
      <p className="fascia-note">{zhTW.fascia.note}</p>
    </section>
  );
}
