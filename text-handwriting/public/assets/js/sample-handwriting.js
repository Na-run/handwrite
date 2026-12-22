/* ============================================================
 * sample-handwriting.js
 *
 * Builds a "My handwriting" font from a photo / scan / PDF of text you have
 * already written, when you also type that text. Letters are matched to the
 * typed characters in reading order, so it needs NEAT PRINT handwriting with
 * visible gaps between letters. Joined-up cursive cannot be split into
 * letters in the browser; the extractor says so instead of guessing.
 * ============================================================ */

import {
  TEMPLATE_CHARS, median,
  warpToGray, normalizeBackground, labelComponents, extractInk, buildStore,
} from './glyph-utils.js';

const DESCENDERS = new Set([...'gjpqy,;()/@']);

/* ---------- lines (horizontal projection) ---------- */
function segmentLines(rowInk, h, minLineHeight) {
  const lines = [];
  let inLine = false, start = 0;
  for (let y = 0; y < h; y++) {
    const isInk = rowInk[y] > 1;
    if (isInk && !inLine) { inLine = true; start = y; }
    else if (!isInk && inLine) {
      inLine = false;
      if (y - start >= minLineHeight) lines.push({ top: start, bottom: y - 1 });
    }
  }
  if (inLine && h - start >= minLineHeight) lines.push({ top: start, bottom: h - 1 });

  // Merge slivers split off by i/j dots or descenders touching the next line.
  if (lines.length >= 2) {
    const med = median(lines.map((l) => l.bottom - l.top + 1));
    const merged = [lines[0]];
    for (let i = 1; i < lines.length; i++) {
      const prev = merged[merged.length - 1], cur = lines[i];
      const gap = cur.top - prev.bottom - 1;
      const curH = cur.bottom - cur.top + 1;
      if (gap < med * 0.25 || curH < med * 0.3) prev.bottom = cur.bottom;
      else merged.push(cur);
    }
    return merged;
  }
  return lines;
}

/* ---------- letters in one line (connected components -> x-spans) ---------- */
function segmentLetters(norm, W, line, threshold) {
  const lh = line.bottom - line.top + 1;
  const mask = new Uint8Array(W * lh);
  for (let y = 0; y < lh; y++) {
    const row = (line.top + y) * W;
    for (let x = 0; x < W; x++) mask[y * W + x] = norm[row + x] < threshold ? 1 : 0;
  }
  const { comps } = labelComponents(mask, W, lh);
  const real = comps.filter((c) => c.area >= 8).sort((a, b) => a.minX - b.minX);

  // Merge components whose x-ranges overlap (i-dot over its stem, : ; = etc).
  const spans = [];
  for (const c of real) {
    const last = spans[spans.length - 1];
    if (last && c.minX <= last.right + 1) {
      last.right = Math.max(last.right, c.maxX);
      last.left = Math.min(last.left, c.minX);
    } else {
      spans.push({ left: c.minX, right: c.maxX });
    }
  }
  return spans;
}

/** Column with the least ink near the middle of a span (to split touching letters). */
function splitSpan(norm, W, line, span, threshold, parts) {
  const out = [];
  let left = span.left;
  const width = span.right - span.left + 1;
  for (let p = 1; p < parts; p++) {
    const target = span.left + (width * p) / parts;
    const lo = Math.max(left + 3, Math.round(target - width / parts * 0.3));
    const hi = Math.min(span.right - 3, Math.round(target + width / parts * 0.3));
    let bestX = Math.round(target), bestInk = Infinity;
    for (let x = lo; x <= hi; x++) {
      let ink = 0;
      for (let y = line.top; y <= line.bottom; y++) if (norm[y * W + x] < threshold) ink++;
      if (ink < bestInk) { bestInk = ink; bestX = x; }
    }
    out.push({ left, right: bestX - 1 });
    left = bestX;
  }
  out.push({ left, right: span.right });
  return out;
}

