'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'gap-checker.language';
const prefsStorageKey = 'gap-checker.prefs';
const IS_BETA = true;

function displayVersion() {
  const base = typeof RELEASE === 'string' ? RELEASE : 'v001';
  return IS_BETA ? base + ' · Beta' : base;
}

const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
let toastTimer = 0;

function showToast(message, durationMs = 1800) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

function loadPrefs() {
  const defaults = { ignoreNoise: true, groupByDir: true, showFilenames: false, rangeStart: 'auto' };
  try {
    const raw = localStorage.getItem(prefsStorageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      ignoreNoise: typeof parsed.ignoreNoise === 'boolean' ? parsed.ignoreNoise : true,
      groupByDir: typeof parsed.groupByDir === 'boolean' ? parsed.groupByDir : true,
      showFilenames: typeof parsed.showFilenames === 'boolean' ? parsed.showFilenames : false,
      rangeStart: parsed.rangeStart === 'one' || parsed.rangeStart === 'zero' ? parsed.rangeStart : 'auto'
    };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs) {
  try { localStorage.setItem(prefsStorageKey, JSON.stringify(prefs)); } catch {}
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

const prefs = loadPrefs();
const state = {
  items: [],
  report: null,
  filter: 'all',
  showFilenames: prefs.showFilenames,
  rangeStart: prefs.rangeStart,
  pasteOpen: false
};

function hasActiveWork() {
  return state.items.length > 0 || (el('pasteArea')?.value || '').trim().length > 0;
}
window.hasActiveWork = hasActiveWork;

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function tdict() {
  return messages[currentLang()] || messages.en;
}

function fmt(template, vars = {}) {
  let s = String(template ?? '');
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', String(v));
  return s;
}

el('version').textContent = displayVersion();
if (el('activeVersion')) el('activeVersion').textContent = displayVersion();

language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function syncOptionControls() {
  el('optIgnoreNoise').checked = prefs.ignoreNoise;
  el('optGroupByDir').checked = prefs.groupByDir;
  el('optShowNames').checked = prefs.showFilenames;
  el('quickRange').value = state.rangeStart;
  el('modeTags').classList.toggle('is-active', !state.showFilenames);
  el('modeTags').setAttribute('aria-pressed', String(!state.showFilenames));
  el('modeNames').classList.toggle('is-active', state.showFilenames);
  el('modeNames').setAttribute('aria-pressed', String(state.showFilenames));
}

function translate() {
  const code = currentLang();
  const t = messages[code] || messages.en;
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle || 'Gap Checker';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    if (el(id)) el(id).setAttribute('aria-label', t[id]);
  }
  el('quickRange').setAttribute('aria-label', t.rangeStartLabel);
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key]) node.textContent = t[key];
  }
  for (const node of document.querySelectorAll('[data-placeholder]')) {
    const key = node.dataset.placeholder;
    if (t[key]) node.setAttribute('placeholder', t[key]);
  }
  el('version').textContent = displayVersion();
  if (el('activeVersion')) el('activeVersion').textContent = displayVersion();
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'gap-checker', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  if (state.report) renderReport();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

