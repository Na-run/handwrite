/* ============================================================
 * glyph-utils.js
 *
 * Image-processing helpers shared by the two ways of building a
 * "My handwriting" font:
 *   - template sheet  (custom-handwriting.js)
 *   - existing sample (sample-handwriting.js)
 *
 * Pipeline: photo -> perspective warp -> "darkness" map (min RGB channel,
 * so light-blue guide lines vanish but any pen colour stays dark) ->
 * lighting normalisation (shadows, yellow paper) -> connected components
 * (drop specks / border fragments, keep i-dots) -> soft-alpha glyph.
 * ============================================================ */

/* 10 columns x 8 rows = 80 characters. */
export const TEMPLATE_ROW_TEXT = [
  'ABCDEFGHIJ',
  'KLMNOPQRST',
  'UVWXYZabcd',
  'efghijklmn',
  'opqrstuvwx',
  'yz01234567',
  '89.,?!-\'"(',
  '):;/&@#%+=',
];
export const TEMPLATE_CHARS = TEMPLATE_ROW_TEXT.flatMap((r) => [...r]);
export const TEMPLATE_COLS = 10;
export const TEMPLATE_ROWS = TEMPLATE_ROW_TEXT.length;

/* Cell geometry (fractions of one cell). The printable sheet uses the same
 * numbers, so the baseline printed on paper is where we expect it here. */
export const CELL = {
  baseline: 0.70,     // blue baseline, from the top of the cell
  insetX: 0.07,       // ignore this much at the left/right edges (borders)
  insetTop: 0.13,     // label strip
  insetBottom: 0.03,
};

export const MAX_STORED_CAP_HEIGHT = 72; // px, cap height kept in storage

/* ---------- small numeric helpers ---------- */
export function median(arr) {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/* ---------- image -> pixels ---------- */
export function imageToPixels(image, maxSide = 3200) {
  const nw = image.naturalWidth || image.width;
  const nh = image.naturalHeight || image.height;
  const k = Math.min(1, maxSide / Math.max(nw, nh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(nw * k));
  canvas.height = Math.max(1, Math.round(nh * k));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { data: data.data, w: canvas.width, h: canvas.height, k };
}

/** min(R,G,B) of every pixel — "how dark, ignoring pale coloured guides". */
export function toMinChannel(rgba, w, h) {
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) {
    const r = rgba[p], gg = rgba[p + 1], b = rgba[p + 2];
    g[i] = r < gg ? (r < b ? r : b) : (gg < b ? gg : b);
  }
  return g;
}

/* ---------- perspective (homography) warp ---------- */
/** Unit square -> quad, Heckbert's projective mapping. Points: tl,tr,br,bl. */
function squareToQuad(p0, p1, p2, p3) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0, h = 0;
  if (Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) {
    const den = dx1 * dy2 - dy1 * dx2 || 1e-9;
    g = (dx3 * dy2 - dy3 * dx2) / den;
    h = (dx1 * dy3 - dy1 * dx3) / den;
  }
  return {
    a: p1.x - p0.x + g * p1.x, b: p3.x - p0.x + h * p3.x, c: p0.x,
    d: p1.y - p0.y + g * p1.y, e: p3.y - p0.y + h * p3.y, f: p0.y,
    g, h,
  };
}

/**
 * Warp the quad `corners` ({tl,tr,bl,br} in source-image pixels) into an
 * outW x outH grayscale (min-channel) bitmap, with bilinear sampling.
 */
