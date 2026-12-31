import { useEffect, useRef, useState } from "react";
import { Document } from "../types";
import { isTauri } from "../lib/env";
import { supabase } from "../lib/supabase";
import { decryptBytes } from "../lib/crypto";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Download, X, ZoomIn, ZoomOut } from "lucide-react";

// Preview zoom is a gradual, adjustable scale (not a fit/full toggle).
const Z_MIN = 1;     // 1 = fit to the viewer
const Z_MAX = 4;
const Z_STEP = 0.25; // per click / right-click
const clampScale = (s: number) => Math.min(Z_MAX, Math.max(Z_MIN, Math.round(s * 100) / 100));
// Vertical-drag zoom: each pixel dragged down adds this much scale (up subtracts).
const DRAG_GAIN = 0.01;
const DRAG_THRESHOLD = 4; // px of movement before a press counts as a drag, not a click

interface Props {
  doc: Document;
  encKey: string | null;
  onClose: () => void;
}

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

export default function PreviewModal({ doc, encKey, onClose }: Props) {
  const [src, setSrc]     = useState<string | null>(null);
  const [error, setError] = useState("");
  const [scale, setScale] = useState(1);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ startY: number; startScale: number; moved: boolean } | null>(null);
  const mime = MIME[doc.fileType.toLowerCase()] ?? "application/octet-stream";
  const isImage = mime.startsWith("image/");

  // Vertical drag adjusts zoom in real time (down = in, up = out). A press that
  // never crosses the movement threshold is treated as a click → zoom in a step.
  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return; // left button only; right is handled as zoom-out
    drag.current = { startY: e.clientY, startScale: scale, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.abs(dy) > DRAG_THRESHOLD) { d.moved = true; setDragging(true); }
    if (d.moved) setScale(clampScale(d.startScale + dy * DRAG_GAIN));
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (dragging) setDragging(false);
    if (d && !d.moved) setScale(s => clampScale(s + Z_STEP)); // click → zoom in
  }
  function onZoomOut(e: React.MouseEvent) {
    e.preventDefault(); // suppress the native context menu
    setScale(s => clampScale(s - Z_STEP));
  }

  function handleDownload() {
    if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = doc.originalName || `${doc.name}.${doc.fileType}`;
    a.click();
  }

  useEffect(() => {
    let objectUrl: string | null = null;

    async function load() {
      try {
        if (isTauri) {
          const { readFile } = await import("@tauri-apps/plugin-fs");
          if (doc.encrypted && encKey) {
            const { invoke } = await import("@tauri-apps/api/core");
            const b64 = await invoke<string>("decrypt_to_base64", { srcPath: doc.filePath, keyHex: encKey });
            const binary = atob(b64);
            const bytes  = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            objectUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
          } else {
            const bytes = await readFile(doc.filePath);
            objectUrl   = URL.createObjectURL(new Blob([bytes], { type: mime }));
          }
        } else {
          if (!doc.storagePath) {
            setError("This file hasn't synced to cloud yet. Preview it from the desktop app.");
            return;
          }
          if (doc.encrypted && !encKey) {
            setError("Enter your profile password to preview encrypted files.");
            return;
          }
          const { data: blob, error: dlErr } = await supabase.storage
            .from("tresor-files").download(doc.storagePath);
          if (dlErr || !blob) { setError("Could not load file from cloud. Check your connection."); return; }
          let bytes = new Uint8Array(await blob.arrayBuffer());
          if (doc.encrypted && encKey) bytes = await decryptBytes(bytes, encKey);
          objectUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
        }
        setSrc(objectUrl);
      } catch {
        setError("Could not load the preview. The file may be missing or corrupted.");
      }
    }

    load();
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [doc.filePath, doc.storagePath, doc.encrypted, encKey, mime]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} className="w-[90vw] max-w-[90vw] sm:max-w-[90vw] h-[90dvh] p-0 gap-0 bg-card border-border flex flex-col">
        <DialogHeader className="px-4 py-3 border-b border-border shrink-0 flex-row items-center justify-between">
          <DialogTitle className="text-sm font-medium text-foreground truncate pr-4">
            {doc.name}
          </DialogTitle>
          <div className="flex items-center gap-3 shrink-0">
            {isImage && src && (
              <div className="flex items-center gap-2" role="group" aria-label="Zoom">
                <button
                  onClick={() => setScale(s => clampScale(s - Z_STEP))}
                  disabled={scale <= Z_MIN}
                  aria-label="Zoom out"
                  className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 flex items-center shrink-0 disabled:opacity-30 disabled:cursor-default"
                >
                  <ZoomOut size={15} />
                </button>
                <button
                  onClick={() => setScale(1)}
                  aria-label="Reset zoom to fit"
                  title="Reset to fit"
                  className="text-[11px] tabular-nums text-muted-foreground hover:text-foreground min-w-[2.75rem] px-1 text-center bg-transparent border-none cursor-pointer shrink-0"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  onClick={() => setScale(s => clampScale(s + Z_STEP))}
                  disabled={scale >= Z_MAX}
                  aria-label="Zoom in"
                  className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 flex items-center shrink-0 disabled:opacity-30 disabled:cursor-default"
                >
                  <ZoomIn size={15} />
                </button>
              </div>
            )}
            {!isTauri && src && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleDownload}
                    aria-label="Download file"
                    className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 flex items-center"
                  >
                    <Download size={15} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Download</TooltipContent>
              </Tooltip>
            )}
            <button
              onClick={onClose}
              aria-label="Close preview"
              className="text-muted-foreground hover:text-foreground transition-colors bg-transparent border-none cursor-pointer p-0 flex items-center"
            >
              <X size={16} />
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 bg-black/5 dark:bg-white/5 overflow-auto flex items-center justify-center">
          {error ? (
            <p className="text-xs text-destructive px-6 text-center">{error}</p>
          ) : !src ? (
            <p className="text-xs text-muted-foreground">Loading preview…</p>
          ) : isImage ? (
            <img
              src={src}
              alt={doc.name}
              draggable={false}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onContextMenu={onZoomOut}
              title="Click or drag down to zoom in · right-click or drag up to zoom out"
              // `transform` (not `zoom`) so it animates on the compositor instead
              // of forcing a relayout; origin top-left keeps the whole image
              // reachable via the scroll container when zoomed in. The transition
              // is dropped mid-drag so the image tracks the pointer 1:1.
              style={{
                transform: `scale(${scale})`,
                transformOrigin: "top left",
                transition: dragging ? "none" : "transform 160ms ease-out",
                willChange: "transform",
              }}
              className={cn(
                "max-w-full max-h-full object-contain select-none",
                dragging ? "cursor-grabbing" : scale > 1 ? "cursor-zoom-out" : "cursor-zoom-in",
              )}
            />
          ) : (
            <iframe
              src={src}
              title={doc.name}
              className="w-full h-full border-0 block"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
