function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }) {
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function mixHex(a, b, t) {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToHex({
    r: ra.r + (rb.r - ra.r) * t,
    g: ra.g + (rb.g - ra.g) * t,
    b: ra.b + (rb.b - ra.b) * t,
  });
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Generates 7 ordered electric-blue accent shades for contribution squares
 * and 40x40 pixel-art portrait rendering (index 0 = lowest intensity, 6 = highest).
 */
export function generateAccentShades(themeName, theme) {
  if (themeName === 'dark') {
    return [
      '#101B2D',
      '#163257',
      '#1E4B85',
      '#2B6BB8',
      '#3F8AE0',
      theme.accent.toUpperCase(),
      '#A8D1FF',
    ];
  }
  return [
    '#E8F1FC',
    '#C4DDFB',
    '#8EBEF6',
    '#4E95EB',
    '#1F78E2',
    theme.accent.toUpperCase(),
    '#043A78',
  ];
}

/**
 * Returns a 5-step contribution calendar ramp: index 0 is empty cell, 1..4 are ascending blues.
 */
export function generateContribRamp(themeName, theme) {
  const shades = generateAccentShades(themeName, theme);
  if (themeName === 'dark') {
    return [theme.cellEmpty.toUpperCase(), shades[1], shades[2], shades[4], shades[5]];
  }
  return [theme.cellEmpty.toUpperCase(), shades[1], shades[2], shades[4], shades[5]];
}

/**
 * Returns distinct accessible series colors for language grid & legend,
 * anchored on the electric-blue palette with harmonious cool-neutral steps.
 */
export function getLanguagePalette(themeName) {
  if (themeName === 'dark') {
    return [
      '#58A6FF', // electric blue
      '#79C0FF', // sky blue
      '#2F81F7', // cobalt
      '#39C5CF', // cyan
      '#1F6FEB', // deep blue
      '#A5D6FF', // ice blue
      '#6E7681', // slate (other)
    ];
  }
  return [
    '#0969DA', // electric blue
    '#218BFF', // azure
    '#0550AE', // cobalt
    '#0E8A9E', // teal cyan
    '#54AEFF', // sky
    '#033D8B', // deep navy
    '#6E7781', // slate (other)
  ];
}

export function buildTheme(themeName, themeConfig) {
  const shades = generateAccentShades(themeName, themeConfig);
  const contrib = generateContribRamp(themeName, themeConfig);
  const langColors = getLanguagePalette(themeName);
  return {
    name: themeName,
    ...themeConfig,
    shades,
    contrib,
    langColors,
    pillBg: themeName === 'dark' ? '#131D2B' : '#EAEFF5',
    badgeSampleBg: themeName === 'dark' ? 'rgba(210, 153, 34, 0.14)' : 'rgba(154, 103, 0, 0.10)',
    badgeSampleBorder: themeName === 'dark' ? 'rgba(210, 153, 34, 0.45)' : 'rgba(154, 103, 0, 0.35)',
    highlightRing: mixHex(themeConfig.accent, themeConfig.textPrimary, 0.35),
    sweepColor: themeName === 'dark' ? '#FFFFFF' : '#54AEFF',
  };
}
