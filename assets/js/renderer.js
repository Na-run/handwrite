import { getPaper } from './paper.js';

/* ---------- Optional custom-handwriting module ----------
 * Imported dynamically so a missing file disables only the image-font path,
 * not the whole renderer. */
let CHW = null;
try {
  CHW = await import('./custom-handwriting.js');
} catch {
  CHW = null;
}

// 0 = text baseline sits exactly ON the ruled line.
const BASELINE_NUDGE = 0;

/* ---------- Caches ---------- */

/** Paper patterns (dots tile, vintage noise tile). Keyed on dimension params. */
const patternCache = new Map();
const PATTERN_CACHE_MAX = 20;

/** Word widths keyed by font+letterSpacing. Cleared when either changes. */
const wordWidthCache = new Map();
let wordWidthCacheKey = '';
const WORD_CACHE_MAX = 5000;

function getCachedPattern(ctx, key, creator) {
  let pattern = patternCache.get(key);
  if (pattern) return pattern;
  if (patternCache.size >= PATTERN_CACHE_MAX) patternCache.clear();
  pattern = creator(ctx);
  patternCache.set(key, pattern);
  return pattern;
}

function getWordWidth(ctx, word) {
  const ck = ctx.font + '\x00' + (ctx.letterSpacing || '0');
  if (ck !== wordWidthCacheKey) {
    wordWidthCacheKey = ck;
    wordWidthCache.clear();
  }
  let w = wordWidthCache.get(word);
  if (w === undefined) {
    w = ctx.measureText(word).width;
    if (wordWidthCache.size >= WORD_CACHE_MAX) wordWidthCache.clear();
    wordWidthCache.set(word, w);
  }
  return w;
}

