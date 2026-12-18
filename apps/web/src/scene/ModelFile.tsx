/** 單一 glb 檔的載入、包圍球註冊、材質指定與顯示狀態套用 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import { appearanceOf, type VisibilityInput } from '../data/visibility';
import { LAYER_RENDER_ORDER, type Box3Like } from '../data/types';
import { useViewerStore } from '../state/viewerStore';
import { makeLayerMaterial, MODEL_BASE_URL, setMaterialXRay } from './constants';
import { registerBreathObject, unregisterBreathObject } from './breathMotion';
import { registerStructureObject, unregisterStructureObject } from './structureRegistry';
import { box3ToSphere } from './boxes';
import { PICK_TOLERANCE_PX, useScenePointer } from './sceneEvents';

// Draco 解碼器放在本機（vite 插件由 three 套件複製），離線可用（NFR-05）。
// useGLTF 的第二個參數直接傳解碼器路徑字串，不使用預設 CDN。
export function useModelGltf(path: string) {
  return useGLTF(`${MODEL_BASE_URL}/${path}`, '/draco/gltf/');
}

export function ModelFile({ path }: { path: string }) {
  const gltf = useModelGltf(path);
  const { downAt } = useScenePointer();
  const selectStructure = useViewerStore((s) => s.selectStructure);

  // 註冊包圍球（相機對焦用）＋為每個結構建立依層材質；完成後標記檔案已載入
  useEffect(() => {
    gltf.scene.updateMatrixWorld(true);
    const boxes: Array<[string, Box3Like]> = [];
    const breathIds: string[] = [];
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name) return;
      const structure = useViewerStore.getState().byId[mesh.name];
      if (!structure) return;
      mesh.material = makeLayerMaterial(structure.layer);
      const worldBox = new THREE.Box3().setFromObject(mesh);
      boxes.push([mesh.name, box3ToSphere(worldBox)]);
      registerStructureObject(structure.id, mesh); // 姿勢驅動（FR-19）查用
      // FR-17：呼吸動畫角色登錄（橫膈／肋骨；資料驅動，無 id 寫死）
      if (structure.motion) {
        registerBreathObject(structure.id, structure.motion, mesh);
        breathIds.push(structure.id);
      }
    });
    const store = useViewerStore.getState();
    for (const [id, box] of boxes) store.setBox(id, box);
    store.markFileLoaded(path);
    return () => {
      for (const id of breathIds) unregisterBreathObject(id);
      for (const [id] of boxes) unregisterStructureObject(id);
    };
  }, [gltf, path]);

  // 顯示狀態：訂閱相關切片，變更時直接套用到 mesh（不經過 React 重繪每個節點）
  const input = useViewerStore(
    useShallow((s): VisibilityInput => ({
      layerVisible: s.layerVisible,
      layerOpacity: s.layerOpacity,
      sideFilter: s.sideFilter,
      selectedId: s.selectedId,
      mode: s.mode,
      isolateSet: s.isolateSet,
      focusRegion: s.focusRegion,
    })),
  );
  const xrayEnabled = useViewerStore((s) => s.xrayEnabled);
  const contractedIds = useViewerStore((s) => s.contractedIds);
  const { hoveredId } = useScenePointer();

  useEffect(() => {
    const byId = useViewerStore.getState().byId;
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name) return;
      const structure = byId[mesh.name];
      if (!structure) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const app = appearanceOf(structure, input);
      mesh.visible = app.visible;
      mesh.renderOrder = LAYER_RENDER_ORDER[structure.layer];
      mat.opacity = app.opacity;
      // X 光模式一律走透明管線（FR-10），中心由著色器的菲涅耳項壓低
      mat.transparent = app.opacity < 1 || xrayEnabled;
      mat.depthWrite = app.opacity >= 1 && !xrayEnabled;
      if (app.highlighted) {
        mat.emissive.set('#f2a54a');
        mat.emissiveIntensity = 0.55;
      } else if (contractedIds.has(structure.id)) {
        // FR-20：收縮中＝暖橘發光；只改材質，形狀不變
        mat.emissive.set('#e0562e');
        mat.emissiveIntensity = 0.85;
      } else if (hoveredId === structure.id) {
        mat.emissive.set('#f2a54a');
        mat.emissiveIntensity = 0.22;
      } else {
        mat.emissiveIntensity = 0;
      }
    });
  }, [gltf, input, hoveredId, xrayEnabled, contractedIds]);

  // FR-10：X 光開關 → 切換所有材質的 USE_XRAY define（兩種變體各編譯一次）
  useEffect(() => {
    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name) return;
      setMaterialXRay(mesh.material as THREE.MeshStandardMaterial, xrayEnabled);
    });
  }, [gltf, xrayEnabled]);

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    const id = e.object.name;
    if (!id || !downAt) return;
    const dx = e.nativeEvent.clientX - downAt.x;
    const dy = e.nativeEvent.clientY - downAt.y;
    if (Math.hypot(dx, dy) > PICK_TOLERANCE_PX) return; // 拖曳旋轉，不是點選
    e.stopPropagation();
    selectStructure(id);
  };

  const { setHoveredId } = useScenePointer();
  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHoveredId(e.object.name);
  };

  return (
    <primitive
      object={gltf.scene}
      onPointerUp={handlePointerUp}
      onPointerOver={handleOver}
      onPointerOut={() => setHoveredId(null)}
    />
  );
}
