/** 3D 視窗：Canvas、燈光、控制器、模型檔掛載與畫面上的浮動元件 */
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useViewerStore } from '../state/viewerStore';
import { ModelFile } from './ModelFile';
import { FasciaLines } from './FasciaLines';
import { CameraRig } from './CameraRig';
import { Breath } from './Breath';
import { FirstPerson } from './FirstPerson';
import { PoseDriver } from './PoseDriver';
import { ScenePointerContext, type ScenePointerState } from './sceneEvents';
import { applyClipState } from './clipping';
import { ViewButtons } from '../ui/ViewButtons';
import { LoadingOverlay } from '../ui/LoadingOverlay';
import { InfoPanel } from '../ui/InfoPanel';

function SceneLights() {
  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[2.5, 3.5, 4]} intensity={1.5} />
      <directionalLight position={[-3, 1.5, -3.5]} intensity={0.5} color="#9fc3cf" />
    </>
  );
}

/** FR-11：把 store 的剖面狀態同步到共用裁切平面（常數位移，不重編著色器） */
function ClipSync() {
  const clip = useViewerStore((s) => s.clip);
  useEffect(() => {
    applyClipState(clip);
  }, [clip]);
  return null;
}

/** glb 載入失敗時回報到 store */
class ModelErrorBoundary extends Component<
  { path: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    useViewerStore.getState().setError(`模型載入失敗（${this.props.path}）：${message}`);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Viewer() {
  const requestedFiles = useViewerStore((s) => s.requestedFiles);
  const loading = useViewerStore((s) => s.loading);
  const firstPerson = useViewerStore((s) => s.firstPerson);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const downAtRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : '';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hoveredId]);

  const pointerState: ScenePointerState = {
    downAt: downAtRef.current,
    hoveredId,
    setHoveredId,
  };

  return (
    <div
      className="viewer"
      onPointerDownCapture={(e) => {
        downAtRef.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <Canvas
        camera={{ position: [0.55, 1.3, 2.6], fov: 42, near: 0.05, far: 40 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true; // FR-11：材質級裁切平面
        }}
      >
        <ScenePointerContext.Provider value={pointerState}>
          <SceneLights />
          <Suspense fallback={null}>
            {requestedFiles.map((p) => (
              <ModelErrorBoundary key={p} path={p}>
                <ModelFile path={p} />
              </ModelErrorBoundary>
            ))}
          </Suspense>
          <OrbitControls
            makeDefault
            enabled={!firstPerson}
            enableDamping
            dampingFactor={0.12}
            minDistance={0.35}
            maxDistance={5}
            target={[0, 0.98, 0]}
            rotateSpeed={0.85}
            zoomSpeed={0.9}
            panSpeed={0.85}
          />
          <FasciaLines />
          <CameraRig />
          <Breath />
          <PoseDriver />
          <FirstPerson />
          <ClipSync />
        </ScenePointerContext.Provider>
      </Canvas>
      <ViewButtons />
      <InfoPanel />
      {loading && <LoadingOverlay done={loading.done} total={loading.total} />}
    </div>
  );
}
