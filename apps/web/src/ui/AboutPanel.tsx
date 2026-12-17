/** 關於／來源（AGENTS.md 授權規則：顯示 ATTRIBUTION.md 內容） */
import { useEffect, useState } from 'react';
import { marked } from 'marked';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';
import { DATA_URLS } from '../data/appData';

export function AboutPanel({ onClose }: { onClose: () => void }) {
  const [html, setHtml] = useState<string>('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const dataVersion = useViewerStore((s) => s.dataVersion);
  const manifest = useViewerStore((s) => s.manifest);

  useEffect(() => {
    let alive = true;
    fetch(DATA_URLS.attribution)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then(async (md) => {
        const out = await marked.parse(md);
        if (alive) setHtml(out);
      })
      .catch((e: unknown) => {
        if (alive) setLoadError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="about-backdrop" onClick={onClose} role="presentation">
      <section
        className="about-panel"
        role="dialog"
        aria-modal="true"
        aria-label={zhTW.about.title}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3>{zhTW.about.title}</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={zhTW.about.close}
          >
            ✕
          </button>
        </header>
        <div className="about-meta">
          <div>
            {zhTW.about.dataVersion}：<code>{dataVersion || '—'}</code>
          </div>
          <div>
            {zhTW.about.manifestVersion}：<code>{manifest?.version ?? '—'}</code>（
            {manifest?.license ?? '—'}）
          </div>
          <p className="about-license">{zhTW.about.codeLicense}</p>
        </div>
        {loadError && <p className="about-error">ATTRIBUTION.md {loadError}</p>}
        {/* 來源內容來自 repo 內的 ATTRIBUTION.md（同源），非外部不可信輸入 */}
        <div className="about-content markdown" dangerouslySetInnerHTML={{ __html: html }} />
      </section>
    </div>
  );
}
