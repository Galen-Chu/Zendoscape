/** 全域狀態（Zustand）。3D 場景只讀取 store；UI 與場景的互動都經過 actions。 */
import { create } from 'zustand';
import { filesForRegion, filesForUiLayer, loadAppData } from '../data/appData';
import { computeIsolateSet } from '../data/visibility';
import { lineBoundingSphere } from '../data/fasciaLines';
import { idbDelete, idbGetAll, idbPut } from '../data/idb';
import { mergeNotes, parseNotesImport, serializeNotes } from '../data/trainingIO';
import type {
  Box3Like,
  ClipPlaneId,
  ClipPlaneState,
  ClipState,
  FasciaLine,
  Manifest,
  Pose,
  SavedView,
  ScanRoute,
  ScanStation,
  Structure,
  StructureNote,
  UiLayer,
} from '../data/types';

export type ViewName = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
export type ViewerMode = 'normal' | 'focus' | 'isolate';
export type SideFilter = 'both' | 'left' | 'right';

export type CameraCmd =
  | { nonce: number; kind: 'view'; view: ViewName }
  | { nonce: number; kind: 'focus'; target: [number, number, number]; distance: number }
  | { nonce: number; kind: 'restore'; position: [number, number, number]; target: [number, number, number] };

interface LoadingState {
  total: number;
  done: number;
}

/** 掃描播放狀態（FR-16） */
export interface ScanState {
  routeId: string | null;
  playing: boolean;
  stationIndex: number;
  /** 目前站已停留 ms */
  elapsedMs: number;
  /** 整次練習累計 ms（計時器） */
  sessionMs: number;
}

export interface SpeechState {
  enabled: boolean;
  /** 0.5–1.5，1 = 語速正常 */
  rate: number;
  /** null = 尚未偵測；false = 無 zh 語音（FR-21 顯示提示、僅文字） */
  zhVoiceAvailable: boolean | null;
}

export interface BreathState {
  enabled: boolean;
  inhaleSec: number;
  exhaleSec: number;
}

/** 姿勢指令（FR-19）：PoseDriver 依 nonce 執行補間 */
export interface PoseCmd {
  nonce: number;
  poseId: string;
}

export interface ViewerState {
  // 資料
  dataVersion: string;
  manifest: Manifest | null;
  structures: Structure[];
  byId: Record<string, Structure>;
  /** 每個結構的包圍球（模型載入後由場景寫入，供相機對焦） */
  boxes: Record<string, Box3Like>;

  // 圖層（FR-02/FR-03）
  layerVisible: Record<UiLayer, boolean>;
  layerOpacity: Record<UiLayer, number>;

  // 進階透視（FR-10 X 光、FR-11 剖面）
  xrayEnabled: boolean;
  clip: ClipState;

  // 篩選與選取（FR-04～FR-09）
  sideFilter: SideFilter;
  selectedId: string | null;
  mode: ViewerMode;
  isolateSet: ReadonlySet<string>;
  focusRegion: string | null;

  // 筋膜線（FR-14）
  fasciaLines: FasciaLine[];
  lineVisible: Record<string, boolean>;
  selectedLineId: string | null;

  // 意象訓練（階段 4）
  savedViews: SavedView[];
  scanBuiltinRoutes: ScanRoute[];
  scanCustomRoutes: ScanRoute[];
  scan: ScanState;
  notes: StructureNote[];
  notesPanelOpen: boolean;
  speech: SpeechState;
  breath: BreathState;
  firstPerson: boolean;

  // 姿勢與動作（階段 5）
  poses: Pose[];
  activePoseId: string | null;
  poseCmd: PoseCmd | null;
  contractedIds: ReadonlySet<string>;

  // 載入
  requestedFiles: string[];
  loadedFiles: string[];
  loading: LoadingState | null;
  error: string | null;

  // 相機指令
  cameraCmd: CameraCmd | null;

