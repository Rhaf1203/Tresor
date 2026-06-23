// Vendors the tesseract.js OCR assets into public/tesseract/ so the desktop
// app can run OCR fully offline. The desktop CSP (script-src 'self') forbids
// fetching the worker/wasm/language data from tesseract's CDN, so they must be
// served from the bundle itself. The web build keeps using the CDN, so these
// files are ignored by the PWA precache (see vite.config workbox.globIgnores).
//
// Idempotent: existing files are left in place. Safe to run on every build.
import { copyFileSync, mkdirSync, existsSync, readdirSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root      = join(__dirname, "..");
const dest      = join(root, "public", "tesseract");
const coreDir   = join(root, "node_modules", "tesseract.js-core");
const workerSrc = join(root, "node_modules", "tesseract.js", "dist", "worker.min.js");

// tesseract.js 7 fetches language data from this base by default.
const LANG_URL = "https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz";

mkdirSync(dest, { recursive: true });

// 1. Worker script.
copyFileSync(workerSrc, join(dest, "worker.min.js"));

// 2. All wasm core variants — tesseract picks the right one at runtime based
//    on the WebView's SIMD support, so we ship every candidate.
for (const file of readdirSync(coreDir)) {
  if (file.startsWith("tesseract-core")) copyFileSync(join(coreDir, file), join(dest, file));
}

// 3. English language data (not shipped inside the npm package).
const langDest = join(dest, "eng.traineddata.gz");
if (existsSync(langDest)) {
  console.log("✓  tesseract assets vendored (language data already present)");
} else {
  try {
    const res = await fetch(LANG_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(langDest, Buffer.from(await res.arrayBuffer()));
    console.log("✓  tesseract assets vendored (downloaded language data)");
  } catch (err) {
    console.warn(`⚠  Could not download ${LANG_URL}: ${err.message}`);
    console.warn("   Desktop OCR will be unavailable until this file is fetched. Re-run with a network connection.");
  }
}
