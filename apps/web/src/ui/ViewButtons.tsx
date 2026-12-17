/** 視角快捷鈕（FR-01）：前／後／左／右／上／下，0.45 秒平滑轉場 */
import { useViewerStore, type ViewName } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';

const VIEWS: ViewName[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];

export function ViewButtons() {
  const requestView = useViewerStore((s) => s.requestView);
  return (
    <div className="view-buttons" role="group" aria-label={zhTW.views.label}>
      {VIEWS.map((v) => (
        <button
          key={v}
          type="button"
          className="chip"
          onClick={() => requestView(v)}
          aria-label={`${zhTW.views.label} ${zhTW.views[v]}`}
        >
          {zhTW.views[v]}
        </button>
      ))}
    </div>
  );
}