  // actions
  init: () => Promise<void>;
  setLayerVisible: (layer: UiLayer, visible: boolean) => void;
  setLayerOpacity: (layer: UiLayer, opacity: number) => void;
  setXRay: (on: boolean) => void;
  setClipPlane: (id: ClipPlaneId, patch: Partial<ClipPlaneState>) => void;
  setSideFilter: (filter: SideFilter) => void;
  selectStructure: (id: string) => void;
  clearSelection: () => void;
  toggleLine: (id: string) => void;
  selectLine: (id: string | null) => void;
  setMode: (mode: ViewerMode) => void;
  setFocusRegion: (region: string | null) => void;
  focusRegionPath: (region: string | null) => void;
  requestView: (view: ViewName) => void;
  requestFocus: (target: [number, number, number], distance: number) => void;
  requestCameraRestore: (position: [number, number, number], target: [number, number, number]) => void;
  focusOnStructure: (id: string) => void;
  focusOnRegion: (region: string | null) => void;
  setBox: (id: string, box: Box3Like) => void;
  markFileLoaded: (path: string) => void;
  ensureFiles: (paths: string[]) => void;
  clearError: () => void;
  setError: (message: string | null) => void;

  // 意象訓練 actions（FR-15～18、21～22）
  saveView: (name: string, camera: SavedView['camera']) => void;
  renameView: (id: string, name: string) => void;
  deleteView: (id: string) => void;
  applyView: (id: string) => void;
  createRoute: (name: string) => string;
  duplicateRoute: (fromId: string, name?: string) => string | null;
  renameRoute: (id: string, name: string) => void;
  deleteRoute: (id: string) => void;
  addStation: (routeId: string, structureId: string) => void;
  updateStation: (routeId: string, index: number, patch: Partial<Pick<ScanStation, 'seconds' | 'prompt_zh'>>) => void;
  moveStation: (routeId: string, index: number, dir: -1 | 1) => void;
  removeStation: (routeId: string, index: number) => void;
  startScan: (routeId: string) => void;
  pauseScan: () => void;
  resumeScan: () => void;
  skipStation: (dir: -1 | 1) => void;
  stopScan: () => void;
  scanTick: (dtMs: number) => void;
  addNote: (structureId: string, content: string, tags: string[]) => void;
  deleteNote: (id: string) => void;
  exportNotesText: () => string;
  importNotesText: (text: string) => { added: number; skipped: number; error: string | null };
  setNotesPanelOpen: (open: boolean) => void;
  setSpeechEnabled: (on: boolean) => void;
  setSpeechRate: (rate: number) => void;
  setZhVoiceAvailability: (available: boolean) => void;
  setBreathEnabled: (on: boolean) => void;
  setBreathInhale: (sec: number) => void;
  setBreathExhale: (sec: number) => void;
  setFirstPerson: (on: boolean) => void;

  // 姿勢與動作 actions（FR-19/20）
  setPose: (poseId: string) => void;
  toggleContraction: (id: string) => void;
}

const DEFAULT_OPACITY: Record<UiLayer, number> = { bone: 1, muscle: 0.55, fascia_nerve: 0.5 };

const DEFAULT_CLIP: ClipState = {
  sagittal: { on: false, pos: 0 },
  coronal: { on: false, pos: 0 },
  axial: { on: false, pos: 0 },
};

const DEFAULT_SCAN: ScanState = {
  routeId: null,
  playing: false,
  stationIndex: 0,
  elapsedMs: 0,
  sessionMs: 0,
};

/** 語音／呼吸偏好存在 localStorage（每台裝置的便利設定；FR-15 收藏視角才要求跨刷新） */
function readTrainingPrefs(): { speech: SpeechState; breath: BreathState } {
  const speech: SpeechState = { enabled: true, rate: 1, zhVoiceAvailable: null };
  const breath: BreathState = { enabled: false, inhaleSec: 4, exhaleSec: 6 };
  try {
    const raw = localStorage.getItem('zendoscape:training-prefs');
    if (raw) {
      const p = JSON.parse(raw) as Partial<{ speech: Partial<SpeechState>; breath: Partial<BreathState> }>;
      if (p.speech) {
        if (typeof p.speech.enabled === 'boolean') speech.enabled = p.speech.enabled;
        if (typeof p.speech.rate === 'number') speech.rate = p.speech.rate;
      }
      if (p.breath) {
        if (typeof p.breath.enabled === 'boolean') breath.enabled = p.breath.enabled;
        if (typeof p.breath.inhaleSec === 'number') breath.inhaleSec = p.breath.inhaleSec;
        if (typeof p.breath.exhaleSec === 'number') breath.exhaleSec = p.breath.exhaleSec;
      }
    }
  } catch {
    // 私密模式：用預設值
  }
  return { speech, breath };
}

