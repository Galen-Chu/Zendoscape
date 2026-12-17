# 中文解剖名詞標準與對照流程

中文名稱以國家教育研究院樂詞網為主，以 TA2 的英文與拉丁名稱作為對照鍵。

## 標準

| 標準 | 制定單位 | 文字 | 取得與授權 | 用法 | `name_zh_source` 值 |
| --- | --- | --- | --- | --- | --- |
| 人體解剖學英中對照名詞（樂詞網） | 國家教育研究院（台灣） | 繁體 | https://data.gov.tw/dataset/14549 ，CSV；政府資料開放授權條款第 1 版 | 主要中文名稱來源 | `naer` |
| Terminologia Anatomica 第二版（TA2） | FIPAT／IFAA | 拉丁文、英文 | https://fipat.library.dal.ca/TA2 ；名詞本身屬公眾領域，PDF 為 CC BY-ND 4.0 | 拉丁學名與英文名的依據 | — |
| 《人體解剖學名詞》第二版（2013） | 全國科學技術名詞審定委員會（中國） | 簡體 | 出版品 | 樂詞網缺漏時參考，轉繁 | `cnterm-converted` |
| 人工翻譯 | — | 繁體 | — | 以上都查不到時 | `manual` |

## 對照流程

1. 取得 BodyParts3D 的英文名（FMA 名稱）。
2. 對應到 TA2 的英文名與拉丁名，寫入 `name_en`、`name_la`。TA2 與 FMA 用詞不同時，`name_en` 用 TA2 的寫法，FMA 原名寫入 `name_en_fma`。
3. 以英文名查樂詞網 CSV（大小寫不分、忽略連字號與複數），找到即寫入 `name_zh`，`name_zh_source = "naer"`。
4. 查不到時，參考大陸審定版，以 OpenCC（`s2twp` 設定）轉繁後**人工確認用詞**，`name_zh_source = "cnterm-converted"`。
5. 都查不到時，列入 `pipeline/terms_todo.csv`，交由使用者決定；暫時以英文名顯示，`name_zh_source = "manual"`、`name_zh` 留空。
6. 左右側結構共用同一中文名，介面顯示時自動加上「左／右」前綴。

## 注意

- 同一英文名在樂詞網可能有多個中文譯名（以分號或頓號分隔），取第一個為 `name_zh`，其餘放 `aliases_zh` 供搜尋。
- 樂詞網 CSV 的實際欄位名稱，以下載當下的檔案為準。
- 在 `ATTRIBUTION.md` 標示樂詞網資料出處。
