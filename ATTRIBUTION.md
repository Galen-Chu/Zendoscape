# 來源標示（Attribution）

本檔同時顯示在應用程式的「關於／來源」頁。新增任何第三方資源前，先登記於此。

## 3D 模型（CC BY-SA 4.0，見 `assets/LICENSE`）

| 來源 | 授權 | 連結 | 用途 |
| --- | --- | --- | --- |
| Z-Anatomy | CC BY-SA 4.0 | https://github.com/Z-Anatomy/Models-of-human-anatomy | 骨骼、肌肉、神經模型（真實管線待執行） |
| BodyParts3D, © The Database Center for Life Science | CC BY 4.0（DBCLS 官方現行標示；舊檔註記 CC BY-SA 2.1 Japan） | https://dbarchive.biosciencedbc.jp/en/bodyparts3d/ | 原始網格、FMA 編號與階層 |
| Open 3D Model（Open 3D Anatomical Model for Education） | CC BY-SA | https://anatomytool.org/node/63903 | 比對與補缺（若有使用才保留此列） |
| 開發示意模型（本專案自建） | CC BY-SA 4.0 | `pipeline/dev/gen-dev-models.mjs` | 目前 repo 內的模型：決定論產生器做出的示意幾何（非真實解剖形狀，畫面已標示），將由 Z-Anatomy 衍生模型取代 |

## 名詞資料

| 來源 | 授權 | 連結 |
| --- | --- | --- |
| 國家教育研究院 人體解剖學英中對照名詞 | 政府資料開放授權條款－第 1 版 | https://data.gov.tw/dataset/14549 |
| FIPAT. Terminologia Anatomica. 2nd ed. 2019 | 名詞屬公眾領域；出版品 CC BY-ND 4.0 | https://fipat.library.dal.ca/TA2 |
| 全國科學技術名詞審定委員會《人體解剖學名詞》第二版（2013） | 參考用；轉繁後的名詞於資料中標記 `cnterm-converted` | — |

## 理論架構參考（筋膜線）

| 來源 | 說明 |
| --- | --- |
| Thomas W. Myers, *Anatomy Trains: Myofascial Meridians* | 肌筋膜經線的線名與走向 |
| Vleeming A. et al. (1995), The posterior layer of the thoracolumbar fascia | 肌筋膜吊帶 |
| Wilke J. et al. (2016), What Is Evidence-Based About Myofascial Chains, *Arch Phys Med Rehabil* 97:454–461 | 實證等級 |

## 程式套件（執行期）

| 套件 | 授權 | 用途 |
| --- | --- | --- |
| three.js | MIT | WebGL 渲染、glTF 載入、Draco 解碼器（wasm，MIT） |
| React / React DOM | MIT | UI 架構 |
| @react-three/fiber / @react-three/drei | MIT | React 綁定的 Three.js 場景與控制項 |
| zustand | MIT | 狀態管理 |
| marked | MIT | 關於頁 Markdown 渲染 |
| workbox（經 vite-plugin-pwa） | Apache-2.0（部分模組 MIT） | PWA service worker 與快取策略 |

開發期工具（Vite、Vitest、ESLint、Prettier、TypeScript、Playwright 等，皆 MIT/Apache-2.0）
完整清單見 `apps/web/package.json` 與鎖定檔；建置產物的授權清單將以 `license-checker` 產出附上。
