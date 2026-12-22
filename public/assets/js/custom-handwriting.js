/* ============================================================
 * custom-handwriting.js
 *
 * "My handwriting": per-character images built from a photo of the
 * user's own writing. Stored in localStorage, never uploaded.
 *
 * Store shape (version 2):
 *   { version, createdAt, method, glyphs: { 'A': { src, w, h, baseline,
 *     advance }, … }, refCapHeight, fallbackAdvance, spaceAdvance, stats }
 *
 * Glyph PNGs are black with a soft alpha channel; they are tinted with the
 * current ink colour when drawn, so the Ink controls work like any font.
 * ============================================================ */

import {
  TEMPLATE_CHARS, TEMPLATE_ROWS, TEMPLATE_COLS, CELL,
  warpToGray, normalizeBackground, extractInk, buildStore,
} from './glyph-utils.js';

export { TEMPLATE_CHARS, TEMPLATE_ROWS, TEMPLATE_COLS };
export const CUSTOM_FONT_ID = '__custom__';

const STORE_KEY = 'hw:custom-handwriting';
const FALLBACK_FAMILY = '"Caveat", cursive';

/* ---------- typographic characters -> what the sheet has ---------- */
const CHAR_MAP = {
  '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u02BC': "'", '\u2032': "'",
  '\u201C': '"', '\u201D': '"', '\u201E': '"', '\u00AB': '"', '\u00BB': '"', '\u2033': '"',
  '\u2013': '-', '\u2014': '-', '\u2212': '-', '\u2010': '-', '\u2011': '-',
  '\u00A0': ' ', '\u2009': ' ', '\u202F': ' ', '\u200B': '',
  '\u2022': '-', '\u00B7': '.',
};

/** Make text drawable with the sheet's 80 characters where possible. */
export function normalizeText(text) {
  return text
    .replace(/\u2026/g, '...')
    .replace(/\t/g, '  ')
    .replace(/[\u2018\u2019\u201A\u02BC\u2032\u201C\u201D\u201E\u00AB\u00BB\u2033\u2013\u2014\u2212\u2010\u2011\u00A0\u2009\u202F\u200B\u2022\u00B7]/g,
      (c) => CHAR_MAP[c]);
}

/* ============================================================
 * GlyphFont — one loaded set of glyph images
 * ============================================================ */
class GlyphFont {
  constructor(store) {
    this.store = store;
    this.images = new Map();   // ch -> HTMLImageElement
    this.tints = new Map();    // ch|color -> canvas
    this.loading = null;
  }

  load() {
    if (this.loading) return this.loading;
    const entries = Object.entries(this.store.glyphs || {});
    this.loading = Promise.all(entries.map(([ch, g]) => new Promise((resolve) => {
      if (!g.src) return resolve();
      const img = new Image();
      img.onload = () => { this.images.set(ch, img); resolve(); };
      img.onerror = () => resolve();
      img.src = g.src;
    }))).then(() => this.images.size > 0);
    return this.loading;
  }

  get ready() { return this.images.size > 0; }

  scale(settings) {
    const ref = this.store.refCapHeight || 40;
    return (settings.fontSize * 0.7) / ref;
  }

  tinted(ch, color) {
    const key = ch + '|' + color;
    let c = this.tints.get(key);
    if (c) return c;
    const img = this.images.get(ch);
    if (!img) return null;
    c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const cx = c.getContext('2d');
    cx.fillStyle = color;
    cx.fillRect(0, 0, c.width, c.height);
    cx.globalCompositeOperation = 'destination-in';
    cx.drawImage(img, 0, 0);
    if (this.tints.size > 800) this.tints.clear();
    this.tints.set(key, c);
    return c;
  }

  fallbackPx(scale) {
    return Math.max(8, Math.round((scale * (this.store.refCapHeight || 40)) / 0.7));
  }

  advanceOf(ch, scale) {
    if (ch === ' ') return (this.store.spaceAdvance || (this.store.refCapHeight || 40) * 0.5) * scale;
    const g = this.store.glyphs[ch];
    if (g) return (g.advance || g.w || 20) * scale;
    return measureFallback(ch, this.fallbackPx(scale));
  }

