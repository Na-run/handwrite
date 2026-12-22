import { renderPage } from './renderer.js';

export async function printDocument(layout, settings) {
  const { pages, mmW, mmH } = layout;
  const scale = 2;
  const images = [];
  for (let i = 0; i < pages.length; i++) {
    const canvas = document.createElement('canvas');
    renderPage(canvas, layout, settings, i, scale);
    images.push(canvas.toDataURL('image/png'));
    canvas.width = canvas.height = 0;
  }

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  doc.open();
  doc.write(
    `<!DOCTYPE html><html><head><title>Print</title><style>` +
    `@page{size:${mmW}mm ${mmH}mm;margin:0}` +
    `html,body{margin:0;padding:0}` +
    `img{display:block;width:${mmW}mm;height:${mmH}mm;page-break-after:always}` +
    `img:last-child{page-break-after:auto}` +
    `</style></head><body>${images.map(src => `<img src="${src}" alt="">`).join('')}</body></html>`
  );
  doc.close();

  await new Promise(resolve => {
    const imgs = doc.querySelectorAll('img');
    if (!imgs.length) return resolve();
    let loaded = 0;
    const done = () => { if (++loaded >= imgs.length) resolve(); };
    imgs.forEach(img => {
      if (img.complete) done();
      else { img.onload = done; img.onerror = done; }
    });
  });

  iframe.contentWindow.focus();
  iframe.contentWindow.print();
  setTimeout(() => iframe.remove(), 1500);
}