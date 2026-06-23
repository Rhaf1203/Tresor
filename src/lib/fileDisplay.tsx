import {
  PdfIcon, ImageIcon, DocIcon,
  ExcelIcon, TxtIcon, GenericFileIcon,
} from "../components/PixelIcons";

/** Pixel-art icon for a file extension. */
export function FileTypeIcon({ ext, size = 16 }: { ext: string; size?: number }) {
  const e = ext.toLowerCase();
  if (e === "pdf")                       return <PdfIcon size={size} />;
  if (["jpg", "jpeg", "png"].includes(e)) return <ImageIcon size={size} />;
  if (["doc", "docx"].includes(e))        return <DocIcon size={size} />;
  if (["xls", "xlsx"].includes(e))        return <ExcelIcon size={size} />;
  if (e === "txt")                       return <TxtIcon size={size} />;
  return <GenericFileIcon size={size} />;
}

/** Short uppercase label for a file extension (e.g. "jpeg" → "JPG"). */
export function fileLabel(ext: string): string {
  const e = ext.toLowerCase();
  const m: Record<string, string> = {
    pdf: "PDF", jpg: "JPG", jpeg: "JPG", png: "PNG",
    docx: "DOCX", doc: "DOC", xlsx: "XLSX", xls: "XLS", txt: "TXT",
  };
  return m[e] ?? (e.toUpperCase() || "FILE");
}

/** Middle-truncate a filename keeping the extension visible. */
export function truncateMiddle(str: string, maxLen = 22): string {
  if (str.length <= maxLen) return str;
  const dotIdx = str.lastIndexOf(".");
  const ext = dotIdx > 0 && str.length - dotIdx <= 6 ? str.slice(dotIdx) : "";
  const name = ext ? str.slice(0, dotIdx) : str;
  const keepStart = Math.max(4, maxLen - ext.length - 1);
  return name.slice(0, keepStart) + "…" + ext;
}
