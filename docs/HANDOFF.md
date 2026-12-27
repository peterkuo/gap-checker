# gap-checker 接手紀錄

> 狀態：**已完成本機交付與驗收，待 GH 發布員統一建倉發布**（`v001 · Beta`，本機 `main` 分支，尚無遠端儲存庫）。

## 目標與使用情境

- 獨立純靜態 Web App「檔案缺號檢查器（File Sequence Gap Checker，`gap-checker`）」，解決下載數千集漫畫、連號相片、發票／劇集序號時難以肉眼查出漏號與重號的痛點。
- 支援拖放整個資料夾（含子資料夾，迴圈讀完 `readEntries()`）、拖放／選取多檔、或貼上檔名清單，自動偵測多組前綴與補零流水號模式，毫秒計算並摺疊缺號區間（如 `#042`、`#105–108`），同步標出重複編號、補零不一致與非連號異常檔名，支援一鍵複製及匯出 TXT / CSV（UTF-8 BOM + CSV 公式注入防護），並內建一鍵載入範例清單。
- 通用型工具（非硬地區限定，無 `data-region`），全裝置適用（桌機拖放為主，手機支援多檔選取與貼上清單，按鈕 ≥ 44×44px）。

## 施工前查核與適用條件

- 查核日期：2026-12-26。已唯讀檢視 `C:\projects\webApp\AGENTS.md`、`webapp-kit/AGENTS.md`、`webapp-kit/START.md`、`webapp-kit/publishing.md`、`webapp-kit/languages.md`、`webapp-kit/docs/TASTE.md`。
- 使用者明確授權全自動本機建置、驗收、`git commit`、登記 Local 清單、釋放鎖與對話自動歸檔，並要求嚴守新 App 首發 GH 單線解耦（不建倉、不推送、不啟用 Pages、不排隊 `gh-throttle`）。
- 分享按鈕依 R053 收在「？」說明頁頂端；「？」底部保留低調 `#feedback` 許願箱連結（`?app=gap-checker&v=v001&lang=...`）。
- Beta 標記：`v001 · Beta`（`version.js` 維持 `const RELEASE = 'v001';`）；首版提供完整 `en` 與 `zh-TW` 介面，其餘 16 語系安全回退英文 UI；`tools/directory-names.json` 已填齊 18 語系簡短在地名稱。

## 檔案分工、資料保存、版本與快取機制

- `index.html`：語意化主頁與「？」說明／設定 Dialog，保留 `<!-- web:head -->`、`<!-- web:install -->`、`#feedback` 與 `by TaiOne` 同列純文字署名。
- `style.css`：無印良品紙白＋深森綠文書美學、`--top-gap` 安全區、等寬數字防抖動、桌機與手機 RWD、RTL 相容、高對比 AA。
- `engine.js`：無依賴純演算法模組（路徑正規化、多組前綴＋補零模式推論、O(n log n) 區間摺疊、超大間距防 OOM、重複編號／補零提示／異常檔名、系統雜訊過濾、TXT／CSV 匯出與 CSV 公式防護、範例資料）。
- `app.js`：拖放資料夾遞迴（僅讀檔名，禁用 `FileReader` / `.text()` / `.arrayBuffer()`）、多檔選取、貼上防抖、結果篩選、複製／匯出下載、設定持久化（`gap-checker.prefs` 與 `gap-checker.language`，含損毀 JSON 容錯）。
- `locales.js`：18 語系完整字典無缺鍵（`en`、`zh-TW` 完整翻譯，其餘 16 語系基礎字典保留並回退英文產品文案）。
- `sw.js`：已納入 `./engine.js`，維持瀏覽器自動查版與主畫面手動更新快取隔離。
- `tools/icons.mjs`：客製深森綠幾何圖示（三條連號橫條＋中央缺號暖色圓點），已產生 `icons/app-180.png`、`192.png`、`512.png`。
- `offline.html`：由 `tools/offline.mjs` 建置，含內嵌 JS/CSS/LICENSE 與 `#feedback` 連結，零外部 CDN。

## 單檔離線版產生與驗收、授權和素材來源

- 授權：MIT License（© 2026 TaiOne），無第三方執行期套件或外部字型／CDN；圖示由 `tools/icons.mjs` 程式繪製。
- `offline.html` 與來源同步，`tools/verify.mjs` 僅放行精確前綴 `https://peterkuo.github.io/webApps/feedback/`。
- `site.js` 統計端點保留 `https://taione.goatcounter.com/count?p=/gap-checker/&t=gap-checker&rnd=...`，僅正式站連線可見時觸發一次。

## 共用測試清單與 GH 公開目錄狀態

- `tools/directory-names.json`：已填齊 18 語系簡短在地名稱並通過 `validateDirectoryNames()`。
- Local `catalog.mjs --add gap-checker`：於本次交付完成登記。
- GitHub 儲存庫／Pages／`webApps` 公開目錄：**尚未建立／未發布**，待「GH 發布員」單線排隊接手：
  - 預期儲存庫：`peterkuo/gap-checker`（公開）
  - 預期分支／Pages 來源：`main` 根目錄
  - 預期正式網址：`https://peterkuo.github.io/gap-checker/`
  - 英文 About：`Local, offline-ready file sequence gap checker to spot missing, duplicate, and non-sequential file numbers.`
  - 公開清單標記：低調 `Beta` 標籤，無 `data-region`（通用型工具）

## 本機預覽、測試與驗收指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs gap-checker
node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs gap-checker
node tools/preview.mjs
```

## 已測項目與結果、待辦

- `node tools/prepare-preview.mjs`：PASS（`Preview v001`，`offline.html` 與來源同步）。
- `node --test tools/verify.mjs`：PASS（23/23，0 fail，0 skipped；含 18 語 `directory-names.json`、離線單檔 `#feedback` 白名單與 `GapEngine` 演算法／CSV 注入防護測試）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs gap-checker`：PASS（0 error(s), 0 warn(s)）。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs gap-checker --wait 120`：PASS（5/5 gates）。
- 無頭 Edge CDP E2E 驗證（含 `concurrency-gate`）：PASS（頁首 `v001 · Beta` 與 `by TaiOne`、範例載入精準 27 檔／12 缺號／1 重複／3 異常、摺疊區間 `#007–010`/`#0104–0105`/`#0006–0008`、建議檔名切換、KPI 篩選、TXT/CSV/複製、「？」分享／`#feedback`／`activeVersion`、`zh-TW`／`de`／`ar` RTL、`1280x800` 與 `390x844` 零溢位與全部可見按鈕 ≥ 44px＋Hit-Test、貼上／清空、`file://` 實開 `offline.html`，0 errors）。
- 待實機驗收：iOS / iPadOS Safari 與 Android Chrome 加入主畫面、頂端安全區清晰度、拖放含超過 100 檔多層子資料夾。
- 轉正前待辦：補齊其餘 16 語系完整產品 UI 翻譯、通過 5 角色黑盒假人驗貨（Persona QA）、移除 `Beta` 標記並編下一版 `v002`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T15:16:29.888Z
- **GitHub 儲存庫**：https://github.com/peterkuo/gap-checker（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/gap-checker/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs gap-checker --sync --queue` 投遞至 `webApps` 待合批收錄。

- 2026-12-27 (v002): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
