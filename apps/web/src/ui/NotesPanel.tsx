/** 結構筆記（FR-22）：對選中結構新增多則筆記；JSON 匯出／匯入（同 id 不重複） */
import { useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { parseTags } from '../data/trainingIO';
import { useViewerStore } from '../state/viewerStore';
import { zhTW } from '../i18n/zh-TW';

interface PanelSlice {
  notes: { id: string; structureId: string; date: string; content: string; tags: string[] }[];
  selectedId: string | null;
  byId: { [id: string]: { name_zh: string; name_en: string; side: string } };
  addNote: (structureId: string, content: string, tags: string[]) => void;
  deleteNote: (id: string) => void;
  exportNotesText: () => string;
  importNotesText: (text: string) => { added: number; skipped: number; error: string | null };
  setNotesPanelOpen: (open: boolean) => void;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function NotesPanel() {
  const slice = useViewerStore(useShallow((s): PanelSlice => ({
    notes: s.notes,
    selectedId: s.selectedId,
    byId: s.byId,
    addNote: s.addNote,
    deleteNote: s.deleteNote,
    exportNotesText: s.exportNotesText,
    importNotesText: s.importNotesText,
    setNotesPanelOpen: s.setNotesPanelOpen,
  })));
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = zhTW.training.notes;

  const structureNotes = useMemo(
    () => slice.notes.filter((n) => n.structureId === slice.selectedId),
    [slice.notes, slice.selectedId],
  );
  const selected = slice.selectedId ? slice.byId[slice.selectedId] : null;
  const selectedName = selected ? selected.name_zh || selected.name_en : '';

  const handleAdd = () => {
    if (!slice.selectedId || content.trim() === '') return;
    slice.addNote(slice.selectedId, content, parseTags(tags));
    setContent('');
    setTags('');
  };

  const handleExport = () => {
    const text = slice.exportNotesText();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zendoscape-notes-${fmtDate(new Date().toISOString())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File) => {
    const text = await file.text();
    const result = slice.importNotesText(text);
    setMessage(result.error ? t.importError(result.error) : t.importResult(result.added, result.skipped));
  };

  return (
    <div className="train-pop notes-panel">
      <div className="train-pop-title">{t.title}</div>
      <div className="notes-target">
        <span className="notes-target-label">{t.structureLabel}</span>
        <span className="notes-target-name">{selectedName || t.noStructure}</span>
      </div>
      <div className="note-add">
        <textarea
          value={content}
          placeholder={slice.selectedId ? t.contentPlaceholder : t.noStructure}
          aria-label={t.contentPlaceholder}
          rows={2}
          disabled={!slice.selectedId}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className="note-add-row">
          <input
            type="text"
            value={tags}
            placeholder={t.tagsPlaceholder}
            aria-label={t.tagsLabel}
            disabled={!slice.selectedId}
            onChange={(e) => setTags(e.target.value)}
          />
          <button
            type="button"
            className="chip chip-active"
            disabled={!slice.selectedId || content.trim() === ''}
            onClick={handleAdd}
          >
            {t.add}
          </button>
        </div>
      </div>
      {structureNotes.length === 0 ? (
        <p className="train-empty">{t.empty}</p>
      ) : (
        <ul className="note-list">
          {structureNotes.map((n) => (
            <li key={n.id} className="note-card">
              <div className="note-head">
                <span className="note-date">{fmtDate(n.date)}</span>
                {n.tags.map((tag) => (
                  <span key={tag} className="note-tag">
                    #{tag}
                  </span>
                ))}
                <button
                  type="button"
                  className="icon-btn"
                  title={t.remove}
                  onClick={() => slice.deleteNote(n.id)}
                >
                  ✕
                </button>
              </div>
              <p className="note-content">{n.content}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="note-io">
        <button type="button" className="chip" onClick={handleExport}>
          {t.export}
        </button>
        <button type="button" className="chip" onClick={() => fileRef.current?.click()}>
          {t.import}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="note-file-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportFile(file);
            e.target.value = '';
          }}
        />
      </div>
      {message && <p className="note-io-message">{message}</p>}
      <button type="button" className="chip" onClick={() => slice.setNotesPanelOpen(false)}>
        {t.close}
      </button>
    </div>
  );
}
