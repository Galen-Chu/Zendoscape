/** 第一人稱視角（FR-18）：鏡頭置於體內（全身包圍球中心，資料推導、不寫死座標），
 * 拖曳環視；進出各一次快照還原，near 縮小避免貼面裁切——不會卡在模型內。
 * OrbitControls 於 FP 期間停用（Viewer 控制 enabled）。
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useViewerStore } from '../state/viewerStore';
import { applyCameraSnapshotDirectly, getCameraSnapshot, type CameraSnapshot } from './cameraBridge';

const DEFAULT_NEAR = 0.05;
const FP_NEAR = 0.008;

export function FirstPerson() {
  const firstPerson = useViewerStore((s) => s.firstPerson);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const yawRef = useRef(0); // 0 = 面向 +z（身體前方）
  const pitchRef = useRef(0.05);
  const anchorRef = useRef(new THREE.Vector3(0, 1.0, 0));
  const savedRef = useRef<CameraSnapshot | null>(null);

  useEffect(() => {
    if (!firstPerson) return;
    savedRef.current = getCameraSnapshot();
    // 體內錨點：所有已載入結構包圍球中心的平均（約在腹部，隨資料變動）
    const boxes = Object.values(useViewerStore.getState().boxes);
    if (boxes.length > 0) {
      const n = boxes.length;
      anchorRef.current.set(
        boxes.reduce((s, b) => s + b.center[0], 0) / n,
        boxes.reduce((s, b) => s + b.center[1], 0) / n,
        boxes.reduce((s, b) => s + b.center[2], 0) / n,
      );
    }
    yawRef.current = 0;
    pitchRef.current = 0.05;
    camera.near = FP_NEAR;
    camera.updateProjectionMatrix();

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const el = gl.domElement;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yawRef.current += (e.clientX - lastX) * 0.005;
      pitchRef.current = THREE.MathUtils.clamp(pitchRef.current + (e.clientY - lastY) * 0.005, -1.2, 1.2);
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      camera.near = DEFAULT_NEAR;
      camera.updateProjectionMatrix();
      if (savedRef.current) applyCameraSnapshotDirectly(savedRef.current);
    };
  }, [firstPerson, camera, gl]);

  useFrame(() => {
    if (!firstPerson) return;
    const anchor = anchorRef.current;
    camera.position.copy(anchor);
    const yaw = yawRef.current;
    const pitch = pitchRef.current;
    camera.lookAt(
      anchor.x + Math.sin(yaw) * Math.cos(pitch),
      anchor.y + Math.sin(pitch),
      anchor.z + Math.cos(yaw) * Math.cos(pitch),
    );
  });

  return null;
}
