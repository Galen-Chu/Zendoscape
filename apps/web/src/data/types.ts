/** 資料層型別：對應 schemas/*.schema.json（NFR-09：結構內容只存在資料檔） */

export type LayerId = 'bone' | 'muscle' | 'nerve' | 'fascia_shell' | 'fascia_line';

/** 介面上的三層（FR-02）：筋膜＋神經為一個開關，內含三個子層 */
export type UiLayer = 'bone' | 'muscle' | 'fascia_nerve';

export type Side = 'left' | 'right' | 'midline';
export type SideFilter = 'both' | 'left' | 'right';
export type NameZhSource = 'naer' | 'cnterm-converted' | 'manual';
export type RegionCode = 'head_neck' | 'trunk' | 'upper_limb' | 'lower_limb';

export interface Structure {
  id: string;
  name_zh: string;
  aliases_zh?: string[];
  name_zh_source: NameZhSource;
  name_en: string;
  name_en_fma?: string;
  name_la?: string;
  layer: LayerId;
  region: string;
  side: Side;
  parent_id: string | null;
  adjacent_ids?: string[];
  mesh: string;
  source?: 'z-anatomy' | 'bodyparts3d' | 'open3dmodel' | 'custom';
  /** 呼吸動畫（FR-17）角色；未標記者不參與 */
  motion?: 'breath-diaphragm' | 'breath-ribcage';
}

export interface StructuresDoc {
  version: string;
  structures: Structure[];
}

export interface ManifestFile {
  path: string;
  region: RegionCode;
  layer: Exclude<LayerId, 'fascia_line'>;
  bytes: number;
  triangles?: number;
  structure_ids: string[];
}

export interface Manifest {
  version: string;
  license: string;
  files: ManifestFile[];
}

/** 第一層區域碼（schema 已固定這四個，程式僅用於排序顯示） */
export const TOP_REGION_ORDER: RegionCode[] = ['head_neck', 'trunk', 'upper_limb', 'lower_limb'];

export const UI_LAYERS: UiLayer[] = ['bone', 'muscle', 'fascia_nerve'];

/** 子層 → 介面三層的分組 */
export function uiLayerOf(layer: LayerId): UiLayer {
  return layer === 'bone' || layer === 'muscle' ? layer : 'fascia_nerve';
}

/** 渲染順序（架構文件：不透明先畫，半透明依由內而外：骨骼→神經→肌肉→筋膜殼→筋膜線） */
export const LAYER_RENDER_ORDER: Record<LayerId, number> = {
  bone: 0,
  nerve: 1,
  muscle: 2,
  fascia_shell: 3,
  fascia_line: 4,
};

export interface Box3Like {
  center: [number, number, number];
  radius: number;
}

/** 剖面平面（FR-11）：矢狀＝左右切、冠狀＝前後切、水平＝上下切 */
export type ClipPlaneId = 'sagittal' | 'coronal' | 'axial';

export interface ClipPlaneState {
  on: boolean;
  /** 平面位置（公尺；0＝身體中線） */
  pos: number;
}

export type ClipState = Record<ClipPlaneId, ClipPlaneState>;

/** 筋膜線（FR-14）：對應 schemas/fascia-line.schema.json */
export type LineFramework = 'anatomy-trains' | 'vleeming-sling' | 'stecco' | 'jingjin';
export type LineSide = 'left' | 'right' | 'midline' | 'bilateral';
export type EvidenceLevel = 'strong' | 'partial' | 'none' | 'not-reviewed';

export interface LineAnchor {
  structure_id: string;
  /** 模型座標 [x, y, z]，位於該結構表面 */
  position: [number, number, number];
  /** 此錨點到下一錨點這段連接的實證等級（最後一個錨點沒有） */
  evidence_to_next?: EvidenceLevel;
}

export interface FasciaLine {
  id: string;
  framework: LineFramework;
  name_zh: string;
  name_en: string;
  side: LineSide;
  color: string;
  region_scope?: RegionCode[];
  anchors: LineAnchor[];
  references?: Array<{ title: string; url?: string }>;
}

export interface FasciaLinesDoc {
  version: string;
  lines: FasciaLine[];
}

/** 掃描導引（FR-16）：對應 schemas/scan-route.schema.json；自訂路線存 IndexedDB，同形狀 */
export interface ScanStation {
  structure_id: string;
  seconds: number;
  prompt_zh: string;
}

export interface ScanRoute {
  id: string;
  name_zh: string;
  builtin?: boolean;
  stations: ScanStation[];
}

export interface ScanRoutesDoc {
  version: string;
  routes: ScanRoute[];
}

/** 收藏視角（FR-15）：部位（聚焦結構）＋各層透明度＋鏡頭位置 */
export interface SavedView {
  id: string;
  name: string;
  createdAt: string;
  layerVisible: Record<UiLayer, boolean>;
  layerOpacity: Record<UiLayer, number>;
  xrayEnabled: boolean;
  sideFilter: SideFilter;
  structureId: string | null;
  camera: { position: [number, number, number]; target: [number, number, number] };
}

/** 結構筆記（FR-22） */
export interface StructureNote {
  id: string;
  structureId: string;
  date: string;
  content: string;
  tags: string[];
}

/** 預設姿勢（FR-19）：對應 schemas/pose.schema.json；骨骼擺位＝繞樞紐旋轉＋平移 */
export interface PoseTransform {
  structure_id: string;
  /** 旋轉樞紐（原始座標系的關節位置） */
  pivot: [number, number, number];
  /** 歐拉角 XYZ（度） */
  rotate: [number, number, number];
  /** 旋轉後的整體平移 */
  offset: [number, number, number];
}

export interface Pose {
  id: string;
  name_zh: string;
  builtin?: boolean;
  description_zh?: string;
  /** 空陣列＝中立站姿 */
  transforms: PoseTransform[];
}

export interface PosesDoc {
  version: string;
  poses: Pose[];
}