function h(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'dir' || k === 'open' || k === 'type') {
      if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, String(v));
    } else {
      node[k] = v;
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function runAnalysis() {
  if (!state.items.length) {
    state.report = null;
    el('resultsSection').hidden = true;
    el('emptyState').hidden = false;
    return;
  }
  state.report = GapEngine.analyzeFiles(state.items, {
    ignoreNoise: prefs.ignoreNoise,
    groupByDir: prefs.groupByDir,
    rangeStart: state.rangeStart
  });
  el('emptyState').hidden = true;
  el('resultsSection').hidden = false;
  renderReport();
}

function renderReport() {
  const r = state.report;
  const t = tdict();
  if (!r) return;

  el('statFiles').textContent = String(r.totalFiles);
  el('statGroups').textContent = fmt(t.groupsSub, { count: r.groupCount });

  el('statMissing').textContent = String(r.totalMissing);
  el('statMissing').classList.toggle('has-val', r.totalMissing > 0);
  el('statMissingSub').textContent = r.totalMissing > 0
    ? fmt(t.rangeSub, { count: r.groups.reduce((s, g) => s + g.missingRanges.length, 0) })
    : t.noneSub;

  el('statDuplicates').textContent = String(r.totalDuplicates);
  el('statDuplicates').classList.toggle('has-val', r.totalDuplicates > 0);
  el('statDupSub').textContent = r.totalDuplicates > 0
    ? fmt(t.dupSetsSub, { count: r.totalDuplicateSets })
    : t.noneSub;

  el('statOutliers').textContent = String(r.outlierCount);
  el('statOutliers').classList.toggle('has-val', r.outlierCount > 0);
  el('statOutlierSub').textContent = r.outlierCount > 0 ? t.checkSub : t.noneSub;

  for (const btn of document.querySelectorAll('.kpi-card')) {
    const active = btn.dataset.filter === state.filter;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }

  const noise = el('noiseNotice');
  if (r.ignoredNoiseCount > 0) {
    noise.hidden = false;
    noise.textContent = fmt(t.noiseIgnored, { count: r.ignoredNoiseCount });
  } else {
    noise.hidden = true;
    noise.textContent = '';
  }

  const list = el('resultsList');
  list.replaceChildren();

  let renderedAny = false;

  const groupsToShow = r.groups.filter(g => {
    if (state.filter === 'all') return true;
    if (state.filter === 'missing') return g.missingCount > 0;
    if (state.filter === 'duplicates') return g.duplicates.length > 0;
    return false;
  });

  for (const g of groupsToShow) {
    renderedAny = true;
    const isComplete = g.status === 'complete';
    const badges = [];
    if (g.missingCount > 0) badges.push(h('span', { class: 'badge badge-missing', text: fmt(t.badgeMissing, { count: g.missingCount }) }));
    if (g.duplicateCount > 0) badges.push(h('span', { class: 'badge badge-dup', text: fmt(t.badgeDup, { count: g.duplicateCount }) }));
    if (g.inconsistentPadding) badges.push(h('span', { class: 'badge badge-pad', text: t.badgePadding }));
    if (isComplete) badges.push(h('span', { class: 'badge badge-ok', text: t.badgeComplete }));

    const metaChildren = [
      h('span', { dir: 'ltr', text: g.rangeLabel }),
      h('span', { text: fmt(t.filesCount, { count: g.fileCount }) })
    ];
    if (g.dir) metaChildren.unshift(h('span', { dir: 'ltr', text: g.dir + '/' }));

    const bodyBlocks = [];
    if (g.missingRanges.length && (state.filter === 'all' || state.filter === 'missing')) {
      const chips = (state.showFilenames ? g.missingFilenameRanges : g.missingTags)
        .slice(0, 200)
        .map(txt => h('span', { class: 'chip', dir: 'ltr', text: txt }));
      if (g.missingRanges.length > 200) {
        chips.push(h('span', { class: 'detail-note', text: fmt(t.moreRanges, { count: g.missingRanges.length - 200 }) }));
      }
      bodyBlocks.push(h('div', { class: 'sub-block' }, [
        h('h4', { text: fmt(t.sectionMissing, { count: g.missingCount }) }),
        h('div', { class: 'chip-list' }, chips)
      ]));
    }

    if (g.duplicates.length && (state.filter === 'all' || state.filter === 'duplicates')) {
      const items = g.duplicates.map(d =>
        h('li', {}, [
          h('span', { dir: 'ltr', text: d.label + ' — ' + d.files.map(f => f.name).join(' / ') }),
          h('span', { class: 'detail-note', text: '×' + d.count })
        ])
      );
      bodyBlocks.push(h('div', { class: 'sub-block' }, [
        h('h4', { text: fmt(t.sectionDup, { count: g.duplicateCount }) }),
        h('ul', { class: 'detail-list' }, items)
      ]));
    }

    if (g.inconsistentPadding && state.filter === 'all') {
      const chips = g.paddingSamples.map(s =>
        h('span', { class: 'chip chip-pad', dir: 'ltr', text: s.name + ' → ' + s.expected })
      );
      bodyBlocks.push(h('div', { class: 'sub-block' }, [
        h('h4', { text: t.sectionPadding }),
        h('div', { class: 'chip-list' }, chips)
      ]));
    }

    if (!bodyBlocks.length) {
      bodyBlocks.push(h('p', { class: 'subtle', text: t.groupAllGood }));
    }

    const card = h('details', {
      class: 'group-card' + (isComplete ? ' is-complete' : ''),
      open: !isComplete
    }, [
      h('summary', {}, [
        h('div', { class: 'group-head' }, [
          h('span', { class: 'group-template', dir: 'ltr', text: g.template }),
          h('div', { class: 'group-meta' }, metaChildren)
        ]),
        h('div', { class: 'group-badges' }, badges)
      ]),
      h('div', { class: 'group-body' }, bodyBlocks)
    ]);

    list.append(card);
  }

  if (r.outliers.length && (state.filter === 'all' || state.filter === 'outliers')) {
    renderedAny = true;
    const outlierItems = r.outliers.map(o =>
      h('li', {}, [
        h('span', { dir: 'ltr', text: o.path }),
        h('span', { class: 'detail-note', text: o.reason === 'noNumber' ? t.reasonNoNum : t.reasonUnmatched })
      ])
    );
    list.append(h('details', { class: 'group-card', open: true }, [
      h('summary', {}, [
        h('div', { class: 'group-head' }, [
          h('span', { class: 'group-template', text: t.sectionOutliers }),
          h('div', { class: 'group-meta' }, [
            h('span', { text: fmt(t.filesCount, { count: r.outlierCount }) })
          ])
        ]),
        h('div', { class: 'group-badges' }, [
          h('span', { class: 'badge badge-pad', text: fmt(t.badgeOutlier, { count: r.outlierCount }) })
        ])
      ]),
      h('div', { class: 'group-body' }, [
        h('ul', { class: 'detail-list' }, outlierItems)
      ])
    ]));
  }

  if (!renderedAny) {
    const emptyMsg = state.filter === 'missing' ? t.filterNoMissing
      : state.filter === 'duplicates' ? t.filterNoDup
      : state.filter === 'outliers' ? t.filterNoOutlier
      : t.filterEmpty;
    list.append(h('div', { class: 'group-empty', text: emptyMsg }));
  }
}

function setItems(newItems, sourceHint) {
  state.items = Array.isArray(newItems) ? newItems : [];
  state.filter = 'all';
  runAnalysis();
  if (sourceHint && state.report) {
    showToast(fmt(tdict().toastScanned, { count: state.report.totalFiles }));
  }
}

// Read filenames only from dropped files and folders; never read file contents.
async function readEntryRecursively(entry, parentPath, out) {
  if (!entry) return;
  if (entry.isFile) {
    out.push(parentPath ? parentPath + '/' + entry.name : entry.name);
    return;
  }
  if (entry.isDirectory) {
    const nextPath = parentPath ? parentPath + '/' + entry.name : entry.name;
    const reader = entry.createReader();
    const readBatch = () => new Promise(resolve => {
      reader.readEntries(entries => resolve(entries || []), () => resolve([]));
    });
    let batch;
    do {
      batch = await readBatch();
      for (const child of batch) {
        await readEntryRecursively(child, nextPath, out);
      }
    } while (batch.length > 0);
  }
}

async function handleDrop(event) {
  event.preventDefault();
  el('dropZone').classList.remove('is-dragover');
  const dt = event.dataTransfer;
  if (!dt) return;

  const collected = [];
  if (dt.items && dt.items.length) {
    const entries = [];
    for (const item of dt.items) {
      if (item.kind !== 'file') continue;
      const entry = typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null;
      if (entry) entries.push(entry);
    }
    if (entries.length) {
      for (const entry of entries) {
        await readEntryRecursively(entry, '', collected);
      }
    }
  }

  if (!collected.length && dt.files && dt.files.length) {
    for (const file of dt.files) {
      collected.push(file.webkitRelativePath || file.name);
    }
  }

  if (collected.length) {
    el('pasteArea').value = '';
    setItems(collected, true);
  } else {
    const text = dt.getData('text/plain');
    if (text && text.trim()) {
      el('pasteArea').value = text;
      setPasteOpen(true);
      setItems(GapEngine.parseInputText(text), true);
    }
  }
}

function handleFileSelection(fileList) {
  const names = [];
  for (const file of fileList || []) {
    names.push(file.webkitRelativePath || file.name);
  }
  if (names.length) {
    el('pasteArea').value = '';
    setItems(names, true);
  }
}

function setPasteOpen(open) {
  state.pasteOpen = Boolean(open);
  el('pasteBox').hidden = !state.pasteOpen;
  el('togglePaste').setAttribute('aria-expanded', String(state.pasteOpen));
  if (state.pasteOpen) el('pasteArea').focus();
}

function buildTextReport() {
  const t = tdict();
  return GapEngine.formatReportText(state.report, {
    title: t.reportTitle,
    summary: t.reportSummary,
    missing: t.statMissing,
    duplicates: t.statDuplicates,
    outliers: t.sectionOutliers,
    paddingWarn: t.sectionPadding,
    complete: t.badgeComplete,
    none: t.reportNone,
    ignored: t.noiseIgnored
  }, { showFilenames: state.showFilenames });
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', filename);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextSafe(text, successMsg) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
      return true;
    }
  } catch {}
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (ok) {
      showToast(successMsg);
      return true;
    }
  } catch {}
  showToast(tdict().copyFailed);
  return false;
}

