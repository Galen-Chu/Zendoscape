# 資料管線現況報告（步驟 8 產出）

日期：2026-12-18（階段 5 更新）　管線版本：開發示意資料 `dev-5`

## 摘要

本機未安裝 Blender，且尚未取得 Z-Anatomy 來源檔，因此真實模型管線（`docs/asset-pipeline.md`
步驟 1–7）以**腳本交付、未執行**；目前 repo 內的模型與資料由 `pipeline/dev/gen-dev-models.mjs`
產生的**開發示意模型**取代，讓 FR-01～FR-14 可以端到端開發與驗收。應用程式偵測到
manifest 版本以 `dev` 開頭時，會在畫面上顯示「示意模型」橫幅。

`dev-4` 新增**意象訓練資料**（FR-16/17）：`structures.json` 為橫膈與左右肋骨加上
`motion` 標記（`breath-diaphragm`／`breath-ribcage`，呼吸動畫的角色由資料驅動，
NFR-09）；新增 `data/scan-routes.json`——2 條內建掃描路線（足底到頭頂 11 站、
背部覺察 8 站），每站含結構 id、停留秒數與提示語，寫出前有站點存在性交叉自檢。

`dev-5` 新增**姿勢資料**（FR-19）：`data/poses.json`——4 個預設姿勢（站姿＝空變換、
手臂上舉、髖鉸鏈 45°、深蹲），姿勢＝逐結構「繞原始座標關節樞紐旋轉＋平移」。
深蹲的股骨 −65.2°／脛骨 +23.3° 由雙連桿 IK 解出（髖下移 34cm 後移 15cm，踝保持
原位 → 腳不離地）；IK 數值在單元測試以手算值對照驗證。幾何與 `dev-3` 起完全相同。

`dev-3` 新增**軀幹筋膜殼與筋膜線**（FR-13/14）：6 個筋膜殼結構（胸腰筋膜後/中/前層、
腹部筋膜、腹直肌鞘左右）與 13 條筋膜線（Anatomy Trains 7 條＋Vleeming 吊帶 3 條×左右）。
殼以**外包絡斷面（envelope loft）**產生：對來源結構取樣點雲，逐 y 切片、逐 x 分箱取
極值 z 後向外偏移——由構造保證在所有肌肉/骨骼/神經之外；產生器並內建**數值淨空自檢**
（殼頂點與全部 bone/muscle/nerve 結構及他殼的最短距離 ≥2mm，違反即中止不輸出），
本版實測最小淨空：後層 12.0mm、中層 9.4mm、前層 2.3mm、腹部筋膜 2.9mm、鞘全過
（ADR-017）。線資料見 `data/fascia-lines.json`（逐段實證等級，Wilke et al. 2016）。

## 檔案大小（實測）

| 檔案 | 位元組 | 三角面 | 結構數 |
| --- | ---: | ---: | ---: |
| head_neck_bone.glb | 57,628 | 2,912 | 3 |
| head_neck_muscle.glb | 27,536 | 1,344 | 2 |
| head_neck_nerve.glb | 63,020 | 3,136 | 4 |
| trunk_bone.glb | 74,908 | 3,708 | 5 |
| trunk_muscle.glb | 55,472 | 2,524 | 8 |
| trunk_nerve.glb | 13,816 | 672 | 1 |
| trunk_fascia_shell.glb | 62,152 | 2,880 | 6 |
| upper_limb_bone.glb | 59,816 | 2,736 | 8 |
| upper_limb_muscle.glb | 98,744 | 4,928 | 6 |
| upper_limb_nerve.glb | 71,344 | 3,584 | 4 |
| lower_limb_bone.glb | 128,284 | 6,296 | 10 |
| lower_limb_muscle.glb | 153,420 | 7,616 | 10 |
| lower_limb_nerve.glb | 82,092 | 4,032 | 6 |
| **合計（13 glb，manifest 計量）** | **926.0 KB** | **46,368** | **73** |

- NFR-03 上限 60 MB → **佔用 1.5%**，餘裕充足（真實模型減面後預估 15–40 MB）。
- `data/structures.json`：73 結構（骨 26、肌肉 26、神經 15、筋膜殼 6；其中 3 筆帶
  `motion` 呼吸標記），全數通過 `schemas/structure.schema.json` 與交叉一致性檢查
  （`npm run validate:data`）。
- `data/fascia-lines.json`：13 條線（`dev-3` 起），全數通過 `schemas/fascia-line.schema.json`
  與交叉一致性（錨點結構存在、逐段實證、末段無 evidence）。
- `data/scan-routes.json`：2 條內建掃描路線（`dev-4` 起），通過
  `schemas/scan-route.schema.json` 與交叉一致性（站點結構存在、id 無重複）。
- `data/poses.json`：4 個預設姿勢（`dev-5` 起），通過 `schemas/pose.schema.json`
  與交叉一致性（結構存在、id／每姿勢結構無重複、樞紐有限、≥3 個）。
- 未對照結構數（步驟 2 的 unmatched）：不適用——示意資料的 id 全部為自建 `EX-DEV-*`。

## 真實管線待辦（取得 Blender＋Z-Anatomy 後）

1. 依 `pipeline/README.md` 的執行順序跑步驟 1–7；`classify_rules.yaml` 依 `inventory.csv`
   逐列校正，unmatched 交人工。
2. `npm run validate:data` 通過後，刪除 `dev-2` 橫幅（manifest 版本改為 `v1.x.x` 即自動消失）。
3. 更新本報告的檔案大小表與未對照結構數。
4. NFR-06（形狀準確度）改由真實模型保證；示意模型不在此限（畫面已標示）。
