// Derives a profile accent color from an avatar photo so the profile card's
// gradient and ring blend with the picture instead of fighting it.
//
// pickAccentFromPixels is pure (unit-tested); accentFromImage is the thin
// canvas wrapper that feeds it real image data.

interface Hsl { h: number; s: number; l: number }

function rgbToHsl(r: number, g: number, b: number): Hsl {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r)      h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else                h = ((r - g) / d + 4) / 6;
  return { h, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const HUE_BUCKETS = 12;
const MIN_ALPHA = 128;
const MIN_SATURATION = 0.15;

/**
 * Picks the dominant vivid hue from RGBA pixel data and returns it as a hex
 * color clamped to a range that reads well as a UI accent. Returns null when
 * the image has no usable color (fully gray, black/white, or transparent).
 */
export function pickAccentFromPixels(data: Uint8ClampedArray | readonly number[]): string | null {
  const weight = new Array<number>(HUE_BUCKETS).fill(0);
  const hueSum = new Array<number>(HUE_BUCKETS).fill(0);
  const satSum = new Array<number>(HUE_BUCKETS).fill(0);
  const lightSum = new Array<number>(HUE_BUCKETS).fill(0);

  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < MIN_ALPHA) continue;
    const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (s < MIN_SATURATION || l < 0.12 || l > 0.92) continue;
    // Vivid mid-tones should dominate over washed-out or murky pixels
    const w = s * (1 - Math.abs(l - 0.5));
    const bucket = Math.min(HUE_BUCKETS - 1, Math.floor(h * HUE_BUCKETS));
    weight[bucket] += w;
    hueSum[bucket] += h * w;
    satSum[bucket] += s * w;
    lightSum[bucket] += l * w;
  }

  let best = 0;
  for (let b = 1; b < HUE_BUCKETS; b++) if (weight[b] > weight[best]) best = b;
  if (weight[best] === 0) return null;

  const h = hueSum[best] / weight[best];
  const s = Math.min(0.78, Math.max(0.45, satSum[best] / weight[best]));
  const l = Math.min(0.62, Math.max(0.42, lightSum[best] / weight[best]));
  return hslToHex(h, s, l);
}

const SAMPLE_SIZE = 32;

/** Downsamples the image on a canvas and derives the accent. Null on failure. */
export function accentFromImage(dataUrl: string): Promise<string | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(null); return; }
        ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        resolve(pickAccentFromPixels(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
