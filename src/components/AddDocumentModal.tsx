import { useState, useRef, useEffect } from "react";
import { Document, Folder } from "../types";
import { supabase } from "../lib/supabase";
import { encryptBytes } from "../lib/crypto";
import { ensureFilesDir } from "../lib/sync";
import { assertFileContentMatches, FileValidationError } from "../lib/fileType";
import { isTauri, supportsCameraCapture } from "../lib/env";
import { parseDocumentHints } from "../lib/docParse";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Camera, UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";

const BUCKET = "tresor-files";

interface PickedFile {
  path: string;    // local FS path (Tauri), "" on web
  name: string;
  file?: File;     // browser File object (web only)
}

interface Props {
  folders: Folder[];
  defaultFolderId: string | null;
  preloadedFiles?: PickedFile[] | null;
  encKey: string | null;
  userId: string;
  profileId: string;
  onAdd: (doc: Document) => void;
  onClose: () => void;
}

const EXPIRATION_HINT_KEYWORDS = ["passport", "driver", "insurance", "voter", "license"];
const MIME_EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

/** Camera photos may arrive without a usable filename — derive one from the MIME type. */
function toPickedFile(file: File): PickedFile {
  const hasKnownExt = ALLOWED_EXTENSIONS.has(file.name.split(".").pop()?.toLowerCase() ?? "");
  const mimeExt = MIME_EXTENSIONS[file.type];
  const name = !hasKnownExt && mimeExt
    ? `scan-${new Date().toISOString().slice(0, 10)}.${mimeExt}`
    : file.name;
  return { path: "", name, file };
}
/** Raw bytes for a picked file — from the browser File, or read off disk on desktop. */
async function fileBytes(pf: PickedFile): Promise<Blob | null> {
  if (pf.file) return pf.file;
  if (isTauri && pf.path) {
    const { readFile } = await import("@tauri-apps/plugin-fs");
    return new Blob([await readFile(pf.path)]);
  }
  return null;
}

/** Extract readable text from an image (OCR) or PDF (embedded text, else OCR). */
async function readDocumentText(pf: PickedFile, ext: string): Promise<string | null> {
  const blob = await fileBytes(pf);
  if (!blob) return null;
  if (ext === "pdf") {
    const { pdfFirstPageSource } = await import("../lib/pdf");
    const source = await pdfFirstPageSource(blob);
    if (source.text) return source.text;
    if (!source.image) return null;
    const { recognizeDocumentText } = await import("../lib/ocr");
    return recognizeDocumentText(source.image);
  }
  const { recognizeDocumentText } = await import("../lib/ocr");
  return recognizeDocumentText(blob);
}

const ALLOWED_EXTENSIONS = new Set(["pdf","jpg","jpeg","png","doc","docx","xls","xlsx","txt"]);
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

/** Why these files can't be added, or "" if they all can. */
function rejectReason(files: PickedFile[]): string {
  const badType = files.find(f => !ALLOWED_EXTENSIONS.has(f.name.split(".").pop()?.toLowerCase() ?? ""));
  if (badType) return `"${badType.name}" is not a supported file type. Allowed: PDF, JPG, PNG, DOC, XLS, TXT.`;
  const tooBig = files.find(f => f.file && f.file.size > MAX_FILE_SIZE);
  if (tooBig) return `"${tooBig.name}" exceeds the 50 MB limit.`;
  return "";
}

const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

