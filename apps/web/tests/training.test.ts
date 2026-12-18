/** 意象訓練（階段 4）：收藏視角、掃描路線與播放、筆記匯入匯出、呼吸相位（純函式） */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useViewerStore } from '../src/state/viewerStore';
import { detectZhVoice, hasZhVoice } from '../src/ui/speech';
import { breathPhase } from '../src/scene/breathMotion';
import { mergeNotes, parseNotesImport, parseTags, serializeNotes } from '../src/data/trainingIO';
import type { Manifest, ScanRoutesDoc, StructuresDoc } from '../src/data/types';

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const doc = JSON.parse(readFileSync(join(repoRoot, 'data', 'structures.json'), 'utf8')) as StructuresDoc;
const manifest = JSON.parse(
  readFileSync(join(repoRoot, 'assets', 'models', 'manifest.json'), 'utf8'),
) as Manifest;
const scanRoutesDoc = JSON.parse(
  readFileSync(join(repoRoot, 'data', 'scan-routes.json'), 'utf8'),
) as ScanRoutesDoc;

function stubFetch() {
  const urls: Record<string, unknown> = {
    '/data/structures.json': doc,
    '/assets/models/manifest.json': manifest,
    '/data/scan-routes.json': scanRoutesDoc,
    '/data/fascia-lines.json': { version: '', lines: [] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: url in urls,
      status: url in urls ? 200 : 404,
      json: async () => {
        if (!(url in urls)) throw new Error('404');
        return urls[url];
      },
    })),
  );
}

const freshState = () => {
  useViewerStore.setState({
    dataVersion: '',
    manifest: null,
    structures: [],
    byId: {},
    boxes: {},
    layerVisible: { bone: true, muscle: true, fascia_nerve: false },
    layerOpacity: { bone: 1, muscle: 0.55, fascia_nerve: 0.5 },
    sideFilter: 'both',
    selectedId: null,
    mode: 'normal',
    isolateSet: new Set<string>(),
    focusRegion: null,
    fasciaLines: [],
    lineVisible: {},
    selectedLineId: null,
    xrayEnabled: false,
    clip: { sagittal: { on: false, pos: 0 }, coronal: { on: false, pos: 0 }, axial: { on: false, pos: 0 } },
    savedViews: [],
    scanBuiltinRoutes: [],
    scanCustomRoutes: [],
    scan: { routeId: null, playing: false, stationIndex: 0, elapsedMs: 0, sessionMs: 0 },
    notes: [],
    notesPanelOpen: false,
    firstPerson: false,
    requestedFiles: [],
    loadedFiles: [],
    loading: null,
    error: null,
    cameraCmd: null,
  });
};

const initStore = async () => {
  freshState();
  await useViewerStore.getState().init();
};

describe('trainingIO（純函式）', () => {
  it('parseTags：逗號分隔、去空白、去重（FR-22）', () => {
    expect(parseTags('緊繃, 發熱，緊繃、')).toEqual(['緊繃', '發熱']);
    expect(parseTags('  ')).toEqual([]);
  });

  it('mergeNotes：同 id 不重複，其餘合併並按日期新→舊（FR-22）', () => {
    const a = { id: 'n1', structureId: 's1', date: '2026-12-01', content: '舊', tags: [] };
    const b = { id: 'n2', structureId: 's1', date: '2026-12-05', content: '新', tags: ['x'] };
    const dup = { ...a };
    const { merged, added, skipped } = mergeNotes([a], [b, dup]);
    expect(added).toBe(1);
    expect(skipped).toBe(1);
    expect(merged.map((n) => n.id)).toEqual(['n2', 'n1']);
  });

  it('parseNotesImport：壞 JSON／缺 notes／空內容都回報錯誤', () => {
    expect(parseNotesImport('not json').error).toBeTruthy();
    expect(parseNotesImport('{"app":"zendoscape"}').error).toBeTruthy();
    expect(parseNotesImport('{"notes":[{"id":1}]}').error).toBeTruthy();
    const ok = parseNotesImport(JSON.stringify({ notes: [{ id: 'n', structureId: 's', date: 'd', content: 'c', tags: [] }] }));
    expect(ok.error).toBeNull();
    expect(ok.notes).toHaveLength(1);
  });

  it('serializeNotes：輸出可再解析的匯出檔', () => {
    const notes = [{ id: 'n1', structureId: 's1', date: '2026-12-05', content: 'a', tags: ['t'] }];
    const parsed = JSON.parse(serializeNotes(notes));
    expect(parsed.app).toBe('zendoscape');
    expect(parsed.kind).toBe('notes');
    expect(parsed.notes).toHaveLength(1);
  });
});

