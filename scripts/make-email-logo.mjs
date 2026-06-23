// Rasterizes the Tresor brand mark (amber rounded square + white vault glyph)
// to a PNG for use in HTML emails, which can't render SVG reliably.
// Run: node scripts/make-email-logo.mjs
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Correct vault path (ph--vault-bold). app-icon.svg has a typo in this path.
const VAULT = "M216 36H40a20 20 0 0 0-20 20v136a20 20 0 0 0 20 20h12v12a12 12 0 0 0 24 0v-12h104v12a12 12 0 0 0 24 0v-12h12a20 20 0 0 0 20-20V56a20 20 0 0 0-20-20M44 188V60h168v52h-21.68a44 44 0 1 0 0 24H212v52Zm124-64a20 20 0 1 1-20-20a20 20 0 0 1 20 20";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="56" fill="#D97706"/>
  <g transform="translate(32,22) scale(0.75)" fill="#ffffff"><path d="${VAULT}"/></g>
</svg>`;

const out = join(root, "public", "email-logo.png");
await sharp(Buffer.from(svg)).png().toFile(out);
console.log("Wrote", out);
