# Changelog

所有顯著變更都記錄於此（格式依 [Keep a Changelog](https://keepachangelog.com/zh-TW/)，
版本號依 [SemVer](https://semver.org/lang/zh-TW/)）。

## [Unreleased]

### Added

- 開發套件 v1.0：SA 文件、Agent 規則、架構、路線、驗收條件、資料 schema、授權檔（2026-12-17）

## [0.2.0] - 2026-12-17

第二階段功能完成：X 光模式、三平面剖面切割、神經層（以開發示意模型 `dev-2` 驗收）。

### Added

- **X 光模式（FR-10）**：菲涅耳著色器注入（`onBeforeCompile`）——邊緣明亮、中心 5% 近透明，白色系邊緣自發光；以 `USE_XRAY` define 切換不重編譯；可與各層透明度滑桿並用；右側圖層區新增開關。
- **剖面切割（FR-11）**：矢狀／冠狀／水平三平面各自開關＋位置滑桿（±35cm）；平面法線負軸（語意「保留 ≤ 位置」）；停用平面以常數位移代替移除——著色器只編譯一次，拖曳不閃爍；材質 `DoubleSide` 切面內壁可見。
- **神經層（FR-12）**：示意資料 `dev-2` 新增 15 神經結構（腦、腦幹、脊髓、迷走、臂神經叢、正中、坐骨、股、脛神經）、4 個 glb；圖層卡由 manifest 自動啟用（零應用程式碼，NFR-09）；渲染順序 bone→nerve→muscle。
- 3D 視窗固定深色背景（不隨主題）：X 光邊緣光暈與剖面在淺色主題下的可讀性（ADR-016）。
- 新增 `scene.test.ts`：裁切平面語意、平面同一性（不重編譯）、材質接線、渲染順序鏈等 8 項。
- 驗收：67 項單元測試、23 項煙霧測試、資料 865.3 KB/67 結構；報告見 `docs/acceptance-stage2.md`。

### Pending（待人工／下一階段）

- 階段 2 標準的完整 10 秒旋轉目視判定與 NFR-01/02 實機量測：待實機人工。
- 真實解剖模型（NFR-06）：Blender＋Z-Anatomy 管線執行後取代示意模型。

## [0.1.0] - 2026-12-17

第一階段（MVP）功能完成：骨骼與肌肉透視檢視（以開發示意模型驗收）。

### Added

- **3D 檢視（FR-01）**：軌道控制（旋轉/平移/縮放）、前/後/左/右/上/下六視角一鍵切換、450ms 平滑轉場。
- **三層開關與透明度（FR-02/03）**：骨骼、肌肉、筋膜＋神經三張圖層卡，各含顯示開關與 0–100% 滑桿；透明渲染順序 bone→nerve→muscle→fascia；筋膜層由 manifest 資料決定是否啟用（之後階段提供）。
- **部位樹下鑽（FR-04）**：全身→區域→子區域→結構，依 `region` 欄位自動建樹；點區域相機對焦（≤1s 補間）。
- **點選資訊（FR-05）**：點擊結構顯示中/英/拉丁名、層、區域、側別；`cnterm-converted` 名詞標 `※`。
- **聚焦模式（FR-06）**：選中結構高亮實色，其餘淡化 15%；Esc 或還原鈕解除。
- **隔離模式（FR-07）**：只顯示選中結構＋`adjacent_ids`＋同 `parent_id` 兄弟。
- **名稱搜尋（FR-08）**：中文/英文/拉丁部分字串，六級排名，200ms debounce。
- **左右側篩選（FR-09）**：3D 與部位樹同步過濾，midline 永遠保留。
- **PWA（NFR-05）**：manifest、安裝圖示；workbox 快取策略（模型 CacheFirst、資料 stale-while-revalidate、Draco 解碼器）。
- **資料驅動（NFR-09）**：介面全由 `data/structures.json`＋`assets/models/manifest.json` 驅動，換真實模型不需改程式碼。
- 開發示意模型產生器（`pipeline/dev/gen-dev-models.mjs`）：52 結構、8 glb、643.5 KB；manifest 版本 `dev-*` 時畫面顯示示意模型橫幅。
- 真實模型管線腳本（步驟 1、3–7）：`pipeline/blender/`、`pipeline/compress/`、`pipeline/terms/`（待 Blender＋Z-Anatomy 環境執行，見 `pipeline/README.md`）。
- 品質閘門：JSON Schema＋交叉一致性驗證（`npm run validate:data`）、52 項單元測試、18 項瀏覽器煙霧測試（`tests/smoke.preview.mjs`）、GitHub Actions CI（lint＋typecheck＋test＋build＋資料驗證）。
- 關於頁：顯示 `ATTRIBUTION.md` 與資料版本。
- 繁中 UI（zh-TW）、桌機四欄與平板（≤960px）抽屜式布局、深淺色主題。

### Pending（下一階段或待人工）

- NFR-01/02 實機量測（平板/筆電 fps、節流網路載入時間）：程序見 `docs/acceptance-stage1.md`。
- 真實解剖模型（NFR-06）：Blender＋Z-Anatomy 管線執行後取代示意模型。
