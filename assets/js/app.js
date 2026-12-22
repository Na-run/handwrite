import { getFont, loadFont } from './fonts.js';
import { PAPERS } from './paper.js';
import { computeLayout } from './pagination.js';
import { renderPage } from './renderer.js';
import { exportPagePNG, exportAllPNGZip } from './export-png.js';
import { exportPDF } from './export-pdf.js';
import { printDocument } from './print.js';
import {
  DEFAULTS, buildControls, buildFontGallery, filterFontGallery,
  INK_PRESETS, PRESETS,
} from './settings.js';
import { load, save, clearAll } from './storage.js';
import { initTheme, toggleTheme, syncButton as syncThemeButton } from './themes.js';
import { initLanguage, t } from './languages.js';
import { SAMPLES, MAX_CHARS, countStats } from './editor.js';
import { announce } from './accessibility.js';

/* ---------- optional feature modules ---------- */
const [uploadedFontsMod, customHandwritingMod, customHandwritingUIMod] = await Promise.all([
  import('./uploaded-fonts.js').catch((e) => { console.error('uploaded-fonts failed to load', e); return null; }),
  import('./custom-handwriting.js').catch((e) => { console.error('custom-handwriting failed to load', e); return null; }),
  import('./custom-handwriting-ui.js').catch((e) => { console.error('custom-handwriting-ui failed to load', e); return null; }),
]);

/* ---------------- state ---------------- */
const state = { ...DEFAULTS };
let layout = null;
let busy = false;

/* ---------------- internal caches ---------------- */
const loadedFonts = new Set();
let inkButtons = null;
let currentPageCount = 0;
let needsRelayout = true;
let persistTimer = 0;
let renderTimer = 0;
let renderToken = 0;

const $ = (id) => document.getElementById(id);

const LAYOUT_AFFECTING = new Set([
  'font', 'paper', 'pageSize', 'orientation',
  'fontSize', 'lineSpacing', 'letterSpacing',
  'padding', 'showMargin',
]);

/* ---------------- helpers ---------------- */
function persistDebounced() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => save('settings', state), 300);
}

function persistNow() {
  clearTimeout(persistTimer);
  persistTimer = 0;
  save('settings', state);
}

function setStatus(text, kind = '') {
  const el = $('status');
  if (!el) return;
  el.textContent = text;
  el.className = kind;
}

function getInkButtons() {
  if (!inkButtons) inkButtons = [...document.querySelectorAll('.ink-presets button')];
  return inkButtons;
}

/** Skip the await if this font was already loaded this session. */
async function ensureFont(fontId) {
  // "My handwriting" is a set of images, not a font file. Make sure they are
  // decoded — and tolerate either exported function name (ensureLoaded or loadImages).
  if (customHandwritingMod && fontId === customHandwritingMod.CUSTOM_FONT_ID) {
    const loader = customHandwritingMod.ensureLoaded || customHandwritingMod.loadImages;
    if (typeof loader === 'function') {
      try { await loader(); } catch { /* non-fatal */ }
    }
    return;
  }
  if (loadedFonts.has(fontId)) return;
  loadedFonts.add(fontId);
  try {
    await loadFont(fontId);
  } catch {
    loadedFonts.delete(fontId);
  }
}

/* ---------------- rendering ---------------- */
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 140);
}

function applyZoomToCanvases() {
  if (!layout) return;
  const cssW = layout.width * (state.zoom / 100);
  document.querySelectorAll('#pages canvas').forEach(cv => {
    cv.style.width = cssW + 'px';
    cv.style.height = 'auto';
  });
}

function rebuildPageDOM(n, container) {
  container.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const fig = document.createElement('figure');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    const cap = document.createElement('figcaption');
    fig.appendChild(canvas);
    fig.appendChild(cap);
    frag.appendChild(fig);
  }
  container.appendChild(frag);
}

function updatePagePicker(n) {
  const picker = $('page-picker');
  if (!picker) return;
  const keep = picker.value;
  picker.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const op = document.createElement('option');
    op.value = String(i);
    op.textContent = String(i + 1);
    picker.appendChild(op);
  }
  picker.value = keep && +keep < n ? keep : '0';
}