describe('breathPhase（FR-17 節奏）', () => {
  it('吸 4 吐 6：相位 0 → 1 → 0，循環重複', () => {
    expect(breathPhase(0, 4, 6)).toBeCloseTo(0);
    expect(breathPhase(2, 4, 6)).toBeCloseTo(0.5); // 吸氣中點（餘弦緩動對稱上升）
    expect(breathPhase(4, 4, 6)).toBeCloseTo(1); // 吸氣結束＝吸滿
    expect(breathPhase(7, 4, 6)).toBeCloseTo(0.5); // 吐氣中點
    expect(breathPhase(10, 4, 6)).toBeCloseTo(0); // 週期結束回起點
    expect(breathPhase(10.5, 4, 6)).toBeCloseTo(breathPhase(0.5, 4, 6)); // 循環
  });

  it('節奏可調：吸 2 吐 2 週期為 4 秒', () => {
    expect(breathPhase(2, 2, 2)).toBeCloseTo(1);
    expect(breathPhase(4, 2, 2)).toBeCloseTo(0);
  });
});

describe('收藏視角（FR-15）', () => {
  beforeEach(() => {
    freshState();
    stubFetch();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('saveView：留白自動命名；applyView 還原透明度與鏡頭', async () => {
    await initStore();
    const store = useViewerStore.getState();
    store.setLayerOpacity('muscle', 0.3);
    const cam = { position: [0.5, 1.2, 2.0] as [number, number, number], target: [0, 1, 0] as [number, number, number] };
    store.saveView('', cam);
    let s = useViewerStore.getState();
    expect(s.savedViews).toHaveLength(1);
    expect(s.savedViews[0]!.name).toBe('視角 1');
    expect(s.savedViews[0]!.layerOpacity.muscle).toBeCloseTo(0.3);

    // 改動後還原
    useViewerStore.getState().setLayerOpacity('muscle', 0.9);
    useViewerStore.getState().applyView(s.savedViews[0]!.id);
    s = useViewerStore.getState();
    expect(s.layerOpacity.muscle).toBeCloseTo(0.3);
    expect(s.cameraCmd?.kind).toBe('restore');
    expect(s.cameraCmd?.kind === 'restore' && s.cameraCmd.position).toEqual(cam.position);
  });

  it('renameView／deleteView：可改名、可刪除；改名空值無效', async () => {
    await initStore();
    const cam = { position: [0, 0, 1] as [number, number, number], target: [0, 0, 0] as [number, number, number] };
    useViewerStore.getState().saveView('我的視角', cam);
    const id = useViewerStore.getState().savedViews[0]!.id;
    useViewerStore.getState().renameView(id, '骨盆前視');
    expect(useViewerStore.getState().savedViews[0]!.name).toBe('骨盆前視');
    useViewerStore.getState().renameView(id, '   ');
    expect(useViewerStore.getState().savedViews[0]!.name).toBe('骨盆前視');
    useViewerStore.getState().deleteView(id);
    expect(useViewerStore.getState().savedViews).toHaveLength(0);
  });
});

describe('掃描路線（FR-16）', () => {
  beforeEach(() => {
    freshState();
    stubFetch();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('init：載入內建路線；duplicateRoute 複製為自訂可編輯', async () => {
    await initStore();
    const s = useViewerStore.getState();
    expect(s.scanBuiltinRoutes.length).toBe(scanRoutesDoc.routes.length);
    const builtin = s.scanBuiltinRoutes[0]!;
    expect(builtin.stations.length).toBeGreaterThan(0);

    const copyId = s.duplicateRoute(builtin.id)!;
    const copy = useViewerStore.getState().scanCustomRoutes.find((r) => r.id === copyId)!;
    expect(copy.name_zh).toContain('複本');
    expect(copy.stations).toHaveLength(builtin.stations.length);
    expect(copy.builtin).toBeFalsy();
    // 內建不可編輯：renameRoute 對內建無效
    useViewerStore.getState().renameRoute(builtin.id, 'hack');
    expect(useViewerStore.getState().scanBuiltinRoutes[0]!.name_zh).toBe(builtin.name_zh);
  });

  it('自訂路線 CRUD：建／加站／改秒數（夾 1–120）／排序／移除', async () => {
    await initStore();
    const store = useViewerStore.getState();
    const routeId = store.createRoute('測試路線');
    const first = doc.structures[0]!;
    const second = doc.structures[1]!;
    useViewerStore.getState().addStation(routeId, first.id);
    useViewerStore.getState().addStation(routeId, second.id);
    let route = useViewerStore.getState().scanCustomRoutes.find((r) => r.id === routeId)!;
    expect(route.stations.map((st) => st.structure_id)).toEqual([first.id, second.id]);

    useViewerStore.getState().updateStation(routeId, 0, { seconds: 999 });
    useViewerStore.getState().updateStation(routeId, 0, { prompt_zh: '注意張力' });
    route = useViewerStore.getState().scanCustomRoutes.find((r) => r.id === routeId)!;
    expect(route.stations[0]!.seconds).toBe(120);
    expect(route.stations[0]!.prompt_zh).toBe('注意張力');

    useViewerStore.getState().moveStation(routeId, 1, -1);
    route = useViewerStore.getState().scanCustomRoutes.find((r) => r.id === routeId)!;
    expect(route.stations[0]!.structure_id).toBe(second.id);

    useViewerStore.getState().removeStation(routeId, 0);
    route = useViewerStore.getState().scanCustomRoutes.find((r) => r.id === routeId)!;
    expect(route.stations.map((st) => st.structure_id)).toEqual([first.id]);
  });

  it('播放：startScan 選第一站；tick 到時跳站；播完 stopScan 回全身', async () => {
    await initStore();
    const builtin = useViewerStore.getState().scanBuiltinRoutes[0]!;
    useViewerStore.getState().startScan(builtin.id);
    let s = useViewerStore.getState();
    expect(s.scan.routeId).toBe(builtin.id);
    expect(s.scan.playing).toBe(true);
    expect(s.scan.stationIndex).toBe(0);
    expect(s.selectedId).toBe(builtin.stations[0]!.structure_id);

    // 暫停不推進
    useViewerStore.getState().pauseScan();
    useViewerStore.getState().scanTick(5000);
    expect(useViewerStore.getState().scan.elapsedMs).toBe(0);

    // 繼續：時間到 → 下一站
    useViewerStore.getState().resumeScan();
    useViewerStore.getState().scanTick(builtin.stations[0]!.seconds * 1000);
    s = useViewerStore.getState();
    expect(s.scan.stationIndex).toBe(1);
    expect(s.selectedId).toBe(builtin.stations[1]!.structure_id);
    expect(s.scan.elapsedMs).toBe(0);

    // 連續跳站直到超出最後一站 → 結束並回全身
    useViewerStore.setState({
      boxes: { [builtin.stations[0]!.structure_id]: { center: [0, 1, 0], radius: 0.2 } },
    });
    let hops = 0;
    while (useViewerStore.getState().scan.routeId !== null && hops < builtin.stations.length + 2) {
      useViewerStore.getState().skipStation(1);
      hops++;
    }
    s = useViewerStore.getState();
    expect(s.scan.routeId).toBeNull();
    expect(s.selectedId).toBeNull();
    expect(s.cameraCmd?.kind).toBe('focus'); // 回全身對焦（需已載入包圍球）
  });

  it('scanTick：一站播完自動進下一站並選取（點亮）', async () => {
    await initStore();
    const builtin = useViewerStore.getState().scanBuiltinRoutes[0]!;
    useViewerStore.getState().startScan(builtin.id);
    // 只 tick 一半時間 → 不換站
    useViewerStore.getState().scanTick(builtin.stations[0]!.seconds * 500);
    expect(useViewerStore.getState().scan.stationIndex).toBe(0);
    expect(useViewerStore.getState().scan.elapsedMs).toBeGreaterThan(0);
    // 補滿 → 換站
    useViewerStore.getState().scanTick(builtin.stations[0]!.seconds * 500);
    expect(useViewerStore.getState().scan.stationIndex).toBe(1);
  });
});

describe('結構筆記（FR-22）', () => {
  beforeEach(() => {
    freshState();
    stubFetch();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('addNote／deleteNote／exportNotesText／importNotesText（同 id 不重複）', async () => {
    await initStore();
    const target = doc.structures[0]!;
    const store = useViewerStore.getState();
    store.addNote(target.id, '左側比較緊', ['緊繃']);
    store.addNote(target.id, '熱身後改善', []);
    expect(useViewerStore.getState().notes).toHaveLength(2);
    expect(useViewerStore.getState().notes[0]!.content).toBe('熱身後改善'); // 新的在前

    // 匯出 → 清空 → 匯入 → 全部回來
    const exported = useViewerStore.getState().exportNotesText();
    useViewerStore.setState({ notes: [] });
    const r1 = useViewerStore.getState().importNotesText(exported);
    expect(r1.error).toBeNull();
    expect(r1.added).toBe(2);
    // 再匯入一次：同 id 全部略過
    const r2 = useViewerStore.getState().importNotesText(exported);
    expect(r2.added).toBe(0);
    expect(r2.skipped).toBe(2);

    const id = useViewerStore.getState().notes[0]!.id;
    useViewerStore.getState().deleteNote(id);
    expect(useViewerStore.getState().notes).toHaveLength(1);
  });

  it('importNotesText：未知結構的筆記被略過（換模型不生孤兒）', async () => {
    await initStore();
    const evil = JSON.stringify({
      notes: [
        { id: 'x1', structureId: 'EX-DEV-not-exist', date: '2026-12-01', content: '孤兒', tags: [] },
      ],
    });
    const r = useViewerStore.getState().importNotesText(evil);
    expect(r.added).toBe(0);
    expect(useViewerStore.getState().notes).toHaveLength(0);
  });
});

describe('語音偵測（FR-21）', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('無中文語音 → 偵測回報 false（僅文字模式）', async () => {
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [],
        addEventListener: () => {},
        removeEventListener: () => {},
        cancel: () => {},
        speak: () => {},
      },
    });
    vi.useFakeTimers();
    const p = new Promise<boolean>((resolve) => detectZhVoice(resolve));
    await vi.advanceTimersByTimeAsync(3200);
    expect(await p).toBe(false);
    expect(hasZhVoice()).toBe(false);
  });

  it('有 zh-TW 語音 → 立即回報 true', async () => {
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [{ lang: 'zh-TW' }],
        addEventListener: () => {},
        removeEventListener: () => {},
        cancel: () => {},
        speak: () => {},
      },
    });
    const p = new Promise<boolean>((resolve) => detectZhVoice(resolve));
    expect(await p).toBe(true);
    expect(hasZhVoice()).toBe(true);
  });

  it('無 speechSynthesis API → 回報 false', async () => {
    vi.stubGlobal('window', {});
    const p = new Promise<boolean>((resolve) => detectZhVoice(resolve));
    expect(await p).toBe(false);
  });
});

