export function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function fmtNum(value, decimals = 2) {
  return Number(value.toFixed(decimals)).toString();
}

export function formatInteger(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  return Math.round(Number(value)).toLocaleString('en-US');
}

/**
 * Wraps text deterministically by approximate character width for SVG <text> lines.
 */
export function wrapText(text, maxChars, maxLines = 3) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (!current) {
      lines.push(word.slice(0, maxChars - 1) + '…');
      current = '';
    } else {
      lines.push(current);
      current = word.length <= maxChars ? word : `${word.slice(0, maxChars - 1)}…`;
    }
    if (lines.length === maxLines) {
      break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }

  // Handle remaining words truncated cleanly.
  const consumedWords = lines.join(' ').replaceAll('…', '').trim().split(/\s+/).filter(Boolean).length;
  if (consumedWords < words.length && lines.length > 0 && !lines[lines.length - 1].endsWith('…')) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }

  return lines;
}

/**
 * Validates strict SVG XML invariants without requiring external parsers.
 */
export function validateSvgBasic(svg) {
  const errors = [];
  const trimmed = svg.trim();
  if (!trimmed.startsWith('<svg ') && !trimmed.startsWith('<svg>')) {
    errors.push('SVG must start with <svg>.');
  }
  if (!trimmed.endsWith('</svg>')) {
    errors.push('SVG must end with </svg>.');
  }
  if (!trimmed.includes('xmlns="http://www.w3.org/2000/svg"')) {
    errors.push('SVG missing xmlns attribute.');
  }
  if (!/viewBox="[^"]+"/.test(trimmed)) {
    errors.push('SVG missing viewBox attribute.');
  }
  const noComments = trimmed.replace(/<!--[\s\S]*?-->/g, '');
  const body = noComments.replace(/<style[\s\S]*?<\/style>/g, '<style></style>');

  if (/<script[\s>]/i.test(noComments)) {
    errors.push('SVG must not contain scripts.');
  }
  const openTagRegex = /<[a-zA-Z][\w:-]*\s([^>]*?)>/g;
  let openMatch;
  while ((openMatch = openTagRegex.exec(body)) !== null) {
    const attrs = openMatch[1];
    if (/(?:^|\s)on[a-z]+\s*=/i.test(attrs)) {
      errors.push('SVG must not contain inline event handlers.');
      break;
    }
  }
  if (/javascript:/i.test(noComments)) {
    errors.push('SVG must not contain javascript: URIs.');
  }
  if (/@import\b/i.test(noComments)) {
    errors.push('SVG must not contain CSS @import rules.');
  }
  // Check all resource attributes (href, xlink:href, src) allowing only internal #fragment or data: URIs.
  const resAttrRegex = /\b(?:xlink:)?(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let resMatch;
  while ((resMatch = resAttrRegex.exec(body)) !== null) {
    const val = (resMatch[1] ?? resMatch[2] ?? '').trim();
    if (val && !val.startsWith('#') && !val.startsWith('data:')) {
      errors.push(`SVG must not reference external resource "${val}".`);
      break;
    }
  }
  // Check CSS url(...) allowing only internal #fragment or data: URIs.
  const cssUrlRegex = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;
  let urlMatch;
  while ((urlMatch = cssUrlRegex.exec(noComments)) !== null) {
    const val = (urlMatch[1] ?? urlMatch[2] ?? urlMatch[3] ?? '').trim();
    if (val && !val.startsWith('#') && !val.startsWith('data:')) {
      errors.push(`SVG must not reference external URL "${val}".`);
      break;
    }
  }
  // Check balanced tags ignoring self-closing tags and comments/styles.
  const tagRegex = /<\/?([a-zA-Z][\w:-]*)(?:\s[^>]*)?>/g;
  const stack = [];
  let match;
  while ((match = tagRegex.exec(body)) !== null) {
    const [full, tagName] = match;
    if (full.endsWith('/>')) continue;
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (top !== tagName) {
        errors.push(`Mismatched closing tag </${tagName}> (expected </${top ?? 'EOF'}>).`);
        break;
      }
    } else {
      stack.push(tagName);
    }
  }
  if (stack.length > 0 && errors.length === 0) {
    errors.push(`Unclosed tags: ${stack.join(', ')}`);
  }
  return errors;
}
