/** 姿勢與收縮標示面板（FR-19/20）：姿勢晶片資料驅動切換；收縮中肌肉清單 */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';

interface PanelSlice {
  poses: { id: string; name_zh: string; description_zh?: string }[];
  activePoseId: string | null;
  contractedIds: ReadonlySet<string>;
  byId: { [id: string]: { name_zh: string; name_en: string; side: string } };
  setPose: (poseId: string) => void;
  toggleContraction: (id: string) => void;
}

export function PosePanel() {
  const s = useViewerStore(
    useShallow((p): PanelSlice => ({
      poses: p.poses,
      activePoseId: p.activePoseId,
      contractedIds: p.contractedIds,
      byId: p.byId,
      setPose: p.setPose,
      toggleContraction: p.toggleContraction,
    })),
  );
  const t = zhTW.training.poses;
  if (s.poses.length === 0) return null; // 舊資料無姿勢：面板不出現（NFR-09）

  const contractedNames = [...s.contractedIds]
    .map((id) => {
      const st = s.byId[id];
      if (!st) return null;
      const name = st.name_zh || st.name_en;
      const side = st.side === 'left' ? '（左）' : st.side === 'right' ? '（右）' : '';
      return { id, label: `${name}${side}` };
    })
    .filter((x): x is { id: string; label: string } => x !== null);

  return (
    <section className="panel-section pose-panel" aria-label={t.title}>
      <h3>{t.title}</h3>
      <div className="pose-chips">
        {s.poses.map((pose) => (
          <button
            key={pose.id}
            type="button"
            className={`chip ${s.activePoseId === pose.id ? 'chip-active' : ''}`}
            title={pose.description_zh ?? pose.name_zh}
            aria-pressed={s.activePoseId === pose.id}
            onClick={() => s.setPose(pose.id)}
          >
            {pose.name_zh}
          </button>
        ))}
      </div>
      <div className="pose-contraction">
        <h4>{t.contractionTitle}</h4>
        {contractedNames.length === 0 ? (
          <p className="train-empty">{t.contractionHint}</p>
        ) : (
          <ul className="contracted-list">
            {contractedNames.map((c) => (
              <li key={c.id} className="contracted-row">
                <span className="contracted-dot" aria-hidden />
                <span className="contracted-name">{c.label}</span>
                <button
                  type="button"
                  className="icon-btn"
                  title={t.unmark}
                  onClick={() => s.toggleContraction(c.id)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="train-pop-hint">{t.contractionNote}</p>
      </div>
    </section>
  );
}
