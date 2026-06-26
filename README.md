# Logseq Concept Bundle Exporter

[繁體中文](#繁體中文) | [English](#english)

## 繁體中文

Logseq Concept Bundle Exporter 是一個 Logseq 外掛，可以把目前頁面與相關連結脈絡匯出成適合 ChatGPT、Claude 或其他 LLM 使用的可追溯資料包。輸出格式支援 **Markdown** 與 **PDF**。

### 功能特色

- 從目前 Logseq 頁面開始建立概念資料包。
- 匯出根頁面內容與直接 backlinks。
- 為每個來源與區塊建立引用 ID，例如 `[S1]`、`[S2:B4]`。
- 可設定 token 預算，控制輸出大小。
- 可選擇是否包含 journal pages，並限制 journal 時間範圍。
- 可匯出 Markdown 或 PDF。
- PDF 匯出會盡量嵌入本機 graph assets 與遠端圖片。

### 安裝

從原始碼安裝：

```bash
npm install
npm run build
```

接著在 Logseq 中載入外掛：

1. 開啟 Logseq。
2. 前往 `Settings > Advanced`，啟用 `Developer Mode`。
3. 點選 `Load unpacked plugin`。
4. 選擇這個專案資料夾，也就是包含 `package.json` 的資料夾。

### 使用方式

1. 在 Logseq 開啟想要匯出的頁面。
2. 點選工具列中的下載圖示。
3. 設定匯出選項：
   - `Graph Depth`: `0` 只匯出目前頁面，`1` 匯出目前頁面與直接 backlinks。
   - `Budget`: 最大 token 預算。
   - `Include Journals`: 是否納入 journal pages。
   - `Export Mode`: 選擇超過預算的來源如何處理。
   - `Format`: Markdown 或 PDF。
4. 點選 `Export`。
5. 選擇儲存位置。

### 匯出模式

來源會依照 tier 與分數排序，再依 token 預算納入輸出。

| 模式 | 預算內來源 | 超過預算來源 |
| --- | --- | --- |
| Excerpts | 包含完整區塊內容 | 轉成簡短摘要 stub，若預算仍足夠就保留 |
| Full | 包含完整區塊內容 | 目前與 Excerpts 相同 |
| Abstract-only | 包含完整區塊內容 | 直接略過，不插入摘要 |

Token 估算目前使用 `字元數 / 4` 的簡化方式，實際 LLM token 數可能略有差異。

### PDF 與圖片

- 本機圖片會從 Logseq graph 的 `assets/` 資料夾解析並嵌入 PDF。
- 遠端圖片會盡量抓取並轉成 base64 嵌入。
- 若圖片無法載入，匯出會以 `[Image: alt text]` 佔位並繼續完成。
- 大型資料包或大量圖片可能需要較長渲染時間。

### 開發

```bash
npm install
npm run dev
npm run build
```

此專案目前沒有測試框架，主要驗證方式是 `npm run build`。

### 目前限制

- `Graph Depth 2` 的延伸遍歷尚未實作，目前行為等同於直接 backlinks 的匯出流程。
- token 估算是啟發式近似值，不是模型 tokenizer 的精準計算。
- PDF 遠端圖片可能受網路狀態或 CORS 限制影響。

### 作者與合作

作者：Mick Huang  
網站：[www.mickhuang.com](https://www.mickhuang.com)

如果你對 Logseq、知識管理、LLM 工作流或其他合作有想法，歡迎透過網站聯繫。

## English

Logseq Concept Bundle Exporter is a Logseq plugin that exports the current page and its linked context into a traceable bundle for ChatGPT, Claude, or other LLM workflows. It supports **Markdown** and **PDF** output.

### Features

- Build a concept bundle from the current Logseq page.
- Export root page content and direct backlinks.
- Add traceable source and block IDs such as `[S1]` and `[S2:B4]`.
- Control export size with a token budget.
- Include or exclude journal pages, with an optional journal time window.
- Export as Markdown or PDF.
- PDF export attempts to embed local graph assets and remote images.

### Installation

Install from source:

```bash
npm install
npm run build
```

Then load the plugin in Logseq:

1. Open Logseq.
2. Go to `Settings > Advanced` and enable `Developer Mode`.
3. Click `Load unpacked plugin`.
4. Select this project folder, the folder that contains `package.json`.

### Usage

1. Open the Logseq page you want to export.
2. Click the download icon in the toolbar.
3. Configure the export:
   - `Graph Depth`: `0` exports only the current page, `1` exports the current page and direct backlinks.
   - `Budget`: maximum token budget.
   - `Include Journals`: include or exclude journal pages.
   - `Export Mode`: choose how over-budget sources are handled.
   - `Format`: Markdown or PDF.
4. Click `Export`.
5. Choose where to save the file.

### Export Modes

Sources are ranked by tier and score, then included until the token budget is reached.

| Mode | Sources within budget | Sources over budget |
| --- | --- | --- |
| Excerpts | Full block content is included | Converted to a short stub abstract if it still fits |
| Full | Full block content is included | Currently behaves the same as Excerpts |
| Abstract-only | Full block content is included | Dropped entirely, with no stub inserted |

Token estimation currently uses a simple `characters / 4` heuristic. Actual LLM token counts may vary.

### PDF and Images

- Local images are resolved from the Logseq graph `assets/` folder and embedded in the PDF.
- Remote images are fetched and embedded as base64 when possible.
- If an image cannot be loaded, the export continues with an `[Image: alt text]` placeholder.
- Large bundles or image-heavy pages may take longer to render.

### Development

```bash
npm install
npm run dev
npm run build
```

No test framework is configured yet. `npm run build` is the primary verification step.

### Current Limitations

- Extended traversal for `Graph Depth 2` is not implemented yet. It currently follows the direct backlink export path.
- Token estimation is heuristic, not an exact model tokenizer count.
- Remote images in PDF exports may be affected by network conditions or CORS restrictions.

### Author and Collaboration

Author: Mick Huang  
Website: [www.mickhuang.com](https://www.mickhuang.com)

If you have ideas around Logseq, knowledge management, LLM workflows, or collaboration, feel free to reach out through the website.
