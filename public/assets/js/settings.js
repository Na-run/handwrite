import { FONTS, CATEGORIES, CUSTOM_FONT_ID } from './fonts.js';
import { PAPERS } from './paper.js';
import { PAGE_SIZES } from './pagination.js';

export const DEFAULTS = {
  font: 'Caveat',
  paper: 'ruled',
  pageSize: 'a4',
  orientation: 'portrait',
  align: 'left',
  fontSize: 26,
  lineSpacing: 32,
  letterSpacing: 0,
  slant: 0,
  padding: 56,
  ink: '#1b2a6b',
  inkIntensity: 90,
  zoom: 70,
  naturalVariation: true,
  showMargin: true,
  pageNumbers: false,
  tracing: false,
};

export const GROUPS = {
  paper:   'Page and paper',
  writing: 'Writing',
  ink:     'Ink',
  view:    'View',
};

export const SCHEMA = [
  { key: 'paper',            type: 'select',   label: 'Paper',        group: 'paper',   options: Object.entries(PAPERS).map(([k, v]) => [k, v.name]) },
  { key: 'pageSize',         type: 'select',   label: 'Page size',    group: 'paper',   options: Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.name]) },
  { key: 'orientation',      type: 'select',   label: 'Orientation',  group: 'paper',   options: [['portrait', 'Portrait'], ['landscape', 'Landscape']] },
  { key: 'padding',          type: 'range',    label: 'Page padding', group: 'paper',   min: 24, max: 110, step: 2 },
  { key: 'align',            type: 'select',   label: 'Alignment',    group: 'writing', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
  { key: 'fontSize',         type: 'range',    label: 'Font size',    group: 'writing', min: 14, max: 48, step: 1 },
  { key: 'lineSpacing',      type: 'range',    label: 'Line spacing', group: 'writing', min: 20, max: 48, step: 1 },
  { key: 'letterSpacing',    type: 'range',    label: 'Letter spacing', group: 'writing', min: -1, max: 6, step: 0.5 },
  { key: 'slant',            type: 'range',    label: 'Slant',        group: 'writing', min: -10, max: 25, step: 1 },
  { key: 'naturalVariation', type: 'checkbox', label: 'Natural variation (tiny, repeatable wobble)', group: 'writing' },
  { key: 'showMargin',       type: 'checkbox', label: 'Show margin line', group: 'writing' },
  { key: 'ink',              type: 'color',    label: 'Ink color',    group: 'ink' },
  { key: 'inkIntensity',     type: 'range',    label: 'Ink intensity', group: 'ink',    min: 50, max: 100, step: 1 },
  { key: 'zoom',             type: 'range',    label: 'Preview zoom %', group: 'view',  min: 30, max: 130, step: 5 },
  { key: 'pageNumbers',      type: 'checkbox', label: 'Show page numbers', group: 'view' },
  { key: 'tracing',          type: 'checkbox', label: 'Tracing mode (faint text for practice sheets)', group: 'view' },
];

export const INK_PRESETS = [
  { id: 'blue',   label: 'Blue pen',   ink: '#1b2a6b', intensity: 90 },
  { id: 'black',  label: 'Black pen',  ink: '#16161a', intensity: 95 },
  { id: 'red',    label: 'Red pen',    ink: '#b3261e', intensity: 90 },
  { id: 'green',  label: 'Green pen',  ink: '#1f5f3a', intensity: 90 },
  { id: 'pencil', label: 'Pencil',     ink: '#4a4d55', intensity: 70 },
];

