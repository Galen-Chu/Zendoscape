/** 剖面切割面板（FR-11）：矢狀／冠狀／水平三平面各自開關＋位置滑桿 */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';
import type { ClipPlaneId } from '../data/types';

const PLANES: ClipPlaneId[] = ['sagittal', 'coronal', 'axial'];

/** 滑桿範圍：±35 cm（模型身高約 1.7 m） */
const POS_MIN = -0.35;
const POS_MAX = 0.35;

export function ClipPanel() {
  const clip = useViewerStore(useShallow((s) => s.clip));
  const setClipPlane = useViewerStore((s) => s.setClipPlane);

  return (
    <div className="clip-panel">
      <h4 className="clip-title" title={zhTW.clip.hint}>
        {zhTW.clip.title}
      </h4>
      {PLANES.map((id) => (
        <div key={id} className={`clip-row ${clip[id].on ? 'clip-on' : ''}`}>
          <label className="clip-toggle">
            <input
              type="checkbox"
              checked={clip[id].on}
              onChange={(e) => setClipPlane(id, { on: e.target.checked })}
              aria-label={zhTW.clip[id]}
            />
            <span>{zhTW.clip[id]}</span>
          </label>
          <input
            type="range"
            min={Math.round(POS_MIN * 100)}
            max={Math.round(POS_MAX * 100)}
            step={1}
            value={Math.round(clip[id].pos * 100)}
            disabled={!clip[id].on}
            onChange={(e) => setClipPlane(id, { pos: Number(e.target.value) / 100 })}
            aria-label={`${zhTW.clip[id]} ${zhTW.clip.position}`}
          />
        </div>
      ))}
    </div>
  );
}
