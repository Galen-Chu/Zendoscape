# AGENTS.md — Zendoscape 開發 agent 工作規則

## 你在做什麼

建置 Zendoscape：網頁版 3D 人體透視解剖檢視器。使用者是一位做意象動作訓練與經驗解剖學的個人學習者，主要在平板與筆電上使用，介面語言為繁體中文。

完整規格在 `docs/SA.md`。本檔只列你工作時必須遵守的規則。

## 已鎖定的決策（不得自行更改）

詳見 `docs/decisions.md`。重點：

1. 專案名稱：**Zendoscape**。
2. 純前端靜態網站＋PWA，**沒有後端、沒有帳號、沒有雲端同步**。
3. 技術棧：React＋TypeScript＋Vite、Three.js＋React Three Fiber（含 drei）、Zustand、IndexedDB、glb＋Draco。
4. 模型來源：Z-Anatomy（骨骼、肌肉、神經），對照 BodyParts3D 的 FMA 編號。筋膜自建，**從軀幹開始**。
5. 三層：`bone`、`muscle`、`fascia_nerve`（內含子層 `nerve`、`fascia_shell`、`fascia_line`）。
6. 肌肉**不做**隨動作即時變形；姿勢只做骨骼擺位，收縮以顏色表示。
7. 中文名詞：樂詞網為主，TA2 為對照鍵，缺漏時參考大陸審定版轉繁並標記來源。
8. 筋膜線：Anatomy Trains 線名為主，軀幹加入 Vleeming 吊帶；每條線帶實證等級。
9. 語音導引：先用瀏覽器 Web Speech API（`speechSynthesis`，`zh-TW`），音質不足再改預錄音檔。
10. 筆記：只存本機 IndexedDB，提供 JSON 匯出／匯入。
11. 授權：程式碼 MIT；模型資產與其衍生物 CC BY-SA 4.0。

## 授權規則（嚴格遵守）

- `assets/models/` 下的所有 glb，以及由 Z-Anatomy 網格衍生的任何幾何（包括自建筋膜殼），都屬 CC BY-SA 4.0，**不得**放進 MIT 授權的目錄或被宣稱為 MIT。
- 程式碼目錄（`apps/`、`pipeline/`）是 MIT。
- 新增任何第三方資料、模型、字型、音檔前，先在 `ATTRIBUTION.md` 登記來源與授權；授權不明的資源一律不用。
- 應用程式內要有「關於／來源」頁面，顯示 `ATTRIBUTION.md` 的內容。

## 工作方式

- 依 `docs/roadmap.md` 的階段順序工作。**未達到該階段的完成標準前，不開始下一階段**。
- 每個工作項目（T-xx）完成後：通過 `docs/acceptance-criteria.md` 中對應的驗收條件、更新 `CHANGELOG.md`、在 PR 描述中列出對應的 FR／NFR 編號。
- 結構的新增或修正**只改資料檔**（`data/*.json`），不改程式碼（NFR-09）。程式碼中不得硬寫結構名稱或編號。
- 解剖形狀以 BodyParts3D／Z-Anatomy 原始資料為準，不得為了好看而改動形狀（NFR-06）。減面、修破面可以，改形狀不行。
- 效能是首要限制：每個階段都要附上 `docs/roadmap.md` 指定裝置上的實測 fps 與載入時間。

## 何時停下來問人

遇到以下情況，先停下並向使用者說明，不要自行決定：

- 需要改動「已鎖定的決策」中的任何一項。
- 效能無法達到 NFR-01／NFR-02，且解法需要犧牲功能或解剖準確度。
- 發現 Z-Anatomy 或 BodyParts3D 的授權條款與本套件描述不同。
- 某結構在樂詞網、TA2、大陸審定版都查不到中文名，且無法判斷譯名。
- 需要新增本套件沒有列出的第三方服務或需要網路的功能。

## 程式碼慣例

- TypeScript `strict`；ESLint＋Prettier。
- 3D 相關邏輯放 `apps/web/src/scene/`，不要寫進 UI 元件。
- 狀態放 Zustand store，3D 場景只讀 store，不直接改 UI 狀態。
- 介面文字集中在 `apps/web/src/i18n/zh-TW.ts`，不要散落在元件中。
- Blender 腳本放 `pipeline/blender/`，以 `blender --background --python` 可重複執行；輸出必須可重現。
- 測試：資料檔以 JSON Schema（`schemas/`）驗證並納入 CI；核心邏輯（store、資料載入、搜尋）寫單元測試。

## 完成定義（每個工作項目）

- [ ] 對應的驗收條件全部通過
- [ ] 資料檔通過 schema 驗證
- [ ] 平板（iPad 或同級 Android 平板）與筆電各實測一次，記錄 fps
- [ ] `CHANGELOG.md` 已更新
- [ ] 沒有引入未登記於 `ATTRIBUTION.md` 的資源
