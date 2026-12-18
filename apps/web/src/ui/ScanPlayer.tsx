/** 掃描播放疊層（FR-16/21）：站名＋提示語＋進度＋跳站／暫停／結束＋計時器；
 * 站點變更時聚焦點亮結構並朗讀（FR-21，無中文語音時僅顯示文字）。
 */
import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { speak } from './speech';
import { zhTW } from '../i18n/zh-TW';

interface PlayerSlice {
  routeId: string | null;
  playing: boolean;
  stationIndex: number;
  elapsedMs: number;
  sessionMs: number;
  byId: { [id: string]: { name_zh: string; name_en: string } };
  builtinRoutes: { id: string; name_zh: string; stations: { structure_id: string; seconds: number; prompt_zh: string }[] }[];
  customRoutes: { id: string; name_zh: string; stations: { structure_id: string; seconds: number; prompt_zh: string }[] }[];
  pauseScan: () => void;
  resumeScan: () => void;
  skipStation: (dir: -1 | 1) => void;
  stopScan: () => void;
  scanTick: (dtMs: number) => void;
  speechEnabled: boolean;
  speechRate: number;
}

function fmtClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ScanPlayer() {
  const p = useViewerStore(
    useShallow((s): PlayerSlice => ({
      routeId: s.scan.routeId,
      playing: s.scan.playing,
      stationIndex: s.scan.stationIndex,
      elapsedMs: s.scan.elapsedMs,
      sessionMs: s.scan.sessionMs,
      byId: s.byId,
      builtinRoutes: s.scanBuiltinRoutes,
      customRoutes: s.scanCustomRoutes,
      pauseScan: s.pauseScan,
      resumeScan: s.resumeScan,
      skipStation: s.skipStation,
      stopScan: s.stopScan,
      scanTick: s.scanTick,
      speechEnabled: s.speech.enabled,
      speechRate: s.speech.rate,
    })),
  );
  const t = zhTW.training.scan;

  const route = p.routeId
    ? p.builtinRoutes.find((r) => r.id === p.routeId) ?? p.customRoutes.find((r) => r.id === p.routeId)
    : null;
  const station = route?.stations[p.stationIndex] ?? null;
  const structure = station ? p.byId[station.structure_id] : null;
  const stationName = structure ? structure.name_zh || structure.name_en : '';
  const lastSpokenRef = useRef<string | null>(null);
  const { playing, scanTick } = p;

  // 推進計時（暫停時不累積）
  useEffect(() => {
    if (!route || !playing) return;
    const timer = setInterval(() => scanTick(250), 250);
    return () => clearInterval(timer);
  }, [route, playing, scanTick]);

  // 站點變更：朗讀名稱＋提示語（FR-21）
  useEffect(() => {
    if (!station || !route) return;
    const spokenKey = `${route.id}#${p.stationIndex}`;
    if (lastSpokenRef.current === spokenKey) return;
    lastSpokenRef.current = spokenKey;
    if (p.speechEnabled && station.prompt_zh.trim() !== '') {
      speak(`${stationName}。${station.prompt_zh}`, p.speechRate);
    } else if (p.speechEnabled) {
      speak(stationName, p.speechRate);
    }
  }, [station, route, p.stationIndex, p.speechEnabled, p.speechRate, stationName]);

  if (!route || !station) return null;

  const progress = Math.min(100, (p.elapsedMs / (station.seconds * 1000)) * 100);

  return (
    <div className="scan-overlay" role="region" aria-label={route.name_zh}>
      <div className="scan-head">
        <span className="scan-route">{route.name_zh}</span>
        <span className="scan-station">{t.stationLabel(p.stationIndex + 1, route.stations.length)}</span>
        <span className="scan-timer" title={zhTW.training.scan.timer}>
          {fmtClock(p.sessionMs)}
        </span>
      </div>
      <div className="scan-name">{stationName}</div>
      {station.prompt_zh.trim() !== '' && <div className="scan-prompt">{station.prompt_zh}</div>}
      <div className="scan-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <div className="scan-progress-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="scan-controls">
        <button type="button" className="chip" title={t.prev} onClick={() => p.skipStation(-1)}>
          ⏮
        </button>
        {p.playing ? (
          <button type="button" className="chip chip-active" title={t.pause} onClick={p.pauseScan}>
            ⏸
          </button>
        ) : (
          <button type="button" className="chip chip-active" title={t.resume} onClick={p.resumeScan}>
            ▶
          </button>
        )}
        <button type="button" className="chip" title={t.next} onClick={() => p.skipStation(1)}>
          ⏭
        </button>
        <button type="button" className="chip" title={t.stop} onClick={p.stopScan}>
          ⏹
        </button>
      </div>
    </div>
  );
}
