/** 場景層單元測試：分層材質（FR-10/11）與裁切平面語意 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeLayerMaterial, setMaterialXRay } from '../src/scene/constants';
import {
  applyClipState,
  activeClipPlanes,
  CLIP_NORMALS,
  CLIP_OFF_CONSTANT,
  CLIP_PLANES,
} from '../src/scene/clipping';
import { LAYER_RENDER_ORDER } from '../src/data/types';
import type { ClipState } from '../src/data/types';

const clipOf = (patch: Partial<ClipState>): ClipState => ({
  sagittal: { on: false, pos: 0 },
  coronal: { on: false, pos: 0 },
  axial: { on: false, pos: 0 },
  ...patch,
});

describe('makeLayerMaterial（FR-10 X 光、FR-11 剖面）', () => {
  it('材質掛共用裁切平面（固定三個，不隨開關增減）', () => {
    const mat = makeLayerMaterial('bone');
    expect(mat.clippingPlanes).toBe(activeClipPlanes);
    expect(mat.clippingPlanes).toHaveLength(3);
  });

  it('DoubleSide：剖面切開後內面可見，不出現破洞', () => {
    expect(makeLayerMaterial('muscle').side).toBe(THREE.DoubleSide);
  });

  it('setMaterialXRay 切換 USE_XRAY define', () => {
    const mat = makeLayerMaterial('nerve');
    setMaterialXRay(mat, true);
    expect('USE_XRAY' in ((mat as { defines?: object }).defines ?? {})).toBe(true);
    setMaterialXRay(mat, false);
    expect('USE_XRAY' in ((mat as { defines?: object }).defines ?? {})).toBe(false);
  });
});

describe('applyClipState（FR-11）', () => {
  it('平面法線取負軸（保留軸座標 ≤ pos 的部分）', () => {
    expect(CLIP_NORMALS.sagittal.equals(new THREE.Vector3(-1, 0, 0))).toBe(true);
    expect(CLIP_NORMALS.coronal.equals(new THREE.Vector3(0, 0, -1))).toBe(true);
    expect(CLIP_NORMALS.axial.equals(new THREE.Vector3(0, -1, 0))).toBe(true);
  });

  it('全關時常數遠離身體（不裁切任何點）', () => {
    applyClipState(clipOf({}));
    for (const plane of Object.values(CLIP_PLANES)) {
      expect(plane.constant).toBe(CLIP_OFF_CONSTANT);
      expect(plane.distanceToPoint(new THREE.Vector3(0.3, 1.6, 0.3))).toBeGreaterThan(0);
    }
  });

  it('開啟時常數＝pos：x≤pos 保留、x>pos 裁掉', () => {
    applyClipState(clipOf({ sagittal: { on: true, pos: 0.1 } }));
    expect(CLIP_PLANES.sagittal.constant).toBeCloseTo(0.1);
    expect(
      CLIP_PLANES.sagittal.distanceToPoint(new THREE.Vector3(0.05, 1, 0)),
    ).toBeGreaterThan(0);
    expect(
      CLIP_PLANES.sagittal.distanceToPoint(new THREE.Vector3(0.15, 1, 0)),
    ).toBeLessThan(0);
  });

  it('拖曳位置只改常數，平面物件與陣列不變（不觸發重編）', () => {
    applyClipState(clipOf({ axial: { on: true, pos: 0 } }));
    const plane = CLIP_PLANES.axial;
    applyClipState(clipOf({ axial: { on: true, pos: -0.2 } }));
    expect(CLIP_PLANES.axial).toBe(plane);
    expect(activeClipPlanes).toHaveLength(3);
  });
});

describe('LAYER_RENDER_ORDER（階段 2 標準：三層重疊不閃爍）', () => {
  it('順序為骨骼→神經→肌肉→筋膜殼→筋膜線（嚴格遞增）', () => {
    expect(LAYER_RENDER_ORDER.bone).toBeLessThan(LAYER_RENDER_ORDER.nerve);
    expect(LAYER_RENDER_ORDER.nerve).toBeLessThan(LAYER_RENDER_ORDER.muscle);
    expect(LAYER_RENDER_ORDER.muscle).toBeLessThan(LAYER_RENDER_ORDER.fascia_shell);
    expect(LAYER_RENDER_ORDER.fascia_shell).toBeLessThan(LAYER_RENDER_ORDER.fascia_line);
  });
});
