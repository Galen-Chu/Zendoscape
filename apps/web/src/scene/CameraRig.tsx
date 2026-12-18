/** 相機指令執行：六視角平滑轉場（0.45s）與對焦（0.9s，FR-01/FR-04 要求 ≤1s） */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js';
import { useViewerStore } from '../state/viewerStore';
import { VIEW_DIRECTIONS } from './constants';
import { registerCameraHandle } from './cameraBridge';

function easeInOutCubic(k: number): number {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

interface Tween {
  startMs: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

const DEFAULT_TARGET = new THREE.Vector3(0, 0.98, 0);

export function CameraRig() {
  const cameraCmd = useViewerStore((s) => s.cameraCmd);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const tweenRef = useRef<Tween | null>(null);
  const lastNonce = useRef(0);

  // FR-15：UI 讀取目前鏡頭（收藏視角）經由 cameraBridge
  useEffect(() => {
    registerCameraHandle(camera, controls);
    return () => registerCameraHandle(null, null);
  }, [camera, controls]);

  useEffect(() => {
    if (!cameraCmd || cameraCmd.nonce === lastNonce.current) return;
    lastNonce.current = cameraCmd.nonce;
    const currentTarget = controls ? controls.target.clone() : DEFAULT_TARGET.clone();
    let toTarget: THREE.Vector3;
    let toPos: THREE.Vector3;
    let durationMs: number;

    if (cameraCmd.kind === 'view') {
      toTarget = currentTarget.clone();
      const distance = THREE.MathUtils.clamp(camera.position.distanceTo(currentTarget), 1.2, 3.4);
      toPos = toTarget
        .clone()
        .addScaledVector(VIEW_DIRECTIONS[cameraCmd.view] ?? VIEW_DIRECTIONS.front, distance);
      durationMs = 450;
    } else if (cameraCmd.kind === 'restore') {
      // FR-15 還原收藏視角（也可能是第一人稱結束）
      toTarget = new THREE.Vector3(...cameraCmd.target);
      toPos = new THREE.Vector3(...cameraCmd.position);
      durationMs = 600;
    } else {
      toTarget = new THREE.Vector3(...cameraCmd.target);
      const dir = camera.position.clone().sub(currentTarget);
      if (dir.lengthSq() < 1e-6) dir.set(0.25, 0.35, 1);
      dir.normalize();
      toPos = toTarget.clone().addScaledVector(dir, cameraCmd.distance);
      durationMs = 900;
    }

    tweenRef.current = {
      startMs: performance.now(),
      durationMs,
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: currentTarget,
      toTarget,
    };
  }, [cameraCmd, camera, controls]);

  useFrame(() => {
    const tw = tweenRef.current;
    if (!tw) return;
    const k = Math.min(1, (performance.now() - tw.startMs) / tw.durationMs);
    const e = easeInOutCubic(k);
    camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
    if (controls) {
      controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
      controls.update();
    } else {
      camera.lookAt(tw.toTarget);
    }
    if (k >= 1) tweenRef.current = null;
  });

  return null;
}
