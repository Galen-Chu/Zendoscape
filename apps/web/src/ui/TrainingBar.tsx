/** 底部訓練列（SA 7 節）：收藏視角、掃描播放、語音開關＋語速、呼吸動畫＋節奏、
 * 第一人稱、筆記；各功能的浮窗掛在列上方。
 */
import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { ViewShelf } from './ViewShelf';
import { RoutePanel } from './RoutePanel';
import { NotesPanel } from './NotesPanel';
import { detectZhVoice, speechSupported, stopSpeaking } from './speech';
import { zhTW } from '../i18n/zh-TW';

interface BarSlice {
  speechEnabled: boolean;
  speechRate: number;
  zhVoiceAvailable: boolean | null;
  breathEnabled: boolean;
  inhaleSec: number;
  exhaleSec: number;
  firstPerson: boolean;
  notesPanelOpen: boolean;
  setSpeechEnabled: (on: boolean) => void;
  setSpeechRate: (rate: number) => void;
  setZhVoiceAvailability: (available: boolean) => void;
  setBreathEnabled: (on: boolean) => void;
  setBreathInhale: (sec: number) => void;
  setBreathExhale: (sec: number) => void;
  setFirstPerson: (on: boolean) => void;
  setNotesPanelOpen: (open: boolean) => void;
}

type Popover = 'none' | 'views' | 'routes' | 'speech' | 'breath';

export function TrainingBar() {
  const s = useViewerStore(
    useShallow((b): BarSlice => ({
      speechEnabled: b.speech.enabled,
      speechRate: b.speech.rate,
      zhVoiceAvailable: b.speech.zhVoiceAvailable,
      breathEnabled: b.breath.enabled,
      inhaleSec: b.breath.inhaleSec,
      exhaleSec: b.breath.exhaleSec,
      firstPerson: b.firstPerson,
      notesPanelOpen: b.notesPanelOpen,
      setSpeechEnabled: b.setSpeechEnabled,
      setSpeechRate: b.setSpeechRate,
      setZhVoiceAvailability: b.setZhVoiceAvailability,
      setBreathEnabled: b.setBreathEnabled,
      setBreathInhale: b.setBreathInhale,
      setBreathExhale: b.setBreathExhale,
      setFirstPerson: b.setFirstPerson,
      setNotesPanelOpen: b.setNotesPanelOpen,
    })),
  );
  const [popover, setPopover] = useState<Popover>('none');
  const barRef = useRef<HTMLDivElement>(null);
  const t = zhTW.training;
  const { setZhVoiceAvailability, notesPanelOpen, setNotesPanelOpen } = s;

  // FR-21：偵測中文語音（無 → 顯示提示、僅文字）
  useEffect(() => {
    if (!speechSupported()) {
      setZhVoiceAvailability(false);
      return;
    }
    return detectZhVoice((available) => setZhVoiceAvailability(available));
  }, [setZhVoiceAvailability]);

  // 點外部收起浮窗
  useEffect(() => {
    if (popover === 'none' && !notesPanelOpen) return;
    const onDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setPopover('none');
        if (useViewerStore.getState().notesPanelOpen) setNotesPanelOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [popover, notesPanelOpen, setNotesPanelOpen]);

  const toggle = (which: Popover) => {
    setPopover((cur) => (cur === which ? 'none' : which));
    s.setNotesPanelOpen(false);
  };

  return (
    <div className="trainbar" ref={barRef}>
      <button
        type="button"
        className={`chip ${popover === 'views' ? 'chip-active' : ''}`}
        onClick={() => toggle('views')}
      >
        {t.views.button}
      </button>
      <button
        type="button"
        className={`chip ${popover === 'routes' ? 'chip-active' : ''}`}
        onClick={() => toggle('routes')}
      >
        {t.routes.button}
      </button>
      <button
        type="button"
        className={`chip ${popover === 'speech' ? 'chip-active' : ''}`}
        onClick={() => toggle('speech')}
        aria-pressed={s.speechEnabled}
      >
        {s.speechEnabled ? t.speech.on : t.speech.off}
      </button>
      <button
        type="button"
        className={`chip ${popover === 'breath' ? 'chip-active' : ''}`}
        onClick={() => toggle('breath')}
        aria-pressed={s.breathEnabled}
      >
        {s.breathEnabled ? t.breath.on : t.breath.off}
      </button>
      <button
        type="button"
        className={`chip ${s.firstPerson ? 'chip-active' : ''}`}
        onClick={() => s.setFirstPerson(!s.firstPerson)}
        aria-pressed={s.firstPerson}
      >
        {s.firstPerson ? t.fp.exit : t.fp.enter}
      </button>
      <button
        type="button"
        className={`chip ${s.notesPanelOpen ? 'chip-active' : ''}`}
        onClick={() => {
          setPopover('none');
          s.setNotesPanelOpen(!s.notesPanelOpen);
        }}
      >
        {t.notes.button}
      </button>

      {popover === 'views' && <ViewShelf />}
      {popover === 'routes' && <RoutePanel onClose={() => setPopover('none')} />}
      {popover === 'speech' && (
        <div
          className="train-pop speech-pop"
          data-zh-voice={s.zhVoiceAvailable === null ? undefined : String(s.zhVoiceAvailable)}
        >
          <div className="train-pop-title">{t.speech.button}</div>
          {s.zhVoiceAvailable === null && <p className="train-pop-hint">{t.speech.detecting}</p>}
          {s.zhVoiceAvailable === false && <p className="train-pop-hint warn">{t.speech.unavailable}</p>}
          <label className="train-toggle-row">
            <input
              type="checkbox"
              checked={s.speechEnabled}
              onChange={(e) => {
                s.setSpeechEnabled(e.target.checked);
                if (!e.target.checked) stopSpeaking();
              }}
            />
            <span>{s.speechEnabled ? t.speech.on : t.speech.off}</span>
          </label>
          <label className="train-slider-row">
            <span>{t.speech.rate}</span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={s.speechRate}
              aria-label={t.speech.rate}
              onChange={(e) => s.setSpeechRate(Number(e.target.value))}
            />
            <span className="train-slider-value">{s.speechRate.toFixed(2)}</span>
          </label>
        </div>
      )}
      {popover === 'breath' && (
        <div className="train-pop breath-pop">
          <div className="train-pop-title">{t.breath.button}</div>
          <label className="train-toggle-row">
            <input
              type="checkbox"
              checked={s.breathEnabled}
              onChange={(e) => s.setBreathEnabled(e.target.checked)}
            />
            <span>{s.breathEnabled ? t.breath.on : t.breath.off}</span>
          </label>
          <label className="train-slider-row">
            <span>{t.breath.inhale}</span>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={s.inhaleSec}
              aria-label={t.breath.inhale}
              onChange={(e) => s.setBreathInhale(Number(e.target.value))}
            />
            <span className="train-slider-value">{t.breath.seconds(s.inhaleSec)}</span>
          </label>
          <label className="train-slider-row">
            <span>{t.breath.exhale}</span>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={s.exhaleSec}
              aria-label={t.breath.exhale}
              onChange={(e) => s.setBreathExhale(Number(e.target.value))}
            />
            <span className="train-slider-value">{t.breath.seconds(s.exhaleSec)}</span>
          </label>
        </div>
      )}
      {s.notesPanelOpen && <NotesPanel />}
    </div>
  );
}
