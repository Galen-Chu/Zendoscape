# 筋膜線理論架構與軀幹範圍

筋膜線以 Anatomy Trains（肌筋膜經線）的線名與走向為主架構，軀幹階段加入 Vleeming 的肌筋膜吊帶。每條線都帶實證等級，介面上要能看到，避免把假說當成解剖事實。

## 採用的架構

| 架構 | 提出者 | 內容 | 本專案用法 | 參考 |
| --- | --- | --- | --- | --- |
| Anatomy Trains 肌筋膜經線（中譯《解剖列車》） | Thomas W. Myers | 淺背線、淺前線、體側線、螺旋線、手臂線（4 條）、前／後功能線、深前線 | 主架構 | https://watch.anatomytrains.com/anatomy-trains-myofascial-meridians |
| 肌筋膜吊帶（slings） | Vleeming 等人（1995） | 以胸腰筋膜為核心的後斜吊帶、前斜吊帶、縱向吊帶 | 軀幹階段補充 | https://www.physio-pedia.com/Anatomy_Slings_and_Their_Relationship_to_Low_Back_Pain |
| 筋膜手法（Fascial Manipulation） | Luigi Stecco 等 | 肌筋膜單元、序列、對角線、螺旋；以點位描述 | 選用，之後的標記點圖層 | https://en.wikipedia.org/wiki/Fascial_Manipulation |
| 十二經筋 | 《黃帝內經・靈樞・經筋》 | 自四肢末端走向軀幹的十二條「筋」 | 選用，文化對照圖層 | — |

## 實證等級

依 Wilke 等人 2016 年的系統性回顧（Archives of Physical Medicine and Rehabilitation 97:454–461，https://www.anatomytrains.com/wp-content/uploads/2016/05/wilke-pdf.pdf ）。

| `evidence` 值 | 意義 | 適用的線 |
| --- | --- | --- |
| `strong` | 解剖研究有強證據支持其相連 | 淺背線、後功能線、前功能線 |
| `partial` | 部分連接有證據 | 其餘經該回顧檢視的線，依該回顧原文逐段標註 |
| `none` | 回顧中未找到證據 | 淺前線 |
| `not-reviewed` | 未經上述回顧檢視 | 手臂線、深前線、Vleeming 吊帶等（另附出處） |

開發時請讀原文，依「每一段連接」標註，而不是整條線一個等級。

## 軀幹階段（階段 3）範圍

**筋膜殼**
- 胸腰筋膜：後層、中層、前層
- 腹部筋膜與腹直肌鞘

**筋膜線（只做軀幹段，四肢段之後再延伸）**
- 淺背線、淺前線、體側線、螺旋線、前／後功能線、深前線
- Vleeming：後斜吊帶、前斜吊帶、縱向吊帶

## 資料格式

存於 `data/fascia-lines.json`，需通過 `schemas/fascia-line.schema.json`。每條線由依序排列的錨點組成；錨點以「結構 id ＋ 該結構表面的座標」表示，網頁端以 Catmull-Rom 曲線串接並生成管線幾何。

## 命名與公開

Anatomy Trains 是 Myers 著作與課程使用的名稱。個人使用沒有問題；若日後公開，介面用通稱「肌筋膜經線」，並在線的資訊面板與「關於／來源」頁註明出處。
