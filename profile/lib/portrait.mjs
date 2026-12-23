import path from 'node:path';
import sharp from 'sharp';

/**
 * Loads `avatar.jpg`, crops around the face using configured ratios,
 * downsamples to `gridSize x gridSize` (40x40), detects bright white cutout
 * background pixels, and quantizes foreground pixels into 7 ordered luminance
 * buckets (0 = darkest, 6 = lightest).
 */
export async function processPortrait(rootDir, portraitConfig) {
  const imgPath = path.resolve(rootDir, portraitConfig.path);
  const gridSize = portraitConfig.gridSize ?? 40;
  const cropCfg = portraitConfig.crop ?? { leftRatio: 0.30, topRatio: 0.13, sizeRatio: 0.36 };
  const bgThreshold = portraitConfig.backgroundThreshold ?? 244;
  const contrast = portraitConfig.contrast ?? 1.18;
  const gamma = portraitConfig.gamma ?? 1.0;

  const image = sharp(imgPath);
  const meta = await image.metadata();
  const srcW = meta.width;
  const srcH = meta.height;

  if (!srcW || !srcH) {
    throw new Error(`Unable to read portrait dimensions for ${imgPath}`);
  }

  const base = Math.min(srcW, srcH);
  const size = Math.max(40, Math.round(base * cropCfg.sizeRatio));
  const left = Math.max(0, Math.min(srcW - size, Math.round(srcW * cropCfg.leftRatio)));
  const top = Math.max(0, Math.min(srcH - size, Math.round(srcH * cropCfg.topRatio)));

  const { data, info } = await sharp(imgPath)
    .extract({ left, top, width: size, height: size })
    .sharpen({ sigma: 0.8 })
    .resize(gridSize, gridSize, { fit: 'cover', kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  const fgLumas = [];

  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const idx = (y * info.width + x) * info.channels;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Cutout white background check: high luminance and near-zero chroma.
      const isBg = r >= bgThreshold && g >= bgThreshold && b >= bgThreshold && sat <= 14;
      // Soft edge check against pure white cutout fringe on top corners / sides.
      const isNearWhiteEdge = luma >= 246 && sat <= 10;

      const bg = isBg || isNearWhiteEdge;
      if (!bg) {
        fgLumas.push(luma);
      }
      pixels.push({ x, y, luma, isBg: bg });
    }
  }

  // Robust percentile contrast stretch across foreground pixels only.
  const sorted = [...fgLumas].sort((a, b) => a - b);
  const pLow = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.03)] : 0;
  const pHigh = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.97))] : 255;
  const span = Math.max(1, pHigh - pLow);

  const cells = pixels.map((p) => {
    if (p.isBg) {
      return { x: p.x, y: p.y, isBg: true, shade: -1 };
    }
    let norm = (p.luma - pLow) / span;
    norm = Math.max(0, Math.min(1, norm));
    // Contrast curve around midpoint 0.5 for crisp facial planes.
    norm = Math.max(0, Math.min(1, (norm - 0.5) * contrast + 0.5));
    norm = Math.pow(norm, gamma);

    // Map into 7 discrete ordered levels (0..6): 0 = darkest feature, 6 = brightest highlight.
    const shade = Math.max(0, Math.min(6, Math.round(norm * 6)));
    return { x: p.x, y: p.y, isBg: false, shade };
  });

  return {
    width: info.width,
    height: info.height,
    crop: { left, top, width: size, height: size },
    foregroundCount: fgLumas.length,
    cells,
  };
}
