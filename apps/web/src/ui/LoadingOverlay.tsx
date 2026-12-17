/** 載入進度覆蓋層（FR-04：載入並顯示進度） */
import { zhTW } from '../i18n/zh-TW';

export function LoadingOverlay({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="loading-overlay" role="status" aria-live="polite">
      <div className="loading-card">
        <div className="loading-spinner" aria-hidden="true" />
        <div>{zhTW.loading.models}</div>
        <div className="loading-bar" aria-hidden="true">
          <div className="loading-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="loading-count">{zhTW.loading.progress(done, total)}</div>
      </div>
    </div>
  );
}