function writeTrainingPrefs(speech: SpeechState, breath: BreathState): void {
  try {
    localStorage.setItem(
      'zendoscape:training-prefs',
      JSON.stringify({ speech: { enabled: speech.enabled, rate: speech.rate }, breath }),
    );
  } catch {
    // 忽略
  }
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function sortNotesDesc(notes: StructureNote[]): StructureNote[] {
  return [...notes].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

let cameraNonce = 0;

const initialPrefs = readTrainingPrefs();

export const useViewerStore = create<ViewerState>()((set, get) => ({
  dataVersion: '',
  manifest: null,
  structures: [],
  byId: {},
  boxes: {},

  layerVisible: { bone: true, muscle: true, fascia_nerve: false },
  layerOpacity: { ...DEFAULT_OPACITY },

  xrayEnabled: false,
  clip: DEFAULT_CLIP,

  sideFilter: 'both',
  selectedId: null,
  mode: 'normal',
  isolateSet: new Set<string>(),
  focusRegion: null,

  fasciaLines: [],
  lineVisible: {},
  selectedLineId: null,

  savedViews: [],
  scanBuiltinRoutes: [],
  scanCustomRoutes: [],
  scan: DEFAULT_SCAN,
  notes: [],
  notesPanelOpen: false,
  speech: initialPrefs.speech,
  breath: initialPrefs.breath,
  firstPerson: false,

  poses: [],
  activePoseId: null,
  poseCmd: null,
  contractedIds: new Set<string>(),

  requestedFiles: [],
  loadedFiles: [],
  loading: null,
  error: null,

  cameraCmd: null,

  init: async () => {
    set({ error: null });
    try {
      const [appData, savedViews, customRoutes, notes] = await Promise.all([
        loadAppData(),
        idbGetAll<SavedView>('views'),
        idbGetAll<ScanRoute>('routes'),
        idbGetAll<StructureNote>('notes'),
      ]);
      const { doc, manifest, fasciaLines, scanRoutes, poses } = appData;
      const byId: Record<string, Structure> = {};
      for (const s of doc.structures) byId[s.id] = s;
      const lineVisible: Record<string, boolean> = {};
      for (const line of fasciaLines.lines) lineVisible[line.id] = true;
      set({
        dataVersion: doc.version,
        manifest,
        structures: doc.structures,
        byId,
        fasciaLines: fasciaLines.lines,
        lineVisible,
        scanBuiltinRoutes: scanRoutes.routes,
        scanCustomRoutes: customRoutes,
        savedViews,
        notes: sortNotesDesc(notes),
        poses: poses.poses,
        // 預設姿勢＝第一個（資料檔將「站姿」排在首位，空變換＝中立）
        activePoseId: poses.poses[0]?.id ?? null,
      });
      // 初始：全身（骨骼＋肌肉）一次載入（NFR-02 全身載入）
      const initial = [
        ...filesForUiLayer(manifest, 'bone'),
        ...filesForUiLayer(manifest, 'muscle'),
      ];
      get().ensureFiles(initial);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  setLayerVisible: (layer, visible) => {
    set((s) => ({ layerVisible: { ...s.layerVisible, [layer]: visible } }));
    // 該層尚有未載入的檔案時補載（FR-04：選取未載入部位自動載入）
    const { manifest } = get();
    if (visible && manifest) {
      get().ensureFiles(filesForUiLayer(manifest, layer));
    }
  },

  setLayerOpacity: (layer, opacity) => {
    const clamped = Math.min(1, Math.max(0, opacity));
    set((s) => ({ layerOpacity: { ...s.layerOpacity, [layer]: clamped } }));
  },

  setXRay: (on) => set({ xrayEnabled: on }),

  setClipPlane: (id, patch) =>
    set((s) => ({ clip: { ...s.clip, [id]: { ...s.clip[id], ...patch } } })),

  setSideFilter: (filter) => set({ sideFilter: filter }),

  selectStructure: (id) => {
    const state = get();
    if (state.selectedId === id) {
      // 再點一次同一個結構：解除（FR-06）
      get().clearSelection();
      return;
    }
    const structures = state.structures;
    set({
      selectedId: id,
      mode: 'focus',
      isolateSet: computeIsolateSet(structures, id),
      selectedLineId: null, // 線與結構的選取互斥（FR-14）
    });
    get().focusOnStructure(id);
  },

  clearSelection: () =>
    set({ selectedId: null, mode: 'normal', isolateSet: new Set<string>(), selectedLineId: null }),

  toggleLine: (id) =>
    set((s) => ({ lineVisible: { ...s.lineVisible, [id]: !(s.lineVisible[id] ?? true) } })),

  selectLine: (id) => {
    if (id === null) {
      set((s) => (s.selectedLineId === null ? {} : { selectedLineId: null }));
      return;
    }
    set({ selectedLineId: id, selectedId: null, mode: 'normal', isolateSet: new Set<string>() });
    const line = get().fasciaLines.find((l) => l.id === id);
    if (line) {
      const { center, radius } = lineBoundingSphere(line);
      get().requestFocus(center, Math.max(0.5, radius * 2.6));
    }
  },

  setMode: (mode) => {
    const { selectedId, structures } = get();
    if (mode !== 'normal' && !selectedId) return;
    set({
      mode,
      isolateSet:
        mode === 'isolate' && selectedId
          ? computeIsolateSet(structures, selectedId)
          : get().isolateSet,
    });
    if (mode === 'isolate' && selectedId) get().focusOnStructure(selectedId);
  },

  setFocusRegion: (region) => set({ focusRegion: region }),

  focusRegionPath: (region) => {
    set({ focusRegion: region });
    get().focusOnRegion(region);
  },

  requestView: (view) => set({ cameraCmd: { nonce: ++cameraNonce, kind: 'view', view } }),

  requestFocus: (target, distance) =>
    set({ cameraCmd: { nonce: ++cameraNonce, kind: 'focus', target, distance } }),

  focusOnStructure: (id) => {
    const { boxes, manifest, byId } = get();
    const box = boxes[id];
    if (box) {
      get().requestFocus(box.center, Math.max(0.45, box.radius * 3.2));
      return;
    }
    // 尚未載入：先確保所屬檔案載入，場景寫入 box 後再對焦（由 UI 元件重試）
    const s = byId[id];
    if (s && manifest) {
      const glb = s.mesh.split('#')[0];
      get().ensureFiles([glb]);
    }
  },

  focusOnRegion: (region) => {
    const { boxes, structures, manifest } = get();
    if (!region) {
      // 回全身：對焦整體
      const all = Object.values(boxes);
      if (all.length > 0) {
        const c = avgCenter(all);
        get().requestFocus(c, 2.6);
      }
      return;
    }
    const topCode = region.split('/')[0];
    const ids = structures.filter((s) => s.region.startsWith(region)).map((s) => s.id);
    const regionBoxes = ids.map((id) => boxes[id]).filter(Boolean);
    if (regionBoxes.length > 0) {
      const c = avgCenter(regionBoxes);
      const radius = maxRadius(regionBoxes, c);
      get().requestFocus(c, Math.max(0.8, radius * 3.0));
    } else if (manifest) {
      get().ensureFiles(filesForRegion(manifest, topCode));
    }
  },

  setBox: (id, box) => set((s) => ({ boxes: { ...s.boxes, [id]: box } })),

  markFileLoaded: (path) => {
    const state = get();
    if (state.loadedFiles.includes(path)) return;
    const loadedFiles = [...state.loadedFiles, path];
    const pending = state.requestedFiles.filter((p) => !loadedFiles.includes(p));
    set({
      loadedFiles,
      loading:
        pending.length > 0
          ? { total: state.requestedFiles.length, done: loadedFiles.length }
          : null,
    });
    // 載入完成後，若有待對焦的選取/區域，補觸發對焦
    if (pending.length === 0) {
      const { selectedId, focusRegion } = get();
      if (selectedId) get().focusOnStructure(selectedId);
      else if (focusRegion) get().focusOnRegion(focusRegion);
    }
  },

  ensureFiles: (paths) => {
    const state = get();
    const fresh = paths.filter(
      (p) => !state.requestedFiles.includes(p) && !state.loadedFiles.includes(p),
    );
    if (fresh.length === 0) return;
    const requestedFiles = [...state.requestedFiles, ...fresh];
    set({
      requestedFiles,
      loading: { total: requestedFiles.length, done: state.loadedFiles.length },
    });
  },

  clearError: () => set({ error: null }),
  setError: (message) => set({ error: message }),

  requestCameraRestore: (position, target) =>
    set({ cameraCmd: { nonce: ++cameraNonce, kind: 'restore', position, target } }),

  // ---- FR-15 收藏視角 ----
  saveView: (name, camera) => {
    const s = get();
    const view: SavedView = {
      id: newId('view'),
      name: name.trim() || `視角 ${s.savedViews.length + 1}`,
      createdAt: new Date().toISOString(),
      layerVisible: { ...s.layerVisible },
      layerOpacity: { ...s.layerOpacity },
      xrayEnabled: s.xrayEnabled,
      sideFilter: s.sideFilter,
      structureId: s.selectedId,
      camera,
    };
    set({ savedViews: [...s.savedViews, view] });
    void idbPut('views', view);
  },

  renameView: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const view = get().savedViews.find((v) => v.id === id);
    if (!view || view.name === trimmed) return;
    const updated = { ...view, name: trimmed };
    set({ savedViews: get().savedViews.map((v) => (v.id === id ? updated : v)) });
    void idbPut('views', updated);
  },

  deleteView: (id) => {
    set({ savedViews: get().savedViews.filter((v) => v.id !== id) });
    void idbDelete('views', id);
  },

  applyView: (id) => {
    const v = get().savedViews.find((x) => x.id === id);
    if (!v) return;
    set({
      layerVisible: { ...v.layerVisible },
      layerOpacity: { ...v.layerOpacity },
      xrayEnabled: v.xrayEnabled,
      sideFilter: v.sideFilter,
    });
    if (v.structureId && get().byId[v.structureId]) {
      get().selectStructure(v.structureId);
    } else {
      get().clearSelection();
    }
    // 鏡頭最後下達（同 tick 內 nonce 較大者為準）
    get().requestCameraRestore(v.camera.position, v.camera.target);
  },

  // ---- FR-16 掃描路線（編輯僅限自訂路線；內建可複製後編輯） ----
  createRoute: (name) => {
    const route: ScanRoute = {
      id: newId('user'),
      name_zh: name.trim() || `我的路線 ${get().scanCustomRoutes.length + 1}`,
      builtin: false,
      stations: [],
    };
    set({ scanCustomRoutes: [...get().scanCustomRoutes, route] });
    void idbPut('routes', route);
    return route.id;
  },

  duplicateRoute: (fromId, name) => {
    const src =
      get().scanBuiltinRoutes.find((r) => r.id === fromId) ??
      get().scanCustomRoutes.find((r) => r.id === fromId);
    if (!src) return null;
    const copy: ScanRoute = {
      id: newId('user'),
      name_zh: (name ?? `${src.name_zh}（複本）`).trim(),
      builtin: false,
      stations: src.stations.map((st) => ({ ...st })),
    };
    set({ scanCustomRoutes: [...get().scanCustomRoutes, copy] });
    void idbPut('routes', copy);
    return copy.id;
  },

  renameRoute: (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const routes = get().scanCustomRoutes;
    const route = routes.find((r) => r.id === id);
    if (!route || route.builtin) return;
    const updated = { ...route, name_zh: trimmed };
    set({ scanCustomRoutes: routes.map((r) => (r.id === id ? updated : r)) });
    void idbPut('routes', updated);
  },

  deleteRoute: (id) => {
    const route = get().scanCustomRoutes.find((r) => r.id === id);
    if (!route || route.builtin) return;
    set({ scanCustomRoutes: get().scanCustomRoutes.filter((r) => r.id !== id) });
    if (get().scan.routeId === id) set({ scan: DEFAULT_SCAN });
    void idbDelete('routes', id);
  },

  addStation: (routeId, structureId) => {
    const routes = get().scanCustomRoutes;
    const route = routes.find((r) => r.id === routeId);
    if (!route || route.builtin) return;
    const updated = {
      ...route,
      stations: [...route.stations, { structure_id: structureId, seconds: 8, prompt_zh: '' }],
    };
    set({ scanCustomRoutes: routes.map((r) => (r.id === routeId ? updated : r)) });
    void idbPut('routes', updated);
  },

  updateStation: (routeId, index, patch) => {
    const routes = get().scanCustomRoutes;
    const route = routes.find((r) => r.id === routeId);
    if (!route || route.builtin || index < 0 || index >= route.stations.length) return;
    const station = route.stations[index];
    const next: ScanStation = {
      ...station,
      ...patch,
      seconds:
        patch.seconds !== undefined
          ? Math.min(120, Math.max(1, Math.round(patch.seconds)))
          : station.seconds,
    };
    const updated = {
      ...route,
      stations: route.stations.map((st, i) => (i === index ? next : st)),
    };
    set({ scanCustomRoutes: routes.map((r) => (r.id === routeId ? updated : r)) });
    void idbPut('routes', updated);
  },

  moveStation: (routeId, index, dir) => {
    const routes = get().scanCustomRoutes;
    const route = routes.find((r) => r.id === routeId);
    if (!route || route.builtin) return;
    const to = index + dir;
    if (index < 0 || index >= route.stations.length || to < 0 || to >= route.stations.length) return;
    const stations = [...route.stations];
    [stations[index], stations[to]] = [stations[to], stations[index]];
    const updated = { ...route, stations };
    set({ scanCustomRoutes: routes.map((r) => (r.id === routeId ? updated : r)) });
    void idbPut('routes', updated);
  },

  removeStation: (routeId, index) => {
    const routes = get().scanCustomRoutes;
    const route = routes.find((r) => r.id === routeId);
    if (!route || route.builtin || index < 0 || index >= route.stations.length) return;
    const updated = { ...route, stations: route.stations.filter((_, i) => i !== index) };
    set({ scanCustomRoutes: routes.map((r) => (r.id === routeId ? updated : r)) });
    void idbPut('routes', updated);
  },

  // ---- FR-16/21 掃描播放 ----
  startScan: (routeId) => {
    const route =
      get().scanBuiltinRoutes.find((r) => r.id === routeId) ??
      get().scanCustomRoutes.find((r) => r.id === routeId);
    if (!route || route.stations.length === 0) return;
    set({
      scan: { routeId, playing: true, stationIndex: 0, elapsedMs: 0, sessionMs: 0 },
      firstPerson: false, // 掃描期間離開第一人稱，站點點亮才看得到
    });
    get().selectStructure(route.stations[0].structure_id);
  },

  pauseScan: () => {
    if (!get().scan.routeId) return;
    set({ scan: { ...get().scan, playing: false } });
  },

  resumeScan: () => {
    if (!get().scan.routeId) return;
    set({ scan: { ...get().scan, playing: true } });
  },

  skipStation: (dir) => {
    const s = get();
    if (!s.scan.routeId) return;
    const route =
      s.scanBuiltinRoutes.find((r) => r.id === s.scan.routeId) ??
      s.scanCustomRoutes.find((r) => r.id === s.scan.routeId);
    if (!route) return;
    const to = s.scan.stationIndex + dir;
    if (to < 0 || to >= route.stations.length) {
      get().stopScan();
      return;
    }
    set({ scan: { ...s.scan, stationIndex: to, elapsedMs: 0, playing: true } });
    get().selectStructure(route.stations[to].structure_id);
  },

  stopScan: () => {
    if (!get().scan.routeId) return;
    set({ scan: DEFAULT_SCAN });
    get().clearSelection();
    get().focusOnRegion(null); // 播完回到全身視角（SA 7.2）
  },

  scanTick: (dtMs) => {
    const s = get();
    if (!s.scan.routeId || !s.scan.playing) return;
    const route =
      s.scanBuiltinRoutes.find((r) => r.id === s.scan.routeId) ??
      s.scanCustomRoutes.find((r) => r.id === s.scan.routeId);
    if (!route) return;
    const station = route.stations[s.scan.stationIndex];
    if (!station) return;
    const elapsed = s.scan.elapsedMs + dtMs;
    const sessionMs = s.scan.sessionMs + dtMs;
    if (elapsed >= station.seconds * 1000) {
      const next = s.scan.stationIndex + 1;
      if (next >= route.stations.length) {
        set({ scan: { ...s.scan, elapsedMs: station.seconds * 1000, sessionMs } });
        get().stopScan();
        return;
      }
      set({ scan: { ...s.scan, stationIndex: next, elapsedMs: 0, sessionMs } });
      get().selectStructure(route.stations[next].structure_id);
    } else {
      set({ scan: { ...s.scan, elapsedMs: elapsed, sessionMs } });
    }
  },

  // ---- FR-22 結構筆記 ----
  addNote: (structureId, content, tags) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    const note: StructureNote = {
      id: newId('note'),
      structureId,
      date: new Date().toISOString(),
      content: trimmed,
      tags,
    };
    set({ notes: [note, ...get().notes] });
    void idbPut('notes', note);
  },

  deleteNote: (id) => {
    set({ notes: get().notes.filter((n) => n.id !== id) });
    void idbDelete('notes', id);
  },

  exportNotesText: () => serializeNotes(get().notes),

  importNotesText: (text) => {
    const { notes: incoming, error } = parseNotesImport(text);
    if (error || incoming.length === 0) return { added: 0, skipped: 0, error };
    // 只匯入目前資料集存在的結構（換模型後舊筆記不會變孤兒顯示）
    const byId = get().byId;
    const valid = incoming.filter((n) => byId[n.structureId]);
    const skippedUnknown = incoming.length - valid.length;
    const { merged, added, skipped } = mergeNotes(get().notes, valid);
    set({ notes: merged });
    for (const n of merged) void idbPut('notes', n);
    return { added, skipped: skipped + skippedUnknown, error: null };
  },

  setNotesPanelOpen: (open) => set({ notesPanelOpen: open }),

  // ---- FR-21 語音導引（偵測與發聲在 ui/speech.ts；這裡只存偏好） ----
  setSpeechEnabled: (on) => {
    set({ speech: { ...get().speech, enabled: on } });
    writeTrainingPrefs(get().speech, get().breath);
  },

  setSpeechRate: (rate) => {
    set({ speech: { ...get().speech, rate: Math.min(1.5, Math.max(0.5, rate)) } });
    writeTrainingPrefs(get().speech, get().breath);
  },

  setZhVoiceAvailability: (available) => {
    if (get().speech.zhVoiceAvailable === available) return;
    set({ speech: { ...get().speech, zhVoiceAvailable: available } });
  },

  // ---- FR-17 呼吸動畫（場景端 Breath 元件讀取） ----
  setBreathEnabled: (on) => {
    set({ breath: { ...get().breath, enabled: on } });
    writeTrainingPrefs(get().speech, get().breath);
  },

  setBreathInhale: (sec) => {
    set({ breath: { ...get().breath, inhaleSec: Math.min(12, Math.max(1, sec)) } });
    writeTrainingPrefs(get().speech, get().breath);
  },

  setBreathExhale: (sec) => {
    set({ breath: { ...get().breath, exhaleSec: Math.min(12, Math.max(1, sec)) } });
    writeTrainingPrefs(get().speech, get().breath);
  },

  // ---- FR-18 第一人稱視角（進出的相機處理在 scene/FirstPerson.tsx） ----
  setFirstPerson: (on) => {
    if (get().firstPerson === on) return;
    set({ firstPerson: on });
    if (on) set({ scan: DEFAULT_SCAN }); // 進入 FP 時結束掃描（兩種模式互斥）
  },

  // ---- FR-19 姿勢切換（補間由 scene/PoseDriver 執行） ----
  setPose: (poseId) => {
    const s = get();
    if (!s.poses.some((p) => p.id === poseId) || s.activePoseId === poseId) return;
    set({ activePoseId: poseId, poseCmd: { nonce: ++cameraNonce, poseId } });
  },

  // ---- FR-20 收縮標示（僅肌肉；以發光呈現，形狀不變） ----
  toggleContraction: (id) => {
    const s = get();
    if (s.byId[id]?.layer !== 'muscle') return; // 僅肌肉可標示
    const next = new Set(s.contractedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    set({ contractedIds: next });
  },
}));

function avgCenter(boxes: Box3Like[]): [number, number, number] {
  const n = boxes.length;
  return [
    boxes.reduce((s, b) => s + b.center[0], 0) / n,
    boxes.reduce((s, b) => s + b.center[1], 0) / n,
    boxes.reduce((s, b) => s + b.center[2], 0) / n,
  ];
}

function maxRadius(boxes: Box3Like[], center: [number, number, number]): number {
  return Math.max(
    ...boxes.map(
      (b) =>
        Math.hypot(b.center[0] - center[0], b.center[1] - center[1], b.center[2] - center[2]) +
        b.radius,
    ),
  );
}
