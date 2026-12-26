# gap-checker 專案規則

此為獨立的 GitHub Pages Web App。先讀共用庫 `../webapp-kit/AGENTS.md` 與相關章節（離線備援快照：[WEBAPP-RULES.md](docs/WEBAPP-RULES.md)）。使用繁體中文（台灣）溝通。

## 本專案特有規格與例外

- **產品類別**：通用型工具（非硬地區限定，公開清單不加 `data-region`）。
- **版本狀態**：目前為 `v001 · Beta` 試作版（`version.js` 維持嚴格格式 `const RELEASE = 'v001';`，頁首與說明內顯示 `v001 · Beta`）。轉正前須補齊完整 18 語系 UI 翻譯並通過 5 角色黑盒假人驗貨（Persona QA）。
- **Beta 語系範圍**：首版提供完整英文（`en`）與繁體中文（`zh-TW`）介面，其餘 16 語系暫時安全回退至英文 UI（`locales.js` 字典完整無缺鍵）；`tools/directory-names.json` 已填齊 18 語系簡短在地名稱。
- **隱私紅線**：拖放資料夾或選取檔案時**嚴禁**讀取任何檔案位元組或內容（禁用 `FileReader`、`file.text()`、`file.arrayBuffer()`），僅讀檔名與相對路徑。
- **分享按鈕位置（R053）**：純個人本機即時工具，分享按鈕收在「？」說明頁頂端，不放主頁。
- **全站意見箱連結**：保留「？」說明頁底部 `#feedback` 連結（精確前綴 `https://peterkuo.github.io/webApps/feedback/`），離線版 `offline.html` 同步保留並在 `tools/verify.mjs` 列入精確白名單。
- **GH 單線發布解耦**：本對話僅完成本機交付與 `main` 分支乾淨 commit；禁止個別執行 `gh repo create`、`git push` 或等待 `gh-throttle.mjs`，統一交由「GH 發布員」接手。

## 常用指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
