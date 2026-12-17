# 模型資料管線

把 Z-Anatomy 的 Blender 檔整理成網頁可用的 glb 與資料表。整條管線必須可重複執行：同樣的輸入產出同樣的輸出。

## 來源

| 來源 | 取得處 | 授權 | 用途 |
| --- | --- | --- | --- |
| Z-Anatomy | https://github.com/Z-Anatomy/Models-of-human-anatomy | CC BY-SA 4.0 | 主要模型（骨骼、肌肉、神經） |
| BodyParts3D | https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html | 官方現行標示 CC BY 4.0 | FMA 編號、IS-A／PART-OF 階層、原始網格（修補用） |
| Open 3D Model | https://anatomytool.org/node/63903 | CC BY-SA | 比對與補缺 |

開始前先到上述頁面確認目前的檔名與授權；若與本表不同，先停下來告知使用者。

## 步驟

```mermaid
flowchart TD
  A[1. 下載 Z-Anatomy 並盤點] --> B[2. 對照 FMA 編號]
  B --> C[3. 分類：層、部位、左右]
  C --> D[4. 清理與減面]
  D --> E[5. 依部位 × 層匯出 glb]
  E --> F[6. Draco 壓縮與 manifest]
  B --> G[7. 名詞對照，產出 structures.json]
  F --> H[8. 驗證]
  G --> H
```

1. **盤點**：用 `blender --background --python pipeline/blender/inventory.py` 列出所有物件：名稱、所屬集合、頂點數、面數。輸出 `pipeline/inventory.csv`。
2. **對照 FMA 編號**：以英文名稱比對 BodyParts3D 的 `isa_parts_list_e.txt`／`partof_parts_list_e.txt`。對不上的列入 `pipeline/unmatched.csv` 人工處理。自建結構用 `EX-` 開頭的編號。
3. **分類**：為每個物件決定 `layer`（bone／muscle／nerve／fascia_shell／fascia_line）、`region`（頭頸／軀幹／上肢／下肢，再細分子區域）、`side`（left／right／midline）。規則寫在 `pipeline/blender/classify_rules.yaml`，不要寫死在程式裡。
4. **清理與減面**：套用變換、移除重複頂點、修補破面。減面目標：骨骼與肌肉各約為原面數的 30–50%，**以輪廓不變為原則**，重要的小結構（例如手指、腕骨）不減。破面嚴重的物件改用 BodyParts3D 原始網格重做（記錄在 `pipeline/replacements.csv`）。
5. **匯出 glb**：依部位 × 層切檔，命名 `{region}_{layer}.glb`（例如 `trunk_muscle.glb`）。每個結構是一個獨立節點，節點名稱＝結構 `id`。不匯出材質貼圖，顏色由網頁端依層指定。
6. **壓縮**：用 `@gltf-transform/cli` 做 Draco 壓縮與量化。產出 `assets/models/manifest.json`，內容為每個檔案的路徑、部位、層、位元組數、包含的結構 id 清單。
7. **名詞對照**：見 `docs/terminology.md`。產出 `data/structures.json`，需通過 `schemas/structure.schema.json`。
8. **驗證**：
    - `structures.json` 裡每個 `mesh` 都能在對應 glb 找到節點；每個 glb 節點都在 `structures.json` 中。
    - 總大小 ≤ 60 MB。
    - 產出驗證報告 `pipeline/report.md`（各檔大小、面數、未對照結構數）。

## 筋膜（階段 3）

- **筋膜殼**：以軀幹相鄰肌肉的表面為基礎，向外偏移 1–2 mm（模型單位依實際比例換算）產生殼面，再手工修整接縫。範圍見 `docs/fascia-lines.md`。屬 CC BY-SA 4.0 衍生物。
- **筋膜線**：在肌肉表面取錨點，以平滑曲線（Catmull-Rom）串接；錨點資料存 `data/fascia-lines.json`，網頁端即時生成管線幾何，不需匯出 glb。