export const PRESETS = {
  everyday: {
    label: 'Everyday handwriting',
    settings: { font: 'Caveat', paper: 'ruled', ink: '#1b2a6b', fontSize: 26, inkIntensity: 90 },
  },
  elegantLetter: {
    label: 'Elegant letter',
    settings: { font: 'Great Vibes', paper: 'cream', ink: '#16161a', fontSize: 28, slant: 4 },
  },
  schoolNotebook: {
    label: 'School notebook',
    settings: { font: 'Patrick Hand', paper: 'college', ink: '#1b2a6b', fontSize: 24 },
  },
  studyNotes: {
    label: 'Study notes',
    settings: { font: 'Kalam', paper: 'grid', ink: '#16161a', fontSize: 22 },
  },
  vintageLetter: {
    label: 'Vintage letter',
    settings: { font: 'La Belle Aurore', paper: 'vintage', ink: '#4a3520', fontSize: 26 },
  },
  journal: {
    label: 'Handwritten journal',
    settings: { font: 'Indie Flower', paper: 'dots', ink: '#1b2a6b', fontSize: 24 },
  },
};


export function buildControls(container, stateOrGetter, onInput) {
  const getState = typeof stateOrGetter === 'function' ? stateOrGetter : () => stateOrGetter;
  const state = getState();

  container.innerHTML = '';

  const frag = document.createDocumentFragment();
  const refs = new Map(); // key → { input, valueSpan, type }
  let lastGroup = null;

  for (const item of SCHEMA) {
    if (item.group && item.group !== lastGroup) {
      lastGroup = item.group;
      const h = document.createElement('h3');
      h.className = 'settings-group';
      h.textContent = GROUPS[item.group] || item.group;
      frag.appendChild(h);
    }

    const label = document.createElement('label');
    label.className = 'field';
    let input;
    let valueSpan = null;

    if (item.type === 'checkbox') {
      label.classList.add('chk');
      input = document.createElement('input');
      input.type = 'checkbox';
      input.id = 'c_' + item.key;
      input.checked = !!state[item.key];
      input.addEventListener('input', () => onInput(item.key, input.checked));
      label.appendChild(input);
      label.appendChild(document.createTextNode(item.label));
    } else {
      const b = document.createElement('b');
      b.textContent = item.label;
      if (item.type === 'range') {
        valueSpan = document.createElement('span');
        valueSpan.id = 'v_' + item.key;
        valueSpan.textContent = String(state[item.key]);
        b.appendChild(valueSpan);
      }
      label.appendChild(b);

      if (item.type === 'select') {
        input = document.createElement('select');
        for (const [val, text] of item.options) {
          const op = document.createElement('option');
          op.value = val;
          op.textContent = text;
          input.appendChild(op);
        }
        input.value = state[item.key];
        input.addEventListener('input', () => onInput(item.key, input.value));
      } else {
        input = document.createElement('input');
        input.type = item.type;
        if (item.type === 'range') {
          input.min = item.min;
          input.max = item.max;
          input.step = item.step;
          input.value = state[item.key];
          input.addEventListener('input', () => {
            valueSpan.textContent = input.value;
            onInput(item.key, +input.value);
          });
        } else if (item.type === 'color') {
          input.value = state[item.key];
          input.addEventListener('input', () => onInput(item.key, input.value));
        }
      }
      input.id = 'c_' + item.key;
      label.appendChild(input);
    }

    refs.set(item.key, { input, valueSpan, type: item.type });
    frag.appendChild(label);
  }

  container.appendChild(frag);

  return function sync() {
    const s = getState();
    for (const [key, r] of refs) {
      const v = s[key];
      if (r.type === 'checkbox') {
        r.input.checked = !!v;
      } else if (r.type === 'range') {
        r.input.value = v;
        if (r.valueSpan) r.valueSpan.textContent = String(v);
      } else {
        r.input.value = v;
      }
    }
  };
}

/* ============================================================
 * Font gallery
 * ============================================================ */

/**
 * Build the font gallery.
 *
 * @param {HTMLElement} container
 * @param {string} selectedFont
 * @param {(fontId: string) => void} onSelect
 * @param {((fontId: string) => void) | null} [onDelete]
 *        Delete handler for uploaded fonts. Null = no delete buttons shown.
 * @param {{ custom?: boolean, uploaded?: Array<{id: string, name: string}> }} [extra]
 *        `custom` → show the "Your handwriting" section (image sample exists)
 *        `uploaded` → show the "Uploaded fonts" section
 * @returns {(fontId: string) => void} updates the highlighted font
 */
