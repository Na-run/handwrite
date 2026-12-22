import { fontString } from './fonts.js';
import { getPaper } from './paper.js';

/* ---------- Optional custom-handwriting module ----------
 * Imported dynamically so a missing file falls back to built-in measuring. */
let CHW = null;
try {
  CHW = await import('./custom-handwriting.js');
} catch {
  CHW = null;
}

export const PAGE_SIZES = {
  a4:     { name: 'A4',        mmW: 210,   mmH: 297   },
  letter: { name: 'US Letter', mmW: 215.9, mmH: 279.4 },
  a5:     { name: 'A5',        mmW: 148,   mmH: 210   },
};

export function getPageDims(settings) {
  const size = PAGE_SIZES[settings.pageSize] || PAGE_SIZES.a4;
  let mmW = size.mmW, mmH = size.mmH;
  if (settings.orientation === 'landscape') [mmW, mmH] = [mmH, mmW];
  return {
    width:  Math.round(mmW * 96 / 25.4),
    height: Math.round(mmH * 96 / 25.4),
    mmW, mmH,
  };
}

/* ---------- measurement cache ---------- */
let measureCtx = null;
function getMeasureCtx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  return measureCtx;
}

const measureCache = new Map();
const MEASURE_CACHE_MAX = 5000;

function cachedMeasure(cacheKey, fn) {
  return (str) => {
    const k = cacheKey + '\x00' + str;
    let w = measureCache.get(k);
    if (w === undefined) {
      w = fn(str);
      if (measureCache.size >= MEASURE_CACHE_MAX) measureCache.clear();
      measureCache.set(k, w);
    }
    return w;
  };
}

/** Public hook — useful if the app wants to force-refresh after settings change. */
export function clearMeasureCache() {
  measureCache.clear();
}

/* ---------- measure factory ---------- */
function defaultMeasure(settings) {
  // Image-font path: use per-character advance sum from the sample store.
  if (
    CHW &&
    settings.font === CHW.CUSTOM_FONT_ID &&
    typeof CHW.hasStore === 'function' &&
    CHW.hasStore()
  ) {
    const scale = CHW.scaleFor(settings);
    const ls = settings.letterSpacing || 0;
    const cacheKey = 'custom\x00' + CHW.storeId() + '\x00' + scale + '\x00' + ls;
    return cachedMeasure(cacheKey, (s) => CHW.measureCustom(s, scale, ls));
  }

  // Built-in font path: Canvas measureText.
  const ctx = getMeasureCtx();
  ctx.font = fontString(settings);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${settings.letterSpacing}px`;
  const cacheKey = 'builtin\x00' + ctx.font + '\x00' + (ctx.letterSpacing || '0');
  return cachedMeasure(cacheKey, (s) => ctx.measureText(s).width);
}

/* ---------- over-long word splitter ---------- */
function chunkWord(measure, word, maxWidth) {
  const out = [];
  let cur = '';
  for (const ch of word) {
    if (cur && measure(cur + ch) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/* ---------- layout ---------- */
export function computeLayout(settings, text, measureFn) {
  const { width: W, height: H, mmW, mmH } = getPageDims(settings);
  const paper = getPaper(settings.paper);
  const gap = settings.lineSpacing;
  const pad = settings.padding;
  const hasMarginLine = settings.showMargin && paper.lines;
  const left = pad + (hasMarginLine ? 46 : 0);
  const textWidth = Math.max(20, W - left - pad);

  // Header line at `top`; first writing line is `top + gap`.
  const top = pad;
  const rows = Math.max(1, Math.floor((H - top - pad) / gap));

  const useCustom = !!(
    CHW && settings.font === CHW.CUSTOM_FONT_ID &&
    typeof CHW.hasStore === 'function' && CHW.hasStore()
  );
  // Curly quotes, dashes, … are mapped to what the handwriting sheet contains.
  if (useCustom) text = CHW.normalizeText(text);

  const measure = measureFn || defaultMeasure(settings);
  const spaceWidth = measure(' ');

  const lines = [];
  const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }

    // Split into words, then further split any word that's wider than a line.
    const words = para.split(/\s+/).filter(Boolean);
    const chunks = [];
    for (const w of words) {
      if (measure(w) <= textWidth) chunks.push(w);
      else chunks.push(...chunkWord(measure, w, textWidth));
    }

    // Greedy wrap using running width arithmetic instead of re-measuring
    // the concatenated candidate string on every word.
    let cur = '';
    let curW = 0;
    for (const w of chunks) {
      const wW = measure(w);
      const candidateW = cur ? curW + spaceWidth + wW : wW;
      if (cur && candidateW > textWidth) {
        lines.push(cur);
        cur = w;
        curW = wW;
      } else {
        cur = cur ? cur + ' ' + w : w;
        curW = candidateW;
      }
    }
    if (cur) lines.push(cur);
  }

  const pages = [];
  for (let i = 0; i < lines.length; i += rows) {
    pages.push(lines.slice(i, i + rows));
  }
  if (!pages.length) pages.push([]);

  return {
    width: W, height: H, mmW, mmH,
    gap, pad, left, textWidth, top, rows,
    pages,
    lineCount: lines.length,
    font: fontString(settings),
    letterSpacing: `${settings.letterSpacing}px`,
  };
}