export function seededRandom(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPaper(ctx, layout, settings, pageIndex) {
  const paper = getPaper(settings.paper);
  const { width: W, height: H, gap, pad, top, rows, left } = layout;

  ctx.fillStyle = paper.bg;
  ctx.fillRect(0, 0, W, H);

  // Vintage paper: one 400×400 noise tile, cached & repeated.
  if (paper.texture) {
    const key = `vintage|${W}|${H}`;
    const pattern = getCachedPattern(ctx, key, (c) => {
      const tileSize = 400;
      const tile = document.createElement('canvas');
      tile.width = tileSize;
      tile.height = tileSize;
      const tctx = tile.getContext('2d');
      const rand = seededRandom(77);
      for (let i = 0; i < 50; i++) {
        tctx.fillStyle = `rgba(120,90,40,${rand() * 0.12})`;
        tctx.beginPath();
        tctx.arc(rand() * tileSize, rand() * tileSize, rand() * 2.2, 0, Math.PI * 2);
        tctx.fill();
      }
      return c.createPattern(tile, 'repeat');
    });
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
  }

  const lineColor = paper.lineColor || '#9ec5e8';
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;
  ctx.fillStyle = lineColor;

  if (paper.lines) {
    ctx.beginPath();
    for (let i = 0; i <= rows; i++) {
      const y = top + i * gap;
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();
    if (settings.showMargin) {
      ctx.strokeStyle = '#e38b8b';
      ctx.beginPath();
      ctx.moveTo(pad + 38.5, 0);
      ctx.lineTo(pad + 38.5, H);
      ctx.stroke();
    }
  }

  if (paper.grid) {
    ctx.beginPath();
    for (let y = top; y < H; y += gap) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    for (let x = left; x < W; x += gap) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    ctx.stroke();
  }

  // Dots: pattern tile instead of 1000+ arc calls.
  if (paper.dots) {
    const key = `dots|${gap}|${lineColor}`;
    const pattern = getCachedPattern(ctx, key, (c) => {
      const tile = document.createElement('canvas');
      tile.width = gap;
      tile.height = gap;
      const tctx = tile.getContext('2d');
      tctx.fillStyle = lineColor;
      tctx.beginPath();
      tctx.arc(gap / 2, gap / 2, 1.3, 0, Math.PI * 2);
      tctx.fill();
      return c.createPattern(tile, 'repeat');
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, W - left, H - top);
    ctx.clip();
    ctx.translate(left - gap / 2, top - gap / 2);
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W + gap, H + gap);
    ctx.restore();
  }

  if (paper.border) {
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, W - 24, H - 24);
  }
}

/* ---------- Built-in font rendering (fillText path) ---------- */
function renderBuiltInText(ctx, layout, settings, pageIndex) {
  const { gap, left, textWidth, top, pages } = layout;

  ctx.font = layout.font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = layout.letterSpacing;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = settings.ink;

  const slant = Math.tan((settings.slant * Math.PI) / 180);
  const spaceWidth = getWordWidth(ctx, ' ');
  const pageLines = pages[pageIndex] || [];

  const naturalVariation = settings.naturalVariation && !settings.tracing;
  const baseAlpha = settings.tracing ? 0.28 : settings.inkIntensity / 100;

  for (let li = 0; li < pageLines.length; li++) {
    const line = pageLines[li];
    if (!line) continue;

    const words = line.split(' ');
    const wordWidths = new Array(words.length);
    for (let wi = 0; wi < words.length; wi++) {
      wordWidths[wi] = getWordWidth(ctx, words[wi]);
    }

    const lineWidth = ctx.measureText(line).width;
    const baseline = top + (li + 1) * gap + BASELINE_NUDGE;
    let x = left;
    if (settings.align === 'center') x = left + (textWidth - lineWidth) / 2;
    else if (settings.align === 'right') x = left + textWidth - lineWidth;

    for (let wi = 0; wi < words.length; wi++) {
      const word = words[wi];
      const rand = seededRandom((pageIndex + 1) * 100003 + li * 131 + wi * 7 + word.length);
      let rot = 0, dy = 0;
      let alpha = baseAlpha;
      if (naturalVariation) {
        rot = (rand() - 0.5) * 0.03;
        dy  = (rand() - 0.5) * 1.6;
        alpha = Math.min(1, alpha * (0.9 + rand() * 0.1));
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, baseline + dy);
      ctx.rotate(rot);
      ctx.transform(1, 0, -slant, 1, 0, 0);
      ctx.fillText(word, 0, 0);
      ctx.restore();
      x += wordWidths[wi] + spaceWidth;
    }
  }
}

/* ---------- Custom image-font rendering (drawImage path) ---------- */
function renderCustomText(ctx, layout, settings, pageIndex) {
  const { gap, left, textWidth, top, pages } = layout;
  const ls = settings.letterSpacing || 0;
  const customScale = CHW.scaleFor(settings);
  const pageLines = pages[pageIndex] || [];

  // Set a sensible fallback font for characters missing from the sample
  // (drawCustomLine falls back to ctx.fillText with this font).
  ctx.font = layout.font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; // custom handles its own spacing
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = settings.ink;

  for (let li = 0; li < pageLines.length; li++) {
    const line = pageLines[li];
    if (!line) continue;

    const lineWidth = CHW.measureCustom(line, customScale, ls);
    const baseline = top + (li + 1) * gap + BASELINE_NUDGE;
    let x = left;
    if (settings.align === 'center') x = left + (textWidth - lineWidth) / 2;
    else if (settings.align === 'right') x = left + textWidth - lineWidth;

    CHW.drawCustomLine(ctx, line, x, baseline, settings, seededRandom, pageIndex, li);
  }
}

/* ---------- Public API ---------- */
export function renderPage(canvas, layout, settings, pageIndex, scale = 1) {
  const { width: W, height: H, pad } = layout;

  const targetW = Math.round(W * scale);
  const targetH = Math.round(H * scale);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  drawPaper(ctx, layout, settings, pageIndex);

  const useCustom =
    CHW &&
    settings.font === CHW.CUSTOM_FONT_ID &&
    typeof CHW.hasStore === 'function' &&
    CHW.hasStore();

  if (useCustom) {
    renderCustomText(ctx, layout, settings, pageIndex);
  } else {
    renderBuiltInText(ctx, layout, settings, pageIndex);
  }

  // Page numbers always use the built-in font (not custom).
  if (settings.pageNumbers) {
    ctx.save();
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = 'rgba(90,90,90,0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(String(pageIndex + 1), W / 2, H - Math.max(10, pad * 0.35));
    ctx.restore();
  }
}

export function renderBlankPage(canvas, layout, settings, pageIndex = 0, scale = 1) {
  const { width: W, height: H } = layout;
  const targetW = Math.round(W * scale);
  const targetH = Math.round(H * scale);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawPaper(ctx, layout, settings, pageIndex);
}