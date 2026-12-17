# 資料管線現況報告（步驟 8 產出）

日期：2026-12-17　管線版本：開發示意資料 `dev-1`

## 摘要

本機未安裝 Blender，且尚未取得 Z-Anatomy 來源檔，因此真實模型管線（`docs/asset-pipeline.md`
步驟 1–7）以**腳本交付、未執行**；目前 repo 內的模型與資料由 `pipeline/dev/gen-dev-models.mjs`
產生的**開發示意模型**取代，讓 FR-01～FR-09 可以端到端開發與驗收。應用程式偵測到
manifest 版本以 `dev` 開頭時，會在畫面上顯示「示意模型」橫幅。

## 檔案大小（實測）

| 檔案 | 位元組 | 三角面 | 結構數 |
| --- | ---: | ---: | ---: |
| head_neck_bone.glb | 57,628 | 2,912 | 3 |
| head_neck_muscle.glb | 27,536 | 1,344 | 2 |
| trunk_bone.glb | 74,908 | 3,708 | 5 |
| trunk_muscle.glb | 55,472 | 2,524 | 8 |
| upper_limb_bone.glb | 59,816 | 2,736 | 8 |
| upper_limb_muscle.glb | 98,744 | 4,928 | 6 |
| lower_limb_bone.glb | 128,284 | 6,296 | 10 |
| lower_limb_muscle.glb | 153,420 | 7,616 | 10 |
| **合計（8 glb＋manifest）** | **643.5 KB** | **32,064** | **52** |

- NFR-03 上限 60 MB → **佔用 1.1%**，餘裕充足（真實模型減面後預估 15–40 MB）。
- `data/structures.json`：22.7 KB，52 結構（骨 26、肌肉 26），全數通過
  `schemas/structure.schema.json` 與交叉一致性檢查（`npm run validate:data`）。
- 未對照結構數（步驟 2 的 unmatched）：不適用——示意資料的 id 全部為自建 `EX-DEV-*`。

## 真實管線待辦（取得 Blender＋Z-Anatomy 後）

1. 依 `pipeline/README.md` 的執行順序跑步驟 1–7；`classify_rules.yaml` 依 `inventory.csv`
   逐列校正，unmatched 交人工。
2. `npm run validate:data` 通過後，刪除 `dev-1` 橫幅（manifest 版本改為 `v1.x.x` 即自動消失）。
3. 更新本報告的檔案大小表與未對照結構數。
4. NFR-06（形狀準確度）改由真實模型保證；示意模型不在此限（畫面已標示）。
