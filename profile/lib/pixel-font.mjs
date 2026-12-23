/**
 * Crisp 5x7 bitmap pixel font for uppercase letters, digits, and minimal symbols.
 * Every glyph has exactly 7 rows of 5 characters ('#' = filled, '.' = empty).
 */
export const PIXEL_FONT_5X7 = {
  V: ['1...1', '1...1', '1...1', '1...1', '1...1', '.1.1.', '..1..'],
  I: ['11111', '..1..', '..1..', '..1..', '..1..', '..1..', '11111'],
  R: ['1111.', '1...1', '1...1', '1111.', '1.1..', '1..1.', '1...1'],
  A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
  N: ['1...1', '11..1', '1.1.1', '1..11', '1...1', '1...1', '1...1'],
  S: ['.1111', '1....', '1....', '.111.', '....1', '....1', '1111.'],
  H: ['1...1', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
  J: ['..111', '...1.', '...1.', '...1.', '1..1.', '1..1.', '.11..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

/**
 * Converts text into a list of { col, row, charIndex } lit pixels on a 5x7 grid.
 */
export function layoutPixelText(text, gapCols = 1) {
  const upper = String(text ?? '').toUpperCase();
  const pixels = [];
  let offsetCol = 0;

  for (let i = 0; i < upper.length; i += 1) {
    const ch = upper[i];
    const glyph = PIXEL_FONT_5X7[ch] ?? PIXEL_FONT_5X7[' '];
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        if (glyph[r][c] === '1') {
          pixels.push({ col: offsetCol + c, row: r, charIndex: i });
        }
      }
    }
    offsetCol += 5 + (i < upper.length - 1 ? gapCols : 0);
  }

  return {
    cols: offsetCol,
    rows: 7,
    pixels,
  };
}