export function warpToGray(image, corners, outW, outH) {
  const src = imageToPixels(image);
  const gray = toMinChannel(src.data, src.w, src.h);
  const k = src.k;
  const P = (c) => ({ x: c.x * k, y: c.y * k });
  const H = squareToQuad(P(corners.tl), P(corners.tr), P(corners.br), P(corners.bl));
  const out = new Uint8ClampedArray(outW * outH);
  const sw = src.w, sh = src.h;

  for (let oy = 0; oy < outH; oy++) {
    const v = (oy + 0.5) / outH;
    for (let ox = 0; ox < outW; ox++) {
      const u = (ox + 0.5) / outW;
      const den = H.g * u + H.h * v + 1;
      const sx = (H.a * u + H.b * v + H.c) / den - 0.5;
      const sy = (H.d * u + H.e * v + H.f) / den - 0.5;
      let val = 255;
      if (sx >= 0 && sy >= 0 && sx < sw - 1 && sy < sh - 1) {
        const x0 = sx | 0, y0 = sy | 0;
        const fx = sx - x0, fy = sy - y0;
        const i = y0 * sw + x0;
        const top = gray[i] * (1 - fx) + gray[i + 1] * fx;
        const bot = gray[i + sw] * (1 - fx) + gray[i + sw + 1] * fx;
        val = top * (1 - fy) + bot * fy;
      }
      out[oy * outW + ox] = val;
    }
  }
  return out;
}

/* ---------- lighting normalisation ---------- */
/**
 * Divide out uneven lighting: estimate the paper brightness per block
 * (85th percentile, so pen strokes don't drag it down), smooth it, and
 * rescale so paper = 255. Returns a new Uint8ClampedArray.
 */
export function normalizeBackground(gray, w, h, block = 64, pct = 0.85) {
  const bx = Math.ceil(w / block), by = Math.ceil(h / block);
  const bg = new Float32Array(bx * by);
  const hist = new Uint32Array(256);

  for (let j = 0; j < by; j++) {
    for (let i = 0; i < bx; i++) {
      hist.fill(0);
      let n = 0;
      const x1 = Math.min(w, (i + 1) * block), y1 = Math.min(h, (j + 1) * block);
      for (let y = j * block; y < y1; y++) {
        for (let x = i * block; x < x1; x++) { hist[gray[y * w + x]]++; n++; }
      }
      const target = n * pct;
      let acc = 0, val = 255;
      for (let t = 0; t < 256; t++) { acc += hist[t]; if (acc >= target) { val = t; break; } }
      bg[j * bx + i] = val;
    }
  }

  const gmed = median(Array.from(bg));
  const floor = Math.max(90, gmed * 0.55);
  // 3x3 max filter: strokes only ever lower the estimate, so take the max.
  const bg2 = new Float32Array(bg.length);
  for (let j = 0; j < by; j++) {
    for (let i = 0; i < bx; i++) {
      let m = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const jj = j + dj, ii = i + di;
          if (jj < 0 || jj >= by || ii < 0 || ii >= bx) continue;
          if (bg[jj * bx + ii] > m) m = bg[jj * bx + ii];
        }
      }
      bg2[j * bx + i] = Math.max(m, floor);
    }
  }

  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const fy = clamp(y / block - 0.5, 0, by - 1);
    const j0 = fy | 0, j1 = Math.min(by - 1, j0 + 1), ty = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = clamp(x / block - 0.5, 0, bx - 1);
      const i0 = fx | 0, i1 = Math.min(bx - 1, i0 + 1), tx = fx - i0;
      const top = bg2[j0 * bx + i0] * (1 - tx) + bg2[j0 * bx + i1] * tx;
      const bot = bg2[j1 * bx + i0] * (1 - tx) + bg2[j1 * bx + i1] * tx;
      const b = top * (1 - ty) + bot * ty;
      out[y * w + x] = Math.min(255, (gray[y * w + x] * 255) / b);
    }
  }
  return out;
}

/* ---------- connected components (8-connectivity) ---------- */
export function labelComponents(mask, w, h) {
  const labels = new Int32Array(w * h);
  const comps = [];
  const stack = new Int32Array(w * h);
  let next = 1;
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start]) continue;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = next;
    const c = { id: next, area: 0, minX: w, maxX: 0, minY: h, maxY: 0 };
    while (sp) {
      const idx = stack[--sp];
      const x = idx % w, y = (idx / w) | 0;
      c.area++;
      if (x < c.minX) c.minX = x;
      if (x > c.maxX) c.maxX = x;
      if (y < c.minY) c.minY = y;
      if (y > c.maxY) c.maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w || (!dx && !dy)) continue;
          const ni = yy * w + xx;
          if (mask[ni] && !labels[ni]) { labels[ni] = next; stack[sp++] = ni; }
        }
      }
    }
    comps.push(c);
    next++;
  }
  return { labels, comps };
}

