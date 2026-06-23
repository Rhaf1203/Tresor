// Generates PNG icons for PWA and iOS home screen from public/tresor.svg
import sharp from "sharp";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const svgPath   = join(__dirname, "../public/tresor.svg");
const svg       = readFileSync(svgPath);

const sizes = [
  { name: "icon-192.png",    size: 192 },
  { name: "icon-512.png",    size: 512 },
  { name: "apple-touch-icon.png", size: 180 },
];

for (const { name, size } of sizes) {
  const dest = join(__dirname, "../public", name);
  await sharp(svg).resize(size, size).png().toFile(dest);
  console.log(`✓  public/${name}  (${size}×${size})`);
}
