/** 收藏視角（FR-15）：收藏／套用／改名／刪除；鏡頭快照經 cameraBridge 讀取 */
import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { getCameraSnapshot } from '../scene/cameraBridge';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';

interface ShelfSlice {
  savedViews: { id: string; name: string; createdAt: string }[];
  saveView: (name: string, camera: { position: [number, number, number]; target: [number, number, number] }) => void;
  renameView: (id: string, name: string) => void;
  deleteView: (id: string) => void;
  applyView: (id: string) => void;
}

export function ViewShelf() {
  const { savedViews, saveView, renameView, deleteView, applyView } = useViewerStore(
    useShallow((s): ShelfSlice => ({
      savedViews: s.savedViews,
      saveView: s.saveView,
      renameView: s.renameView,
      deleteView: s.deleteView,
      applyView: s.applyView,
    })),
  );
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const t = zhTW.training.views;

  const handleSave = () => {
    const camera = getCameraSnapshot();
    if (!camera) return;
    saveView(name, camera);
    setName('');
  };

  return (
    <div className="train-pop view-shelf">
      <div className="train-pop-title">{t.title}</div>
      <p className="train-pop-hint">{t.hint}</p>
      <div className="view-save-row">
        <input
          type="text"
          value={name}
          placeholder={t.namePlaceholder}
          aria-label={t.namePlaceholder}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSave();
          }}
        />
        <button type="button" className="chip chip-active" onClick={handleSave}>
          {t.save}
        </button>
      </div>
      {savedViews.length === 0 ? (
        <p className="train-empty">{t.empty}</p>
      ) : (
        <ul className="view-list">
          {savedViews.map((v) => (
            <li key={v.id} className="view-row">
              {editingId === v.id ? (
                <>
                  <input
                    type="text"
                    className="view-rename-input"
                    value={editingName}
                    aria-label={t.rename}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        renameView(v.id, editingName);
                        setEditingId(null);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.renameSave}
                    onClick={() => {
                      renameView(v.id, editingName);
                      setEditingId(null);
                    }}
                  >
                    ✓
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="view-name" title={t.apply} onClick={() => applyView(v.id)}>
                    {v.name}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.rename}
                    onClick={() => {
                      setEditingId(v.id);
                      setEditingName(v.name);
                    }}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t.remove}
                    onClick={() => deleteView(v.id)}
                  >
                    ✕
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
