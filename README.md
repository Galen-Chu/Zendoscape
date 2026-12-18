# Zendoscape 經視解剖

網頁版 3D 人體透視解剖檢視器：把骨骼與肌肉以透視方式分層呈現，供身體工作者與
動作教練做解剖學習與意象訓練。純前端（無後端、無帳號、無雲端），支援離線使用。

> ⚠ **目前模型為開發示意模型**（manifest 版本 `dev-1`，畫面會顯示橫幅）：形狀是
> 示意幾何，不是真實解剖形狀。真實模型（Z-Anatomy 衍生）由 `pipeline/` 產出後
> 直接覆蓋 `assets/models/` 即可，程式不需修改。

## 快速開始

需求：Node ≥ 22

```bash
npm ci                     # 根目錄：資料驗證工具（ajv）
npm run validate:data      # 驗證 data/ 與 assets/models/（schema＋一致性＋大小上限）

cd apps/web
npm ci
npm run dev                # 開發 server → http://localhost:5173
```

其他指令（`apps/web/` 內）：

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit（strict）
npm test            # 52 項單元測試（vitest）
npm run build       # 建置（含 PWA service worker）
npm run preview     # 預覽建置產物
node tests/smoke.preview.mjs 4319   # 瀏覽器煙霧測試（另開終端先跑 preview --port 4319）
```

## Repo 結構

```
apps/web/          React＋TypeScript＋Vite 應用（src/scene 3D、src/ui 面板、src/state zustand）
data/              structures.json 等結構資料（schema：schemas/）
assets/models/     {region}_{layer}.glb＋manifest.json（示意模型，待真實模型取代）
pipeline/          模型資料管線（Blender/壓縮/名詞對照腳本＋開發示意模型產生器）；見 pipeline/README.md
schemas/           JSON Schema（draft 2020-12）
docs/              SA 文件：SA、架構、路線、驗收條件、決策（ADR）、術語、筋膜線
scripts/           validate-data.mjs（npm run validate:data）
```

文件建議閱讀順序：`docs/SA.md` → `docs/architecture.md` → `docs/roadmap.md` →
`docs/acceptance-criteria.md`；開發規則見 `AGENTS.md`。

## 開發階段

| 階段 | 範圍 | 狀態 |
| --- | --- | --- |
| 1 MVP 骨骼與肌肉透視 | FR-01～09＋PWA | ✅ 完成（示意模型驗收；NFR-01/02 待實機量測）— `docs/acceptance-stage1.md` |
| 2 進階透視與神經 | FR-10～12 | ✅ 完成（示意模型驗收；10 秒旋轉目視與 NFR-01/02 待實機）— `docs/acceptance-stage2.md` |
| 3 軀幹筋膜殼與筋膜線 | FR-13～14 | ✅ 完成（示意模型驗收；殼不嵌入由數值自檢證明、截圖目視與 NFR-01/02 待實機）— `docs/acceptance-stage3.md` |
| 4 意象訓練模式 | FR-15～18、21～22 | ✅ 完成（示意模型驗收；完整掃描練習已自動化跑通、語音實機聆聽與 NFR-01/02 待實機）— `docs/acceptance-stage4.md` |
| 5 姿勢與動作 | FR-19～20 | ✅ 完成（示意模型驗收；4 姿勢 IK 已單元驗證、截圖目視與 NFR-01/02 待實機）— `docs/acceptance-stage5.md` |

## 授權（雙授權，見 `docs/decisions.md`）

- **程式碼**：MIT（`LICENSE`）
- **模型與其衍生物**（含 Z-Anatomy 衍生模型、自建筋膜、示意模型）：CC BY-SA 4.0（`assets/LICENSE`）
- 第三方來源與名詞資料：見 `ATTRIBUTION.md`（應用程式「關於／來源」頁同內容）

## CI

GitHub Actions（`.github/workflows/ci.yml`）：push/PR 時跑資料驗證與
lint＋typecheck＋test＋build。瀏覽器煙霧測試需本機 Chromium，未列入 CI。
