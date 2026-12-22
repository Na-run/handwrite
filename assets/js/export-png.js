import { renderPage } from './renderer.js';
import { createZip } from './export-zip.js';

function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('The browser could not encode the image.'));
    }, type, quality);
  });
}

export async function exportPagePNG(layout, settings, pageIndex, scale = 2.5) {
  const canvas = document.createElement('canvas');
  renderPage(canvas, layout, settings, pageIndex, scale);
  const blob = await canvasToBlob(canvas, 'image/png');
  canvas.width = canvas.height = 0;
  return blob;
}

export async function exportAllPNGZip(layout, settings, scale = 2.5, onProgress) {
  const files = [];
  const total = layout.pages.length;
  for (let i = 0; i < total; i++) {
    onProgress?.(i + 1, total);
    const canvas = document.createElement('canvas');
    renderPage(canvas, layout, settings, i, scale);
    const blob = await canvasToBlob(canvas, 'image/png');
    canvas.width = canvas.height = 0;
    const buf = await blob.arrayBuffer();
    files.push({
      name: `handwriting-page-${String(i + 1).padStart(2, '0')}.png`,
      data: new Uint8Array(buf),
    });
    await new Promise(r => setTimeout(r, 0));
  }
  return createZip(files);
}