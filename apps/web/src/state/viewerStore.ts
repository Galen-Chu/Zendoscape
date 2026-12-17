/** 全域狀態（Zustand）。3D 場景只讀取 store；UI 與場景的互動都經過 actions。 */
import { create } from 'zustand';
import { filesForRegion, filesForUiLayer, loadAppData } from '../data/appData';
import { computeIsolateSet } from '../data/visibility';
import { lineBoundingSphere } from '../data/fasciaLines';
import type {
  Box3Like,
  ClipPlaneId,
  ClipPlaneState,
  ClipState,
  FasciaLine,
  Manifest,
  Structure,
  UiLayer,
} from '../data/types';

export type ViewName = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
export type ViewerMode = 'normal' | 'focus' | 'isolate';
export type SideFilter = 'both' | 'left' | 'right';

export type CameraCmd =
  | { nonce: number; kind: 'view'; view: ViewName }
  | { nonce: number; kind: 'focus'; target: [number, number, number]; distance: number };

interface LoadingState {
  total: number;
  done: number;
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
  focusOnStructure: (id: string) => void;
  focusOnRegion: (region: string | null) => void;
  setBox: (id: string, box: Box3Like) => void;
  markFileLoaded: (path: string) => void;
  ensureFiles: (paths: string[]) => void;
  clearError: () => void;
  setError: (message: string | null) => void;
}

const DEFAULT_OPACITY: Record<UiLayer, number> = { bone: 1, muscle: 0.55, fascia_nerve: 0.5 };

const DEFAULT_CLIP: ClipState = {
  sagittal: { on: false, pos: 0 },
  coronal: { on: false, pos: 0 },
  axial: { on: false, pos: 0 },
};

let cameraNonce = 0;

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

  requestedFiles: [],
  loadedFiles: [],
  loading: null,
  error: null,

  cameraCmd: null,

  init: async () => {
    set({ error: null });
    try {
      const { doc, manifest, fasciaLines } = await loadAppData();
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
