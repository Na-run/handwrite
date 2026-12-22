import { test } from 'node:test';
import assert from 'node:assert/strict';

// Minimal stub so pagination.js can be imported without a DOM.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      font: '',
      letterSpacing: '',
      measureText: (s) => ({ width: s.length * 10 }),
    }),
  }),
};

const { computeLayout } = await import('../public/assets/js/pagination.js');

const BASE = {
  font: 'Caveat', paper: 'ruled', pageSize: 'a4', orientation: 'portrait',
  align: 'left', fontSize: 26, lineSpacing: 32, letterSpacing: 0, slant: 0,
  padding: 56, ink: '#1b2a6b', inkIntensity: 90, zoom: 70,
  naturalVariation: true, showMargin: true, pageNumbers: false, tracing: false,
};

const measure = (s) => s.length * 10;

test('empty text produces one empty page', () => {
  const L = computeLayout(BASE, '', measure);
  assert.equal(L.pages.length, 1);
  assert.deepEqual(L.pages[0], ['']);
});

test('single short line fits one page', () => {
  const L = computeLayout(BASE, 'Hello world', measure);
  assert.equal(L.pages.length, 1);
  assert.equal(L.pages[0][0], 'Hello world');
});

test('blank lines are preserved', () => {
  const L = computeLayout(BASE, 'Line one\n\nLine three', measure);
  assert.equal(L.pages.length, 1);
  assert.deepEqual(L.pages[0], ['Line one', '', 'Line three']);
});

test('long text spills onto a second page', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`).join('\n');
  const L = computeLayout(BASE, lines, measure);
  assert.equal(L.pages.length, 2);
  assert.equal(L.pages[0].length, L.rows);
});

test('word wrapping keeps lines within textWidth', () => {
  const longWord = 'a'.repeat(200);
  const L = computeLayout(BASE, longWord, measure);
  for (const line of L.pages[0]) {
    assert.ok(measure(line) <= L.textWidth + 1, `line too wide: ${line.length}`);
  }
});

test('landscape swaps page dimensions', () => {
  const L = computeLayout({ ...BASE, orientation: 'landscape' }, '', measure);
  assert.ok(L.width > L.height);
});

test('margin line reduces usable width', () => {
  const withMargin = computeLayout({ ...BASE, showMargin: true }, '', measure);
  const without = computeLayout({ ...BASE, showMargin: false }, '', measure);
  assert.ok(withMargin.textWidth < without.textWidth);
});