/* ============================================================
 * custom-handwriting-ui.js
 *
 * The "My handwriting" wizard. It can run in a modal (main converter)
 * or inline on the /my-handwriting-generator/ page.
 *
 *   Mode "template": print the sample sheet -> fill it -> upload a photo.
 *   Mode "sample"  : upload an image/PDF of existing print handwriting and
 *                    type the text it contains.
 *
 * Steps: upload -> align -> review -> done
 * ============================================================ */

import {
  TEMPLATE_CHARS, extractGlyphs, saveStore, clearStore, hasStore,
  ensureLoaded, createPreviewFont, drawPreview,
} from './custom-handwriting.js';
import { extractFromSample } from './sample-handwriting.js';
import { detectSheetCorners, detectInkBounds } from './glyph-utils.js';
import { loadFileAsImage } from './pdf-to-image.js';

const SHEET_URL = new URL('../../my-handwriting-generator/sample-sheet/', import.meta.url).href;
const PREVIEW_LINES = ['The quick brown fox jumps', 'over the lazy dog. 0123456789', 'Hello, World! (Yes: 100%)'];

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/**
 * Build a wizard instance.
 * @param {object} opts
 * @param {(store:object)=>void} [opts.onSaved]
 * @param {()=>void} [opts.onDeleted]
 * @param {()=>void} [opts.onDone]       "Use my handwriting" pressed
 * @param {string}   [opts.sheetUrl]
 */
