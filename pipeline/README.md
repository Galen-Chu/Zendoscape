# 資料管線（pipeline/）

對應 `docs/asset-pipeline.md` 的八個步驟。目標：把 Z-Anatomy 的 Blender 檔轉成
網頁可用的 `{region}_{layer}.glb` ＋ `data/structures.json`，全程可重複執行。

## 現況（2026-12-17，階段 1）

| 步驟 | 腳本 | 狀態 |
| --- | --- | --- |
| 1 盤點 | `blender/inventory.py` | ✅ 已交付，未在本機執行（無 Blender／Z-Anatomy 來源檔） |
| 2 FMA 對照 | （人工＋CSV）`pipeline/id_map.csv` | ⏳ 待真實管線執行時產出 |
| 3 分類 | `blender/classify_rules.yaml` | ✅ 已交付模板（規則資料檔，非寫死程式） |
| 3–5 清理/減面/匯出 | `blender/export_glb.py` | ✅ 已交付，未在本機執行 |
| 6 壓縮＋manifest | `compress/compress.mjs` | ✅ 已交付，未在本機執行 |
| 7 名詞對照 | `terms/build-terms.mjs` | ✅ 已交付，未在本機執行 |
| 8 驗證 | 根目錄 `npm run validate:data` | ✅ 可執行（schema＋交叉一致性） |
| 開發示意模型 | `dev/gen-dev-models.mjs` | ✅ **已執行**，產出目前 repo 內的模型與資料 |

**目前 `assets/models/` 與 `data/structures.json` 是開發示意模型**（52 個 `EX-DEV-*`
結構、manifest 版本 `dev-1`），用於在取得 Z-Anatomy 前端到端開發與驗收 FR-01～09。
應用程式內會顯示「示意模型」橫幅（manifest 版本以 `dev` 開頭時）。真實模型產出後直接
覆蓋同名檔案即可，網頁程式不需修改（NFR-09）。

## 真實管線執行順序（需要 Blender 4.x 與來源檔）

```bash
# 0) 取得來源（見 docs/asset-pipeline.md「來源」表；先核對授權）
#    Z-Anatomy .blend → 例如 pipeline/source/zanatomy.blend

# 1) 盤點
blender --background pipeline/source/zanatomy.blend \
  --python pipeline/blender/inventory.py -- --out pipeline/inventory.csv

# 2) FMA 對照（人工／半自動；產出 pipeline/id_map.csv：name,id）
#    對不上的列入 pipeline/unmatched.csv

# 3–5) 分類＋減面＋匯出 staging glb（Blender Python 需 pip install pyyaml）
blender --background pipeline/source/zanatomy.blend \
  --python pipeline/blender/export_glb.py -- \
  --rules pipeline/blender/classify_rules.yaml \
  --ids pipeline/id_map.csv --staging pipeline/staging

# 6) Draco 壓縮＋manifest
node pipeline/compress/compress.mjs --version v1.0.0

# 7) 名詞對照（需先備妥 naer.csv／ta2.csv，見腳本開頭的欄位契約）
node pipeline/terms/build-terms.mjs --version v1.0.0

# 8) 驗證（schema、mesh↔manifest、id 參照、總量 ≤ 60MB）
npm run validate:data
```

## 開發示意模型（目前 repo 內的模型來源）

```bash
npm run gen:dev   # node pipeline/dev/gen-dev-models.mjs
```

決定論產生器（固定亂數種子）：8 個 glb（4 部位 × 骨/肌肉層）＋ `data/structures.json`
＋ PWA 圖示。節點名稱＝結構 id、通過 schema 驗證、總量約 640 KB。**形狀為示意幾何
（膠囊/球/環），不是真實解剖形狀**（NFR-06 的形狀準確性由真實管線滿足）。

## 目錄

```
pipeline/
  blender/   inventory.py, export_glb.py, classify_rules.yaml   # 步驟 1、3–5
  compress/  compress.mjs                                        # 步驟 6
  terms/     build-terms.mjs                                     # 步驟 7
  dev/       gen-dev-models.mjs                                  # 開發示意模型
  smoke/     瀏覽器煙霧測試截圖與 log                             # 驗收證據
  report.md  管線現況報告（步驟 8 的產出）
```

`smoke/preview.log`、中間產物（`staging/`、`inventory.csv`、`id_map.csv` 等）已列入
`.gitignore`，不入庫。