function updateStats(text, n) {
  const statsEl = $('stats');
  if (!statsEl) return;
  const s = countStats(text, n);
  statsEl.textContent = t('statsFormat', {
    chars: s.chars,
    words: s.words,
    pages: s.pages,
    pageWord: s.pages === 1 ? t('pageWordSingular') : t('pageWordPlural'),
  });
}

async function render() {
  const textEl = $('text-input');
  if (!textEl) return;

  const myToken = ++renderToken;
  await ensureFont(state.font);

  const text = textEl.value;

  if (needsRelayout || !layout) {
    layout = computeLayout(state, text);
    needsRelayout = false;
  }

  const container = $('pages');
  const n = layout.pages.length;
  const cssW = layout.width * (state.zoom / 100);

  if (n !== currentPageCount) {
    rebuildPageDOM(n, container);
    updatePagePicker(n);
    currentPageCount = n;
  }

  const canvases = container.querySelectorAll('canvas');

  const drawOne = (i) => {
    const cv = canvases[i];
    if (!cv) return;
    renderPage(cv, layout, state, i, 1.5);
    cv.style.width = cssW + 'px';
    cv.style.height = 'auto';
    cv.setAttribute('aria-label', `Page ${i + 1} of ${n}`);
    const cap = cv.parentElement.querySelector('figcaption');
    if (cap) cap.textContent = `Page ${i + 1} of ${n}`;
  };

  const syncCount = Math.min(2, n);
  for (let i = 0; i < syncCount; i++) drawOne(i);

  if (n > syncCount) {
    let next = syncCount;
    const idle = (deadline) => {
      if (myToken !== renderToken) return;
      while (next < n && (deadline.timeRemaining() > 4 || deadline.didTimeout)) {
        drawOne(next++);
      }
      if (next < n) scheduleIdle(idle);
    };
    scheduleIdle(idle);
  }

  updateStats(text, n);
}

function scheduleIdle(callback) {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(callback, { timeout: 200 });
  } else {
    requestAnimationFrame(() => callback({ timeRemaining: () => 8, didTimeout: true }));
  }
}

/* ---------------- controls ---------------- */
function syncAllUI() {
  const syncControls = $('settings-grid')?._sync;
  if (syncControls) syncControls();

  const updateSel = $('font-gallery')?._updateSel;
  if (updateSel) updateSel(state.font);

  getInkButtons().forEach(b => {
    const preset = INK_PRESETS.find(p => p.id === b.dataset.inkId);
    if (preset) {
      b.setAttribute('aria-pressed',
        preset.ink.toLowerCase() === state.ink.toLowerCase() ? 'true' : 'false');
    }
  });
}

function applyStateChange(key, value) {
  state[key] = value;

  if (key === 'paper' && PAPERS[value]?.gap) {
    state.lineSpacing = PAPERS[value].gap;
  }

  if (key === 'zoom') {
    applyZoomToCanvases();
    persistDebounced();
    syncAllUI();
    return;
  }

  if (LAYOUT_AFFECTING.has(key)) needsRelayout = true;
  persistDebounced();
  syncAllUI();
  scheduleRender();
}

/* ---------------- font gallery ---------------- */
function initFontGallery() {
  rebuildFontGallery();
}

function rebuildFontGallery() {
  const container = $('font-gallery');
  if (!container) return;

  const onDelete = uploadedFontsMod
    ? async (fontId) => {
        if (!confirm('Remove this uploaded font? This cannot be undone.')) return;
        try {
          await uploadedFontsMod.removeUploadedFont(fontId);
          if (state.font === fontId) {
            state.font = DEFAULTS.font;
            needsRelayout = true;
          }
          rebuildFontGallery();
          syncAllUI();
          scheduleRender();
        } catch (err) {
          console.error(err);
          alert('Could not remove the font: ' + (err?.message || 'unknown error'));
        }
      }
    : null;

  const updateSel = buildFontGallery(
    container,
    state.font,
    (fontId) => {
      state.font = fontId;
      needsRelayout = true;
      persistDebounced();
      syncAllUI();
      scheduleRender();
    },
    onDelete,
    {
      custom: !!(customHandwritingMod && customHandwritingMod.hasStore()),
      uploaded: uploadedFontsMod ? uploadedFontsMod.getUploadedFonts() : [],
    }
  );
  container._updateSel = updateSel;

  const search = $('font-search');
  if (search) {
    search.oninput = () => filterFontGallery(container, search.value);
    if (search.value) filterFontGallery(container, search.value);
  }
}

