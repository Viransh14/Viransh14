import * as simpleIcons from 'simple-icons';
import { contrastRatio } from './palette.mjs';

const SIMPLE_ICON_MAP = {
  python: simpleIcons.siPython,
  c: simpleIcons.siC,
  cplusplus: simpleIcons.siCplusplus,
  java: simpleIcons.siOpenjdk,
  javascript: simpleIcons.siJavascript,
  typescript: simpleIcons.siTypescript,
  react: simpleIcons.siReact,
  nextdotjs: simpleIcons.siNextdotjs,
  nodedotjs: simpleIcons.siNodedotjs,
  tailwindcss: simpleIcons.siTailwindcss,
  supabase: simpleIcons.siSupabase,
  docker: simpleIcons.siDocker,
  git: simpleIcons.siGit,
  linux: simpleIcons.siLinux,
  googlecloud: simpleIcons.siGooglecloud,
  github: simpleIcons.siGithub,
  email: simpleIcons.siGmail,
  instagram: simpleIcons.siInstagram,
};

// Minimal geometric 24x24 fallbacks only for items absent from simple-icons v16
// (generic SQL database icon and LinkedIn icon).
const FALLBACK_PATHS = {
  sql: {
    title: 'SQL',
    hex: '336791',
    path: 'M12 3C7.03 3 3 4.57 3 6.5v11C3 19.43 7.03 21 12 21s9-1.57 9-3.5v-11C21 4.57 16.97 3 12 3zm0 2c3.87 0 7 1.12 7 1.5S15.87 8 12 8 5 6.88 5 6.5 8.13 5 12 5zm7 12.5c0 .38-3.13 1.5-7 1.5s-7-1.12-7-1.5v-2.66C6.64 15.87 9.21 16.5 12 16.5s5.36-.63 7-1.66v2.66zm0-4.5c0 .38-3.13 1.5-7 1.5s-7-1.12-7-1.5v-2.66C6.64 11.37 9.21 12 12 12s5.36-.63 7-1.66V13zm0-4.5c0 .38-3.13 1.5-7 1.5s-7-1.12-7-1.5V7.96C6.64 8.99 9.21 9.6 12 9.6s5.36-.61 7-1.64V8.5z',
  },
  linkedin: {
    title: 'LinkedIn',
    hex: '0A66C2',
    path: 'M20.45 20.45h-3.55v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.63-1.85 3.36-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z',
  },
};

export function getIcon(slug) {
  const icon = SIMPLE_ICON_MAP[slug] ?? FALLBACK_PATHS[slug];
  if (!icon) {
    throw new Error(`Unknown icon slug "${slug}"`);
  }
  return {
    title: icon.title,
    hex: icon.hex ? `#${icon.hex.replace('#', '').toUpperCase()}` : '#58A6FF',
    path: icon.path,
  };
}

/**
 * Returns an accessible fill color for an icon against `bgHex`.
 * Dark logos like Next.js, OpenJDK, or GitHub fall back to `theme.textPrimary`
 * on dark surfaces so they always remain sharp and legible.
 */
export function resolveIconFill(slug, theme, bgHex, preferAccent = false) {
  if (preferAccent) {
    return theme.accentText ?? theme.accent;
  }
  const icon = getIcon(slug);
  if (contrastRatio(icon.hex, bgHex) >= 3.0) {
    return icon.hex;
  }
  return theme.textPrimary;
}
