/** 掃描路線（FR-16）：內建＋自訂路線清單、自訂路線編輯（站序／秒數／提示語）、播放 */
import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { searchStructures } from '../data/search';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';

interface PanelSlice {
  builtinRoutes: ReturnType<typeof useViewerStore.getState>['scanBuiltinRoutes'];
  customRoutes: ReturnType<typeof useViewerStore.getState>['scanCustomRoutes'];
  byId: ReturnType<typeof useViewerStore.getState>['byId'];
  structures: ReturnType<typeof useViewerStore.getState>['structures'];
  createRoute: (name: string) => string;
  duplicateRoute: (fromId: string, name?: string) => string | null;
  renameRoute: (id: string, name: string) => void;
  deleteRoute: (id: string) => void;
  addStation: (routeId: string, structureId: string) => void;
  updateStation: (
    routeId: string,
    index: number,
    patch: Partial<{ seconds: number; prompt_zh: string }>,
  ) => void;
  moveStation: (routeId: string, index: number, dir: -1 | 1) => void;
  removeStation: (routeId: string, index: number) => void;
  startScan: (routeId: string) => void;
}

function structureLabel(byId: PanelSlice['byId'], id: string): string {
  const s = byId[id];
  if (!s) return id;
  const name = s.name_zh || s.name_en;
  return s.side === 'left' ? `${name}（左）` : s.side === 'right' ? `${name}（右）` : name;
}

export function RoutePanel({ onClose }: { onClose: () => void }) {
  const slice = useViewerStore(useShallow((s): PanelSlice => ({
    builtinRoutes: s.scanBuiltinRoutes,
    customRoutes: s.scanCustomRoutes,
    byId: s.byId,
    structures: s.structures,
    createRoute: s.createRoute,
    duplicateRoute: s.duplicateRoute,
    renameRoute: s.renameRoute,
    deleteRoute: s.deleteRoute,
    addStation: s.addStation,
    updateStation: s.updateStation,
    moveStation: s.moveStation,
    removeStation: s.removeStation,
    startScan: s.startScan,
  })));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const t = zhTW.training.routes;

  const editing = useMemo(
    () => slice.customRoutes.find((r) => r.id === editingId) ?? null,
    [slice.customRoutes, editingId],
  );
  const hits = useMemo(
    () => (editing && query.trim() !== '' ? searchStructures(slice.structures, query).slice(0, 6) : []),
    [editing, query, slice.structures],
  );

  const play = (routeId: string) => {
    slice.startScan(routeId);
    onClose();
  };

  return (
    <div className="train-pop route-panel">
      <div className="train-pop-title">{t.title}</div>

      <div className="route-group">
        <div className="route-group-label">{t.builtin}</div>
        {slice.builtinRoutes.length === 0 ? (
          <p className="train-empty">{t.emptyBuiltin}</p>
        ) : (
          <ul className="route-list">
            {slice.builtinRoutes.map((r) => (
              <li key={r.id} className="route-row">
                <span className="route-name">{r.name_zh}</span>
                <span className="route-meta">{t.stationCount(r.stations.length)}</span>
                <button type="button" className="chip chip-active" onClick={() => play(r.id)}>
                  {t.play}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={t.duplicate}
                  onClick={() => {
                    const id = slice.duplicateRoute(r.id);
                    if (id) setEditingId(id);
                  }}
                >
                  ⧉
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="route-group">
        <div className="route-group-label">{t.custom}</div>
        <div className="route-new-row">
          <input
            type="text"
            value={newName}
            placeholder={t.newRoute}
            aria-label={t.newRoute}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const id = slice.createRoute(newName);
                setEditingId(id);
                setNewName('');
              }
            }}
          />
          <button
            type="button"
            className="chip"
            onClick={() => {
              const id = slice.createRoute(newName);
              setEditingId(id);
              setNewName('');
            }}
          >
            {t.newRoute}
          </button>
        </div>
        {slice.customRoutes.length > 0 && (
          <ul className="route-list">
            {slice.customRoutes.map((r) => (
              <li key={r.id} className={`route-row ${editingId === r.id ? 'route-row-active' : ''}`}>
                {renaming === r.id ? (
                  <input
                    type="text"
                    className="route-rename-input"
                    value={renameText}
                    aria-label={t.rename}
                    onChange={(e) => setRenameText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        slice.renameRoute(r.id, renameText);
                        setRenaming(null);
                      }
                    }}
                  />
                ) : (
                  <button type="button" className="route-name" onClick={() => setEditingId(r.id)}>
                    {r.name_zh}
                  </button>
                )}
                <span className="route-meta">{t.stationCount(r.stations.length)}</span>
                <button
                  type="button"
                  className="icon-btn"
                  title={t.rename}
                  onClick={() => {
                    setRenaming(r.id);
                    setRenameText(r.name_zh);
                  }}
                >
                  ✎
                </button>
                <button type="button" className="chip" onClick={() => play(r.id)} disabled={r.stations.length === 0}>
                  {t.play}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={t.remove}
                  onClick={() => {
                    slice.deleteRoute(r.id);
                    if (editingId === r.id) setEditingId(null);
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <div className="route-editor">
          <div className="route-editor-head">
            <span>{editing.name_zh}</span>
            <span className="route-meta">{t.stations}</span>
          </div>
          <p className="train-pop-hint">{t.editorHint}</p>
          {editing.stations.length === 0 ? (
            <p className="train-empty">{t.emptyRoute}</p>
          ) : (
            <ol className="station-list">
              {editing.stations.map((st, i) => (
                <li key={`${st.structure_id}-${i}`} className="station-row">
                  <span className="station-index">{i + 1}</span>
                  <span className="station-name">{structureLabel(slice.byId, st.structure_id)}</span>
                  <label className="station-seconds">
                    <span>{t.seconds}</span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={st.seconds}
                      aria-label={`${structureLabel(slice.byId, st.structure_id)} ${t.seconds}`}
                      onChange={(e) =>
                        slice.updateStation(editing.id, i, { seconds: Number(e.target.value) })
                      }
                    />
                  </label>
                  <input
                    type="text"
                    className="station-prompt"
                    value={st.prompt_zh}
                    placeholder={t.prompt}
                    aria-label={`${structureLabel(slice.byId, st.structure_id)} ${t.prompt}`}
                    onChange={(e) => slice.updateStation(editing.id, i, { prompt_zh: e.target.value })}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.up}
                    disabled={i === 0}
                    onClick={() => slice.moveStation(editing.id, i, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.down}
                    disabled={i === editing.stations.length - 1}
                    onClick={() => slice.moveStation(editing.id, i, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.removeStation}
                    onClick={() => slice.removeStation(editing.id, i)}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div className="station-add">
            <input
              type="search"
              value={query}
              placeholder={t.searchPlaceholder}
              aria-label={t.addStation}
              onChange={(e) => setQuery(e.target.value)}
            />
            {hits.length > 0 && (
              <ul className="station-add-results">
                {hits.map((h) => (
                  <li key={h.structure.id}>
                    <button
                      type="button"
                      onClick={() => {
                        slice.addStation(editing.id, h.structure.id);
                        setQuery('');
                      }}
                    >
                      {structureLabel(slice.byId, h.structure.id)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className="chip chip-active route-play-big" onClick={() => play(editing.id)} disabled={editing.stations.length === 0}>
            {t.play}
          </button>
        </div>
      )}
    </div>
  );
}
