# 第一階段（MVP）驗收報告

日期：2026-12-17　範圍：FR-01～FR-09＋NFR-05/09（對應 `docs/acceptance-criteria.md` 階段 1）
驗收環境：Windows 11、Node 22.21.1、Chromium（Playwright 1.56 headless）、開發示意模型 `dev-1`

## 結論

| 項目 | 結果 |
| --- | --- |
| 單元測試（vitest） | ✅ 52/52 通過 |
| 瀏覽器煙霧測試（建置產物，headless Chromium） | ✅ 18/18 通過、console 零錯誤 |
| 型別檢查／ESLint／建置 | ✅ `tsc --noEmit`、`eslint .`、`vite build` 全淨 |
| 資料驗證 | ✅ `npm run validate:data`（schema＋交叉一致性＋NFR-03） |
| NFR-01 效能、NFR-02 實機載入 | ⏳ **待實機人工驗收**（見下） |
| 真實解剖模型（NFR-06） | ⏳ 待 Blender＋Z-Anatomy 管線執行（見 `pipeline/report.md`） |

**以示意模型達成的驗收**：FR-01～FR-09 的介面與資料流全數通過。示意模型已清楚標示
（畫面橫幅＋manifest 版本 `dev-1`），形狀準確度（NFR-06）不在本次範圍。

## 逐項證據

### 功能需求（自動化）

| FR | 驗收條件摘要 | 自動化證據 |
| --- | --- | --- |
| FR-01 | 旋轉平移縮放＋六視角一鍵切換 | 煙霧「FR-01 六視角按鈕可切換」；OrbitControls（`scene/Viewer.tsx`）＋`CameraRig` 450ms 平滑轉場 |
| FR-02 | 三層各自顯示/隱藏 | 煙霧「分層卡數量=3」「筋膜＋神經層停用」——第三層由 manifest 有無該層檔案決定（資料驅動，NFR-09）；`visibility.test.ts` 12 項 |
| FR-03 | 每層 0–100% 透明度滑桿 | 煙霧「滑桿 55→20」；`appearanceOf()` 快慢路徑（opacity 1 走不透明管線）；渲染順序 bone→nerve→muscle→fascia（`LAYER_RENDER_ORDER`） |
| FR-04 | 全身→區域→子區域→結構下鑽＋相機對焦 | `regionTree.test.ts` 12 項（含側篩）；煙霧「點選軀幹區域（相機對焦）」；對焦補間 ≤1s（FR-04/SA 8 節） |
| FR-05 | 點選顯示中英文名、層、區域 | 煙霧「資訊面板顯示中英名 髂腰肌（左）」；面板欄位＝schema 欄位（name_zh/en/la、layer、region、side），`※` 標記 cnterm-converted |
| FR-06 | 聚焦：選中實色高亮、其餘淡化 | 煙霧「進入聚焦模式」「Esc 解除」；淡化 15%（`FOCUS_DIM`），截圖 `01-search-focus.png` |
| FR-07 | 隔離：只顯示選中＋相鄰 | 煙霧「隔離模式開啟」；`computeIsolateSet()`（adjacent_ids＋同 parent_id），截圖 `04-isolate.png`（僅骨盆/股骨＋選中肌肉） |
| FR-08 | 中英拉丁部分字串搜尋 ≤200ms | `search.test.ts` 8 項（六級排名）；煙霧「搜尋『髂腰』候選 2」；200ms debounce |
| FR-09 | 左/右/雙側篩選，midline 永遠顯示 | 煙霧「樹列 52→30」（右側＋中線）；`filterTreeBySide` 5 項＋`visibility.test.ts` 側篩；3D 與部位樹同步過濾 |

截圖證據：`pipeline/smoke/01–06.png`（搜尋聚焦、軀幹對焦、僅肌肉、隔離、關於頁、平板直立）。

### 非功能需求

| NFR | 條件 | 結果 |
| --- | --- | --- |
| NFR-01 | 平板 ≥30fps、筆電 ≥60fps（全身、骨 100%＋肌 40%、旋轉 10 秒） | ⏳ **待實機人工量測**。示意模型 32,064 三角面遠低於真實模型，量測以真實模型為準才有效 |
| NFR-02 | 清快取後 ≤5 秒見全身骨骼 | ⏳ 本機 headless 載入通過（煙霧「全身模型載入完成」），實機＋節流網路待人工 |
| NFR-03 | 全部模型 ≤60MB | ✅ 實測 643.5 KB（`validate:data` 每次把關） |
| NFR-05 | PWA 離線快取已載入模型 | ✅ 實作：workbox runtimeCaching（glb CacheFirst、data SWR、draco CacheFirst）；離線行為待實機抽查 |
| NFR-06 | 形狀以原始資料為準 | ⏳ 待真實模型管線（示意模型已標示除外） |
| NFR-09 | 新增結構只改資料檔 | ✅ 介面全由 structures.json/manifest 驅動（第三層開關、樹、搜尋、資訊面板）；`validate:data` 把關 |

### NFR-01/02 人工量測程序（待辦）

1. 裝置：iPad（第 9 代或同級）＋內顯筆電；瀏覽器 Chrome/Safari/Edge 最新版。
2. 情境：全身、骨骼 100%＋肌肉 40%，持續旋轉 10 秒取平均 fps（roadmap.md）。
3. NFR-02：DevTools 節流 50Mbps、清除快取，開啟到見全身骨骼計時；重複 3 次取中位。
4. NFR-05 抽查：開過全身後斷網重整，已載入部位可見。
5. 結果回填本表與 CHANGELOG。

## 遺留與風險

- 真實模型管線（Blender＋Z-Anatomy）：腳本已交付未執行（`pipeline/README.md`）。
- 桌機鍵盤 Esc 已處理；平板無 Esc，還原靠畫面按鈕（已提供）。
- 煙霧測試以建置產物（`vite preview`）執行，未覆蓋開發 server 差異與快取命中路徑。