/* ---------- ink isolation for one glyph ---------- */
/** alpha 0..255 from normalised brightness: 255 = solid pen, 0 = paper. */
function softAlpha(n, threshold) {
  const t0 = threshold * 0.5, t1 = threshold + 22;
  return n <= t0 ? 255 : n >= t1 ? 0 : Math.round(((t1 - n) / (t1 - t0)) * 255);
}

/**
 * Find the pen strokes inside `region` ({x0,y0,x1,y1}, exclusive end) of the
 * normalised bitmap. Keeps the main strokes plus nearby small parts (i/j dots,
 * the dot of ! and ?, the pieces of : ; = %), drops specks and ruling-line
 * fragments.
 * @returns {{x,y,w,h,alpha}|null} bbox in bitmap coordinates + soft alpha
 */
export function extractInk(norm, W, region, threshold, { edgeFilter = true } = {}) {
  const { x0, y0, x1, y1 } = region;
  const rw = x1 - x0, rh = y1 - y0;
  if (rw < 4 || rh < 4) return null;

  const mask = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    const row = (y0 + y) * W + x0;
    for (let x = 0; x < rw; x++) mask[y * rw + x] = norm[row + x] < threshold ? 1 : 0;
  }
  const { labels, comps } = labelComponents(mask, rw, rh);

  let cand = comps.filter((c) => c.area >= 6);
  if (edgeFilter) {
    cand = cand.filter((c) => {
      const bw = c.maxX - c.minX + 1, bh = c.maxY - c.minY + 1;
      const touches = c.minX === 0 || c.minY === 0 || c.maxX === rw - 1 || c.maxY === rh - 1;
      if (!touches) return true;
      const elongated = bw / bh > 6 || bh / bw > 6;
      const spans = bw > rw * 0.9 || bh > rh * 0.9;
      return !(elongated || spans);
    });
  }
  if (!cand.length) return null;

  const maxArea = Math.max(...cand.map((c) => c.area));
  const seeds = cand.filter((c) => c.area >= maxArea * 0.12);
  const U = { minX: rw, maxX: 0, minY: rh, maxY: 0 };
  for (const c of seeds) {
    U.minX = Math.min(U.minX, c.minX); U.maxX = Math.max(U.maxX, c.maxX);
    U.minY = Math.min(U.minY, c.minY); U.maxY = Math.max(U.maxY, c.maxY);
  }
  const uw = U.maxX - U.minX + 1, uh = U.maxY - U.minY + 1;
  const padX = Math.max(4, uw * 0.25), padY = Math.max(6, uh * 0.45);

  const keep = new Set(seeds.map((c) => c.id));
  for (const c of cand) {
    if (keep.has(c.id) || c.area < 8) continue;
    const overlapX = c.maxX >= U.minX - padX && c.minX <= U.maxX + padX;
    const overlapY = c.maxY >= U.minY - padY && c.minY <= U.maxY + padY;
    if (overlapX && overlapY) keep.add(c.id);
  }

  let minX = rw, maxX = 0, minY = rh, maxY = 0, ink = 0;
  for (const c of cand) {
    if (!keep.has(c.id)) continue;
    ink += c.area;
    minX = Math.min(minX, c.minX); maxX = Math.max(maxX, c.maxX);
    minY = Math.min(minY, c.minY); maxY = Math.max(maxY, c.maxY);
  }
  if (ink < 14) return null;

  // Dilate the kept strokes by 2px (so anti-aliased edges survive).
  const keepMask = new Uint8Array(rw * rh);
  for (let i = 0; i < labels.length; i++) if (labels[i] && keep.has(labels[i])) keepMask[i] = 1;
  const tmp = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      let v = 0;
      for (let d = -2; d <= 2 && !v; d++) {
        const xx = x + d;
        if (xx >= 0 && xx < rw && keepMask[y * rw + xx]) v = 1;
      }
      tmp[y * rw + x] = v;
    }
  }
  const dil = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      let v = 0;
      for (let d = -2; d <= 2 && !v; d++) {
        const yy = y + d;
        if (yy >= 0 && yy < rh && tmp[yy * rw + x]) v = 1;
      }
      dil[y * rw + x] = v;
    }
  }

  minX = Math.max(0, minX - 2); minY = Math.max(0, minY - 2);
  maxX = Math.min(rw - 1, maxX + 2); maxY = Math.min(rh - 1, maxY + 2);
  const gw = maxX - minX + 1, gh = maxY - minY + 1;
  const alpha = new Uint8ClampedArray(gw * gh);
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const li = (minY + y) * rw + (minX + x);
      if (!dil[li]) continue;
      alpha[y * gw + x] = softAlpha(norm[(y0 + minY + y) * W + (x0 + minX + x)], threshold);
    }
  }
  return { x: x0 + minX, y: y0 + minY, w: gw, h: gh, alpha };
}