/* ---------------- settings panel ---------------- */
function initSettingsPanel() {
  const container = $('settings-grid');
  if (!container) return;
  const sync = buildControls(container, state, applyStateChange);
  container._sync = sync;
}

/* ---------------- ink presets ---------------- */
function initInkPresets() {
  const container = $('ink-presets');
  if (!container) return;
  container.innerHTML = '';
  for (const preset of INK_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.inkId = preset.id;
    btn.style.borderLeftColor = preset.ink;
    btn.textContent = preset.label;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      state.ink = preset.ink;
      state.inkIntensity = preset.intensity;
      persistDebounced();
      syncAllUI();
      scheduleRender();
    });
    container.appendChild(btn);
  }
  inkButtons = [...container.querySelectorAll('button')];
}

/* ---------------- presets ---------------- */
function initPresets() {
  const container = $('preset-buttons');
  if (!container) return;
  container.innerHTML = '';
  for (const [key, preset] of Object.entries(PRESETS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sm';
    btn.textContent = preset.label;
    btn.addEventListener('click', () => {
      Object.assign(state, preset.settings);
      needsRelayout = true;
      persistDebounced();
      syncAllUI();
      scheduleRender();
      announce(`Preset applied: ${preset.label}`);
    });
    container.appendChild(btn);
  }
}

/* ---------------- editor actions ---------------- */
function initEditorActions() {
  const textEl = $('text-input');
  if (!textEl) return;

  const savedText = load('text', null);
  textEl.value = savedText !== null ? savedText : SAMPLES.letter;
  textEl.maxLength = MAX_CHARS;

  textEl.addEventListener('input', () => {
    save('text', textEl.value);
    needsRelayout = true;
    scheduleRender();
  });

  $('btn-example')?.addEventListener('click', () => {
    textEl.value = SAMPLES.letter;
    save('text', textEl.value);
    needsRelayout = true;
    scheduleRender();
    announce('Example text inserted');
  });

  $('btn-clear')?.addEventListener('click', () => {
    if (!textEl.value) return;
    if (!confirm('Clear all text? This cannot be undone.')) return;
    textEl.value = '';
    save('text', '');
    needsRelayout = true;
    scheduleRender();
    announce('Text cleared');
    textEl.focus();
  });

  $('btn-reset')?.addEventListener('click', () => {
    Object.assign(state, DEFAULTS);
    needsRelayout = true;
    persistNow();
    syncAllUI();
    scheduleRender();
    setStatus(t('msgSettingsReset'), 'ok');
  });

  $('btn-erase')?.addEventListener('click', async () => {
    if (!confirm('Erase your text, settings, saved handwriting and uploaded fonts from this browser?')) return;
    clearAll();
    customHandwritingMod?.clearStore?.();
    try { await uploadedFontsMod?.clearAllUploadedFonts?.(); } catch { /* ignore */ }
    textEl.value = '';
    Object.assign(state, DEFAULTS);
    needsRelayout = true;
    rebuildFontGallery();
    syncAllUI();
    scheduleRender();
    setStatus(t('msgErased'), 'ok');
  });
}

/* ---------------- theme ---------------- */
function initThemeButton() {
  $('theme-toggle')?.addEventListener('click', toggleTheme);
  syncThemeButton();
}

/* ---------------- share ---------------- */
async function handleShare() {
  const url = document.querySelector('link[rel="canonical"]')?.href || (location.origin + location.pathname);
  const shareData = {
    title: 'Text to Handwriting Converter',
    text: 'Turn typed text into handwritten pages — free, no signup, no watermark.',
    url,
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      setStatus(t('msgLinkCopied'), 'ok');
    } else {
      window.prompt('Copy this link:', url);
    }
  } catch (err) {
    if (err?.name !== 'AbortError') setStatus(t('msgShareFailed'), 'err');
  }
}

