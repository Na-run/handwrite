/* ============================================================
 * handwriting-studio.js
 *
 * Logic for /my-handwriting-generator/: the "My handwriting" wizard inline,
 * then a compact editor (text, paper, ink, size) with live preview and
 * PDF / PNG download — all using the user's own handwriting.
 * ============================================================ */
import { createWizard } from './custom-handwriting-ui.js';
import * as CHW from './custom-handwriting.js';
import { computeLayout } from './pagination.js';
import { renderPage } from './renderer.js';
import { exportPDF } from './export-pdf.js';
import { exportPagePNG } from './export-png.js';
import { DEFAULTS, INK_PRESETS } from './settings.js';
import { PAPERS } from './paper.js';
import { load, save } from './storage.js';

const $ = (id) => document.getElementById(id);
const SAMPLE = `Dear friend,

This page was written by my own handwriting, turned into a font right here in my browser. Nothing was uploaded anywhere.

Warm regards,
Me`;

export async function initStudio() {
  const settings = { ...DEFAULTS, font: CHW.CUSTOM_FONT_ID, paper: 'ruled', fontSize: 28, zoom: 100 };
  let layout = null, timer = 0, busy = false;

  const studio = $('studio');
  const wizardHost = $('wizard-host');
  const text = $('studio-text');
  const status = $('studio-status');
  const canvas = $('studio-canvas');

  /* ----- wizard ----- */
  const wizard = createWizard({
    onSaved: () => { showStudio(true); },
    onDeleted: () => { studio.hidden = true; },
    onDone: () => { showStudio(true); },
  });
  wizardHost.appendChild(wizard.el);
  wizard.start();

  /* ----- studio controls ----- */
  const paperSel = $('studio-paper');
  paperSel.innerHTML = Object.entries(PAPERS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
  paperSel.value = settings.paper;
  const inkBox = $('studio-ink');
  inkBox.innerHTML = INK_PRESETS.map((p) =>
    `<button type="button" class="sm" data-ink="${p.ink}" data-int="${p.intensity}" style="border-left:6px solid ${p.ink}" aria-pressed="${p.ink === settings.ink}">${p.label}</button>`).join('');

  text.value = load('studio-text', SAMPLE);

  const schedule = () => { clearTimeout(timer); timer = setTimeout(render, 120); };

  async function render() {
    if (!CHW.hasStore()) return;
    await CHW.ensureLoaded();
    layout = computeLayout(settings, text.value);
    renderPage(canvas, layout, settings, 0, 1.5);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    $('studio-pages').textContent = `${layout.pages.length} page${layout.pages.length === 1 ? '' : 's'}`;
  }

  function showStudio(scroll) {
    studio.hidden = false;
    // Make the main converter open with this handwriting selected.
    save('settings', { ...load('settings', {}), font: CHW.CUSTOM_FONT_ID });
    render();
    if (scroll) studio.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  text.addEventListener('input', () => { save('studio-text', text.value); schedule(); });
  paperSel.addEventListener('change', () => {
    settings.paper = paperSel.value;
    if (PAPERS[settings.paper]?.gap) settings.lineSpacing = PAPERS[settings.paper].gap;
    schedule();
  });
  $('studio-size').addEventListener('input', (e) => {
    settings.fontSize = +e.target.value;
    $('studio-size-val').textContent = e.target.value;
    schedule();
  });
  inkBox.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ink]');
    if (!b) return;
    settings.ink = b.dataset.ink;
    settings.inkIntensity = +b.dataset.int;
    inkBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    schedule();
  });

  const say = (msg, kind = '') => { status.textContent = msg; status.className = kind; };
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  $('studio-pdf').addEventListener('click', async () => {
    if (busy || !layout) return;
    busy = true; say('Building PDF…');
    try {
      await CHW.ensureLoaded();
      download(await exportPDF(layout, settings, (i, n) => say(`Building PDF… ${i}/${n}`)), 'my-handwriting.pdf');
      say('Downloaded my-handwriting.pdf', 'ok');
    } catch (err) { say('Export failed: ' + (err?.message || 'unknown error'), 'err'); }
    busy = false;
  });
  $('studio-png').addEventListener('click', async () => {
    if (busy || !layout) return;
    busy = true; say('Preparing PNG…');
    try {
      await CHW.ensureLoaded();
      download(await exportPagePNG(layout, settings, 0), 'my-handwriting-page-1.png');
      say('Downloaded page 1 as PNG', 'ok');
    } catch (err) { say('Export failed: ' + (err?.message || 'unknown error'), 'err'); }
    busy = false;
  });

  if (CHW.hasStore()) {
    await CHW.ensureLoaded();
    showStudio(false);
  }
}
