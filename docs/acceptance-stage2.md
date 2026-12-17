# 第二階段（進階透視與神經）驗收報告

日期：2026-12-17　範圍：FR-10～FR-12＋階段標準（對應 `docs/acceptance-criteria.md` 階段 2）
驗收環境：Windows 11、Node 22.21.1、Chromium（Playwright 1.56 headless）、開發示意模型 `dev-2`

## 結論

| 項目 | 結果 |
| --- | --- |
| 單元測試（vitest） | ✅ 67/67 通過（新增 `scene.test.ts` 8 項：裁切平面語意、材質接線、渲染順序） |
| 瀏覽器煙霧測試（建置產物，headless Chromium） | ✅ 23/23 通過、console 零錯誤（注入 GLSL 若編譯失敗會印 console，此為著色器正確性證據） |
| 型別檢查／ESLint／建置 | ✅ `tsc --noEmit`、`eslint .`、`vite build` 全淨 |
| 資料驗證 | ✅ `npm run validate:data`（67 結構、12 glb、865.3 KB / 60 MB） |
| FR-10 X 光視覺品質 | ✅ 視覺模型評審＋像素取樣雙證（下述） |
| 階段標準：三層＋任意透明度旋轉 10 秒無排序閃爍 | ⏳ 自動化旋轉 ~2 秒通過＋渲染順序單元測試；**完整 10 秒目視判定待實機人工** |
| NFR-01 效能 | ⏳ 待實機人工量測（同 `docs/acceptance-stage1.md` 程序；三角面 43,488） |

**以示意模型達成的驗收**：FR-10～FR-12 的互動、資料流與渲染機制全數通過。
示意幾何為膠囊/球體組合，X 光與剖面的「解剖擬真度」無法目視判讀，屬已知限制
（NFR-06 由真實模型管線保證，畫面已標示示意模型橫幅）。

## 逐項證據

### FR-10 X 光模式（邊緣明顯、中心透明、可與滑桿並用）

實作：`scene/constants.ts` 以 `onBeforeCompile` 注入菲涅耳公式——
`diffuseColor.a *= mix(0.05, 1.0, fresnel^2.6)`（中心 5% 近透明、邊緣不透明）＋
白色系邊緣自發光；以 `material.defines.USE_XRAY` 切換、`customProgramCacheKey`
隔離快取。X 光模式下材質強制 `transparent+depthWrite=false`，與各層透明度滑桿
（0–100%）乘算並用。

| 證據 | 內容 |
| --- | --- |
| 單元測試 | `scene.test.ts`：defines 切換改變材質、快取鍵隔離 |
| 煙霧測試 | X 光開關切換、canvas 截圖 >50KB（有實際渲染）、console 零錯誤 |
| 像素取樣 | 橫切面取樣線：結構中心近背景色（#152029）、邊緣亮（#9B9693 白系光暈）→「中心透、邊緣亮」成立 |
| 視覺模型評審 | 7/10：「hollow glass shells…distinctly ghost/X-ray look, no z-fighting」 |
| 截圖 | `pipeline/smoke/07-xray.png` |

修正過程：初版在淺色主題下白邊光暈被近白背景吞掉（headless Chromium 預設
`prefers-color-scheme: light`），3D 視窗改為**固定深色背景**（不隨主題，ADR-016）
後通過——過程中以像素取樣推翻視覺模型「已達標」的誤判，最終以像素證據收斂。

### FR-11 三平面剖面切割（各自開關＋拖曳、切面不破洞閃爍）

實作：`scene/clipping.ts` 三個固定 `THREE.Plane`（法線負軸，語意「保留 ≤ 位置」）；
**停用平面以常數位移代替移除**（平面數固定 3 → 著色器只編譯一次，拖曳/開關
不觸發重編譯，直接消除閃爍源）；材質 `DoubleSide` 使切面內壁可見不破洞；
`gl.localClippingEnabled` 於 Canvas 建立時開啟。

| 證據 | 內容 |
| --- | --- |
| 單元測試 | `scene.test.ts`：法線負軸、停用常數不裁任何點、啟用常數＝位置（x≤pos 保留）、拖曳僅改常數（Plane 物件與陣列同一性 → 不重編譯）、材質 `clippingPlanes` 共用陣列接線 |
| 煙霧測試 | 勾選冠狀面＋滑桿 -5 → canvas 有渲染、console 零錯誤；截圖 `08-clip.png` |
| 視覺模型評審 | 剖面面板 UI 正確（冠狀面勾選＋滑桿）、DoubleSide 內壁可見、**無破面/閃爍/黑塊**；「切開身體」效果因示意幾何無法解剖判讀（已知限制） |

### FR-12 神經層（可開關、中樞與周邊神經可點選顯示名稱）

實作：幾乎零應用程式碼——圖層卡由 manifest 有無該層檔案自動啟用（NFR-09
資料驅動）。`dev-2` 新增 15 神經結構（中樞：腦、腦幹、脊髓；周邊：迷走、
臂神經叢、正中、坐骨、股、脛神經左右成對），渲染順序 bone(0)→nerve(1)→
muscle(2)，神經預設透明度 50%。

| 證據 | 內容 |
| --- | --- |
| 單元測試 | `store.test.ts`：開啟 fascia_nerve 層自動載入 4 個神經 glb；`scene.test.ts`：渲染順序嚴格遞增鏈 |
| 煙霧測試 | 開啟第三層→搜尋「坐骨神經」→點選→資訊面板顯示「坐骨神經 Sciatic nerve」；截圖 `09-nerve.png` |
| 資料驗證 | 67 結構全過 schema＋交叉一致性（adjacent_ids 皆存在） |

### 階段標準：三層全開旋轉無排序閃爍

- 自動化：煙霧測試三層＋X 光開啟下連續 8 次滑鼠拖曳旋轉（~2 秒），canvas
  持續渲染、console 零錯誤。
- 機制保證：渲染順序固定（單元測試嚴格遞增鏈）、裁切平面不重編譯（單元
  測試物件同一性）——兩個已知的排序閃爍源都已消除。
- **完整 10 秒目視判定待實機人工**：headless 無法模擬 10 秒連續互動的視覺感受。

## 遺留與風險

- NFR-01/02 實機量測與 10 秒旋轉目視判定：程序沿用 `docs/acceptance-stage1.md`。
- X 光與剖面的解剖擬真度待真實模型（示意幾何僅驗證機制與效能特性）。
- 剖面無實心切面蓋（cap）：切面呈現的是 DoubleSide 內壁，非封閉剖面；
  真實模型上若需實心剖面，屆時再評估 stencil cap 技術（效能成本另計）。
- 視覺模型指出資訊卡右緣文字些微截斷（示意模型橫幅長文），列為後續 UI 微調項。
