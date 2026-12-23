import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS_DIR = path.resolve(__dirname, '..', 'fonts');

const FONT_FILES = {
  400: 'jetbrains-mono-latin-400.woff2',
  600: 'jetbrains-mono-latin-600.woff2',
  700: 'jetbrains-mono-latin-700.woff2',
};

const fontBufferCache = new Map();
const subsetCache = new Map();

async function loadRawFont(weight) {
  if (!fontBufferCache.has(weight)) {
    const filePath = path.join(FONTS_DIR, FONT_FILES[weight]);
    const buf = await readFile(filePath);
    fontBufferCache.set(weight, buf);
  }
  return fontBufferCache.get(weight);
}

function uniqueSortedChars(text) {
  const chars = new Set([' ']);
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0);
    if (code >= 32) {
      chars.add(ch);
    }
  }
  return [...chars].sort().join('');
}

/**
 * Returns @font-face CSS embedding subsetted JetBrains Mono WOFF2 data URIs
 * so every SVG renders identically with zero external network requests.
 */
export async function buildEmbeddedFontCss(usedText, weights = [400, 600, 700]) {
  const charset = uniqueSortedChars(usedText);
  const rules = [];

  for (const weight of weights) {
    const key = `${weight}:${charset}`;
    let base64 = subsetCache.get(key);
    if (!base64) {
      const raw = await loadRawFont(weight);
      const subset = await subsetFont(raw, charset, { targetFormat: 'woff2' });
      base64 = Buffer.from(subset).toString('base64');
      subsetCache.set(key, base64);
    }
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};font-display:block;src:url('data:font/woff2;base64,${base64}') format('woff2');}`,
    );
  }

  return rules.join('');
}
