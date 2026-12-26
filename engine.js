'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.GapEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_SAFE_SEQ = BigInt(Number.MAX_SAFE_INTEGER);
  const MAX_EXPAND_ITEMS = 10000;
  const SYSTEM_NOISE_NAMES = new Set([
    '.ds_store',
    'thumbs.db',
    'desktop.ini',
    'icon\r',
    'ehthumbs.db',
    'ehthumbs_vista.db'
  ]);

  const SAMPLE_LIST = [
    'Comics/OnePiece_Ch001.cbz',
    'Comics/OnePiece_Ch002.cbz',
    'Comics/OnePiece_Ch004.cbz',
    'Comics/OnePiece_Ch005.cbz',
    'Comics/OnePiece_Ch005.cbz',
    'Comics/OnePiece_Ch006.cbz',
    'Comics/OnePiece_Ch011.cbz',
    'Comics/OnePiece_Ch12.cbz',
    'Comics/OnePiece_Ch013.cbz',
    'Comics/OnePiece_Ch014.cbz',
    'Comics/OnePiece_Ch016.cbz',
    'Comics/cover.jpg',
    'Comics/.DS_Store',
    'Photos/IMG_0101.jpg',
    'Photos/IMG_0102.jpg',
    'Photos/IMG_0103.jpg',
    'Photos/IMG_0106.jpg',
    'Photos/IMG_0107.jpg',
    'Photos/IMG_0108.jpg',
    'Photos/IMG_0108_edit.jpg',
    'Photos/IMG_0109.jpg',
    'Photos/IMG_0110.jpg',
    'Photos/Thumbs.db',
    'Invoices/INV-2026-0001.pdf',
    'Invoices/INV-2026-0002.pdf',
    'Invoices/INV-2026-0004.pdf',
    'Invoices/INV-2026-0005.pdf',
    'Invoices/INV-2026-0009.pdf',
    'Invoices/notes.txt'
  ].join('\n');

  function normalizePath(raw) {
    let s = String(raw ?? '').trim();
    if (!s) return '';
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      s = s.slice(1, -1).trim();
    }
    s = s.replaceAll('\\', '/').replace(/\/{2,}/g, '/');
    if (s.startsWith('./')) s = s.slice(2);
    if (s.endsWith('/')) return '';
    return s;
  }

  function splitPath(normalized) {
    const idx = normalized.lastIndexOf('/');
    if (idx === -1) return { dir: '', name: normalized };
    return { dir: normalized.slice(0, idx), name: normalized.slice(idx + 1) };
  }

  function splitExt(filename) {
    const dot = filename.lastIndexOf('.');
    if (dot <= 0) return { stem: filename, ext: '' };
    return { stem: filename.slice(0, dot), ext: filename.slice(dot) };
  }

  function isSystemNoise(name) {
    const lower = String(name ?? '').toLowerCase();
    if (SYSTEM_NOISE_NAMES.has(lower)) return true;
    if (lower.startsWith('._') && lower.length > 2) return true;
    return false;
  }

  function parseInputText(text) {
    const items = [];
    const lines = String(text ?? '').split(/\r?\n/);
    for (const line of lines) {
      const normalized = normalizePath(line);
      if (!normalized) continue;
      const { dir, name } = splitPath(normalized);
      if (!name) continue;
      items.push({ path: normalized, dir, name });
    }
    return items;
  }

  function normalizeEntries(entries) {
    const items = [];
    for (const entry of entries || []) {
      if (typeof entry === 'string') {
        const normalized = normalizePath(entry);
        if (!normalized) continue;
        const { dir, name } = splitPath(normalized);
        if (name) items.push({ path: normalized, dir, name });
      } else if (entry && typeof entry === 'object') {
        const raw = entry.path || (entry.dir ? entry.dir + '/' + entry.name : entry.name) || '';
        const normalized = normalizePath(raw);
        if (!normalized) continue;
        const { dir, name } = splitPath(normalized);
        if (name) items.push({ path: normalized, dir, name });
      }
    }
    return items;
  }

  function extractNumericTokens(stem) {
    const tokens = [];
    const re = /\d+/g;
    let match;
    while ((match = re.exec(stem)) !== null) {
      const raw = match[0];
      if (raw.length > 15) continue; // Skip long timestamps/hashes/IDs
      const value = BigInt(raw);
      if (value > MAX_SAFE_SEQ) continue;
      tokens.push({
        raw,
        start: match.index,
        end: match.index + raw.length,
        value: Number(value),
        width: raw.length,
        padded: raw.length > 1 && raw.startsWith('0')
      });
    }
    return tokens;
  }

  function makeTemplate(stem, ext, token) {
    const prefix = stem.slice(0, token.start);
    const suffix = stem.slice(token.end);
    return {
      key: prefix + '\u0000' + suffix + '\u0001' + ext.toLowerCase(),
      prefix,
      suffix,
      ext
    };
  }

  function padNumber(num, width, shouldPad) {
    const str = String(num);
    if (!shouldPad || width <= str.length) return str;
    return str.padStart(width, '0');
  }

  function formatDisplayTemplate(prefix, suffix, ext, width, shouldPad) {
    const placeholder = shouldPad && width > 1 ? '#'.repeat(width) : '#';
    return prefix + '{' + placeholder + '}' + suffix + ext;
  }

  function collapseRanges(sortedNumbers) {
    const ranges = [];
    if (!sortedNumbers.length) return ranges;
    let start = sortedNumbers[0];
    let end = start;
    for (let i = 1; i < sortedNumbers.length; i++) {
      const n = sortedNumbers[i];
      if (n === end + 1) {
        end = n;
      } else {
        ranges.push({ start, end, count: end - start + 1 });
        start = n;
        end = n;
      }
    }
    ranges.push({ start, end, count: end - start + 1 });
    return ranges;
  }

  function computeMissingRanges(uniqueSorted, rangeStart) {
    const ranges = [];
    let totalMissing = 0;
    if (!uniqueSorted.length) return { ranges, totalMissing };
    const first = uniqueSorted[0];
    const startFrom = rangeStart === 'zero' ? 0 : rangeStart === 'one' ? 1 : first;
    if (startFrom < first) {
      const count = first - startFrom;
      ranges.push({ start: startFrom, end: first - 1, count });
      totalMissing += count;
    }
    for (let i = 1; i < uniqueSorted.length; i++) {
      const prev = uniqueSorted[i - 1];
      const curr = uniqueSorted[i];
      if (curr > prev + 1) {
        const s = prev + 1;
        const e = curr - 1;
        const count = e - s + 1;
        ranges.push({ start: s, end: e, count });
        totalMissing += count;
      }
    }
    return { ranges, totalMissing };
  }

  function formatNumberTag(n, width, shouldPad) {
    return '#' + padNumber(n, width, shouldPad);
  }

  function formatRangeTag(range, width, shouldPad) {
    if (range.start === range.end) return formatNumberTag(range.start, width, shouldPad);
    return '#' + padNumber(range.start, width, shouldPad) + '–' + padNumber(range.end, width, shouldPad);
  }

  function formatRangeFilename(range, group) {
    const first = group.prefix + padNumber(range.start, group.padWidth, group.isPadded) + group.suffix + group.ext;
    if (range.start === range.end) return first;
    const last = group.prefix + padNumber(range.end, group.padWidth, group.isPadded) + group.suffix + group.ext;
    return first + '–' + last;
  }

  function expandRangeFilenames(ranges, group, limit = MAX_EXPAND_ITEMS) {
    const out = [];
    let truncated = false;
    for (const r of ranges) {
      for (let n = r.start; n <= r.end; n++) {
        if (out.length >= limit) {
          truncated = true;
          return { files: out, truncated };
        }
        out.push({
          number: n,
          label: formatNumberTag(n, group.padWidth, group.isPadded),
          filename: group.prefix + padNumber(n, group.padWidth, group.isPadded) + group.suffix + group.ext
        });
      }
    }
    return { files: out, truncated };
  }

  function buildClusterCandidates(bucketItems) {
    // Each item gets a candidate per numeric token in its stem.
    const candidates = new Map();
    for (let idx = 0; idx < bucketItems.length; idx++) {
      const item = bucketItems[idx];
      const tokens = item.tokens;
      for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
        const tok = tokens[tIdx];
        const tpl = makeTemplate(item.stem, item.ext, tok);
        let cand = candidates.get(tpl.key);
        if (!cand) {
          cand = {
            key: tpl.key,
            prefix: tpl.prefix,
            suffix: tpl.suffix,
            ext: tpl.ext,
            entries: [],
            distinctNumbers: new Set(),
            endDistanceSum: 0,
            tokenCount: tokens.length
          };
          candidates.set(tpl.key, cand);
        }
        cand.entries.push({ itemIdx: idx, token: tok, item });
        cand.distinctNumbers.add(tok.value);
        cand.endDistanceSum += item.stem.length - tok.end;
      }
    }
    return candidates;
  }

  function scoreCandidate(cand, remainingSet) {
    const activeEntries = [];
    const activeItems = new Set();
    const activeNumbers = new Set();
    let endAtTailBonus = 0;
    for (const e of cand.entries) {
      if (!remainingSet.has(e.itemIdx)) continue;
      activeEntries.push(e);
      activeItems.add(e.itemIdx);
      activeNumbers.add(e.token.value);
      if (e.token.end === e.item.stem.length) endAtTailBonus += 1;
    }
    const itemCount = activeItems.size;
    const distinctCount = activeNumbers.size;
    if (itemCount < 2) return null;
    // Prefer candidates covering more files, with varying sequence numbers, closer to stem end.
    const avgEndDist = activeEntries.reduce((sum, e) => sum + (e.item.stem.length - e.token.end), 0) / activeEntries.length;
    const tailRatio = endAtTailBonus / activeEntries.length;
    const hasVariation = distinctCount >= 2 ? 1 : 0;
    const score = (
      hasVariation * 1_000_000 +
      itemCount * 1_000 +
      distinctCount * 120 +
      tailRatio * 80 -
      avgEndDist * 0.5 +
      Math.min(cand.prefix.length + cand.suffix.length, 40) * 0.1
    );
    return { cand, activeEntries, activeItems, distinctCount, score };
  }

  function clusterBucket(dir, bucketItems) {
    const remaining = new Set(bucketItems.map((_, i) => i));
    const groups = [];
    const candidates = buildClusterCandidates(bucketItems);

    while (remaining.size >= 2) {
      let best = null;
      for (const cand of candidates.values()) {
        const scored = scoreCandidate(cand, remaining);
        if (!scored) continue;
        // Skip constant-number buckets (e.g., all share "2026" or "S01") if no variation
        if (scored.distinctCount < 2) continue;
        if (!best || scored.score > best.score ||
            (scored.score === best.score && scored.cand.key.localeCompare(best.cand.key) < 0)) {
          best = scored;
        }
      }
      if (!best) break;

      const entries = best.activeEntries;
      for (const itemIdx of best.activeItems) remaining.delete(itemIdx);
      groups.push({
        dir,
        prefix: best.cand.prefix,
        suffix: best.cand.suffix,
        ext: best.cand.ext,
        entries
      });
    }

    // Handle remaining exact-duplicate filenames that share the exact same number (e.g., two copies of INV_001.pdf)
    const exactDupMap = new Map();
    const outliers = [];
    for (const itemIdx of remaining) {
      const item = bucketItems[itemIdx];
      if (!item.tokens.length) {
        outliers.push({ ...item, reason: 'noNumber' });
        continue;
      }
      const key = item.name.toLowerCase();
      if (!exactDupMap.has(key)) exactDupMap.set(key, []);
      exactDupMap.get(key).push(itemIdx);
    }

    for (const idxs of exactDupMap.values()) {
      if (idxs.length >= 2) {
        const item = bucketItems[idxs[0]];
        const tok = item.tokens[item.tokens.length - 1];
        groups.push({
          dir,
          prefix: item.stem.slice(0, tok.start),
          suffix: item.stem.slice(tok.end),
          ext: item.ext,
          entries: idxs.map(i => ({ itemIdx: i, token: bucketItems[i].tokens[bucketItems[i].tokens.length - 1], item: bucketItems[i] }))
        });
      } else {
        const item = bucketItems[idxs[0]];
        outliers.push({ ...item, reason: 'unmatched' });
      }
    }

    return { groups, outliers };
  }

  function detectPadding(entries) {
    const paddedCounts = new Map();
    let paddedTotal = 0;
    let unpaddedShort = 0;
    const widths = new Set();

    for (const e of entries) {
      widths.add(e.token.width);
      if (e.token.padded) {
        paddedTotal++;
        paddedCounts.set(e.token.width, (paddedCounts.get(e.token.width) || 0) + 1);
      } else if (e.token.value < 10 || (e.token.value < 100 && [...paddedCounts.keys()].some(w => w >= 3))) {
        unpaddedShort++;
      }
    }

    let dominantWidth = 0;
    let dominantFreq = -1;
    for (const [w, freq] of paddedCounts.entries()) {
      if (freq > dominantFreq || (freq === dominantFreq && w > dominantWidth)) {
        dominantWidth = w;
        dominantFreq = freq;
      }
    }

    const isPadded = paddedTotal > 0;
    const padWidth = isPadded ? dominantWidth : 1;
    let inconsistentPadding = false;

    if (isPadded) {
      for (const e of entries) {
        const expected = padNumber(e.token.value, padWidth, true);
        if (e.token.raw !== expected) {
          inconsistentPadding = true;
          break;
        }
      }
    } else if (unpaddedShort > 0 && widths.size > 1) {
      inconsistentPadding = false;
    }

    const paddingSamples = inconsistentPadding
      ? entries
          .filter(e => e.token.raw !== padNumber(e.token.value, padWidth, true))
          .map(e => ({ name: e.item.name, path: e.item.path, raw: e.token.raw, expected: padNumber(e.token.value, padWidth, true) }))
          .slice(0, 20)
      : [];

    return { isPadded, padWidth, inconsistentPadding, paddingSamples };
  }

  function analyzeFiles(rawInput, options = {}) {
    const ignoreNoise = options.ignoreNoise !== false;
    const groupByDir = options.groupByDir !== false;
    const rangeStart = options.rangeStart === 'one' || options.rangeStart === 'zero' ? options.rangeStart : 'auto';
    const overrideStarts = options.overrideStarts && typeof options.overrideStarts === 'object' ? options.overrideStarts : {};

    const parsed = typeof rawInput === 'string' ? parseInputText(rawInput) : normalizeEntries(rawInput);
    const ignoredNoise = [];
    const active = [];

    for (const item of parsed) {
      if (ignoreNoise && isSystemNoise(item.name)) {
        ignoredNoise.push(item);
        continue;
      }
      const { stem, ext } = splitExt(item.name);
      const tokens = extractNumericTokens(stem);
      active.push({ ...item, stem, ext, tokens });
    }

    // Group items into directory + extension buckets for clustering
    const buckets = new Map();
    for (const item of active) {
      const scopeDir = groupByDir ? item.dir : '';
      const bucketKey = scopeDir + '\u0002' + item.ext.toLowerCase();
      let list = buckets.get(bucketKey);
      if (!list) {
        list = { dir: scopeDir, items: [] };
        buckets.set(bucketKey, list);
      }
      list.items.push(item);
    }

    const groups = [];
    const outliers = [];

    for (const bucket of buckets.values()) {
      const res = clusterBucket(bucket.dir, bucket.items);
      for (const rawGroup of res.groups) {
        const numberBuckets = new Map();
        for (const e of rawGroup.entries) {
          const v = e.token.value;
          if (!numberBuckets.has(v)) numberBuckets.set(v, []);
          numberBuckets.get(v).push(e.item);
        }

        const sortedNumbers = [...numberBuckets.keys()].sort((a, b) => a - b);
        const padding = detectPadding(rawGroup.entries);
        const groupId = (rawGroup.dir ? rawGroup.dir + '/' : '') +
          formatDisplayTemplate(rawGroup.prefix, rawGroup.suffix, rawGroup.ext, padding.padWidth, padding.isPadded);

        const effectiveStart = overrideStarts[groupId] || rangeStart;
        const { ranges: missingRanges, totalMissing } = computeMissingRanges(sortedNumbers, effectiveStart);

        const duplicates = [];
        let duplicateExtraCount = 0;
        for (const n of sortedNumbers) {
          const files = numberBuckets.get(n);
          if (files.length > 1) {
            duplicateExtraCount += files.length - 1;
            duplicates.push({
              number: n,
              label: formatNumberTag(n, padding.padWidth, padding.isPadded),
              count: files.length,
              files: files.map(f => ({ name: f.name, path: f.path, dir: f.dir }))
            });
          }
        }

        const minNum = sortedNumbers[0];
        const maxNum = sortedNumbers[sortedNumbers.length - 1];
        const spanStart = effectiveStart === 'zero' ? Math.min(0, minNum) : effectiveStart === 'one' ? Math.min(1, minNum) : minNum;
        const expectedCount = maxNum - spanStart + 1;
        const uniqueCount = sortedNumbers.length;

        const group = {
          id: groupId,
          dir: rawGroup.dir,
          prefix: rawGroup.prefix,
          suffix: rawGroup.suffix,
          ext: rawGroup.ext,
          template: formatDisplayTemplate(rawGroup.prefix, rawGroup.suffix, rawGroup.ext, padding.padWidth, padding.isPadded),
          isPadded: padding.isPadded,
          padWidth: padding.padWidth,
          inconsistentPadding: padding.inconsistentPadding,
          paddingSamples: padding.paddingSamples,
          fileCount: rawGroup.entries.length,
          uniqueCount,
          min: minNum,
          max: maxNum,
          spanStart,
          expectedCount,
          rangeStartUsed: effectiveStart,
          rangeLabel: formatRangeTag({ start: spanStart, end: maxNum, count: expectedCount }, padding.padWidth, padding.isPadded),
          missingRanges,
          missingCount: totalMissing,
          missingTags: missingRanges.map(r => formatRangeTag(r, padding.padWidth, padding.isPadded)),
          missingFilenameRanges: missingRanges.map(r => formatRangeFilename(r, {
            prefix: rawGroup.prefix,
            suffix: rawGroup.suffix,
            ext: rawGroup.ext,
            padWidth: padding.padWidth,
            isPadded: padding.isPadded
          })),
          duplicates,
          duplicateCount: duplicateExtraCount,
          status: (totalMissing > 0 || duplicateExtraCount > 0 || padding.inconsistentPadding) ? 'issues' : 'complete'
        };
        groups.push(group);
      }

      for (const o of res.outliers) {
        outliers.push({
          name: o.name,
          path: o.path,
          dir: o.dir,
          reason: o.reason
        });
      }
    }

    // Sort groups: issues first, then alphabetical by id
    groups.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'issues' ? -1 : 1;
      if (a.missingCount !== b.missingCount) return b.missingCount - a.missingCount;
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    });

    outliers.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));

    const totalMissing = groups.reduce((s, g) => s + g.missingCount, 0);
    const totalDuplicates = groups.reduce((s, g) => s + g.duplicateCount, 0);
    const totalDuplicateSets = groups.reduce((s, g) => s + g.duplicates.length, 0);
    const paddingWarningGroups = groups.filter(g => g.inconsistentPadding).length;

    return {
      totalRaw: parsed.length,
      totalFiles: active.length,
      ignoredNoiseCount: ignoredNoise.length,
      ignoredNoise: ignoredNoise.map(i => i.path),
      groupCount: groups.length,
      totalMissing,
      totalDuplicates,
      totalDuplicateSets,
      outlierCount: outliers.length,
      paddingWarningGroups,
      groups,
      outliers
    };
  }

  function escapeCsvCell(value) {
    let s = String(value ?? '');
    // Guard against spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replaceAll('"', '""') + '"';
    return s;
  }

  function formatReportText(report, labels = {}, opts = {}) {
    const showFilenames = Boolean(opts.showFilenames);
    const L = {
      title: labels.title || 'File Sequence Gap Report',
      summary: labels.summary || 'Files: {files} | Groups: {groups} | Missing: {missing} | Duplicates: {dups} | Unmatched: {outliers}',
      missing: labels.missing || 'Missing',
      duplicates: labels.duplicates || 'Duplicates',
      outliers: labels.outliers || 'Unmatched / Non-sequential',
      paddingWarn: labels.paddingWarn || 'Inconsistent zero-padding',
      complete: labels.complete || 'Complete (no gaps or duplicates)',
      none: labels.none || 'No issues found.',
      ignored: labels.ignored || 'Ignored system files: {count}'
    };

    const lines = [
      L.title,
      L.summary
        .replace('{files}', String(report.totalFiles))
        .replace('{groups}', String(report.groupCount))
        .replace('{missing}', String(report.totalMissing))
        .replace('{dups}', String(report.totalDuplicates))
        .replace('{outliers}', String(report.outlierCount))
    ];
    if (report.ignoredNoiseCount > 0) {
      lines.push(L.ignored.replace('{count}', String(report.ignoredNoiseCount)));
    }
    lines.push('');

    if (!report.totalMissing && !report.totalDuplicates && !report.outlierCount && !report.paddingWarningGroups) {
      lines.push(L.none);
      return lines.join('\n');
    }

    for (const g of report.groups) {
      const header = (g.dir ? g.dir + '/' : '') + g.template + ' (' + g.rangeLabel + ', ' + g.fileCount + ' files)';
      lines.push('[' + header + ']');
      if (g.status === 'complete') {
        lines.push('  ' + L.complete);
      } else {
        if (g.missingRanges.length) {
          const items = showFilenames ? g.missingFilenameRanges : g.missingTags;
          lines.push('  ' + L.missing + ' (' + g.missingCount + '): ' + items.join(', '));
        }
        if (g.duplicates.length) {
          const dupStr = g.duplicates.map(d => d.label + ' ×' + d.count + ' [' + d.files.map(f => f.name).join(' / ') + ']').join(', ');
          lines.push('  ' + L.duplicates + ' (' + g.duplicateCount + '): ' + dupStr);
        }
        if (g.inconsistentPadding) {
          const sampleStr = g.paddingSamples.slice(0, 5).map(s => s.name + ' -> ' + s.expected).join(', ');
          lines.push('  ' + L.paddingWarn + ': ' + sampleStr);
        }
      }
      lines.push('');
    }

    if (report.outliers.length) {
      lines.push('[' + L.outliers + ' (' + report.outliers.length + ')]');
      for (const o of report.outliers) {
        lines.push('  - ' + o.path);
      }
    }

    return lines.join('\n').trimEnd() + '\n';
  }

  function formatReportCsv(report) {
    const rows = [['Group', 'Folder', 'Type', 'RangeOrNumber', 'Count', 'FileName', 'Note']];
    for (const g of report.groups) {
      for (let i = 0; i < g.missingRanges.length; i++) {
        const r = g.missingRanges[i];
        rows.push([
          g.template,
          g.dir,
          'missing',
          g.missingTags[i],
          String(r.count),
          g.missingFilenameRanges[i],
          r.count > 1 ? 'range' : 'single'
        ]);
      }
      for (const d of g.duplicates) {
        rows.push([
          g.template,
          g.dir,
          'duplicate',
          d.label,
          String(d.count),
          d.files.map(f => f.name).join(' | '),
          'extra:' + (d.count - 1)
        ]);
      }
      for (const s of g.paddingSamples) {
        rows.push([
          g.template,
          g.dir,
          'padding',
          s.raw,
          '1',
          s.name,
          'expected:' + s.expected
        ]);
      }
    }
    for (const o of report.outliers) {
      rows.push([
        '',
        o.dir,
        'unmatched',
        '',
        '1',
        o.name,
        o.reason
      ]);
    }
    return '\uFEFF' + rows.map(row => row.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
  }

  return {
    SAMPLE_LIST,
    MAX_EXPAND_ITEMS,
    normalizePath,
    splitPath,
    splitExt,
    isSystemNoise,
    parseInputText,
    extractNumericTokens,
    collapseRanges,
    formatNumberTag,
    formatRangeTag,
    formatRangeFilename,
    expandRangeFilenames,
    analyzeFiles,
    formatReportText,
    formatReportCsv
  };
});
