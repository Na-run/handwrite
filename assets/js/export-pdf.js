/* PDF export. Every page is drawn with the same renderer as the preview and
   placed on a PDF page of the exact paper size (A4 / Letter / A5).
   jsPDF is normally loaded by a <script> tag on the page; if that tag is
   missing or blocked, it is loaded here (local copy first, CDN second). */
import { renderPage } from './renderer.js';

const JSPDF_SOURCES = [
  new URL('./vendor/jspdf.umd.min.js', import.meta.url).href,
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
];

let loading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('Could not load ' + src)); };
    document.head.appendChild(s);
  });
}

async function getJsPDF() {
  if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
  if (!loading) {
    loading = (async () => {
      for (const src of JSPDF_SOURCES) {
        try {
          await loadScript(src);
          if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
        } catch { /* try the next source */ }
      }
      loading = null;
      throw new Error('The PDF library could not be loaded. Check your connection and try again.');
    })();
  }
  return loading;
}

/**
 * @param {object} layout     result of computeLayout()
 * @param {object} settings   current settings
 * @param {(i:number, n:number) => void} [onProgress]
 * @returns {Promise<Blob>}   the finished PDF
 */
export async function exportPDF(layout, settings, onProgress) {
  const JsPDF = await getJsPDF();
  const { pages, mmW, mmH } = layout;
  const total = pages.length;

  const pdf = new JsPDF({
    orientation: mmW > mmH ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [mmW, mmH],
    compress: true,
  });

  for (let i = 0; i < total; i++) {
    onProgress?.(i + 1, total);
    const canvas = document.createElement('canvas');
    renderPage(canvas, layout, settings, i, 2);
    const img = canvas.toDataURL('image/jpeg', 0.92);
    canvas.width = canvas.height = 0;

    if (i > 0) pdf.addPage([mmW, mmH], mmW > mmH ? 'landscape' : 'portrait');
    pdf.addImage(img, 'JPEG', 0, 0, mmW, mmH, undefined, 'FAST');

    // let the browser paint the progress message between pages
    await new Promise(r => setTimeout(r, 0));
  }

  return pdf.output('blob');
}