/** Bring the number of spans in line with the number of typed characters. */
function reconcile(norm, W, line, spans, expected, threshold) {
  spans = spans.map((s) => ({ ...s }));
  const tolerance = Math.max(1, Math.round(expected * 0.2));
  if (Math.abs(spans.length - expected) > tolerance) return null;

  // Too many: merge the pair with the smallest gap (broken strokes).
  while (spans.length > expected) {
    let idx = 0, gap = Infinity;
    for (let i = 0; i < spans.length - 1; i++) {
      const g = spans[i + 1].left - spans[i].right;
      if (g < gap) { gap = g; idx = i; }
    }
    spans.splice(idx, 2, { left: spans[idx].left, right: spans[idx + 1].right });
  }
  // Too few: split the widest span at its emptiest column (touching letters).
  let guard = 0;
  while (spans.length < expected && guard++ < 50) {
    let idx = 0, wMax = 0;
    spans.forEach((s, i) => { const w = s.right - s.left; if (w > wMax) { wMax = w; idx = i; } });
    const med = median(spans.map((s) => s.right - s.left));
    const parts = wMax > med * 1.7 && expected - spans.length > 1 ? 3 : 2;
    const pieces = splitSpan(norm, W, line, spans[idx], threshold, parts);
    spans.splice(idx, 1, ...pieces);
  }
  return spans.length === expected ? spans : null;
}

/* ---------- main ---------- */
/**
 * @param {HTMLImageElement} image
 * @param {{tl,tr,bl,br}} corners  text region in source-image pixels
 * @param {string} text            the exact text shown in the sample
 * @param {{threshold?: number}} [options]
 */
export function extractFromSample(image, corners, text, options = {}) {
  const threshold = options.threshold ?? 128;
  const W = 1600;

  const cleanText = text.replace(/\r\n?/g, '\n');
  const textLines = cleanText.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!textLines.length) throw new Error('Please type the exact text that is written in your sample.');

  const srcW = Math.hypot(corners.tr.x - corners.tl.x, corners.tr.y - corners.tl.y);
  const srcH = Math.hypot(corners.bl.x - corners.tl.x, corners.bl.y - corners.tl.y);
  const H = Math.max(60, Math.min(6000, Math.round(W * (srcH / Math.max(srcW, 1)))));

  const gray = warpToGray(image, corners, W, H);
  const norm = normalizeBackground(gray, W, H, 64);

  // Rows containing ink.
  const rowInk = new Uint32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 0, o = y * W; x < W; x++) if (norm[o + x] < threshold) n++;
    rowInk[y] = n;
  }
  const lines = segmentLines(rowInk, H, 10);

  if (lines.length !== textLines.length) {
    throw new Error(
      `Found ${lines.length} line${lines.length === 1 ? '' : 's'} of handwriting but you typed ` +
      `${textLines.length}. Type one line per handwritten line, in the same order, and make sure ` +
      `the selected area contains only the writing (no ruled lines or margins). ` +
      `You can also move the Ink threshold slider.`
    );
  }

  const raw = [];
  const seen = new Set();
  const warnings = [];
  let usedLines = 0;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const chars = [...textLines[li].replace(/\s+/g, '')];
    if (!chars.length) continue;

    let spans = segmentLetters(norm, W, line, threshold);
    const fixed = reconcile(norm, W, line, spans, chars.length, threshold);
    if (!fixed) {
      warnings.push(
        `Line ${li + 1} skipped: found ${spans.length} separate letters but expected ${chars.length}. ` +
        `The letters probably touch (cursive) or the typed text differs from the handwriting.`
      );
      continue;
    }
    spans = fixed;
    usedLines++;

    // Baseline of this line = where most letters end (descenders are the minority).
    const bottoms = [];
    const inks = spans.map((span, ci) => {
      const ink = extractInk(norm, W,
        { x0: span.left, x1: span.right + 1, y0: line.top, y1: line.bottom + 1 },
        threshold, { edgeFilter: false });
      if (ink && !DESCENDERS.has(chars[ci])) bottoms.push(ink.y + ink.h - 2);
      return ink;
    });
    const baselineY = bottoms.length ? median(bottoms) : line.bottom;

    spans.forEach((span, ci) => {
      const ch = chars[ci];
      const ink = inks[ci];
      if (!ink || seen.has(ch)) return;
      seen.add(ch);
      raw.push({ ch, alpha: ink.alpha, w: ink.w, h: ink.h, baseline: baselineY - ink.y });
    });
  }

  if (!raw.length) {
    throw new Error(
      'No letters could be matched. ' + (warnings[0] || 'Try a clearer photo and neat print handwriting.')
    );
  }

  const store = buildStore(raw, { method: 'sample', warnings });
  store.stats.linesUsed = usedLines;
  store.stats.linesTotal = lines.length;
  return store;
}

export { TEMPLATE_CHARS };