/* ---------- glyph -> stored record ---------- */
function alphaToCanvas(alpha, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const id = ctx.createImageData(w, h);
  for (let i = 0, p = 0; i < alpha.length; i++, p += 4) id.data[p + 3] = alpha[i];
  ctx.putImageData(id, 0, 0);
  return c;
}

/**
 * Turn raw glyphs into the store record. One global scale keeps the
 * proportions between letters; the cap height decides it.
 * @param {Array<{ch,alpha,w,h,baseline}>} raw  baseline = px from glyph top
 */
export function buildStore(raw, { warnings = [], method = 'template' } = {}) {
  const caps = raw.filter((g) => g.ch >= 'A' && g.ch <= 'Z').map((g) => g.h);
  const tall = raw.filter((g) => 'bdfhklt'.includes(g.ch)).map((g) => g.h);
  let refRaw;
  if (caps.length >= 3) refRaw = median(caps);
  else if (tall.length >= 3) refRaw = median(tall) * 0.95;
  else refRaw = median(raw.map((g) => g.h)) * 1.4 || 40;

  const s = Math.min(1, MAX_STORED_CAP_HEIGHT / Math.max(refRaw, 1));
  const refCap = Math.max(8, Math.round(refRaw * s));
  const gap = Math.max(2, Math.round(refCap * 0.07));

  const glyphs = {};
  for (const g of raw) {
    const src = alphaToCanvas(g.alpha, g.w, g.h);
    const outW = Math.max(1, Math.round(g.w * s));
    const outH = Math.max(1, Math.round(g.h * s));
    let canvas = src;
    if (s < 1) {
      canvas = document.createElement('canvas');
      canvas.width = outW; canvas.height = outH;
      const cx = canvas.getContext('2d');
      cx.imageSmoothingEnabled = true;
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, 0, 0, outW, outH);
    }
    glyphs[g.ch] = {
      src: canvas.toDataURL('image/png'),
      w: outW,
      h: outH,
      baseline: Math.round(g.baseline * s),
      advance: outW + gap,
    };
  }

  const advances = Object.values(glyphs).map((g) => g.advance);
  const missing = TEMPLATE_CHARS.filter((c) => !glyphs[c]);
  return {
    version: 2,
    createdAt: Date.now(),
    method,
    glyphs,
    refCapHeight: refCap,
    fallbackAdvance: Math.round(median(advances)) || 20,
    spaceAdvance: Math.round(refCap * 0.55),
    stats: {
      extracted: TEMPLATE_CHARS.length - missing.length,
      extras: Object.keys(glyphs).length - (TEMPLATE_CHARS.length - missing.length),
      missing: missing.length,
      total: TEMPLATE_CHARS.length,
      missingList: missing.join(''),
      warnings,
    },
  };
}

