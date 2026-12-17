import * as THREE from 'three';
import type { LayerId } from '../data/types';
import { activeClipPlanes } from './clipping';

/** 各層的顯示顏色（匯出 glb 不含材質，顏色由網頁端依層指定：asset-pipeline.md 步驟 5） */
export const LAYER_COLORS: Record<LayerId, string> = {
  bone: '#ddd3bd',
  muscle: '#a54a4a',
  nerve: '#c9a83c',
  fascia_shell: '#6fa39a',
  fascia_line: '#8fb7d9',
};

/** 選取／懸停的高亮色 */
export const HIGHLIGHT_COLOR = '#f2a54a';

/** X 光模式（FR-10）：菲涅耳邊緣光的參數（共用 uniform，全部材質同步） */
export const XRAY_UNIFORMS = {
  /** 正對面（中心）保留的不透明度倍率：中心幾乎透明，只留淡淡的形狀提示 */
  center: { value: 0.05 },
  /** 邊緣增益的冪次：越大邊緣越銳利 */
  power: { value: 2.6 },
};

/**
 * 分層材質（FR-02/03 顏色、FR-10 X 光、FR-11 剖面）。
 * X 光以 onBeforeCompile 注入 MeshStandardMaterial：
 * alpha *= mix(中心倍率, 1, fresnel^power)，邊緣亮、中心透，並與滑桿 opacity 相乘。
 */
export function makeLayerMaterial(layer: LayerId): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(LAYER_COLORS[layer]),
    roughness: 0.55,
    metalness: 0.05,
    transparent: false,
    opacity: 1,
    emissive: new THREE.Color('#000000'),
  });
  mat.side = THREE.DoubleSide; // FR-11：剖面切開後內面可見，不出現破洞
  mat.clippingPlanes = activeClipPlanes;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uXrayCenter = XRAY_UNIFORMS.center;
    shader.uniforms.uXrayPower = XRAY_UNIFORMS.power;
    shader.fragmentShader = `uniform float uXrayCenter;
uniform float uXrayPower;
${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
#ifdef USE_XRAY
  {
    float zendoscapeFresnel = pow(
      1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), uXrayPower);
    diffuseColor.a *= mix(uXrayCenter, 1.0, zendoscapeFresnel);
  }
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef USE_XRAY
  {
    float zendoscapeGlow = pow(
      1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), uXrayPower);
    // 邊緣往白色提亮（與本體色形成對比），中心幾乎不發光
    totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0), 0.65)
      * pow(zendoscapeGlow, 1.5) * 1.2;
  }
#endif`,
      );
  };
  mat.customProgramCacheKey = () =>
    readDefines(mat).USE_XRAY !== undefined ? 'xray' : 'std';
  return mat;
}

/** MeshStandardMaterial 的 defines 在 TS 型別上未宣告，runtime 支援（WebGLPrograms 會展開） */
type WithDefines = THREE.MeshStandardMaterial & { defines?: Record<string, string> };
function readDefines(mat: THREE.MeshStandardMaterial): Record<string, string> {
  return (mat as WithDefines).defines ?? {};
}

/** 切換材質的 X 光模式（FR-10）：改 defines 觸發重編（兩種變體各編一次） */
export function setMaterialXRay(mat: THREE.MeshStandardMaterial, on: boolean): void {
  const defines: Record<string, string> = { ...readDefines(mat) };
  if (on) defines.USE_XRAY = '';
  else delete defines.USE_XRAY;
  (mat as WithDefines).defines = defines;
  mat.needsUpdate = true;
}

/** 六個快捷視角的方向（FR-01），模型面朝 +Z */
export const VIEW_DIRECTIONS: Record<string, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(0, 0, -1),
  left: new THREE.Vector3(-1, 0, 0),
  right: new THREE.Vector3(1, 0, 0),
  top: new THREE.Vector3(0.0001, 1, 0.0001).normalize(),
  bottom: new THREE.Vector3(0.0001, -1, 0.0001).normalize(),
};

export const MODEL_BASE_URL = '/assets/models';