export function createWizard(opts = {}) {
  const sheetUrl = opts.sheetUrl || SHEET_URL;
  const root = document.createElement('div');
  root.className = 'chw-wizard';
  root.innerHTML = `
    <div class="chw-body" data-step="upload">
      <div class="chw-mode-tabs" role="tablist" aria-label="How do you want to provide your handwriting?">
        <button type="button" role="tab" data-mode="template" aria-selected="true">Print the sample sheet <small>(best quality)</small></button>
        <button type="button" role="tab" data-mode="sample" aria-selected="false">Use a sample I already wrote</button>
      </div>

      <div class="chw-mode-body" data-mode-body="template">
        <ol class="chw-steps">
          <li><strong>Print</strong> the sample sheet (A4 or US Letter, 100% scale).</li>
          <li><strong>Write</strong> each character once in its box with a dark pen, sitting on the blue line. Print letters, not joined-up writing.</li>
          <li><strong>Photograph or scan</strong> the whole sheet: flat, well lit, with the black frame fully visible.</li>
        </ol>
        <div class="chw-step-list">
          <a class="chw-btn primary" href="${sheetUrl}" target="_blank" rel="noopener">1. Open the printable sheet</a>
          <button class="chw-btn" type="button" data-action="pick-file">2. Upload the photo or scan of your sheet</button>
        </div>
        <p class="chw-hint">Blank boxes are fine — those characters use a default handwriting font.</p>
      </div>

      <div class="chw-mode-body" data-mode-body="sample" hidden>
        <p class="chw-intro">
          Upload a photo, scan or PDF of writing you have already done, then type the
          <strong>exact text</strong> it says (one typed line per handwritten line).
          Works for <strong>neat print</strong> handwriting with small gaps between letters.
          A sample that contains many different letters gives the best result.
        </p>
        <div class="chw-sample-file-row">
          <button class="chw-btn" type="button" data-action="pick-sample-file">Choose image or PDF…</button>
          <span class="chw-sample-file-name" data-role="sample-name">No file chosen</span>
        </div>
        <label class="chw-sample-text-label">
          <span>What does your sample say?</span>
          <textarea data-role="sample-text" rows="4" placeholder="Type exactly what is written, one line per handwritten line."></textarea>
        </label>
        <div class="chw-actions">
          <button class="chw-btn primary" type="button" data-action="sample-continue">Continue to align</button>
        </div>
      </div>

      <p class="chw-error" data-role="error" role="alert" hidden></p>

      <div class="chw-existing" data-role="existing" hidden>
        <p class="chw-existing-msg">You already have saved handwriting in this browser.</p>
        <div class="chw-existing-actions">
          <button class="chw-btn primary" type="button" data-action="use-existing">Use it</button>
          <button class="chw-btn danger" type="button" data-action="delete">Delete saved handwriting</button>
        </div>
      </div>

      <input type="file" accept="image/*,.pdf,application/pdf" data-role="file-template" hidden>
      <input type="file" accept="image/*,.pdf,application/pdf" data-role="file-sample" hidden>
    </div>

    <div class="chw-body" data-step="align" hidden>
      <p class="chw-instruction" data-role="align-text"></p>
      <div class="chw-canvas-wrap"><canvas data-role="canvas"></canvas></div>
      <div class="chw-controls">
        <button class="chw-btn" type="button" data-action="auto-detect" data-role="auto-btn">Auto-detect frame</button>
        <label class="chw-control">
          <span>Ink threshold</span>
          <input type="range" data-role="threshold" min="60" max="210" value="128">
          <output data-role="threshold-val">128</output>
        </label>
      </div>
      <p class="chw-error" data-role="error2" role="alert" hidden></p>
      <div class="chw-actions">
        <button class="chw-btn" type="button" data-action="back-upload">Back</button>
        <button class="chw-btn primary" type="button" data-action="extract" data-role="extract-btn">Extract my handwriting</button>
      </div>
    </div>

    <div class="chw-body" data-step="review" hidden>
      <p class="chw-instruction" data-role="review-msg"></p>
      <ul class="chw-warnings" data-role="warnings" hidden></ul>
      <canvas class="chw-preview" data-role="preview" aria-label="Preview of your handwriting"></canvas>
      <details class="chw-glyph-details" open>
        <summary>Extracted characters</summary>
        <div class="chw-glyph-grid" data-role="glyph-grid"></div>
      </details>
      <p class="chw-error" data-role="error3" role="alert" hidden></p>
      <div class="chw-actions">
        <button class="chw-btn" type="button" data-action="back-align">Adjust and retry</button>
        <button class="chw-btn primary" type="button" data-action="save">Save my handwriting</button>
      </div>
    </div>

    <div class="chw-body" data-step="done" hidden>
      <p class="chw-instruction"><strong>Saved.</strong> Your handwriting now appears in the style list as
      <strong>My handwriting</strong> and works with ink colour, size, slant, paper and every export.
      It stays in this browser only.</p>
      <canvas class="chw-preview" data-role="preview-done" aria-label="Your saved handwriting"></canvas>
      <div class="chw-actions">
        <button class="chw-btn danger" type="button" data-action="delete">Delete my handwriting</button>
        <button class="chw-btn primary" type="button" data-action="done">Use my handwriting</button>
      </div>
    </div>
  `;

  const q = (sel) => root.querySelector(sel);
  const role = (name) => root.querySelector(`[data-role="${name}"]`);

  let st = null;
  function resetState(mode = 'template') {
    st = {
      mode, image: null, sampleLoaded: false, sampleText: '',
      corners: null, display: { width: 0, height: 0, scale: 1 },
      result: null, previewFont: null, dragging: null,
    };
  }
  resetState();

  /* ---------- helpers ---------- */
  function showError(name, msg) {
    const el = role(name);
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function clearErrors() { ['error', 'error2', 'error3'].forEach((n) => showError(n, '')); }

  function showStep(step) {
    root.querySelectorAll('.chw-body').forEach((el) => { el.hidden = el.dataset.step !== step; });
    root.dataset.step = step;
    if (step === 'upload') {
      role('existing').hidden = !hasStore();
      switchMode(st.mode);
    }
  }

  function switchMode(mode) {
    st.mode = mode === 'sample' ? 'sample' : 'template';
    root.querySelectorAll('.chw-mode-tabs button').forEach((b) => {
      b.setAttribute('aria-selected', b.dataset.mode === st.mode ? 'true' : 'false');
    });
    root.querySelectorAll('.chw-mode-body').forEach((el) => { el.hidden = el.dataset.modeBody !== st.mode; });
    clearErrors();
  }

  /* ---------- upload ---------- */
  async function loadTemplateFile(file) {
    clearErrors();
    try {
      showError('error', '');
      const img = await loadFileAsImage(file);
      st.image = img;
      setupCanvas(img, 'template');
      showStep('align');
    } catch (err) {
      showError('error', err?.message || 'Could not load that file.');
    }
  }

  async function loadSampleFile(file) {
    clearErrors();
    role('sample-name').textContent = file.name;
    try {
      st.image = await loadFileAsImage(file);
      st.sampleLoaded = true;
    } catch (err) {
      st.sampleLoaded = false;
      showError('error', err?.message || 'Could not load that file.');
    }
  }

  function sampleContinue() {
    clearErrors();
    if (!st.sampleLoaded || !st.image) { showError('error', 'Please choose an image or PDF first.'); return; }
    const text = role('sample-text').value.trim();
    if (!text) { showError('error', 'Please type the exact text that is written in your sample.'); return; }
    st.sampleText = text;
    setupCanvas(st.image, 'sample');
    showStep('align');
  }

  /* ---------- align canvas ---------- */
  function setupCanvas(img, mode) {
    const canvas = role('canvas');
    const avail = Math.max(280, Math.min(900, (root.clientWidth || 860) - 44));
    const maxH = Math.round(window.innerHeight * 0.62);
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const scale = Math.min(avail / nw, maxH / nh, 1);
    const w = Math.round(nw * scale), h = Math.round(nh * scale);
    canvas.width = w; canvas.height = h;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    st.display = { width: w, height: h, scale };

    const inset = 0.05;
    st.corners = {
      tl: { x: w * inset, y: h * inset }, tr: { x: w * (1 - inset), y: h * inset },
      bl: { x: w * inset, y: h * (1 - inset) }, br: { x: w * (1 - inset), y: h * (1 - inset) },
    };

    const auto = role('auto-btn');
    let note = '';
    if (mode === 'template') {
      role('align-text').innerHTML =
        'Drag the four yellow handles onto the <strong>outer corners of the black frame</strong>, then press <strong>Extract</strong>.';
      auto.textContent = 'Auto-detect frame';
      note = applyDetected(detectSheetCorners(img), 'I found the sheet frame automatically. Check that each handle sits on a corner of the black frame.',
        'Could not find the frame automatically — please drag the handles onto the four corners.');
    } else {
      role('align-text').innerHTML =
        'Drag the handles so the box surrounds <strong>only the handwriting</strong> (no ruled lines, margins or other text), then press <strong>Extract</strong>.';
      auto.textContent = 'Fit to writing';
      note = applyDetected(detectInkBounds(img), 'I fitted the box around the writing. Adjust the handles if needed.', '');
    }
    if (note) role('align-text').innerHTML += `<br><em>${note}</em>`;
    redraw();
  }

  function applyDetected(found, okMsg, failMsg) {
    if (!found) return failMsg;
    const s = st.display.scale;
    const conv = (p) => ({ x: p.x * s, y: p.y * s });
    st.corners = { tl: conv(found.tl), tr: conv(found.tr), bl: conv(found.bl), br: conv(found.br) };
    return okMsg;
  }

  function autoDetect() {
    if (!st.image) return;
    const found = st.mode === 'sample' ? detectInkBounds(st.image) : detectSheetCorners(st.image);
    if (!found) { showError('error2', 'Could not detect it automatically — drag the handles by hand.'); return; }
    showError('error2', '');
    applyDetected(found, '', '');
    redraw();
  }

  function redraw() {
    const canvas = role('canvas');
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(st.image, 0, 0, canvas.width, canvas.height);

    const { tl, tr, bl, br } = st.corners;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y); ctx.lineTo(tr.x, tr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    for (const key of ['tl', 'tr', 'bl', 'br']) {
      const p = st.corners[key];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe14d';
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function canvasPoint(e) {
    const canvas = role('canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onPointerDown(e) {
    if (!st || !st.corners) return;
    const p = canvasPoint(e);
    let nearest = null, nd = 44;
    for (const key of ['tl', 'tr', 'bl', 'br']) {
      const d = Math.hypot(st.corners[key].x - p.x, st.corners[key].y - p.y);
      if (d < nd) { nearest = key; nd = d; }
    }
    if (nearest) {
      st.dragging = nearest;
      e.target.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  }
  function onPointerMove(e) {
    if (!st?.dragging) return;
    const canvas = role('canvas');
    const p = canvasPoint(e);
    st.corners[st.dragging].x = Math.max(0, Math.min(canvas.width, p.x));
    st.corners[st.dragging].y = Math.max(0, Math.min(canvas.height, p.y));
    redraw();
  }
  function onPointerUp() { if (st) st.dragging = null; }

  /* ---------- extraction ---------- */
  async function doExtract() {
    if (!st.image) return;
    showError('error2', '');
    const btn = role('extract-btn');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Extracting…';
    await nextFrame();

    try {
      const threshold = +role('threshold').value;
      const s = st.display.scale;
      const toSrc = (p) => ({ x: p.x / s, y: p.y / s });
      const c = {
        tl: toSrc(st.corners.tl), tr: toSrc(st.corners.tr),
        bl: toSrc(st.corners.bl), br: toSrc(st.corners.br),
      };
      const result = st.mode === 'sample'
        ? extractFromSample(st.image, c, st.sampleText, { threshold })
        : extractGlyphs(st.image, c, { threshold });
      st.result = result;
      await renderReview(result);
      showStep('review');
      await drawReviewPreview(result, 'preview');
    } catch (err) {
      console.error(err);
      showError('error2', err?.message || 'Could not extract your handwriting.');
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  async function renderReview(result) {
    const stats = result.stats;
    let msg = `Extracted ${stats.extracted} of ${stats.total} characters`;
    if (stats.extras) msg += ` (+${stats.extras} extra)`;
    msg += '. ';
    if (stats.extracted === 0) {
      msg += 'Nothing was extracted — go back, check the corners and try a different ink threshold.';
    } else if (stats.missing > 0) {
      const list = stats.missingList;
      msg += `Missing: ${list.slice(0, 40)}${list.length > 40 ? '…' : ''} — those use the default handwriting font.`;
    } else {
      msg += 'Every character was found.';
    }
    role('review-msg').textContent = msg;

    const warn = role('warnings');
    warn.innerHTML = '';
    (stats.warnings || []).forEach((w) => {
      const li = document.createElement('li');
      li.textContent = w;
      warn.appendChild(li);
    });
    warn.hidden = !warn.children.length;

    const grid = role('glyph-grid');
    grid.innerHTML = '';
    const all = [...TEMPLATE_CHARS, ...Object.keys(result.glyphs).filter((c) => !TEMPLATE_CHARS.includes(c))];
    for (const ch of all) {
      const g = result.glyphs[ch];
      const cell = document.createElement('div');
      cell.className = 'chw-glyph-cell' + (g ? '' : ' missing');
      const label = document.createElement('span');
      label.className = 'chw-glyph-char';
      label.textContent = ch;
      cell.appendChild(label);
      if (g) {
        const img = document.createElement('img');
        img.src = g.src;
        img.alt = `Extracted ${ch}`;
        cell.appendChild(img);
      }
      grid.appendChild(cell);
    }
  }

  async function drawReviewPreview(store, name) {
    const canvas = role(name);
    if (!canvas) return;
    const font = createPreviewFont(store);
    st.previewFont = font;
    await drawPreview(canvas, font, PREVIEW_LINES, { fontSize: 30 });
  }

  async function doSave() {
    if (!st.result) return;
    showError('error3', '');
    if (!st.result.stats.extracted) { showError('error3', 'Nothing to save yet — extract at least a few characters first.'); return; }
    if (!saveStore(st.result)) {
      showError('error3', 'Could not save — your browser storage may be full or blocked (private mode?).');
      return;
    }
    await ensureLoaded();
    opts.onSaved?.(st.result);
    showStep('done');
    await drawReviewPreview(st.result, 'preview-done');
  }

  function doDelete() {
    if (!confirm('Delete your saved handwriting from this browser? This cannot be undone.')) return;
    clearStore();
    opts.onDeleted?.();
    showStep('upload');
  }

  /* ---------- wiring ---------- */
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action],[data-mode]');
    if (!t || !root.contains(t)) return;
    if (t.dataset.mode) { switchMode(t.dataset.mode); return; }
    switch (t.dataset.action) {
      case 'pick-file': role('file-template').click(); break;
      case 'pick-sample-file': role('file-sample').click(); break;
      case 'sample-continue': sampleContinue(); break;
      case 'auto-detect': autoDetect(); break;
      case 'back-upload': showStep('upload'); break;
      case 'extract': doExtract(); break;
      case 'back-align': showStep('align'); break;
      case 'save': doSave(); break;
      case 'delete': doDelete(); break;
      case 'use-existing':
      case 'done': opts.onDone?.(); break;
      default: break;
    }
  });

  role('file-template').addEventListener('change', (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) loadTemplateFile(f);
  });
  role('file-sample').addEventListener('change', (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) loadSampleFile(f);
  });
  role('threshold').addEventListener('input', (e) => { role('threshold-val').textContent = e.target.value; });

  const canvas = role('canvas');
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  return {
    el: root,
    /** Reset to the first step. */
    start({ mode = 'template' } = {}) {
      resetState(mode);
      role('sample-name').textContent = 'No file chosen';
      role('sample-text').value = '';
      clearErrors();
      showStep('upload');
    },
    /** Show the "done" step for already saved handwriting. */
    showSaved() { showStep('upload'); },
  };
}

/* ============================================================
 * Modal wrapper (used by the main converter)
 * ============================================================ */
let modalEl = null;
let wizard = null;
let lastFocus = null;
let currentCallback = null;

export function openModal(onComplete, options = {}) {
  currentCallback = onComplete || null;
  if (!modalEl) buildModal();
  lastFocus = document.activeElement;
  wizard.start({ mode: options.mode === 'sample' ? 'sample' : 'template' });
  modalEl.hidden = false;
  document.body.style.overflow = 'hidden';
  modalEl.querySelector('.chw-close').focus();
}

function closeModal() {
  if (!modalEl || modalEl.hidden) return;
  modalEl.hidden = true;
  document.body.style.overflow = '';
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

function buildModal() {
  modalEl = document.createElement('div');
  modalEl.className = 'chw-modal';
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.setAttribute('aria-labelledby', 'chw-title');
  modalEl.hidden = true;
  modalEl.innerHTML = `
    <div class="chw-backdrop"></div>
    <div class="chw-panel">
      <header class="chw-header">
        <h2 id="chw-title">My handwriting</h2>
        <button class="chw-close" type="button" aria-label="Close">×</button>
      </header>
    </div>`;
  wizard = createWizard({
    onSaved: (store) => currentCallback?.({ saved: true, store }),
    onDeleted: () => currentCallback?.({ deleted: true }),
    onDone: () => closeModal(),
  });
  modalEl.querySelector('.chw-panel').appendChild(wizard.el);
  document.body.appendChild(modalEl);

  modalEl.querySelector('.chw-backdrop').addEventListener('click', closeModal);
  modalEl.querySelector('.chw-close').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (modalEl.hidden) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key === 'Tab') {
      const f = [...modalEl.querySelectorAll('button, a[href], input, textarea, select, summary')]
        .filter((el) => !el.disabled && el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
    }
  });
}
