import { useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import { ChevronRight, ChevronLeft, X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

export const TOUR_KEY = "fv_tour_v3";

/**
 * First-time check. The cloud flag (Supabase user metadata) is the durable,
 * cross-device source of truth; the localStorage key is an offline-safe guard
 * so the tour never flashes twice on one device before the flag syncs.
 */
export const shouldShowTour = (accountSeen = false) =>
  !accountSeen && !localStorage.getItem(TOUR_KEY);

interface Step {
  target: string;
  title: string;
  body: string;
}

/** Steps for the classic single-column layout — anchored to its own tour targets. */
const CLASSIC_STEPS: Step[] = [
  {
    target: "tour-profile",
    title: "Welcome to Tresor",
    body: "This is your personal document vault. Your name, photo, and total file count live here — the ring around your avatar fills as you complete categories. Click your name to rename it, the avatar to set a photo, or the lock icon to switch profiles.",
  },
  {
    target: "tour-health",
    title: "Vault Health at a Glance",
    body: "These four numbers summarise your whole vault: documents that have Expired, ones Expiring soon, categories you haven't started, and how many are filled. Click Expired or Expiring to instantly filter down to just those documents.",
  },
  {
    target: "tour-toolbar",
    title: "Your Toolbar",
    body: "From left to right: change the sort order · switch the layout · pick a theme · export a Backup ZIP · build Document Kits · open the Activity Log · manage your cloud account · turn on Select mode (Ctrl+B) · and add a custom category. Hover any button for its tooltip.",
  },
  {
    target: "tour-search",
    title: "Find Anything Fast",
    body: "Search by file name, tag, or document number — press Ctrl+F to jump straight here. The coloured dots filter by status: green for Active, yellow for Expiring within 30 days, and grey for Expired. Press Esc to clear search and filters.",
  },
  {
    target: "tour-vault",
    title: "Add, Scan & Organise",
    body: "Press + on a category to add a file, or drag one in from File Explorer. On a device with a camera you can snap a photo and Tresor reads it to auto-fill the expiry date and ID number. Click any document to view, edit, download, or set an expiry reminder.",
  },
];

const PANEL_STEPS: Step[] = [
  {
    target: "tour-profile",
    title: "Welcome to Tresor",
    body: "This is your personal document vault — every important file in one safe, organised place. Your photo and progress live here; the ring fills as you complete categories. Click your name to rename it, the avatar to set a photo, or the lock icon to switch profiles.",
  },
  {
    target: "tour-sidebar",
    title: "Browse by Category",
    body: "Pick a category to see just its files, or stay on All Documents for everything at once. Drag a file from File Explorer onto a category to file it there, or drag a document between categories to re-file it. Red and yellow dots flag expired and expiring files.",
  },
  {
    target: "tour-add",
    title: "Add Documents & Smart Capture",
    body: "Add a file with Ctrl+N, or drop several in from File Explorer at once — each becomes its own document. On a device with a camera you can snap a photo of a document, and Tresor reads it to auto-fill the expiry date and ID number for you.",
  },
  {
    target: "tour-search",
    title: "Search, Filter & Sort",
    body: "Search by file name, tag, or document number — Ctrl+F jumps here, Esc clears it. The Active, Expiring, and Expired chips show live counts and filter when clicked. Use the dropdown on the right to change the sort order.",
  },
  {
    target: "tour-grid",
    title: "View, Select & Act",
    body: "Click a document to view, edit, download, or set an expiry reminder. Arrow keys move between files, Enter opens one, Space is a quick preview, and Delete removes it with an undo window. Turn on Select (Ctrl+B) to batch-delete several at once or merge them into one PDF.",
  },
  {
    target: "tour-tools",
    title: "Tools & Settings",
    body: "Everything else lives here at the bottom of the sidebar: switch between five layouts, choose from eleven themes, build Document Kits, export a Backup ZIP, and open the Activity Log — which syncs across every device on your account.",
  },
];

const PHONE_STEPS: Step[] = [
  {
    target: "tour-add",
    title: "Add your first document",
    body: "Tap + to scan a paper with your camera or choose a file. Tresor reads the expiry date and ID number from the photo, and you check them before saving.",
  },
  {
    target: "tour-sidebar",
    title: "Browse by category",
    body: "Categories are ready for your passport, PhilHealth, SSS and more. A red or yellow dot means something in there has expired or is about to.",
  },
  {
    target: "tour-search",
    title: "Find anything",
    body: "Search by name, tag or document number. Tap Expiring or Expired to see only those. Swipe the row to change the order.",
  },
  {
    target: "tour-tools",
    title: "Everything else",
    body: "More holds your colors, layouts, backups, activity log and account. You can also lock the vault or switch profiles there.",
  },
];

const STEPS = { classic: CLASSIC_STEPS, panel: PANEL_STEPS, phone: PHONE_STEPS };

interface Rect { x: number; y: number; w: number; h: number }
const PAD = 10;
const TIP_W = 272;
const TIP_H_EST = 158;

export default function WalkthroughOverlay({ onDone, layout = "panel" }: { onDone: () => void; layout?: keyof typeof STEPS }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  // Measured card height. Bodies vary in length, so a fixed estimate would let
  // the card overlap the spotlight or slide off-screen — measure the real
  // height and reposition before paint. Falls back to the estimate until laid
  // out (and in environments without layout, e.g. tests).
  const [tipH, setTipH] = useState(TIP_H_EST);
  const steps   = STEPS[layout];
  const current = steps[step];
  const isLast  = step === steps.length - 1;

  const measure = useCallback(() => {
    // Phone and desktop can each have their own target; use the one on screen
    const els = [...document.querySelectorAll<HTMLElement>(`[data-tour="${current.target}"]`)];
    const el = els.find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > 0; }) ?? els[0];
    if (!el) { setRect(null); return; }
    const r = el.getBoundingClientRect();
    setRect({ x: r.left, y: r.top, w: r.width, h: r.height });
  }, [current.target]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  // Re-measure the card whenever its content (step) or anchor changes.
  useLayoutEffect(() => {
    const h = tipRef.current?.offsetHeight ?? 0;
    if (h > 0) setTipH(h);
  }, [step, rect]);

  function finish() { localStorage.setItem(TOUR_KEY, "1"); onDone(); }
  function next()   { if (isLast) finish(); else setStep(s => s + 1); }
  function prev()   { setStep(s => s - 1); }

  // Keyboard: Escape skips, arrows navigate
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape")          { e.preventDefault(); finish(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft" && step > 0) { e.preventDefault(); prev(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Spotlight geometry
  const sx = rect ? rect.x - PAD : 0;
  const sy = rect ? rect.y - PAD : 0;
  const sw = rect ? rect.w + PAD * 2 : 0;
  const sh = rect ? rect.h + PAD * 2 : 0;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

  // Tooltip position. Tall targets (e.g. the full-height sidebar) leave no room
  // above or below, so place the card beside the spotlight instead — and always
  // clamp inside the viewport so it can never be pushed off-screen.
  let tipTop: number;
  let tipLeft: number;
  if (!rect) {
    tipTop  = vh / 2 - tipH / 2;
    tipLeft = vw / 2 - TIP_W / 2;
  } else if (sh > vh * 0.6) {
    // Beside: prefer the side with more room.
    const roomRight = vw - (sx + sw);
    tipLeft = roomRight > sx ? sx + sw + 12 : sx - TIP_W - 12;
    tipTop  = sy + sh / 2 - tipH / 2;
  } else {
    const belowY = sy + sh + 10;
    const fitsBelow = belowY + tipH < vh - 8;
    tipTop  = fitsBelow ? belowY : sy - tipH - 10;
    tipLeft = sx + sw / 2 - TIP_W / 2;
  }
  tipTop  = clamp(tipTop, 8, vh - tipH - 8);
  tipLeft = clamp(tipLeft, 8, vw - TIP_W - 8);

  return (
    <>
      {/* Dark backdrop with spotlight cutout */}
      <svg
        className="fixed inset-0"
        style={{ zIndex: 9998, width: "100vw", height: "100vh", pointerEvents: "all" }}
        onClick={(e) => e.stopPropagation()}
      >
        <defs>
          <mask id="tour-spotlight">
            <rect width="100%" height="100%" fill="white" />
            {rect && <rect x={sx} y={sy} width={sw} height={sh} rx="10" fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(0,0,0,0.6)" mask="url(#tour-spotlight)" />
      </svg>

      {/* Spotlight ring */}
      {rect && (
        <div
          className="fixed rounded-[10px] pointer-events-none"
          style={{
            zIndex: 9999,
            left: sx, top: sy, width: sw, height: sh,
            boxShadow: "0 0 0 2px hsl(var(--primary) / 0.8), 0 0 16px 2px hsl(var(--primary) / 0.25)",
          }}
        />
      )}

      {/* Tooltip card */}
      <div
        ref={tipRef}
        className="fixed flex flex-col gap-3 bg-card border border-border rounded-xl shadow-2xl p-4"
        style={{ zIndex: 10000, width: TIP_W, left: tipLeft, top: tipTop }}
      >
        {/* Progress dots + skip */}
        <div className="flex items-center gap-1.5">
          {steps.map((_, i) => (
            <div
              key={i}
              className="rounded-full transition-all duration-200"
              style={{
                background: i <= step ? "hsl(var(--primary))" : "hsl(var(--border))",
                width: i === step ? 16 : 6,
                height: 6,
                opacity: i < step ? 0.4 : 1,
              }}
            />
          ))}
          <span className="ml-auto text-[10px] text-muted-foreground font-medium">
            {step + 1} / {steps.length}
          </span>
          <button
            onClick={finish}
            aria-label="Skip walkthrough"
            title="Skip"
            className="relative tap text-muted-foreground hover:text-foreground bg-transparent border-none cursor-pointer p-0 flex items-center ml-1"
          >
            <X size={12} />
          </button>
        </div>

        {/* Content */}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold text-foreground leading-snug">{current.title}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{current.body}</p>
        </div>

        {/* Nav buttons */}
        <div className="flex gap-2">
          {step > 0 ? (
            <Button variant="outline" size="sm" className="h-7 text-xs border-border px-2.5" onClick={prev}>
              <ChevronLeft size={13} />
            </Button>
          ) : (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground px-2.5" onClick={finish}>
              Skip
            </Button>
          )}
          <Button size="sm" className="flex-1 h-7 text-xs gap-1" onClick={next}>
            {isLast ? <><Check size={12} /><span>Done</span></> : <><span>Next</span><ChevronRight size={13} /></>}
          </Button>
        </div>
      </div>
    </>
  );
}