  measure(text, scale, letterSpacing = 0) {
    let total = 0;
    for (const ch of text) total += this.advanceOf(ch, scale) + letterSpacing;
    return total;
  }

  /** Draw one line; returns the x after the last character. */
  draw(ctx, text, x, baseline, settings, seededRandom, pageIndex, lineIndex) {
    const scale = this.scale(settings);
    const ls = settings.letterSpacing || 0;
    const slant = Math.tan((settings.slant * Math.PI) / 180);
    const useVariation = settings.naturalVariation && !settings.tracing;
    const baseAlpha = settings.tracing ? 0.28 : settings.inkIntensity / 100;
    const chars = Array.from(text);
    let cx = x;

    for (let ci = 0; ci < chars.length; ci++) {
      const ch = chars[ci];
      if (ch === ' ') { cx += this.advanceOf(' ', scale) + ls; continue; }

      const g = this.store.glyphs[ch];
      const tinted = g ? this.tinted(ch, settings.ink) : null;

      if (!g || !tinted) {
        // Character missing from the sample: draw it in the fallback font.
        const px = this.fallbackPx(scale);
        ctx.save();
        ctx.font = `${px}px ${FALLBACK_FAMILY}`;
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.globalAlpha = baseAlpha;
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = settings.ink;
        ctx.fillText(ch, cx, baseline);
        ctx.restore();
        cx += measureFallback(ch, px) + ls;
        continue;
      }

      const advance = (g.advance || g.w || 20) * scale;
      let rot = 0, dy = 0, alpha = baseAlpha;
      if (useVariation) {
        const rand = seededRandom(
          (pageIndex + 1) * 100003 + lineIndex * 131 + ci * 7 + ch.charCodeAt(0)
        );
        rot = (rand() - 0.5) * 0.025;
        dy = (rand() - 0.5) * 1.4;
        alpha = Math.min(1, alpha * (0.92 + rand() * 0.08));
      }

      const w = g.w * scale, h = g.h * scale;
      const above = (g.baseline != null ? g.baseline : g.h) * scale;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, baseline + dy);
      if (rot) ctx.rotate(rot);
      if (slant) ctx.transform(1, 0, -slant, 1, 0, 0);
      ctx.drawImage(tinted, 0, -above, w, h);
      ctx.restore();

      cx += advance + ls;
    }
    return cx;
  }
}

/* ---------- fallback glyph measuring ---------- */
let fbCtx = null;
const fbCache = new Map();
function measureFallback(ch, px) {
  const key = px + '|' + ch;
  let w = fbCache.get(key);
  if (w === undefined) {
    if (!fbCtx) fbCtx = document.createElement('canvas').getContext('2d');
    fbCtx.font = `${px}px ${FALLBACK_FAMILY}`;
    w = fbCtx.measureText(ch).width;
    if (fbCache.size > 2000) fbCache.clear();
    fbCache.set(key, w);
  }
  return w;
}

/* ============================================================
 * Saved store (localStorage)
 * ============================================================ */
let current = null;      // GlyphFont | null
let currentLoaded = false;

function readStorage() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getCurrent() {
  if (!currentLoaded) {
    currentLoaded = true;
    const s = readStorage();
    current = s && s.glyphs && Object.keys(s.glyphs).length ? new GlyphFont(s) : null;
  }
  return current;
}

export function getStore() { return getCurrent()?.store || null; }
export function hasStore() { return !!getCurrent(); }
/** Changes whenever the saved handwriting changes (cache key for layouts). */
export function storeId() { return getStore()?.createdAt || 0; }

export function saveStore(store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('Could not save custom handwriting:', err);
    return false;
  }
  current = new GlyphFont(store);
  currentLoaded = true;
  return true;
}

export function clearStore() {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  current = null;
  currentLoaded = true;
}

/** Make sure the glyph images are decoded. Cheap when already loaded. */
export async function ensureLoaded() {
  const f = getCurrent();
  if (!f) return false;
  return f.load();
}
export const loadImages = ensureLoaded;

export function getImage(ch) { return getCurrent()?.images.get(ch); }

export function scaleFor(settings) {
  const f = getCurrent();
  return f ? f.scale(settings) : 1;
}

