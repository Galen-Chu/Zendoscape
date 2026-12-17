/** 右側分層控制（FR-02/FR-03）：三層開關＋透明度滑桿＋X 光模式（FR-10）；無資料的層停用並提示 */
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';
import { UI_LAYERS, type UiLayer } from '../data/types';

export function LayerControls() {
  const { manifest, layerVisible, layerOpacity, xrayEnabled } = useViewerStore(
    useShallow((s) => ({
      manifest: s.manifest,
      layerVisible: s.layerVisible,
      layerOpacity: s.layerOpacity,
      xrayEnabled: s.xrayEnabled,
    })),
  );
  const setLayerVisible = useViewerStore((s) => s.setLayerVisible);
  const setLayerOpacity = useViewerStore((s) => s.setLayerOpacity);
  const setXRay = useViewerStore((s) => s.setXRay);

  /** 該介面層是否有任何模型檔（資料驅動：階段 1 沒有筋膜＋神經檔 → 停用，FR-02 驗收） */
  const hasData = (layer: UiLayer): boolean =>
    !!manifest?.files.some(
      (f) =>
        f.layer === layer ||
        (layer === 'fascia_nerve' && (f.layer === 'nerve' || f.layer === 'fascia_shell')),
    );

  return (
    <div className="layer-controls">
      {UI_LAYERS.map((layer) => {
        const available = hasData(layer);
        const visible = layerVisible[layer];
        return (
          <section key={layer} className={`layer-card ${available ? '' : 'layer-unavailable'}`}>
            <header>
              <h4>{zhTW.layers[layer]}</h4>
              <label
                className="switch"
                title={available ? zhTW.layers.visibility : zhTW.layers.notAvailableYet}
              >
                <input
                  type="checkbox"
                  checked={visible}
                  disabled={!available}
                  onChange={(e) => setLayerVisible(layer, e.target.checked)}
                />
                <span className="switch-track" aria-hidden="true" />
              </label>
            </header>
            {available ? (
              <label className="opacity-row">
                <span className="opacity-label">{zhTW.layers.opacity}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(layerOpacity[layer] * 100)}
                  onChange={(e) => setLayerOpacity(layer, Number(e.target.value) / 100)}
                  aria-label={`${zhTW.layers[layer]} ${zhTW.layers.opacity}`}
                />
                <span className="opacity-value">
                  {zhTW.layers.opacityValue(layerOpacity[layer])}
                </span>
              </label>
            ) : (
              <p className="layer-later">{zhTW.layers.notAvailableYet}</p>
            )}
          </section>
        );
      })}
      <section className="layer-card xray-card">
        <header>
          <h4>{zhTW.xray.title}</h4>
          <label className="switch" title={zhTW.xray.desc}>
            <input
              type="checkbox"
              checked={xrayEnabled}
              onChange={(e) => setXRay(e.target.checked)}
            />
            <span className="switch-track" aria-hidden="true" />
          </label>
        </header>
        <p className="xray-desc">{zhTW.xray.desc}</p>
      </section>
      <p className="layer-hint">{zhTW.a11y.rotateHint}</p>
    </div>
  );
}