/* ---------------- export ---------------- */
function setBusy(value) {
  busy = value;
  ['btn-pdf', 'btn-png-all', 'btn-png-this', 'btn-print'].forEach(id => {
    const el = $(id);
    if (el) el.disabled = value;
  });
}

function handleExportError(err) {
  console.error(err);
  setStatus(t('msgExportFailed', { error: err?.message || 'unknown error' }), 'err');
  setBusy(false);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function initExportButtons() {
  $('btn-pdf')?.addEventListener('click', async () => {
    if (busy || !layout) return;
    setBusy(true);
    setStatus(t('msgPreparingPDF', { i: 1, n: layout.pages.length }));
    try {
      await ensureFont(state.font);
      const blob = await exportPDF(layout, state, (i, n) => {
        setStatus(t('msgPreparingPDF', { i, n }));
      });
      downloadBlob(blob, 'handwriting.pdf');
      setStatus(t('msgDownloadedPDF'), 'ok');
    } catch (err) {
      handleExportError(err);
      return;
    }
    setBusy(false);
  });

  $('btn-png-this')?.addEventListener('click', async () => {
    if (busy || !layout) return;
    setBusy(true);
    try {
      await ensureFont(state.font);
      const idx = +($('page-picker')?.value || 0);
      setStatus(t('msgPreparingPNG'));
      const blob = await exportPagePNG(layout, state, idx);
      downloadBlob(blob, `handwriting-page-${idx + 1}.png`);
      setStatus(t('msgDownloadedPNG', { n: idx + 1 }), 'ok');
    } catch (err) {
      handleExportError(err);
      return;
    }
    setBusy(false);
  });

  $('btn-png-all')?.addEventListener('click', async () => {
    if (busy || !layout) return;
    setBusy(true);
    try {
      await ensureFont(state.font);
      setStatus(t('msgPreparingPNG'));
      const zip = await exportAllPNGZip(layout, state, 2.5, (i, n) => {
        setStatus(t('msgPreparingPNG') + ` (${i}/${n})`);
      });
      downloadBlob(new Blob([zip], { type: 'application/zip' }), 'handwriting-pages.zip');
      setStatus(t('msgDownloadedPNGs', { n: layout.pages.length }), 'ok');
    } catch (err) {
      handleExportError(err);
      return;
    }
    setBusy(false);
  });

  $('btn-print')?.addEventListener('click', async () => {
    if (busy || !layout) return;
    setBusy(true);
    try {
      await ensureFont(state.font);
      await printDocument(layout, state);
      setBusy(false);
    } catch (err) {
      handleExportError(err);
    }
  });

  $('btn-share')?.addEventListener('click', handleShare);
}

/* ---------------- zoom ---------------- */
function initZoom() {
  $('btn-fit')?.addEventListener('click', () => {
    if (!layout) return;
    const container = $('pages');
    const avail = (container?.clientWidth || window.innerWidth) - 24;
    const zoom = Math.max(30, Math.min(130, Math.floor((avail / layout.width) * 100)));
    state.zoom = zoom;
    applyZoomToCanvases();
    persistDebounced();
    syncAllUI();
  });
}

/* ---------------- tabs (mobile) ---------------- */
function initTabs() {
  const tool = $('tool');
  if (!tool) return;
  $('tab-edit')?.addEventListener('click', () => {
    tool.dataset.tab = 'edit';
    $('tab-edit').setAttribute('aria-selected', 'true');
    $('tab-preview').setAttribute('aria-selected', 'false');
    window.scrollTo(0, 0);
  });
  $('tab-preview')?.addEventListener('click', () => {
    tool.dataset.tab = 'preview';
    $('tab-edit').setAttribute('aria-selected', 'false');
    $('tab-preview').setAttribute('aria-selected', 'true');
    window.scrollTo(0, 0);
  });
}

/* ---------------- custom handwriting (image sample) ---------------- */
function initCustomHandwriting() {
  const btn = $('btn-my-handwriting');
  const importBtn = $('btn-import-sample');
  const heroImportBtn = $('btn-hero-import');

  // Feature module failed to load — hide the buttons instead of dead controls.
  if (!customHandwritingUIMod || !customHandwritingMod) {
    if (btn) btn.hidden = true;
    if (importBtn) importBtn.hidden = true;
    if (heroImportBtn) heroImportBtn.hidden = true;
    return;
  }

  // Works regardless of whether the UI calls onComplete() with args or not:
  // we inspect hasStore() to know if a sample was saved or deleted.
  const onComplete = async () => {
    const hasSample = customHandwritingMod.hasStore?.() ?? false;
    const wasCustom = state.font === customHandwritingMod.CUSTOM_FONT_ID;

    if (hasSample) {
      // Saved a new sample → select it right away
      state.font = customHandwritingMod.CUSTOM_FONT_ID;
      needsRelayout = true;
      persistNow();
      rebuildFontGallery();
      syncAllUI();
      await ensureFont(state.font);
      scheduleRender();
      announce('Your handwriting is ready and selected');
    } else {
      // Store is empty → user deleted the sample
      if (wasCustom) {
        state.font = DEFAULTS.font;
        needsRelayout = true;
        persistNow();
      }
      rebuildFontGallery();
      syncAllUI();
      scheduleRender();
    }
  };

  btn?.addEventListener('click', () => {
    customHandwritingUIMod.openModal(onComplete);
  });

  // "Import sample" opens directly on the image/PDF tab (mode: 'sample')
  importBtn?.addEventListener('click', () => {
    customHandwritingUIMod.openModal(onComplete, { mode: 'sample' });
  });

  // Hero CTA — scroll to the tool, then open the modal
  heroImportBtn?.addEventListener('click', () => {
    document.getElementById('tool')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => btn?.click(), 300);
  });
}

