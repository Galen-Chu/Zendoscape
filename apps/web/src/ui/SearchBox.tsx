/** 名稱搜尋（FR-08）：中／英／拉丁部分字串，200ms debounce，候選即時顯示 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useViewerStore } from '../state/viewerStore';
import { searchStructures } from '../data/search';
import { displayName } from '../data/regionTree';
import { zhTW } from '../i18n/zh-TW';
import { sideZh } from './InfoPanel';

const DEBOUNCE_MS = 200;

export function SearchBox() {
  const structures = useViewerStore((s) => s.structures);
  const selectStructure = useViewerStore((s) => s.selectStructure);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query]);

  const hits = useMemo(() => searchStructures(structures, debounced), [structures, debounced]);

  const pick = (id: string) => {
    selectStructure(id); // 選取＝載入＋對焦＋聚焦（等同 FR-04＋FR-06）
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="search-box">
      <input
        type="search"
        value={query}
        placeholder={zhTW.search.placeholder}
        aria-label={zhTW.search.placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          // 讓 click 先觸發
          setTimeout(() => setOpen(false), 120);
        }}
      />
      {open && debounced.trim() !== '' && (
        <ul className="search-results" role="listbox">
          {hits.length === 0 && <li className="search-empty">{zhTW.search.noResults}</li>}
          {hits.map((h) => (
            <li key={h.structure.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h.structure.id)}
              >
                <span className="hit-name">{displayName(h.structure)}</span>
                <span className="hit-sub">
                  {h.structure.name_en}
                  {h.structure.side !== 'midline' && `・${sideZh(h.structure.side)}`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