export function measureCustom(text, scale, letterSpacing = 0) {
  const f = getCurrent();
  return f ? f.measure(text, scale, letterSpacing) : 0;
}

export function drawCustomLine(ctx, text, x, baseline, settings, seededRandom, pageIndex, lineIndex) {
  const f = getCurrent();
  return f ? f.draw(ctx, text, x, baseline, settings, seededRandom, pageIndex, lineIndex) : x;
}

/* ---------- preview before saving ---------- */
export function createPreviewFont(store) {
  return new GlyphFont(store);
}

export function getSavedFont() { return getCurrent(); }

function makeRandom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Draw sample lines with a GlyphFont (saved or not yet saved) onto a canvas.
 */
export async function drawPreview(canvas, font, lines, { ink = '#1b2a6b', fontSize = 30 } = {}) {
  await font.load();
  const settings = {
    fontSize, ink, inkIntensity: 95, letterSpacing: 0, slant: 0,
    naturalVariation: true, tracing: false,
  };
  const lineH = Math.round(fontSize * 1.55);
  const pad = 16;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || 640;
  const cssH = pad * 2 + lineH * lines.length;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.height = cssH + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.strokeStyle = '#c7d6ea';
  ctx.lineWidth = 1;
  lines.forEach((line, i) => {
    const y = pad + (i + 1) * lineH - Math.round(lineH * 0.22);
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(cssW, y + 0.5);
    ctx.stroke();
    font.draw(ctx, normalizeText(line), pad, y, settings, makeRandom, 0, i);
  });
}

/* ============================================================
 * Extraction from the printed template sheet
 * ============================================================ */

/**
 * Extract the 80 characters from a photographed sample sheet.
 *
 * @param {HTMLImageElement} image
 * @param {{tl,tr,bl,br}} corners  outer corners of the black frame, source px
 * @param {{threshold?: number}} [options]
 */
export function extractGlyphs(image, corners, options = {}) {
  const threshold = options.threshold ?? 128;

  // Keep the physical aspect ratio of the sheet so letters aren't stretched.
  const srcW = (Math.hypot(corners.tr.x - corners.tl.x, corners.tr.y - corners.tl.y) +
                Math.hypot(corners.br.x - corners.bl.x, corners.br.y - corners.bl.y)) / 2;
  const srcH = (Math.hypot(corners.bl.x - corners.tl.x, corners.bl.y - corners.tl.y) +
                Math.hypot(corners.br.x - corners.tr.x, corners.br.y - corners.tr.y)) / 2;
  const W = 1500;
  const H = Math.round(W * (srcH / Math.max(srcW, 1)));
  if (H < 300 || H > 6000) {
    throw new Error('The selected area has an unusual shape. Drag the handles onto the four corners of the black frame.');
  }

  const gray = warpToGray(image, corners, W, H);
  const norm = normalizeBackground(gray, W, H, 64);

  const cellW = W / TEMPLATE_COLS;
  const cellH = H / TEMPLATE_ROWS;
  const raw = [];

  for (let i = 0; i < TEMPLATE_CHARS.length; i++) {
    const ch = TEMPLATE_CHARS[i];
    const row = Math.floor(i / TEMPLATE_COLS);
    const col = i % TEMPLATE_COLS;
    const cx0 = col * cellW, cy0 = row * cellH;

    const region = {
      x0: Math.round(cx0 + cellW * CELL.insetX),
      x1: Math.round(cx0 + cellW * (1 - CELL.insetX)),
      y0: Math.round(cy0 + cellH * CELL.insetTop),
      y1: Math.round(cy0 + cellH * (1 - CELL.insetBottom)),
    };
    const ink = extractInk(norm, W, region, threshold);
    if (!ink) continue;

    const baselineY = cy0 + cellH * CELL.baseline;
    raw.push({ ch, alpha: ink.alpha, w: ink.w, h: ink.h, baseline: baselineY - ink.y });
  }

  if (!raw.length) {
    return buildStore([], {
      method: 'template',
      warnings: ['No handwriting was found on the sheet. Check the corners and the ink threshold.'],
    });
  }
  return buildStore(raw, { method: 'template' });
}