/* ---------------- uploaded fonts ---------------- */
function initFontUpload() {
  const btn = $('btn-upload-font');
  const input = $('font-file-input');
  if (!btn || !input) return;

  if (!uploadedFontsMod) {
    btn.hidden = true;
    return;
  }

  btn.addEventListener('click', () => input.click());

  input.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setStatus(`Uploading ${file.name}…`);
    try {
      const record = await uploadedFontsMod.addUploadedFont(file);
      rebuildFontGallery();
      state.font = record.id;
      needsRelayout = true;
      persistNow();
      syncAllUI();
      scheduleRender();
      setStatus(`Font "${record.name}" added.`, 'ok');
      announce(`Font ${record.name} uploaded`);
    } catch (err) {
      console.error(err);
      const msg = err?.message || 'Could not upload font.';
      setStatus(msg, 'err');
      alert(msg);
    }
  });
}

/* ---------------- unload cleanup ---------------- */
function initUnloadCleanup() {
  window.addEventListener('beforeunload', () => {
    if (persistTimer) {
      clearTimeout(persistTimer);
      save('settings', state);
    }
    clearTimeout(renderTimer);
  });
}

/* ---------------- init ---------------- */
async function main() {
  const savedSettings = load('settings', null);
  if (savedSettings && typeof savedSettings === 'object') {
    Object.assign(state, savedSettings);
  }

  if (uploadedFontsMod) {
    try { await uploadedFontsMod.loadAllUploadedFonts(); } catch { /* ignore */ }
    if (uploadedFontsMod.isUploadedFontId(state.font) &&
        !uploadedFontsMod.getUploadedFont(state.font)) {
      state.font = DEFAULTS.font;
    }
  }

  if (customHandwritingMod) {
    try {
      if (customHandwritingMod.hasStore?.()) {
        const loader = customHandwritingMod.ensureLoaded || customHandwritingMod.loadImages;
        if (typeof loader === 'function') await loader();
      }
    } catch { /* ignore */ }
    if (state.font === customHandwritingMod.CUSTOM_FONT_ID &&
        !customHandwritingMod.hasStore?.()) {
      state.font = DEFAULTS.font;
    }
  }

  initTheme();
  initLanguage();
  initThemeButton();
  initEditorActions();
  initFontGallery();
  initSettingsPanel();
  initInkPresets();
  initPresets();
  initCustomHandwriting();
  initFontUpload();
  initExportButtons();
  initZoom();
  initTabs();
  initUnloadCleanup();

  syncAllUI();
  await render();
}

main().catch(err => {
  console.error('Initialization error:', err);
  setStatus('Failed to initialize. Please reload the page.', 'err');
});