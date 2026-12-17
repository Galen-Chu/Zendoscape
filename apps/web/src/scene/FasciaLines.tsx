/**
 * 筋膜線渲染（FR-14）：錨點以 Catmull-Rom 曲線串接並生成管線；
 * 逐條開關（線本身＋「筋膜＋神經」圖層卡＋左右側篩選）、點選顯示資訊。
 * 材質沿用分層材質（X 光 FR-10、剖面 FR-11 自動相容）。
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import { useViewerStore } from '../state/viewerStore';
import { lineVisibleForSide } from '../data/fasciaLines';
import { LAYER_RENDER_ORDER, type FasciaLine } from '../data/types';
import { makeLayerMaterial, setMaterialXRay } from './constants';
import { PICK_TOLERANCE_PX, useScenePointer } from './sceneEvents';

const TUBE_RADIUS = 0.008;
const ANCHOR_MARKER_RADIUS = 0.011;

function LineTube({ line }: { line: FasciaLine }) {
  const selectLine = useViewerStore((s) => s.selectLine);
  const { downAt } = useScenePointer();
  const { setHoveredId } = useScenePointer();

  const { geometry, anchorGeometries } = useMemo(() => {
    const points = line.anchors.map((a) => new THREE.Vector3(...a.position));
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
    const tubularSegments = Math.min(128, Math.max(24, points.length * 24));
    const tube = new THREE.TubeGeometry(curve, tubularSegments, TUBE_RADIUS, 8, false);
    const anchors = line.anchors.map(
      (a) => new THREE.SphereGeometry(ANCHOR_MARKER_RADIUS, 10, 8).translate(...a.position),
    );
    return { geometry: tube, anchorGeometries: anchors };
  }, [line]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      for (const g of anchorGeometries) g.dispose();
    };
  }, [geometry, anchorGeometries]);

  const material = useMemo(() => {
    const mat = makeLayerMaterial('fascia_line');
    mat.color = new THREE.Color(line.color);
    mat.emissive = new THREE.Color(line.color);
    mat.emissiveIntensity = 0.35;
    mat.transparent = true;
    mat.opacity = 0.92;
    mat.depthWrite = false;
    return mat;
  }, [line.color]);

  useEffect(() => () => material.dispose(), [material]);

  const { layerOn, lineOn, sideOn, selected } = useViewerStore(
    useShallow((s): { layerOn: boolean; lineOn: boolean; sideOn: boolean; selected: boolean } => ({
      layerOn: s.layerVisible.fascia_nerve,
      lineOn: s.lineVisible[line.id] ?? true,
      sideOn: lineVisibleForSide(line, s.sideFilter),
      selected: s.selectedLineId === line.id,
    })),
  );
  const xrayEnabled = useViewerStore((s) => s.xrayEnabled);

  const visible = layerOn && lineOn && sideOn;

  useEffect(() => {
    material.opacity = selected ? 1 : 0.92;
    material.emissiveIntensity = selected ? 1.0 : 0.35;
  }, [material, selected]);

  useEffect(() => {
    setMaterialXRay(material, xrayEnabled);
  }, [material, xrayEnabled]);

  const groupRef = useRef<THREE.Group>(null);
  useEffect(() => {
    groupRef.current?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) mesh.renderOrder = LAYER_RENDER_ORDER.fascia_line;
    });
  }, [geometry]);

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    if (!downAt) return;
    const dx = e.nativeEvent.clientX - downAt.x;
    const dy = e.nativeEvent.clientY - downAt.y;
    if (Math.hypot(dx, dy) > PICK_TOLERANCE_PX) return; // 拖曳旋轉，不是點選
    e.stopPropagation();
    selectLine(useViewerStore.getState().selectedLineId === line.id ? null : line.id);
  };

  return (
    <group ref={groupRef} visible={visible}>
      <mesh
        geometry={geometry}
        material={material}
        onPointerUp={handlePointerUp}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHoveredId(line.id);
        }}
        onPointerOut={() => setHoveredId(null)}
      />
      {anchorGeometries.map((g, i) => (
        <mesh key={i} geometry={g} material={material} />
      ))}
    </group>
  );
}

export function FasciaLines() {
  const fasciaLines = useViewerStore((s) => s.fasciaLines);
  return (
    <group>
      {fasciaLines.map((line) => (
        <LineTube key={line.id} line={line} />
      ))}
    </group>
  );
}
