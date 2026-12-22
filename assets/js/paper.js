export const PAPERS = {
  plain:      { name: 'Plain white',          bg: '#ffffff' },
  ruled:      { name: 'Ruled notebook',       bg: '#ffffff', lines: true, gap: 32, lineColor: '#9ec5e8' },
  college:    { name: 'College ruled',        bg: '#ffffff', lines: true, gap: 27, lineColor: '#9ec5e8' },
  wide:       { name: 'Wide ruled',           bg: '#ffffff', lines: true, gap: 34, lineColor: '#9ec5e8' },
  narrow:     { name: 'Narrow ruled',         bg: '#ffffff', lines: true, gap: 22, lineColor: '#9ec5e8' },
  grid:       { name: 'Grid paper',           bg: '#ffffff', grid:  true, gap: 28, lineColor: '#c3d1e0' },
  dots:       { name: 'Dotted paper',         bg: '#ffffff', dots:  true, gap: 28, lineColor: '#9aa7b5' },
  cream:      { name: 'Cream ruled',          bg: '#fbf3dc', lines: true, gap: 32, lineColor: '#cdb98a' },
  vintage:    { name: 'Vintage paper',        bg: '#ecdcae', lines: true, gap: 32, lineColor: '#b39c66', texture: true },
  legal:      { name: 'Yellow legal',         bg: '#fff7a6', lines: true, gap: 32, lineColor: '#7aa6d6' },
  stationery: { name: 'Decorative stationery',bg: '#fdf6f0', lines: true, gap: 32, lineColor: '#d4b8c8', border: true },
};

export function getPaper(id) {
  return PAPERS[id] || PAPERS.plain;
}