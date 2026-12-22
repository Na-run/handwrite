/* ============================================================
 * pdf-to-image.js
 *
 * Turns a user-uploaded file (image OR pdf) into an HTMLImageElement.
 * PDFs are rasterised on the first page only, using PDF.js (lazy-loaded
 * from ./vendor the first time a PDF is uploaded).
 * ============================================================ */

// PDF.js 3.11.174 (Apache-2.0) is self-hosted in ./vendor so nothing is fetched
// from a third party and PDF import works offline.
const PDFJS_CDN = new URL('./vendor/pdf.min.js', import.meta.url).href;
const PDFJS_WORKER = new URL('./vendor/pdf.worker.min.js', import.meta.url).href;

let pdfjsPromise = null;

function loadPdfJs() {
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = new Promise((resolve, reject) => {
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      resolve(window.pdfjsLib);
      return;
    }
    const s = document.createElement('script');
    s.src = PDFJS_CDN;
    s.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(window.pdfjsLib);
      } else {
        reject(new Error('PDF.js loaded but pdfjsLib is missing.'));
      }
    };
    s.onerror = () => reject(new Error('Could not load the PDF reader. Check your connection and try again.'));
    document.head.appendChild(s);
  });
  return pdfjsPromise;
}

function isPdfFile(file) {
  return (
    file.type === 'application/pdf' ||
    /\.pdf$/i.test(file.name || '')
  );
}

function isImageFile(file) {
  return (
    (file.type && file.type.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || '')
  );
}

/**
 * Rasterise the first page of a PDF to an HTMLImageElement.
 * Uses a 2× scale so glyphs are crisp enough for extraction.
 */
async function pdfToImage(file) {
  const pdfjsLib = await loadPdfJs();
  const arrayBuffer = await file.arrayBuffer();

  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  } catch (err) {
    throw new Error('Could not read that PDF. It may be password-protected or corrupted.');
  }

  if (pdf.numPages === 0) throw new Error('The PDF has no pages.');

  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 2.5 });

  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not render PDF page.'));
    img.src = canvas.toDataURL('image/png');
  });
}

/**
 * Public API — accepts any File from an <input type="file"> and returns
 * an HTMLImageElement ready for the alignment canvas.
 */
export async function loadFileAsImage(file) {
  if (!file) throw new Error('No file provided.');
  if (isPdfFile(file)) return pdfToImage(file);
  if (isImageFile(file)) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not load that image.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Could not read the file.'));
      reader.readAsDataURL(file);
    });
  }
  throw new Error('Unsupported file type. Upload an image (PNG, JPG, WEBP) or a PDF.');
}