export function buildFontGallery(container, selectedFont, onSelect, onDelete = null, extra = {}) {
  container.innerHTML = '';

  const frag = document.createDocumentFragment();

  const addButton = (grid, { id, name, search, previewFamily, previewText, deletable }) => {
    const wrap = document.createElement('div');
    wrap.className = 'font-item';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'font-button';
    btn.dataset.font = id;
    btn.dataset.search = search.toLowerCase();
    btn.setAttribute('aria-pressed', id === selectedFont ? 'true' : 'false');

    const preview = document.createElement('span');
    preview.className = 'font-preview';
    if (previewFamily) preview.style.fontFamily = previewFamily;
    preview.textContent = previewText || 'Hello there';

    const label = document.createElement('span');
    label.className = 'font-name';
    label.textContent = name;

    btn.appendChild(preview);
    btn.appendChild(label);
    btn.addEventListener('click', () => onSelect(id));
    wrap.appendChild(btn);

    if (deletable && onDelete) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'font-delete';
      del.setAttribute('aria-label', `Remove font ${name}`);
      del.title = 'Remove this font';
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        onDelete(id);
      });
      wrap.appendChild(del);
    }
    grid.appendChild(wrap);
  };

  const addSection = (title, id) => {
    const header = document.createElement('h3');
    header.className = 'font-category';
    header.textContent = title;
    frag.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'font-grid';
    grid.dataset.section = id;
    frag.appendChild(grid);
    return grid;
  };

  // 1. "Your handwriting" (custom image sample) — only if one is saved
  if (extra.custom) {
    const grid = addSection('Your handwriting', 'custom');
    addButton(grid, {
      id: CUSTOM_FONT_ID,
      name: 'My handwriting',
      search: 'my handwriting custom own your sample',
      previewFamily: '"Caveat", cursive',
      previewText: '✍ From your sample',
    });
  }

  // 2. "Uploaded fonts" (user-supplied .ttf/.otf/.woff) — only if any exist
  if (extra.uploaded && extra.uploaded.length) {
    const grid = addSection('Uploaded fonts', 'uploaded');
    for (const f of extra.uploaded) {
      addButton(grid, {
        id: f.id,
        name: f.name,
        search: `${f.name} uploaded font`,
        previewFamily: `"${f.id}", cursive`,
        deletable: true,
      });
    }
  }

  // 3. Built-in categories
  for (const cat of CATEGORIES) {
    const fonts = FONTS.filter((f) => f.category === cat.id);
    if (!fonts.length) continue;
    const grid = addSection(cat.name, cat.id);
    for (const font of fonts) {
      addButton(grid, {
        id: font.id,
        name: font.name,
        search: `${font.name} ${font.category} ${font.desc}`,
        previewFamily: `"${font.id}", cursive`,
      });
    }
  }

  container.appendChild(frag);

  return function updateSelection(fontId) {
    container.querySelectorAll('.font-button').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.font === fontId ? 'true' : 'false');
    });
  };
}

/* ============================================================
 * Font gallery filtering (debounced)
 * ============================================================ */

let _filterTimer = 0;

export function filterFontGallery(container, query) {
  clearTimeout(_filterTimer);
  _filterTimer = setTimeout(() => {
    const q = query.trim().toLowerCase();
    container.querySelectorAll('.font-item').forEach((item) => {
      const b = item.querySelector('.font-button');
      item.hidden = q !== '' && !b.dataset.search.includes(q);
    });
    container.querySelectorAll('.font-grid').forEach((grid) => {
      const anyVisible = [...grid.children].some((c) => !c.hidden);
      grid.hidden = !anyVisible;
      const header = grid.previousElementSibling;
      if (header && header.classList.contains('font-category')) header.hidden = !anyVisible;
    });
  }, 60);
}