# HandWrite — Text to Handwriting Converter

Free browser-based converter: typed text → handwritten pages on ruled/grid/dotted paper → PNG, ZIP, PDF, print.
Includes **My handwriting**: turn a photo of your own writing into a font (all in the browser).

## Run locally
Do NOT double-click `index.html` (ES modules are blocked on `file://`). Serve `public/`:

    npm run dev                          # http://localhost:5173
    # or: cd public && python3 -m http.server 5173

    npm test                             # unit tests (pagination, glyph utils)

## Before launch (3 things)
1. `npm run set-domain -- https://your-domain.com you@your-domain.com`
   Replaces `https://text-handwriting.example` (canonicals, OG, JSON-LD, sitemap, robots, llms.txt)
   and `{{CONTACT_EMAIL}}` on /contact/.
2. Deploy: `npx wrangler login && npx wrangler pages deploy` (Cloudflare Pages; `_headers` and `_redirects` are honoured).
3. Submit `https://your-domain.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

## URL structure
Clean directory URLs (`/about/`, `/my-handwriting-generator/`). Old `/pages/*.html` URLs 301-redirect via `public/_redirects`.

## My handwriting (how it works)
- `assets/js/glyph-utils.js` — perspective (homography) warp, lighting normalisation, connected components, ink isolation, auto-detect of the sheet frame.
- `assets/js/custom-handwriting.js` — saved glyph set (localStorage), measuring/drawing with ink-colour tinting, template extraction.
- `assets/js/sample-handwriting.js` — "use a sample I already wrote" (photo/scan/PDF + typed text).
- `assets/js/custom-handwriting-ui.js` — wizard (modal on the main page, inline on `/my-handwriting-generator/`).
- `assets/js/handwriting-studio.js` — editor + export on `/my-handwriting-generator/`.
- Printable sheet: `/my-handwriting-generator/sample-sheet/` (10×8 grid, 80 characters, A4/Letter PDF). The cell geometry constants in `glyph-utils.js` (`CELL`) must match the sheet's CSS/PDF drawing.

## Self-hosted assets (no third-party requests)
- Fonts: `assets/fonts/` (woff2 from @fontsource, latin / latin-ext / cyrillic subsets, SIL OFL 1.1 / Apache 2.0). Regenerate by installing the `@fontsource/*` packages and copying files + `fonts.css`.
- jsPDF 2.5.1 and PDF.js 3.11.174: `assets/js/vendor/`.

## Known limitations
- PDF pages are images (text not selectable).
- Joined-up cursive cannot be split into letters; the sample sheet and "sample" mode are for print-style handwriting.
- One image per character (repeated letters are identical apart from a tiny rotation/offset wobble).
- Canvas `letterSpacing` needs Chrome 99+/Firefox 110+/Safari 16.4+.
- UI is translated into 6 languages; long-form SEO copy and the handwriting wizard are English only.
