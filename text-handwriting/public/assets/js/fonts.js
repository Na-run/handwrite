/* ---------- Optional feature modules ----------
 * Imported dynamically so a missing file disables only that feature,
 * not the whole font module. */
let UPLOADED = null;
try {
  UPLOADED = await import('./uploaded-fonts.js');
} catch {
  UPLOADED = null;
}

export const CUSTOM_FONT_ID = '__custom__';

/* ---------- Built-in handwriting fonts ---------- */
export const FONTS = [
  { id: 'Caveat',               name: 'Caveat',               category: 'natural',  desc: 'Everyday casual',  scale: 1    },
  { id: 'Patrick Hand',         name: 'Patrick Hand',         category: 'natural',  desc: 'Neat print',       scale: 1    },
  { id: 'Handlee',              name: 'Handlee',              category: 'natural',  desc: 'School neat',      scale: 1    },
  { id: 'Indie Flower',         name: 'Indie Flower',         category: 'natural',  desc: 'Casual print',     scale: 1    },
  { id: 'Dancing Script',       name: 'Dancing Script',       category: 'cursive',  desc: 'Elegant cursive',  scale: 1    },
  { id: 'Sacramento',           name: 'Sacramento',           category: 'cursive',  desc: 'Thin script',      scale: 1.15 },
  { id: 'Allura',               name: 'Allura',               category: 'cursive',  desc: 'Formal script',    scale: 1.15 },
  { id: 'Satisfy',              name: 'Satisfy',              category: 'cursive',  desc: 'Brush script',     scale: 1    },
  { id: 'Schoolbell',           name: 'Schoolbell',           category: 'school',   desc: 'Classroom',        scale: 1    },
  { id: 'Architects Daughter',  name: 'Architects Daughter',  category: 'school',   desc: 'Drafting',         scale: 1    },
  { id: 'Nanum Pen Script',     name: 'Nanum Pen Script',     category: 'school',   desc: 'Pen script',       scale: 1.35 },
  { id: 'Shadows Into Light',   name: 'Shadows Into Light',   category: 'casual',   desc: 'Light pen',        scale: 1    },
  { id: 'Reenie Beanie',        name: 'Reenie Beanie',        category: 'casual',   desc: 'Quick note',       scale: 1.3  },
  { id: 'Nothing You Could Do', name: 'Nothing You Could Do', category: 'casual',   desc: 'Loose',            scale: 1    },
  { id: 'Kalam',                name: 'Kalam',                category: 'rounded',  desc: 'Rounded',          scale: 1    },
  { id: 'La Belle Aurore',      name: 'La Belle Aurore',      category: 'vintage',  desc: 'Vintage',          scale: 1.1  },
  { id: 'Zeyada',               name: 'Zeyada',               category: 'vintage',  desc: 'Personal',         scale: 1.15 },
  { id: 'Great Vibes',          name: 'Great Vibes',          category: 'formal',   desc: 'Formal script',    scale: 1.2  },
  { id: 'Rock Salt',            name: 'Rock Salt',            category: 'creative', desc: 'Marker',           scale: 0.85 },
  { id: 'Gloria Hallelujah',    name: 'Gloria Hallelujah',    category: 'creative', desc: 'Bubbly',           scale: 1    },
  { id: 'Covered By Your Grace',name: 'Covered By Your Grace',category: 'creative', desc: 'Scrawl',           scale: 1    },
  { id: 'Homemade Apple',       name: 'Homemade Apple',       category: 'creative', desc: 'Slanted',          scale: 1    },
];

/* ---------- Precomputed lookup maps ---------- */
const FONT_MAP = new Map(FONTS.map(f => [f.id, f]));

const CATEGORY_MAP = new Map();

export const CATEGORIES = [
  { id: 'natural',  name: 'Natural handwriting' },
  { id: 'cursive',  name: 'Elegant cursive' },
  { id: 'school',   name: 'School handwriting' },
  { id: 'casual',   name: 'Casual notes' },
  { id: 'rounded',  name: 'Rounded handwriting' },
  { id: 'vintage',  name: 'Vintage handwriting' },
  { id: 'formal',   name: 'Formal handwriting' },
  { id: 'creative', name: 'Creative handwriting' },
];
CATEGORIES.forEach(c => CATEGORY_MAP.set(c.id, c));

/* ---------- Caches ---------- */
const fontStringCache = new Map();
const FONT_STRING_CACHE_MAX = 200;

const loadedFonts = new Set();

/* ---------- Uploaded-font detection ---------- */
function isUploadedId(id) {
  if (UPLOADED?.isUploadedFontId) return UPLOADED.isUploadedFontId(id);
  return typeof id === 'string' && id.startsWith('hw-upload-');
}

/* ---------- Public API ---------- */

export function getFont(id) {
  if (id === CUSTOM_FONT_ID) {
    return {
      id: CUSTOM_FONT_ID,
      name: 'My handwriting',
      category: 'custom',
      desc: 'From your sample',
      scale: 1,
    };
  }
  if (isUploadedId(id)) {
    const uf = UPLOADED?.getUploadedFont?.(id);
    return {
      id,
      name: uf?.name || 'Uploaded font',
      category: 'uploaded',
      desc: 'Uploaded font',
      scale: 1,
    };
  }
  return FONT_MAP.get(id) || FONTS[0];
}

export function getCategory(id) {
  return CATEGORY_MAP.get(id) || null;
}

export function fontString(settings) {
  // Image-font path: the renderer doesn't call fillText for these, but
  // pagination.js and renderer.js fallback both use this string.
  if (settings.font === CUSTOM_FONT_ID) {
    return `${Math.round(settings.fontSize)}px "Caveat", cursive`;
  }

  const font = getFont(settings.font);
  const px = Math.round(settings.fontSize * font.scale);
  const key = px + '|' + font.id;

  let str = fontStringCache.get(key);
  if (!str) {
    str = `${px}px "${font.id}", cursive`;
    if (fontStringCache.size >= FONT_STRING_CACHE_MAX) fontStringCache.clear();
    fontStringCache.set(key, str);
  }
  return str;
}

export function loadFont(name) {
  // Custom image-font: nothing to load from the network.
  if (name === CUSTOM_FONT_ID) return Promise.resolve();
  // Uploaded font: registered via FontFace at upload time.
  if (isUploadedId(name)) return Promise.resolve();
  // Already loaded this session.
  if (loadedFonts.has(name)) return Promise.resolve();

  loadedFonts.add(name);
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  return document.fonts.load(`26px "${name}"`, 'Abc xyz 123').catch(() => {
    // Let the caller retry next time (e.g. after network returns).
    loadedFonts.delete(name);
  });
}

/** Manually mark a font as loaded — e.g. after the app preloads it. */
export function markFontLoaded(name) {
  loadedFonts.add(name);
}

export function isFontLoaded(name) {
  return loadedFonts.has(name);
}