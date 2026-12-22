import { test } from 'node:test';
import assert from 'node:assert/strict';

const U = await import('../public/assets/js/glyph-utils.js');
const C = await import('../public/assets/js/custom-handwriting.js');

test('template has 80 unique characters in a 10x8 grid', () => {
  assert.equal(U.TEMPLATE_CHARS.length, 80);
  assert.equal(new Set(U.TEMPLATE_CHARS).size, 80);
  assert.equal(U.TEMPLATE_COLS * U.TEMPLATE_ROWS, 80);
});

test('median', () => {
  assert.equal(U.median([3, 1, 2]), 2);
  assert.equal(U.median([1, 2, 3, 4]), 2.5);
  assert.equal(U.median([]), 0);
});

test('labelComponents separates blobs and joins diagonals (8-connectivity)', () => {
  const w = 6, h = 3;
  const mask = new Uint8Array([
    1, 1, 0, 0, 0, 1,
    0, 0, 1, 0, 0, 1,
    0, 0, 0, 0, 0, 1,
  ]);
  const { comps } = U.labelComponents(mask, w, h);
  assert.equal(comps.length, 2);               // (0,0)-(1,0)-(2,1) joined diagonally + right bar
  assert.equal(comps[0].area, 3);
  assert.equal(comps[1].area, 3);
});

test('extractInk keeps strokes + nearby dot, drops specks and border-length lines', () => {
  const W = 60, H = 80;
  const norm = new Uint8ClampedArray(W * H).fill(255);
  for (let y = 30; y < 70; y++) for (let x = 28; x < 32; x++) norm[y * W + x] = 20; // stem of "i"
  for (let y = 18; y < 22; y++) for (let x = 28; x < 32; x++) norm[y * W + x] = 20; // dot
  for (let x = 0; x < W; x++) norm[5 * W + x] = 20;                                   // ruling line at top
  norm[75 * W + 55] = 20;                                                              // speck
  const g = U.extractInk(norm, W, { x0: 0, y0: 0, x1: W, y1: H }, 128);
  assert.ok(g, 'glyph found');
  assert.ok(g.y <= 18 && g.y + g.h >= 70, 'includes dot and stem');
  assert.ok(g.w < 20, 'ruling line not included');
});

test('normalizeText maps typographic characters to the sheet', () => {
  assert.equal(C.normalizeText('It\u2019s \u201Cfine\u201D \u2014 ok\u2026'), 'It\'s "fine" - ok...');
});
