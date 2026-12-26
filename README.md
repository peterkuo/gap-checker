# Gap Checker

A local, offline-ready web app for detecting missing, duplicate, and non-sequential file numbers from folders, multi-file selections, or pasted filename lists.

- Live app: https://peterkuo.github.io/gap-checker/ (pending initial GitHub Pages publication)
- Directory: https://peterkuo.github.io/webApps/
- Source: https://github.com/peterkuo/gap-checker

## Features

- Drop entire folders (including subfolders) or multiple files — **filenames only, never reads file contents, zero uploads**.
- Paste filename or path lists directly with live updates.
- Automatically clusters multiple prefix and zero-padding sequence patterns (e.g., comics, camera photos, invoices, TV episodes like `S01E01.mkv`).
- Collapses consecutive missing numbers into compact ranges (e.g., `#042`, `#105–108`) with O(n log n) range arithmetic so even huge gaps never freeze the browser.
- Flags duplicate sequence numbers, inconsistent zero-padding, and unmatched / non-sequential files separately.
- Optional system noise filtering (`.DS_Store`, `Thumbs.db`, `desktop.ini`, `._*`), per-subfolder grouping toggle, and start-from-min / 1 / 0 selector.
- One-click copy, TXT export, and UTF-8 BOM CSV export (with spreadsheet formula-injection protection).
- Includes a one-click sample list to preview detection instantly.
- Works fully offline as an installed web app or standalone downloadable `offline.html`.

## Privacy

All processing happens entirely in your browser. Dropped folders and files are inspected by filename only; contents are never opened or uploaded. Local preferences are stored only in `localStorage`. On the official GitHub Pages URL, a privacy-friendly GoatCounter pixel counts online page views with a fixed path and title only (no parameters, filenames, or user input).

## Languages

`v001 · Beta` provides full English (`en`) and Traditional Chinese (`zh-TW`) UI with automatic English fallback for the other 16 selector entries. All 18 localized public directory names are configured in `tools/directory-names.json`.

## Development

Requires Node.js 22.15+ (or 24.x) and Git:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## License

MIT License — © 2026 TaiOne.
