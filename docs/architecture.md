# 架構與 repo 結構

## 系統架構

```mermaid
flowchart LR
  subgraph P[離線資料管線 pipeline/]
    A[Z-Anatomy .blend<br/>BodyParts3D 對照表] --> B[Blender 腳本<br/>分層、減面、命名、筋膜]
    B --> C[glb：部位 × 層]
    B --> M[structures.json]
    T[樂詞網 CSV、TA2] --> N[名詞對照腳本] --> M
    C --> G[gltf-transform<br/>Draco 壓縮] --> O[assets/models/ + manifest.json]
  end
  subgraph W[網頁應用 apps/web]
    UI[UI 元件] --> S[Zustand store]
    S --> SC[Scene]
    SC --> LD[Loader]
    SC --> LM[LayerManager]
    SC --> SEL[Selection]
    SC --> FX[XRay、Clipping]
    SC --> TR[Training：掃描、語音、呼吸]
    S --> DB[(IndexedDB<br/>收藏、筆記、路線)]
  end
  O --> LD
  M --> S
```

## 建議的 repo 結構

```
zendoscape/
├─ LICENSE                    # MIT（程式碼）
├─ ATTRIBUTION.md             # 所有第三方來源與授權
├─ CHANGELOG.md
├─ AGENTS.md / CLAUDE.md
├─ docs/                      # 本套件的 docs
├─ schemas/                   # JSON Schema
├─ apps/web/                  # Vite + React + TS
│  └─ src/
│     ├─ app/                 # 進入點、路由、版面（四區）
│     ├─ scene/               # R3F 場景、相機、載入、圖層、選取、著色器
│     ├─ ui/                  # 部位樹、分層控制、資訊面板、訓練列
│     ├─ state/               # Zustand stores
│     ├─ training/            # 掃描播放器、語音、呼吸動畫
│     ├─ storage/             # IndexedDB 存取（idb）
│     ├─ data/                # 讀取 structures.json、manifest.json 的型別與 loader
│     └─ i18n/zh-TW.ts
├─ pipeline/                  # MIT
│  ├─ blender/                # Blender Python 腳本
│  ├─ compress/               # gltf-transform 腳本
│  └─ terms/                  # 名詞對照腳本
├─ data/                      # structures.json、fascia-lines.json、scan-routes.json、terms/
└─ assets/                    # CC BY-SA 4.0
   ├─ LICENSE
   └─ models/                 # {region}_{layer}.glb + manifest.json
```

## 模組職責

| 模組 | 職責 | 對應需求 |
| --- | --- | --- |
| Loader | 依 manifest 分批載入 glb（Draco 解碼），已載入的交給 PWA 快取 | NFR-02、NFR-03、NFR-05 |
| LayerManager | 圖層顯示、透明度、渲染順序 | FR-02、FR-03 |
| Selection | 射線拾取、聚焦、隔離、左右側篩選、相機對焦 | FR-04～FR-09 |
| XRay | 菲涅耳邊緣光材質 | FR-10 |
| Clipping | 三個解剖平面的剖面 | FR-11 |
| Training | 身體掃描播放器、語音、呼吸動畫、第一人稱 | FR-16～FR-18、FR-21 |
| Storage | 收藏視角、筆記、掃描路線；JSON 匯出／匯入 | FR-15、FR-22 |

## 實作建議（需實測驗證）

**半透明排序**
- 每層固定 `renderOrder`：不透明的層先畫，半透明的層依「由內而外」排序（骨骼 → 神經 → 肌肉 → 筋膜殼 → 筋膜線）。
- 半透明材質設 `transparent: true`、`depthWrite: false`；透明度 100% 時切回不透明材質，避免不必要的排序成本。
- 階段 2 若仍有閃爍，再評估 depth peeling 或 weighted blended OIT。

**效能**
- glb 以「部位 × 層」切檔（例如 `trunk_muscle.glb`），依使用者選取的部位載入。
- 每個結構在 glb 中保留獨立節點，節點名稱等於結構 `id`，才能拾取與單獨控制。
- draw call 過多時，改用 `THREE.BatchedMesh`：合併同檔幾何但保留每個結構的可見性與顏色控制。
- 拾取用 `three-mesh-bvh` 加速射線檢測。
- 平板上預設關閉陰影與後處理。

**語音**
- `window.speechSynthesis`，`lang = 'zh-TW'`；啟動時列出可用語音，找不到中文語音時提示使用者，並退回只顯示文字。
- 播放器以「站」為單位排程：點亮 → 移鏡頭 → 唸名稱與提示 → 停留秒數 → 下一站。語音與停留時間都可調整。
