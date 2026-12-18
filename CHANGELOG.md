# Changelog

所有顯著變更都記錄於此（格式依 [Keep a Changelog](https://keepachangelog.com/zh-TW/)，
版本號依 [SemVer](https://semver.org/lang/zh-TW/)）。

## [Unreleased]

### Added

- 開發套件 v1.0：SA 文件、Agent 規則、架構、路線、驗收條件、資料 schema、授權檔（2026-12-17）

## [0.4.0] - 2026-12-18

第四階段功能完成：意象訓練模式（以開發示意模型 `dev-4` 驗收）。

### Added

- **收藏視角（FR-15）**：收藏「三層開關與透明度＋X 光＋側別＋聚焦結構＋鏡頭位置」
  至 IndexedDB，重新整理後仍在；可套用（600ms 補間還原）、改名、刪除。鏡頭讀取經
  `scene/cameraBridge`，UI 不觸碰 Three 物件。
- **身體掃描導引（FR-16）**：內建路線隨資料檔發布（`data/scan-routes.json`：
  足底到頭頂 11 站、背部覺察 8 站，NFR-09）；自訂路線存 IndexedDB，可建立／複製
  內建／加站（結構搜尋）／排序／設每站秒數（1–120）與提示語。播放疊層＝站名＋
  提示語＋進度＋⏮⏸▶⏭⏹＋計時器；站點變更即點亮（聚焦）該結構並對焦，
  播完回全身。
- **語音導引（FR-21）**：Web Speech API zh-TW（ADR-10）朗讀站名＋提示語，
  語速 0.5–1.5 可調、可關閉；無中文語音時顯示提示並僅顯示文字（單元測試
  決定性覆蓋三種偵測分支）。
- **結構筆記（FR-22）**：任一結構可新增多則筆記（日期/內容/標籤）；點選時資訊
  面板顯示筆記數與最新一則；JSON 匯出（下載）與匯入（同 id 不重複、未知結構
  過濾），全存本機 IndexedDB（ADR-11/18）。
- **呼吸動畫（FR-17）**：`structures.json` 新增 `motion` 標記（橫膈＋左右肋骨，
  資料驅動）；吸/吐秒數各 1–12 可調；餘弦緩動相位，橫膈下移 18mm＋肋骨擴張
  3.5%，只動 instance 變換不改幾何（NFR-06）。
- **第一人稱視角（FR-18）**：鏡頭置於全身包圍球中心（資料推導），near 縮至
  0.008、拖曳環視、OrbitControls 停用；鈕或 Esc 退出並還原快照，與掃描互斥。
- 資料 `dev-4`：73 結構（3 筆帶 motion）＋2 條內建掃描路線；新增
  `schemas/scan-route.schema.json`，`validate:data` 加路線交叉一致性。
- 新增 `training.test.ts` 23 項；煙霧測試擴至 50 項（含 IndexedDB 跨刷新、
  JSON 下載匯出匯入、完整掃描練習）。
- 驗收：102 項單元測試、50 項煙霧測試全過、console 零錯誤；報告見
  `docs/acceptance-stage4.md`。

### Pending（待人工／下一階段）

- 實機聆聽語音品質（不足則改預錄音檔，ADR-10）；NFR-01/02 實機量測。
- 呼吸幅度與第一人稱錨點的解剖校正待真實模型（NFR-06）。

## [0.3.0] - 2026-12-17

第三階段功能完成：軀幹筋膜殼與筋膜線（以開發示意模型 `dev-3` 驗收）。

### Added

- **軀幹筋膜殼（FR-13）**：示意資料 `dev-3` 新增 6 殼結構——胸腰筋膜後/中/前三層、
  腹部筋膜（腹橫筋膜別名）、腹直肌鞘左右；glb `trunk_fascia_shell.glb`（62,152 B、
  2,880 三角面）。殼以 envelope-loft（外包絡斷面＋向外偏移）產生，**由構造保證在
  肌肉之外**；產生器內建淨空自檢（殼頂點 vs 全部結構最短距離 ≥2mm，違反即中止），
  實測最小淨空後層 12.0mm／中層 9.4mm／前層 2.3mm／腹部筋膜 2.9mm（ADR-017）。
  開關與透明度走既有「筋膜＋神經」圖層卡，零應用程式碼（NFR-09）。
- **筋膜線（FR-14）**：`data/fascia-lines.json` 13 條——肌筋膜經線（Anatomy Trains）
  7 條＋Vleeming 吊帶 3 條×左右；逐段實證等級依 Wilke et al. 2016（淺背線/前後
  功能線＝強、體側線/螺旋線＝部分、淺前線＝無、深前線/吊帶＝未審查），每條附出處。
  新 `scene/FasciaLines.tsx`：Catmull-Rom 曲線管＋錨點球標記、逐條開關、側別過濾、
  點選聚焦；資訊面板顯示線名/經過結構/逐段實證/出處；面板註明「理論模型，非解剖
  事實」（ADR-08）。
- 新增 `fasciaLines.test.ts`（11 項）並擴充 `store.test.ts`（線載入/開關/選擇互斥）；
  `validate:data` 新增筋膜線交叉一致性（錨點存在、逐段實證、末段無 evidence）。
- 驗收：82 項單元測試、30 項煙霧測試、資料 926.0 KB/73 結構/13 線；報告見
  `docs/acceptance-stage3.md`。

### Pending（待人工／下一階段）

- 兩張階段截圖（`10-fascia-shell.png`、`11-fascia-line.png`）待人工目視複核
  （本輪外部視覺評審服務連線失敗）。
- NFR-01/02 實機量測與 10 秒旋轉目視判定：程序同前階段。
- 殼與線的解剖擬真度待真實模型（示意幾何僅驗證機制與不嵌入保證）。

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