// Wire controls
el('help').onclick = () => dialog.showModal();
el('pickFolder').onclick = () => el('folderInput').click();
el('pickFiles').onclick = () => el('filesInput').click();

el('folderInput').onchange = e => {
  handleFileSelection(e.target.files);
  e.target.value = '';
};
el('filesInput').onchange = e => {
  handleFileSelection(e.target.files);
  e.target.value = '';
};

const dropZone = el('dropZone');
dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('is-dragover');
});
dropZone.addEventListener('dragleave', e => {
  if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('is-dragover');
});
dropZone.addEventListener('drop', handleDrop);

el('togglePaste').onclick = () => setPasteOpen(!state.pasteOpen);

let pasteTimer = 0;
el('pasteArea').addEventListener('input', () => {
  clearTimeout(pasteTimer);
  pasteTimer = setTimeout(() => {
    const raw = el('pasteArea').value;
    setItems(GapEngine.parseInputText(raw), false);
  }, 180);
});

el('applyPaste').onclick = () => {
  clearTimeout(pasteTimer);
  const raw = el('pasteArea').value;
  setItems(GapEngine.parseInputText(raw), true);
};

el('loadSample').onclick = () => {
  el('pasteArea').value = GapEngine.SAMPLE_LIST;
  setItems(GapEngine.parseInputText(GapEngine.SAMPLE_LIST), true);
};

