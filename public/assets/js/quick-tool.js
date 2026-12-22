/* Simplified converter used on the SEO landing pages. */
import { computeLayout } from './pagination.js';
import { renderPage, renderBlankPage } from './renderer.js';
import { exportPDF } from './export-pdf.js';
import { exportPagePNG } from './export-png.js';
import { FONTS, loadFont, getFont } from './fonts.js';
import { PAPERS } from './paper.js';
import { DEFAULTS } from './settings.js';

export function initQuickTool(container, overrides = {}, options = {}) {
  const settings = { ...DEFAULTS, ...overrides };
  const mode = options.mode || 'text'; // 'text' | 'blank-paper'
  let layout = null;
  let busy = false;

  container.innerHTML = '';

  /* ---- markup ---- */
  if (mode === 'blank-paper') {
    container.innerHTML = `
      <div class="qt-row">
        <label class="field">Paper
          <select id="qt-paper">${Object.entries(PAPERS).map(([k, v]) =>
            `<option value="${k}"${k === settings.paper ? ' selected' : ''}>${v.name}</option>`).join('')}
          </select>
        </label>
        <label class="field">Page size
          <select id="qt-size">
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
            <option value="a5">A5</option>
          </select>
        </label>
        <label class="field">Orientation
          <select id="qt-orient">
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </label>
      </div>
      <div class="qt-row">
        <button class="primary" id="qt-pdf">Download PDF</button>
        <button id="qt-png">Download PNG</button>
      </div>
      <p id="qt-status" role="status" style="min-height:22px"></p>
      <div class="qt-preview"><canvas id="qt-canvas"></canvas></div>
    `;
  } else {
    container.innerHTML = `
      <textarea id="qt-text" aria-label="Your text" maxlength="20000"></textarea>
      <div class="qt-row">
        <label class="field" style="flex:1;min-width:180px">Handwriting style
          <select id="qt-font">
            ${FONTS.map(f => `<option value="${f.id}"${f.id === settings.font ? ' selected' : ''}>${f.name} — ${f.desc}</option>`).join('')}
          </select>
        </label>
        <label class="field">Paper
          <select id="qt-paper">
            ${Object.entries(PAPERS).map(([k, v]) =>
              `<option value="${k}"${k === settings.paper ? ' selected' : ''}>${v.name}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="qt-row">
        <button class="primary" id="qt-pdf">Download PDF</button>
        <button id="qt-png">Download PNG</button>
      </div>
      <p id="qt-status" role="status" style="min-height:22px"></p>
      <div class="qt-preview"><canvas id="qt-canvas"></canvas></div>
    `;
  }

  const $ = (id) => container.querySelector('#' + id);
  const canvas = $('qt-canvas');
  const status = $('qt-status');

  function setStatus(msg, kind = '') {
    status.textContent = msg;
    status.className = kind;
  }

  function buildLayout() {
    if (mode === 'blank-paper') {
      const dims = computeLayout(settings, '');
      return dims;
    }
    const text = $('qt-text').value || '';
    return computeLayout(settings, text);
  }

  async function render() {
    if (mode !== 'blank-paper') await loadFont(getFont(settings.font).id);
    layout = buildLayout();

    if (mode === 'blank-paper') {
      renderBlankPage(canvas, layout, settings, 0, 1.2);
    } else {
      renderPage(canvas, layout, settings, 0, 1.2);
    }
    canvas.style.width = Math.min(layout.width * 0.55, 560) + 'px';
    canvas.style.height = 'auto';
  }

  let timer = 0;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 140);
  }

  /* ---- bindings ---- */
  if (mode !== 'blank-paper') {
    $('qt-text').value = options.sampleText || '';
    $('qt-text').addEventListener('input', schedule);
    $('qt-font').addEventListener('change', (e) => {
      settings.font = e.target.value;
      schedule();
    });
  }
  $('qt-paper').addEventListener('change', (e) => {
    settings.paper = e.target.value;
    if (PAPERS[e.target.value]?.gap) settings.lineSpacing = PAPERS[e.target.value].gap;
    schedule();
  });
  if ($('qt-size')) $('qt-size').addEventListener('change', (e) => { settings.pageSize = e.target.value; schedule(); });
  if ($('qt-orient')) $('qt-orient').addEventListener('change', (e) => { settings.orientation = e.target.value; schedule(); });

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  $('qt-pdf').addEventListener('click', async () => {
    if (busy || !layout) return;
    busy = true;
    setStatus('Building PDF…');
    try {
      const blob = await exportPDF(layout, settings, () => {});
      download(blob, 'handwriting.pdf');
      setStatus('Downloaded handwriting.pdf.', 'ok');
    } catch (err) {
      console.error(err);
      setStatus('Export failed: ' + (err?.message || 'unknown error'), 'err');
    }
    busy = false;
  });

  $('qt-png').addEventListener('click', async () => {
    if (busy || !layout) return;
    busy = true;
    setStatus('Preparing PNG…');
    try {
      const blob = await exportPagePNG(layout, settings, 0);
      download(blob, 'handwriting-page-1.png');
      setStatus('Downloaded page 1 as PNG.', 'ok');
    } catch (err) {
      console.error(err);
      setStatus('Export failed: ' + (err?.message || 'unknown error'), 'err');
    }
    busy = false;
  });

  render();
  return { render, settings };
}