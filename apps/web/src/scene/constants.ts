import * as THREE from 'three';
import type { LayerId } from '../data/types';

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

export function makeLayerMaterial(layer: LayerId): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(LAYER_COLORS[layer]),
    roughness: 0.55,
    metalness: 0.05,
    transparent: false,
    opacity: 1,
    emissive: new THREE.Color('#000000'),
  });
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