for (const id of ['kpiAll', 'kpiMissing', 'kpiDuplicates', 'kpiOutliers']) {
  const btn = el(id);
  btn.onclick = () => {
    const next = btn.dataset.filter || 'all';
    state.filter = state.filter === next && next !== 'all' ? 'all' : next;
    renderReport();
  };
}

el('modeTags').onclick = () => {
  state.showFilenames = false;
  syncOptionControls();
  if (state.report) renderReport();
};

el('modeNames').onclick = () => {
  state.showFilenames = true;
  syncOptionControls();
  if (state.report) renderReport();
};

el('quickRange').onchange = () => {
  const val = el('quickRange').value;
  state.rangeStart = val === 'one' || val === 'zero' ? val : 'auto';
  prefs.rangeStart = state.rangeStart;
  savePrefs(prefs);
  runAnalysis();
};

el('copyReport').onclick = async () => {
  if (!state.report) return;
  await copyTextSafe(buildTextReport(), tdict().toastCopied);
};

el('exportTxt').onclick = () => {
  if (!state.report) return;
  downloadBlob(buildTextReport(), 'gap-checker-report.txt', 'text/plain;charset=utf-8');
  showToast(tdict().toastExportedTxt);
};

el('exportCsv').onclick = () => {
  if (!state.report) return;
  downloadBlob(GapEngine.formatReportCsv(state.report), 'gap-checker-report.csv', 'text/csv;charset=utf-8');
  showToast(tdict().toastExportedCsv);
};

el('clearAll').onclick = () => {
  clearTimeout(pasteTimer);
  el('pasteArea').value = '';
  state.items = [];
  state.report = null;
  state.filter = 'all';
  runAnalysis();
  showToast(tdict().toastCleared);
};

el('optIgnoreNoise').onchange = () => {
  prefs.ignoreNoise = el('optIgnoreNoise').checked;
  savePrefs(prefs);
  runAnalysis();
};

el('optGroupByDir').onchange = () => {
  prefs.groupByDir = el('optGroupByDir').checked;
  savePrefs(prefs);
  runAnalysis();
};

el('optShowNames').onchange = () => {
  prefs.showFilenames = el('optShowNames').checked;
  state.showFilenames = prefs.showFilenames;
  savePrefs(prefs);
  syncOptionControls();
  if (state.report) renderReport();
};

el('shareBtn').onclick = async () => {
  const t = tdict();
  const shareUrl = location.protocol === 'file:' ? 'https://peterkuo.github.io/gap-checker/' : location.href.split('#')[0];
  if (navigator.share) {
    try {
      await navigator.share({ title: t.appTitle, url: shareUrl });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  await copyTextSafe(shareUrl, t.toastShareCopied);
};

// Keep unused reference-safe state hooks clean
syncOptionControls();
translate();