/* ---------- automatic detection helpers ---------- */
function otsu(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0, wB = 0, best = 0, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/**
 * Find the heavy black frame of the printed sample sheet in a photo.
 * Returns corners in source-image pixels, or null if it isn't convincing.
 */
export function detectSheetCorners(image) {
  const src = imageToPixels(image, 900);
  const gray = toMinChannel(src.data, src.w, src.h);
  const norm = normalizeBackground(gray, src.w, src.h, 48);
  const thr = Math.min(110, Math.max(60, otsu(norm) * 0.75));
  const mask = new Uint8Array(src.w * src.h);
  for (let i = 0; i < mask.length; i++) mask[i] = norm[i] < thr ? 1 : 0;
  const { labels, comps } = labelComponents(mask, src.w, src.h);
  if (!comps.length) return null;

  // The frame is a THIN outline (low fill ratio). A dark desk or shadow is a
  // solid blob (high fill ratio), so skip those even when they are larger.
  let best = null, bestScore = 0;
  for (const c of comps) {
    const bw = c.maxX - c.minX + 1, bh = c.maxY - c.minY + 1;
    const area = bw * bh;
    if (c.area / area > 0.22) continue;
    const touchesAll = c.minX === 0 && c.minY === 0 && c.maxX === src.w - 1 && c.maxY === src.h - 1;
    if (touchesAll) continue;
    if (area > bestScore) { bestScore = area; best = c; }
  }
  if (!best || bestScore < src.w * src.h * 0.18) return null;

  let tl = null, tr = null, bl = null, br = null;
  let sTL = Infinity, sBR = -Infinity, dTR = -Infinity, dBL = Infinity;
  for (let y = best.minY; y <= best.maxY; y++) {
    for (let x = best.minX; x <= best.maxX; x++) {
      if (labels[y * src.w + x] !== best.id) continue;
      const s = x + y, d = x - y;
      if (s < sTL) { sTL = s; tl = { x, y }; }
      if (s > sBR) { sBR = s; br = { x, y }; }
      if (d > dTR) { dTR = d; tr = { x, y }; }
      if (d < dBL) { dBL = d; bl = { x, y }; }
    }
  }
  if (!tl || !tr || !bl || !br) return null;
  const len = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const minSide = Math.min(src.w, src.h) * 0.3;
  if ([len(tl, tr), len(bl, br), len(tl, bl), len(tr, br)].some((l) => l < minSide)) return null;

  const up = (p) => ({ x: p.x / src.k, y: p.y / src.k });
  return { tl: up(tl), tr: up(tr), bl: up(bl), br: up(br) };
}

/** Bounding box of all ink in a photo (for the "import a sample" mode). */
export function detectInkBounds(image) {
  const src = imageToPixels(image, 800);
  const gray = toMinChannel(src.data, src.w, src.h);
  const norm = normalizeBackground(gray, src.w, src.h, 40);
  const thr = Math.min(140, Math.max(70, otsu(norm) * 0.8));
  let minX = src.w, maxX = 0, minY = src.h, maxY = 0, count = 0;
  const mask = new Uint8Array(src.w * src.h);
  for (let i = 0; i < mask.length; i++) mask[i] = norm[i] < thr ? 1 : 0;
  const { comps } = labelComponents(mask, src.w, src.h);
  for (const c of comps) {
    if (c.area < 10) continue;
    count++;
    minX = Math.min(minX, c.minX); maxX = Math.max(maxX, c.maxX);
    minY = Math.min(minY, c.minY); maxY = Math.max(maxY, c.maxY);
  }
  if (!count || maxX - minX < 20 || maxY - minY < 10) return null;
  const mx = (maxX - minX) * 0.02 + 4, my = (maxY - minY) * 0.03 + 4;
  const x0 = Math.max(0, minX - mx), x1 = Math.min(src.w - 1, maxX + mx);
  const y0 = Math.max(0, minY - my), y1 = Math.min(src.h - 1, maxY + my);
  const up = (x, y) => ({ x: x / src.k, y: y / src.k });
  return { tl: up(x0, y0), tr: up(x1, y0), bl: up(x0, y1), br: up(x1, y1) };
}
