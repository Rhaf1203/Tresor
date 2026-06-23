// Pulls OCR-ready input from a PDF. When the first page carries an embedded
// text layer (a digital document) that text is returned directly — fast and
// exact, no OCR needed. For scanned PDFs with no text layer, the first page is
// rasterised to an image so the existing OCR path can read it.
import { getDocument, GlobalWorkerOptions, type PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// The worker is bundled by Vite and served same-origin, so it loads under the
// desktop CSP (worker-src 'self') and offline.
GlobalWorkerOptions.workerSrc = workerUrl;

// Fewer characters than this and we treat the page as scanned, falling to OCR.
const MIN_TEXT_LEN = 16;
const RENDER_SCALE = 2;

export interface PdfSource {
  /** Embedded text layer, when the PDF is a digital document. */
  text?: string;
  /** Rasterised first page, when the PDF is a scan and needs OCR. */
  image?: Blob;
}

export async function pdfFirstPageSource(data: Blob): Promise<PdfSource> {
  const bytes = new Uint8Array(await data.arrayBuffer());
  const pdf = await getDocument({ data: bytes }).promise;
  try {
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const text = content.items
      .map(item => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length >= MIN_TEXT_LEN) return { text };
    return { image: await renderToImage(page) };
  } finally {
    await pdf.destroy();
  }
}

async function renderToImage(page: PDFPageProxy): Promise<Blob> {
  const viewport = page.getViewport({ scale: RENDER_SCALE });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available for PDF rendering.");
  await page.render({ canvasContext: ctx, viewport }).promise;
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error("Could not rasterise PDF page."))),
      "image/png",
    ),
  );
}