export default function AddDocumentModal({ folders, defaultFolderId, preloadedFiles, encKey, userId, profileId, onAdd, onClose }: Props) {
  // Files dropped on a category arrive preloaded and must pass the same checks
  const [error, setError]             = useState(() => rejectReason(preloadedFiles ?? []));
  const [pickedFiles, setPickedFiles] = useState<PickedFile[]>(() => error ? [] : preloadedFiles ?? []);
  const [step, setStep]               = useState<"pick" | "details">(() => pickedFiles.length ? "details" : "pick");
  const [name, setName]               = useState(() => pickedFiles.length === 1 ? baseName(pickedFiles[0].name) : "");
  const [folderId, setFolderId]       = useState(defaultFolderId ?? folders[0]?.id ?? "");
  const [tags, setTags]               = useState("");
  const [notes, setNotes]             = useState("");
  const [docNumber, setDocNumber]     = useState("");
  const [expirationDate, setExpirationDate] = useState("");
  const [saving, setSaving]           = useState(false);
  const [scanStatus, setScanStatus]   = useState<"idle" | "scanning" | "filled" | "none">("idle");
  const [dragging, setDragging]       = useState(false);
  const draggingRef                   = useRef(false);
  const fileInputRef                  = useRef<HTMLInputElement>(null);
  const cameraInputRef                = useRef<HTMLInputElement>(null);

  // Web has no local-only storage — every file goes straight to Supabase, so
  // without a password (i.e. no encKey) there's no way to upload it without
  // it sitting there in plaintext. Desktop is fine: unencrypted files just
  // stay on disk and are skipped during cloud sync (see sync.ts pushDocument).
  const needsPasswordToUpload = !isTauri && !encKey;

  const selectedFolderName = folders.find(f => f.id === folderId)?.name?.toLowerCase() ?? "";
  const suggestExpiration  = expirationDate === "" && scanStatus !== "scanning"
    && EXPIRATION_HINT_KEYWORDS.some(k => selectedFolderName.includes(k));

  // Mirrors the fields OCR may fill, so late results never overwrite typed input.
  const typedRef = useRef({ docNumber, expirationDate });
  typedRef.current = { docNumber, expirationDate };

  // Auto-fill from the file: attaching a single image or PDF kicks off a
  // background pass that reads the expiry date and document number. Images and
  // scanned PDFs go through OCR; digital PDFs use their embedded text directly.
  // Runs on both web and desktop — desktop uses vendored assets (see ocr.ts).
  useEffect(() => {
    if (step !== "details" || pickedFiles.length !== 1) return;
    const pf  = pickedFiles[0];
    const ext = pf.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["jpg", "jpeg", "png", "pdf"].includes(ext)) return;

    let cancelled = false;
    setScanStatus("scanning");
    (async () => {
      try {
        const text = await readDocumentText(pf, ext);
        if (cancelled) return;
        if (!text) { setScanStatus("none"); return; }
        const hints = parseDocumentHints(text);
        let filledAny = false;
        if (hints.expirationDate && !typedRef.current.expirationDate) {
          setExpirationDate(hints.expirationDate);
          filledAny = true;
        }
        if (hints.docNumber && !typedRef.current.docNumber) {
          setDocNumber(hints.docNumber);
          filledAny = true;
        }
        setScanStatus(filledAny ? "filled" : "none");
      } catch {
        if (!cancelled) setScanStatus("none");
      }
    })();
    return () => { cancelled = true; setScanStatus("idle"); };
  }, [step]); // pickedFiles is settled before step flips to "details"

  function processFiles(files: PickedFile[]) {
    const reason = rejectReason(files);
    setError(reason);
    if (reason) return;
    setPickedFiles(files);
    setName(files.length === 1 ? baseName(files[0].name) : "");
    setStep("details");
  }

  async function handlePickFile() {
    setError("");
    if (isTauri) {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        multiple: true,
        filters: [
          { name: "Documents & Images", extensions: ["pdf","jpg","jpeg","png","doc","docx","xls","xlsx","txt"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      processFiles(paths.map(p => ({ path: p, name: p.replace(/\\/g, "/").split("/").pop() ?? p })));
    } else {
      fileInputRef.current?.click();
    }
  }

  function handleDragOver(e: React.DragEvent) { e.preventDefault(); setDragging(true); draggingRef.current = true; }
  function handleDragLeave(e: React.DragEvent) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) { setDragging(false); draggingRef.current = false; }
  }
  function handleDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false); draggingRef.current = false;
    // HTML5 drag-and-drop now carries File objects on both web and desktop.
    if (e.dataTransfer?.files?.length) {
      processFiles(Array.from(e.dataTransfer.files).map(toPickedFile));
    }
  }

  async function saveOneFileTauri(pf: PickedFile, filesDir: string): Promise<Document> {
    const { readFile, writeFile, remove } = await import("@tauri-apps/plugin-fs");
    const { join } = await import("@tauri-apps/api/path");
    const { invoke } = await import("@tauri-apps/api/core");
    const ext = pf.name.split(".").pop()?.toLowerCase() ?? "";
    const id  = crypto.randomUUID();
    const destPath = await join(filesDir, `${id}${ext ? "." + ext : ""}`);

    // Bytes come from the OS path (file picker) or a File object (drag-and-drop,
    // which no longer carries a filesystem path now that HTML5 DnD is used).
    const bytes = pf.file ? new Uint8Array(await pf.file.arrayBuffer()) : await readFile(pf.path);
    if (bytes.length > MAX_FILE_SIZE) throw new FileValidationError(`"${pf.name}" exceeds the 50 MB limit.`);
    assertFileContentMatches(bytes, pf.name, ext);

    if (encKey) {
      // The readable copy must go even when encryption fails
      try {
        await writeFile(destPath + ".tmp", bytes);
        await invoke<void>("encrypt_file", { srcPath: destPath + ".tmp", destPath, keyHex: encKey });
      } finally {
        await remove(destPath + ".tmp").catch(() => { /* never written */ });
      }
    } else {
      await writeFile(destPath, bytes);
    }

    const displayName = (pickedFiles.length === 1 && name.trim()) || baseName(pf.name);

    return {
      id, name: displayName, folderId,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      notes: notes.trim(), filePath: destPath,
      originalName: pf.name, dateAdded: new Date().toISOString(),
      fileType: ext, fileSize: 0,
      expirationDate: expirationDate || undefined,
      docNumber: docNumber.trim() || undefined,
      encrypted: !!encKey,
    };
  }

  async function saveOneFileWeb(pf: PickedFile): Promise<Document> {
    if (!pf.file) throw new Error("No file selected.");
    if (!encKey) throw new Error("This profile needs a password before files can be uploaded.");
    const ext = pf.name.split(".").pop()?.toLowerCase() ?? "";
    const id  = crypto.randomUUID();
    const sp  = `${userId}/${profileId}/${id}${ext ? "." + ext : ""}`;
    const plain = new Uint8Array(await pf.file.arrayBuffer());
    if (plain.length > MAX_FILE_SIZE) throw new FileValidationError(`"${pf.name}" exceeds the 50 MB limit.`);
    assertFileContentMatches(plain, pf.name, ext);

    // Web has no local-only storage, so unlike desktop this path always
    // requires a password — see needsPasswordToUpload / the throw above.
    const bytes = await encryptBytes(plain, encKey);
    const { error: uploadErr } = await supabase.storage.from(BUCKET).upload(sp, bytes, { upsert: true });
    if (uploadErr) throw uploadErr;

    const displayName = (pickedFiles.length === 1 && name.trim()) || baseName(pf.name);

    return {
      id, name: displayName, folderId,
      tags: tags.split(",").map(t => t.trim()).filter(Boolean),
      notes: notes.trim(), filePath: "", storagePath: sp,
      originalName: pf.name, dateAdded: new Date().toISOString(),
      fileType: ext, fileSize: plain.length,
      expirationDate: expirationDate || undefined,
      docNumber: docNumber.trim() || undefined,
      encrypted: !!encKey,
    };
  }

  async function handleSave() {
    if (pickedFiles.length === 1 && !name.trim()) { setError("Name is required."); return; }
    if (!folderId) { setError("Select a folder."); return; }
    setSaving(true); setError("");
    const failed: PickedFile[] = [];
    const invalid: string[] = [];
    for (const pf of pickedFiles) {
      try {
        onAdd(isTauri ? await saveOneFileTauri(pf, await ensureFilesDir()) : await saveOneFileWeb(pf));
      } catch (e) {
        failed.push(pf);
        if (e instanceof FileValidationError) invalid.push(e.message);
      }
    }
    if (failed.length === 0) { onClose(); return; }

    // Keep only what failed, so "Save" retries exactly those files
    setPickedFiles(failed);
    if (failed.length === 1 && pickedFiles.length > 1) setName(baseName(failed[0].name));
    setError([
      pickedFiles.length > 1 && `Saved ${pickedFiles.length - failed.length} of ${pickedFiles.length} files. Not saved: ${failed.map(f => `"${f.name}"`).join(", ")}.`,
      ...invalid,
      invalid.length < failed.length && (isTauri
        ? "Make sure the file is not open in another app, then try again."
        : "The upload didn't go through. Check your connection and try again."),
    ].filter(Boolean).join(" "));
    setSaving(false);
  }

  const errorNote = error && (
    <p role="alert" className="text-xs text-destructive bg-destructive/10 border border-destructive/30 px-3 py-2 rounded-sm">{error}</p>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="w-[380px] max-w-[calc(100vw-1rem)] p-0 gap-0 bg-card border-border flex flex-col max-h-[88dvh]">
        <DialogHeader className="pl-4 pr-12 py-3 border-b border-border">
          <DialogTitle className="text-sm font-semibold text-foreground">
            {step === "pick" ? "Add File" : pickedFiles.length > 1 ? `Add ${pickedFiles.length} Files` : "File Details"}
          </DialogTitle>
        </DialogHeader>

        <div className="p-4 overflow-y-auto">
          {step === "pick" ? (
            <div className="flex flex-col gap-3 py-2">
              {/* Hidden browser file input (web only) */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.txt"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []).map(toPickedFile);
                  if (files.length) processFiles(files);
                  e.target.value = "";
                }}
              />

              {/* Hidden camera input — `capture` opens the rear camera on mobile */}
              <input
                ref={cameraInputRef}
                type="file"
                className="hidden"
                accept="image/*"
                capture="environment"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) processFiles([toPickedFile(file)]);
                  e.target.value = "";
                }}
              />

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={folders.length > 0 ? handlePickFile : undefined}
                className={cn(
                  "touch:hidden flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 transition-colors cursor-pointer select-none",
                  dragging
                    ? "border-primary bg-primary/8 text-primary"
                    : folders.length === 0
                      ? "border-border/40 cursor-not-allowed opacity-50"
                      : "border-border/50 hover:border-primary/50 hover:bg-secondary/40 text-muted-foreground",
                )}
              >
                <UploadCloud size={32} className={cn("transition-colors", dragging ? "text-primary" : "text-muted-foreground")} />
                <div className="text-center flex flex-col items-center gap-2">
                  <p className="text-sm font-medium text-foreground">
                    {dragging ? "Drop files here" : "Drag & drop your files"}
                  </p>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {[
                      { label: "PDF",  cls: "text-red-800 dark:text-red-400 border-red-400/30 bg-red-400/8" },
                      { label: "JPG",  cls: "text-yellow-800 dark:text-yellow-400 border-yellow-400/30 bg-yellow-400/8" },
                      { label: "PNG",  cls: "text-blue-800 dark:text-blue-400 border-blue-400/30 bg-blue-400/8" },
                      { label: "DOC",  cls: "text-blue-800 dark:text-blue-400 border-blue-500/30 bg-blue-500/8" },
                      { label: "XLS",  cls: "text-green-800 dark:text-green-400 border-green-500/30 bg-green-500/8" },
                      { label: "TXT",  cls: "text-muted-foreground border-border/50 bg-secondary/80" },
                    ].map(({ label, cls }) => (
                      <span key={label} className={cn("text-[10px] font-semibold px-2 py-0.5 rounded border", cls)}>{label}</span>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground">multiple files OK</p>
                </div>
              </div>

              <div className="touch:hidden flex items-center gap-3">
                <div className="flex-1 h-px bg-border/50" />
                <span className="text-[11px] text-muted-foreground">or</span>
                <div className="flex-1 h-px bg-border/50" />
              </div>

              <Button onClick={handlePickFile} disabled={folders.length === 0} variant="outline" className="w-full border-border touch:h-[52px] touch:text-[16px]">
                Browse files…
              </Button>

              {supportsCameraCapture && (
                <Button
                  onClick={() => { setError(""); cameraInputRef.current?.click(); }}
                  disabled={folders.length === 0}
                  className="w-full touch:order-first touch:h-[52px] touch:text-[16px]"
                >
                  <Camera size={18} aria-hidden="true" />
                  Scan with camera
                </Button>
              )}
              <p className="hidden touch:block text-center text-[13px] text-muted-foreground">PDF, photo, Word, Excel or text. You can choose several.</p>

              {errorNote}

              {folders.length === 0 && <p className="text-xs text-destructive text-center">No categories available.</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="bg-secondary border border-border px-3 py-2 rounded-md max-h-[72px] overflow-y-auto">
                {pickedFiles.map((f, i) => (
                  <p key={i} className="text-xs text-muted-foreground truncate">{f.name}</p>
                ))}
              </div>

              {scanStatus !== "idle" && (
                <p
                  aria-live="polite"
                  className={cn(
                    "text-[10px] px-2.5 py-1.5 rounded-md border",
                    scanStatus === "scanning" && "text-muted-foreground bg-secondary/60 border-border/50 animate-pulse",
                    scanStatus === "filled"   && "text-primary bg-primary/5 border-primary/20",
                    scanStatus === "none"     && "text-muted-foreground bg-secondary/60 border-border/50",
                  )}
                >
                  {scanStatus === "scanning" && "Reading details from the document…"}
                  {scanStatus === "filled"   && "✨ Details filled in from the document — double-check them before saving."}
                  {scanStatus === "none"     && "Couldn't read details from the document — fill them in below."}
                </p>
              )}

              {pickedFiles.length === 1 && (
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">Name *</span>
                  <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8 text-xs bg-secondary border-border" />
                </label>
              )}

              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">Folder</span>
                <Select value={folderId} onValueChange={setFolderId}>
                  <SelectTrigger aria-label="Folder" className="h-8 text-xs bg-secondary border-border"><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {folders.map(f => <SelectItem key={f.id} value={f.id} className="text-xs">{f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="add-expiration" className="text-[11px] font-medium text-muted-foreground">Expiration Date</label>
                <Input id="add-expiration" type="date" value={expirationDate} onChange={(e) => setExpirationDate(e.target.value)} className="h-8 text-xs bg-secondary border-border" />
                {suggestExpiration && (
                  <p className="text-[10px] text-primary bg-primary/5 border border-primary/20 px-2.5 py-1.5 rounded-md">
                    💡 This document type usually has an expiration date — consider adding one.
                  </p>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">Document Number</span>
                <Input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder="e.g. TIN / PhilHealth / Passport No." className="h-8 text-xs bg-secondary border-border font-mono" />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">Tags</span>
                <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="work, 2024…" className="h-8 text-xs bg-secondary border-border" />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-muted-foreground">Notes</span>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="text-xs bg-secondary border-border resize-none" />
              </label>

              {encKey && (
                <p className="text-[10px] text-primary bg-primary/5 border border-primary/20 px-2.5 py-1.5 rounded-md">
                  🔒 Files will be encrypted with AES-256-GCM
                </p>
              )}

              {needsPasswordToUpload && (
                <p className="text-[10px] text-destructive bg-destructive/10 border border-destructive/30 px-2.5 py-1.5 rounded-md">
                  This profile has no password, so files can't be uploaded to the cloud unencrypted. Set a profile password to add files here, or add them from the desktop app instead.
                </p>
              )}

              {errorNote}

              <div className="flex gap-2 justify-end pt-1">
                <Button variant="outline" size="sm" onClick={() => { setStep("pick"); setError(""); }} disabled={saving} className="text-xs border-border">← Back</Button>
                <Button
                  size="sm" onClick={handleSave} disabled={saving || needsPasswordToUpload} className="text-xs"
                  title={needsPasswordToUpload ? "Set a profile password to enable cloud uploads" : undefined}
                >
                  {saving ? "Saving…" : `Save${pickedFiles.length > 1 ? ` ${pickedFiles.length} files` : ""}`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