describe('語音／呼吸／第一人稱設定', () => {
  beforeEach(() => {
    freshState();
  });

  it('setSpeechRate 夾在 0.5–1.5（FR-21）', () => {
    useViewerStore.getState().setSpeechRate(9);
    expect(useViewerStore.getState().speech.rate).toBe(1.5);
    useViewerStore.getState().setSpeechRate(0.1);
    expect(useViewerStore.getState().speech.rate).toBe(0.5);
  });

  it('呼吸節奏夾 1–12 秒（FR-17）；開關可切換', () => {
    useViewerStore.getState().setBreathInhale(99);
    useViewerStore.getState().setBreathExhale(0);
    expect(useViewerStore.getState().breath.inhaleSec).toBe(12);
    expect(useViewerStore.getState().breath.exhaleSec).toBe(1);
    useViewerStore.getState().setBreathEnabled(true);
    expect(useViewerStore.getState().breath.enabled).toBe(true);
  });

  it('setFirstPerson：進入時結束掃描（互斥）；退出可還原', async () => {
    useViewerStore.setState({ scan: { routeId: 'r', playing: true, stationIndex: 0, elapsedMs: 0, sessionMs: 0 } });
    useViewerStore.getState().setFirstPerson(true);
    expect(useViewerStore.getState().firstPerson).toBe(true);
    expect(useViewerStore.getState().scan.routeId).toBeNull();
    useViewerStore.getState().setFirstPerson(false);
    expect(useViewerStore.getState().firstPerson).toBe(false);
  });
});
