/** 應用進入點與四區版面（SA 7 節：中央 3D、左部位樹、右分層控制、底部工具列） */
import { useEffect, useState } from 'react';
import { useViewerStore } from '../state/viewerStore';
import { Viewer } from '../scene/Viewer';
import { SearchBox } from '../ui/SearchBox';
import { RegionTree } from '../ui/RegionTree';
import { LayerControls } from '../ui/LayerControls';
import { ClipPanel } from '../ui/ClipPanel';
import { FasciaLinePanel } from '../ui/FasciaLinePanel';
import { PosePanel } from '../ui/PosePanel';
import { AboutPanel } from '../ui/AboutPanel';
import { TrainingBar } from '../ui/TrainingBar';
import { ScanPlayer } from '../ui/ScanPlayer';
import { zhTW } from '../i18n/zh-TW';

export default function App() {
  const init = useViewerStore((s) => s.init);
  const error = useViewerStore((s) => s.error);
  const clearError = useViewerStore((s) => s.clearError);
  const manifest = useViewerStore((s) => s.manifest);
  const clearSelection = useViewerStore((s) => s.clearSelection);
  const mode = useViewerStore((s) => s.mode);
  const firstPerson = useViewerStore((s) => s.firstPerson);
  const setFirstPerson = useViewerStore((s) => s.setFirstPerson);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [drawer, setDrawer] = useState<'none' | 'regions' | 'layers'>('none');

  useEffect(() => {
    void init();
  }, [init]);

  // Esc：解除聚焦／隔離（FR-06）、退出第一人稱（FR-18）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (useViewerStore.getState().firstPerson) {
        setFirstPerson(false);
        return;
      }
      clearSelection();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clearSelection, setFirstPerson]);

  const isDevData = !!manifest?.version.startsWith('dev');

  return (
    <div className={`app ${drawer !== 'none' ? `drawer-${drawer}-open` : ''}`}>
      <aside className="panel panel-left" aria-label={zhTW.regions.label}>
        <SearchBox />
        <RegionTree />
      </aside>

      <main className="stage">
        <Viewer />
        {isDevData && <div className="dev-banner">{zhTW.banner.devModels}</div>}
        {mode !== 'normal' && (
          <div className="mode-indicator">
            {zhTW.modes[mode]}
            <span className="mode-exit">{zhTW.modes.exit}</span>
          </div>
        )}
        {firstPerson && (
          <div className="mode-indicator fp-indicator">{zhTW.training.fp.indicator}</div>
        )}
        <ScanPlayer />
      </main>

      <aside className="panel panel-right" aria-label={zhTW.layers.opacity}>
        <LayerControls />
        <ClipPanel />
        <FasciaLinePanel />
        <PosePanel />
      </aside>

      <footer className="bottombar">
        <div className="brand">
          <span className="brand-name">{zhTW.app.wordmark}</span>
          <span className="brand-sub">{zhTW.app.subtitle}</span>
        </div>
        <div className="bottombar-tools">
          {mode !== 'normal' && (
            <button type="button" className="chip" onClick={() => clearSelection()}>
              {zhTW.modes.exit}
            </button>
          )}
          <TrainingBar />
        </div>
        <div className="bottombar-actions">
          <button
            type="button"
            className="chip drawer-toggle"
            onClick={() => setDrawer(drawer === 'regions' ? 'none' : 'regions')}
          >
            {zhTW.drawer.openRegions}
          </button>
          <button
            type="button"
            className="chip drawer-toggle"
            onClick={() => setDrawer(drawer === 'layers' ? 'none' : 'layers')}
          >
            {zhTW.drawer.openLayers}
          </button>
          <button type="button" className="chip" onClick={() => setAboutOpen(true)}>
            {zhTW.about.open}
          </button>
        </div>
      </footer>

      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}

      {error && (
        <div className="error-overlay" role="alert">
          <div className="error-card">
            <h3>{zhTW.loading.errorTitle}</h3>
            <p>{error}</p>
            <button
              type="button"
              className="chip chip-active"
              onClick={() => {
                clearError();
                void init();
              }}
            >
              {zhTW.loading.retry}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
