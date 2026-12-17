/** Zustand store 核心邏輯（AGENTS.md：store 必須有單元測試） */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useViewerStore } from '../src/state/viewerStore';
import type { FasciaLinesDoc, Manifest, StructuresDoc } from '../src/data/types';

const repoRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const doc = JSON.parse(
  readFileSync(join(repoRoot, 'data', 'structures.json'), 'utf8'),
) as StructuresDoc;
const manifest = JSON.parse(
  readFileSync(join(repoRoot, 'assets', 'models', 'manifest.json'), 'utf8'),
) as Manifest;
const fasciaLinesDoc = JSON.parse(
  readFileSync(join(repoRoot, 'data', 'fascia-lines.json'), 'utf8'),
) as FasciaLinesDoc;

function stubFetch() {
  const urls: Record<string, unknown> = {
    '/data/structures.json': doc,
    '/assets/models/manifest.json': manifest,
    '/data/fascia-lines.json': fasciaLinesDoc,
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
    clip: {
      sagittal: { on: false, pos: 0 },
      coronal: { on: false, pos: 0 },
      axial: { on: false, pos: 0 },
    },
    requestedFiles: [],
    loadedFiles: [],
    loading: null,
    error: null,
    cameraCmd: null,
  });
};

describe('viewerStore', () => {
  beforeEach(() => {
    freshState();
    stubFetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('init：載入資料並請求全身骨骼＋肌肉檔案', async () => {
    await useViewerStore.getState().init();
    const s = useViewerStore.getState();
    expect(s.structures.length).toBeGreaterThan(0);
    expect(s.manifest?.version).toBe(manifest.version);
    const boneMuscle = manifest.files
      .filter((f) => f.layer === 'bone' || f.layer === 'muscle')
      .map((f) => f.path);
    expect(s.requestedFiles.sort()).toEqual([...boneMuscle].sort());
    expect(s.loading).not.toBeNull();
  });

  it('init 失敗會設定 error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );
    await useViewerStore.getState().init();
    expect(useViewerStore.getState().error).toBeTruthy();
  });

  it('setLayerOpacity 夾在 0–1', () => {
    useViewerStore.getState().setLayerOpacity('muscle', 1.7);
    expect(useViewerStore.getState().layerOpacity.muscle).toBe(1);
    useViewerStore.getState().setLayerOpacity('muscle', -0.2);
    expect(useViewerStore.getState().layerOpacity.muscle).toBe(0);
  });

  it('setXRay：切換 X 光模式（FR-10）', () => {
    expect(useViewerStore.getState().xrayEnabled).toBe(false);
    useViewerStore.getState().setXRay(true);
    expect(useViewerStore.getState().xrayEnabled).toBe(true);
  });

  it('setClipPlane：開關與位置可部分更新，互不影響（FR-11）', () => {
    useViewerStore.getState().setClipPlane('coronal', { on: true });
    expect(useViewerStore.getState().clip.coronal.on).toBe(true);
    expect(useViewerStore.getState().clip.sagittal.on).toBe(false); // 其他平面不動
    useViewerStore.getState().setClipPlane('coronal', { pos: -0.12 });
    const c = useViewerStore.getState().clip.coronal;
    expect(c.on).toBe(true); // 部分更新保留原欄位
    expect(c.pos).toBe(-0.12);
  });

  it('setLayerVisible(fascia_nerve) 會補載神經＋筋膜殼檔案（FR-12/13，資料驅動）', async () => {
    await useViewerStore.getState().init();
    const before = useViewerStore.getState().requestedFiles.length;
    useViewerStore.getState().setLayerVisible('fascia_nerve', true);
    const fnFiles = manifest.files
      .filter((f) => f.layer === 'nerve' || f.layer === 'fascia_shell')
      .map((f) => f.path);
    expect(useViewerStore.getState().requestedFiles.length).toBe(before + fnFiles.length);
    expect(fnFiles.length).toBeGreaterThan(0);
  });

  it('init 載入筋膜線且預設全部顯示（FR-14）', async () => {
    await useViewerStore.getState().init();
    const s = useViewerStore.getState();
    expect(s.fasciaLines.length).toBe(fasciaLinesDoc.lines.length);
    for (const line of s.fasciaLines) expect(s.lineVisible[line.id]).toBe(true);
  });

  it('toggleLine 只切換該線（FR-14）', async () => {
    await useViewerStore.getState().init();
    const first = useViewerStore.getState().fasciaLines[0]!;
    useViewerStore.getState().toggleLine(first.id);
    const s = useViewerStore.getState();
    expect(s.lineVisible[first.id]).toBe(false);
    expect(s.lineVisible[s.fasciaLines[1]!.id]).toBe(true);
  });

  it('selectLine：對焦、與結構選取互斥；null 僅清除線（FR-14）', async () => {
    await useViewerStore.getState().init();
    const s0 = useViewerStore.getState();
    const line = s0.fasciaLines[0]!;
    useViewerStore.getState().selectLine(line.id);
    let s = useViewerStore.getState();
    expect(s.selectedLineId).toBe(line.id);
    expect(s.cameraCmd?.kind).toBe('focus');
    // 選結構 → 清除線選取
    useViewerStore.setState({ structures: doc.structures });
    const bone = doc.structures.find((x) => x.layer === 'bone')!;
    useViewerStore.getState().selectStructure(bone.id);
    s = useViewerStore.getState();
    expect(s.selectedId).toBe(bone.id);
    expect(s.selectedLineId).toBeNull();
    // clearSelection 兩者都清
    useViewerStore.getState().selectLine(line.id);
    useViewerStore.getState().clearSelection();
    s = useViewerStore.getState();
    expect(s.selectedLineId).toBeNull();
    expect(s.selectedId).toBeNull();
  });

  it('selectStructure：進入聚焦模式並建立隔離集合；再點一次解除', () => {
    const iliopsoas = doc.structures.find((s) => s.name_zh === '髂腰肌');
    expect(iliopsoas).toBeTruthy();
    useViewerStore.setState({
      structures: doc.structures,
      byId: Object.fromEntries(doc.structures.map((x) => [x.id, x])),
    });
    useViewerStore.getState().selectStructure(iliopsoas!.id);
    let s = useViewerStore.getState();
    expect(s.mode).toBe('focus');
    expect(s.selectedId).toBe(iliopsoas!.id);
    expect(s.isolateSet.size).toBeGreaterThan(1); // 含相鄰結構
    useViewerStore.getState().selectStructure(iliopsoas!.id);
    s = useViewerStore.getState();
    expect(s.selectedId).toBeNull();
    expect(s.mode).toBe('normal');
  });

  it('setMode(isolate) 需要先有選取', () => {
    useViewerStore.getState().setMode('isolate');
    expect(useViewerStore.getState().mode).toBe('normal');
  });

  it('ensureFiles 不重複；markFileLoaded 全部完成後清掉 loading', async () => {
    await useViewerStore.getState().init();
    const before = useViewerStore.getState().requestedFiles.length;
    useViewerStore.getState().ensureFiles(['trunk_bone.glb']);
    expect(useViewerStore.getState().requestedFiles.length).toBe(before);
    for (const p of useViewerStore.getState().requestedFiles) {
      useViewerStore.getState().markFileLoaded(p);
    }
    expect(useViewerStore.getState().loading).toBeNull();
    useViewerStore.getState().markFileLoaded('trunk_bone.glb'); // 重複標記無副作用
    expect(
      useViewerStore.getState().loadedFiles.filter((p) => p === 'trunk_bone.glb'),
    ).toHaveLength(1);
  });

  it('focusRegionPath：設定區域並發出對焦指令（有 boxes 時）', async () => {
    await useViewerStore.getState().init();
    const lowerId = doc.structures.find((st) => st.region.startsWith('lower_limb'))!.id;
    useViewerStore.setState({
      boxes: { [lowerId]: { center: [0, 1, 0], radius: 0.5 } },
    });
    useViewerStore.getState().focusRegionPath('lower_limb');
    const s = useViewerStore.getState();
    expect(s.focusRegion).toBe('lower_limb');
    expect(s.cameraCmd?.kind).toBe('focus');
  });

  it('requestView 發出視角指令且 nonce 遞增', () => {
    useViewerStore.getState().requestView('front');
    const n1 = useViewerStore.getState().cameraCmd?.nonce;
    useViewerStore.getState().requestView('back');
    const cmd = useViewerStore.getState().cameraCmd;
    expect(cmd?.kind).toBe('view');
    if (cmd?.kind === 'view') expect(cmd.view).toBe('back');
    expect(cmd?.nonce).toBeGreaterThan(n1!);
  });
});
