import { useEffect, useRef, useState } from "react";
import { ArrowRight, BellRing, Camera, Check, ChevronDown, CircleHelp, Download, FileText, FolderOpen, Lock, LockOpen, Menu, Paperclip, X } from "lucide-react";
import { PaperTexture, Rosette, RosetteLines, Waves } from "@/components/Guilloche";
import { BirthCertificate, DriversLicense, HealthInsurance, NationalId, PassportCover, PassportPage, Stamp } from "@/components/Papers";
import TresorIcon from "@/components/TresorIcon";
import { subscribeInstallPrompt, promptInstall } from "@/lib/installPrompt";
import { CATEGORY_COUNT, PERSONAL_DOCS, hueStyle } from "@/lib/categories";
import { docStatus } from "@/lib/docStatus";
import { EXPIRY_WARNING_DAYS } from "@/lib/expiry";
import { previewExpiry } from "./expiryPreview";
import { handleNav } from "./nav";
import { applyTheme, fadeToTheme, loadTheme } from "@/lib/theme";
import { DARK_THEMES, LIGHT_THEMES, swatch, THEMES, type Theme } from "@/lib/themes";
import { BODY, BUTTON, FOCUS, H2, PRIMARY, SECONDARY, WRAP } from "./styles";

const REPO_URL = "https://github.com/Rhaf1203/Tresor";
const DOWNLOAD_URL = `${REPO_URL}/releases/latest`;

/** Starts fetching the vault app early, so the click feels instant. */
const preloadApp = () => { void import("../App"); };

function CreateVaultLink({ className = PRIMARY }: { className?: string }) {
  return (
    <a href="/app?signup" onClick={handleNav} onPointerEnter={preloadApp} onFocus={preloadApp} className={className}>
      Create your vault
      <ArrowRight size={18} aria-hidden="true" />
    </a>
  );
}

function DownloadLink({ className = SECONDARY }: { className?: string }) {
  return (
    <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className={className}>
      <Download size={18} aria-hidden="true" />
      Download for Windows
    </a>
  );
}

/** On phones each section is a divider sheet; this is the tab that sticks out of it. */
function SheetTab({ Icon, at }: { Icon: React.ElementType; at: "left" | "middle" | "right" }) {
  const left = { left: "24px", middle: "calc(50% - 42px)", right: "calc(100% - 108px)" }[at];
  return <span aria-hidden="true" className="sheet-tab" style={{ "--tab": left } as React.CSSProperties}><Icon size={20} /></span>;
}

/* ── Navbar ───────────────────────────────────────────────────────────── */

const NAV_LINKS = [
  { href: "#documents", label: "Documents" },
  { href: "#expiry",    label: "Reminders" },
  { href: "#security",  label: "Security" },
  { href: "#questions", label: "Questions" },
] as const;

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    const onDocClick = (e: MouseEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [menuOpen]);

  return (
    <header ref={navRef} className="sheet-theme sticky top-0 z-50 border-b border-border bg-background max-sm:border-none">
      <div className={`${WRAP} flex h-[64px] items-center gap-[8px]`}>
        <a href="#top" className={`mr-auto flex min-h-[44px] items-center gap-[9px] rounded-[6px] text-foreground no-underline ${FOCUS}`}>
          <TresorIcon size={22} className="text-primary" />
          <span className="font-display text-[22px] font-extrabold tracking-[-0.02em]">Tresor</span>
        </a>

        <nav className="mr-[12px] hidden items-center md:flex" aria-label="Main">
          {NAV_LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="nav-link flex min-h-[44px] items-center rounded-[8px] px-[14px] text-[15px] font-medium no-underline transition-colors">
              {label}
            </a>
          ))}
        </nav>

        <a href="/app" onClick={handleNav} onPointerEnter={preloadApp} onFocus={preloadApp}
          className={`${SECONDARY} !min-h-[44px] !px-[18px] !text-[15px]`}>
          Log in
        </a>
        <button
          type="button"
          onClick={() => setMenuOpen(o => !o)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          className={`-mr-[10px] flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[8px] border-none bg-transparent text-foreground md:hidden ${FOCUS}`}
        >
          {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>

      {menuOpen && (
        <nav className={`${WRAP} flex flex-col pb-[12px] md:hidden`} aria-label="Mobile">
          {NAV_LINKS.map(({ href, label }) => (
            <a key={href} href={href} onClick={() => setMenuOpen(false)}
              className="nav-link flex min-h-[48px] items-center rounded-[8px] px-[8px] text-[17px] font-medium no-underline">
              {label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ── Colors ───────────────────────────────────────────────────────────── */

type Shot = "vault-desktop" | "vault-phone" | "scan-phone";

/** Every screenshot exists in all eleven app themes. */
const shot = (name: Shot, theme: Theme) => `/landing/${name}-${theme}.webp`;

/** Loads the screenshot at the top of the page, so it is ready when the color changes. */
async function preloadShot(theme: Theme): Promise<void> {
  const image = new Image();
  image.src = shot("vault-phone", theme);
  // A failed picture must not stop the color from changing
  await image.decode().catch(() => {});
}

/** The app's own themes. Picking one recolors the page, and the vault opens in it. */
function ThemeChooser({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  return (
    <div className="mt-[28px] sm:mt-[36px]">
      <p className="text-[15px] text-muted-foreground" id="theme-label">
        Choose your color: <span role="status" className="font-semibold text-foreground">{THEMES[theme].label}</span>
      </p>
      <div role="group" aria-labelledby="theme-label"
        className="no-scrollbar -mx-[20px] mt-[6px] flex overflow-x-auto px-[14px] sm:-ml-[6px] sm:mr-0 sm:flex-wrap sm:px-0">
        {[...LIGHT_THEMES, ...DARK_THEMES].map(t => (
          <button key={t} type="button" onClick={() => onChange(t)} onPointerEnter={() => void preloadShot(t)} aria-pressed={theme === t}
            aria-label={THEMES[t].label} title={THEMES[t].label}
            className="group flex h-[48px] w-[46px] sm:w-[42px] shrink-0 cursor-pointer items-center justify-center border-none bg-transparent p-0 outline-none">
            <span aria-hidden="true"
              className={`flex h-[32px] w-[32px] items-center justify-center rounded-full border border-muted-foreground/60 group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background ${theme === t ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
              style={{ background: swatch(t) }} />
          </button>
        ))}
      </div>
    </div>
  );
}

/* ── Hero ─────────────────────────────────────────────────────────────── */

/** Documents fanned out behind the phone. They slide out from behind it once, on load. */
const FAN = [
  { Paper: BirthCertificate, place: "fan-paper left-[14px] top-[36px] [--turn:-11deg] [--from:170px]" },
  { Paper: PassportCover,    place: "fan-paper left-[392px] top-[18px] [--turn:9deg] [--from:-150px]" },
  { Paper: DriversLicense,   place: "fan-paper left-[-22px] top-[352px] [--turn:-5deg] [--from:190px]" },
  { Paper: HealthInsurance,  place: "fan-paper left-[338px] top-[368px] [--turn:7deg] [--from:-170px]" },
];

function HeroSection({ theme, onThemeChange }: { theme: Theme; onThemeChange: (t: Theme) => void }) {
  return (
    <section className="sheet-theme relative overflow-hidden max-sm:pb-[88px]">
      <div className={`${WRAP} grid grid-cols-[minmax(0,1fr)] items-center pt-[24px] sm:pt-[56px] lg:grid-cols-[minmax(0,1fr)_470px] lg:gap-[24px] xl:grid-cols-[minmax(0,1fr)_570px] lg:pb-[56px] lg:pt-[36px]`}>
        <div className="max-lg:contents lg:relative lg:z-10">
          <h1 className="font-display text-balance text-[clamp(46px,15.6vw,68px)] max-sm:leading-[0.9] font-extrabold leading-[0.95] tracking-[-0.035em] text-foreground sm:text-[84px] lg:text-[68px] xl:text-[88px]">
            Every document, <span className="block text-primary">in one safe place.</span>
          </h1>
          <p className={`${BODY} mt-[18px] sm:mt-[26px] sm:text-[19px]`}>
            Your passport, PhilHealth, SSS and the rest of the family's papers. Tresor shows
            what you have, what's missing, and what's about to expire.
          </p>
          <div id="hero-start" className="mt-[26px] flex flex-col gap-[12px] sm:mt-[32px] sm:flex-row">
            <CreateVaultLink />
            <DownloadLink className={`${SECONDARY} max-md:hidden`} />
          </div>
          <p className="mt-[16px] text-[15px] text-muted-foreground">Free. Works in your browser, on your phone, and on Windows.</p>
          <div className="relative max-lg:order-2"><ThemeChooser theme={theme} onChange={onThemeChange} /></div>
        </div>

        {/* Laid out once at 620px wide, then scaled as a whole */}
        <div className="relative mx-auto mt-[24px] h-[470px] w-full max-w-[620px] max-lg:order-1 lg:mt-0 sm:h-[600px] lg:h-[456px] xl:h-[552px]">
          <div className="absolute left-1/2 top-0 h-[600px] w-[620px] origin-top -translate-x-1/2 max-sm:scale-[0.8] lg:scale-[0.76] xl:scale-[0.92]">
            <Rosette className="absolute left-1/2 top-1/2 h-[660px] w-[660px] -translate-x-1/2 -translate-y-1/2 text-primary opacity-40" />
            {FAN.map(({ Paper, place }, i) => (
              <div key={i} className={`absolute drop-shadow-[0_14px_22px_rgba(0,0,0,0.28)] ${place}`}><Paper /></div>
            ))}
            <img
              src={shot("vault-phone", theme)} width={390} height={830} fetchPriority="high"
              alt="Tresor on a phone: nine documents in one list, with a passport marked Expiring and a driver's license marked Expired."
              className="absolute left-1/2 top-[14px] h-auto w-[268px] -translate-x-1/2 rounded-[36px] border-[7px] border-[#1d1b19] bg-[#1d1b19] shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Documents ────────────────────────────────────────────────────────── */

// "Other Documents" is a catch-all, not a paper anyone can be missing
const CATCH_ALL = "Other Documents";
const CHECKLIST = PERSONAL_DOCS.filter(d => d.name !== CATCH_ALL);

/** What the visitor still lacks, named once the list is short enough to read. */
function checklistSummary(missing: string[]): string {
  if (missing.length === 0) return "That's all of them. Now keep them somewhere you can find them.";
  if (missing.length > 6) return `${missing.length} still to sort out.`;
  return `Still to sort out: ${missing.join(", ")}.`;
}

/** An empty slot that becomes a sheet of colored paper once you say you have it. */
function PaperSlot({ doc: { name, Icon, hue }, checked, onToggle }: {
  doc: typeof CHECKLIST[number]; checked: boolean; onToggle: () => void;
}) {
  return (
    <label style={hueStyle(hue)}
      className={`paper-slot relative flex h-[82px] cursor-pointer select-none justify-between gap-[14px] overflow-hidden rounded-[18px] border-2 px-[16px] pt-[17px] text-[17px] sm:flex-col sm:gap-0 sm:rounded-[14px] font-semibold leading-[1.2] has-focus-visible:ring-2 has-focus-visible:ring-primary has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-card sm:h-[150px] sm:p-[14px] sm:text-[16px] ${
        checked ? "cat-fill border-transparent" : "cat-line cat-tint border-dashed text-foreground"}`}>
      {checked && <PaperTexture className="opacity-35" />}
      <span className="relative flex items-start justify-between max-sm:contents">
        <span className={checked ? "" : "cat-ink"} aria-hidden="true"><Icon size={26} /></span>
        <span aria-hidden="true" className={`relative flex h-[24px] w-[24px] shrink-0 items-center max-sm:order-2 justify-center rounded-full border-2 ${checked ? "border-white bg-white" : "cat-line"}`}>
          {checked && <Check size={14} strokeWidth={3.5} className="text-black" />}
        </span>
      </span>
      <span className="relative max-sm:order-1 max-sm:flex-1 max-sm:pt-[3px]">{name}</span>
      <input type="checkbox" checked={checked} onChange={onToggle} className="sr-only scroll-my-[160px]" />
    </label>
  );
}

function DocumentsSection() {
  const [have, setHave] = useState<ReadonlySet<string>>(new Set());

  function toggle(name: string) {
    setHave(prev => {
      const next = new Set(prev);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  }

  return (
    <section id="documents" className="scroll-mt-[64px] sheet bg-card sm:py-[104px]">
      <SheetTab Icon={FolderOpen} at="left" />
      <div className={WRAP}>
        <div className="grid gap-[24px] max-sm:contents lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-end lg:gap-[72px]">
          <div>
            <h2 className={H2}>Set up for the papers you get asked for here</h2>
            <p className={`${BODY} mt-[18px]`}>
              {CATEGORY_COUNT} categories are ready when you sign up, including one for
              everything else, and you can add your own.
              Which ones could you find today?
            </p>
          </div>
          <div role="status" className="min-h-[60px] max-sm:sticky max-sm:top-[64px] max-sm:z-10 max-sm:-mx-[20px] max-sm:mt-[14px] max-sm:min-h-[72px] max-sm:bg-card max-sm:px-[20px] max-sm:py-[12px] lg:min-h-[84px]"><ChecklistResult have={have} /></div>
        </div>
        <ul className="m-0 mt-[28px] grid list-none gap-[8px] p-0 max-sm:mt-[8px] max-sm:gap-0 max-sm:[&>li+li]:-mt-[20px] sm:mt-[40px] sm:grid-cols-4 sm:gap-[14px] lg:grid-cols-7">
          {CHECKLIST.map(doc => (
            <li key={doc.name}><PaperSlot doc={doc} checked={have.has(doc.name)} onToggle={() => toggle(doc.name)} /></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ChecklistResult({ have }: { have: ReadonlySet<string> }) {
  if (have.size === 0) return <p className="text-[17px] text-muted-foreground">Tap what you have. Nothing here is saved or sent.</p>;
  return (
    <>
      <p className="font-display text-[30px] font-extrabold leading-none tracking-[-0.02em] text-foreground sm:text-[38px]">You have {have.size} of {CHECKLIST.length}</p>
      <p className="mt-[10px] max-w-[46ch] text-[16px] max-sm:mt-[4px] max-sm:line-clamp-2 max-sm:text-[15px] leading-[1.5] text-muted-foreground">
        {checklistSummary(CHECKLIST.filter(d => !have.has(d.name)).map(d => d.name))}
      </p>
    </>
  );
}

/* ── Expiry ───────────────────────────────────────────────────────────── */

const STAMPS = {
  active:  { text: "Active",   tone: "green" },
  warning: { text: "Expiring", tone: "amber" },
  archive: { text: "Expired",  tone: "red" },
} as const;

/** "17 JAN 2027", the way passports print it. */
const passportDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase();

function ExpirySection() {
  const [date, setDate] = useState("");
  const result = previewExpiry(date);
  const status = result ? docStatus(date) : null;

  return (
    <section id="expiry" style={hueStyle(18)} className="sheet sheet-paper relative scroll-mt-[64px] sm:overflow-hidden sm:py-[104px]">
      <SheetTab Icon={BellRing} at="middle" />
      <div className={`${WRAP} grid items-center gap-[36px] lg:grid-cols-[minmax(0,1fr)_560px] lg:gap-[56px]`}>
        <div>
          <h2 className={H2}>Find out {EXPIRY_WARNING_DAYS} days early, not at the counter</h2>
          <p className={`${BODY} mt-[18px]`}>
            Add an expiry date and Tresor marks the document as it gets close. The Windows app
            also reminds you once a day while it's running, if anything is expiring or expired.
          </p>
          <label htmlFor="try-expiry" className="mt-[32px] block text-[17px] font-semibold text-foreground">When does your passport expire?</label>
          <input
            id="try-expiry" type="date" min="1990-01-01" max="2099-12-31" value={date}
            onChange={e => setDate(e.target.value)}
            className={`mt-[10px] block h-[56px] w-full max-w-[400px] rounded-[12px] border border-muted-foreground bg-secondary px-[16px] text-[18px] text-foreground ${FOCUS}`}
          />
          <p role="status" className="mt-[12px] min-h-[50px] max-w-[48ch] text-[16px] leading-[1.55] text-muted-foreground">
            {result ?? "Pick the date and watch the passport. It stays on this page."}
          </p>
        </div>

        <div className="relative h-[352px] sm:h-[440px]" aria-hidden="true">
          <div className="absolute left-1/2 top-0 h-[440px] w-[560px] origin-top -translate-x-1/2 max-sm:scale-[0.8]">
            <Rosette className="absolute left-1/2 top-1/2 h-[480px] w-[480px] sm:h-[640px] sm:w-[640px] -translate-x-1/2 -translate-y-1/2 text-primary opacity-30" />
            <div className="absolute left-0 top-[14px] -rotate-[8deg] drop-shadow-[0_12px_18px_rgba(0,0,0,0.25)]">
              <DriversLicense />
              <Stamp text="Expired" tone="red" className="absolute left-[8px] top-[78px] -rotate-[9deg]" />
            </div>
            <div className="absolute right-0 top-[0px] rotate-[7deg] drop-shadow-[0_12px_18px_rgba(0,0,0,0.25)]">
              <HealthInsurance className="h-[176px] w-[280px]" />
              <Stamp text="Active" tone="green" className="absolute left-[8px] top-[64px] rotate-[6deg]" />
            </div>
            <div className="absolute left-[72px] top-[164px] -rotate-2 drop-shadow-[0_22px_30px_rgba(0,0,0,0.35)]">
              <PassportPage expiry={status ? passportDate(date) : "DD MMM YYYY"} className="h-[276px] w-[400px]" />
              {status && (
                <Stamp key={date} {...STAMPS[status]} className="stamp-in absolute right-[12px] top-[180px] -rotate-[6deg] !text-[30px]" />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Scan and kits ────────────────────────────────────────────────────── */

const KIT_PAPERS = [
  { Paper: NationalId,       place: "left-[96px] top-[6px] rotate-[7deg]" },
  { Paper: BirthCertificate, place: "left-[34px] top-[22px] -rotate-[7deg]" },
  { Paper: PassportCover,    place: "left-[136px] top-[40px] rotate-[3deg]" },
];

const PANEL = "sheet relative sm:overflow-hidden sm:rounded-[24px] sm:max-lg:w-[88%] sm:max-lg:max-w-[460px] max-lg:shrink-0 max-lg:snap-center";

function PaperworkSection({ theme }: { theme: Theme }) {
  return (
    <section className="max-sm:contents sm:pb-[104px]">
      <div role="group" aria-label="Scanning and kits" tabIndex={0}
        className={`${WRAP} no-scrollbar flex gap-[12px] outline-none max-sm:contents max-lg:snap-x max-lg:snap-mandatory max-lg:overflow-x-auto lg:grid lg:grid-cols-[1.15fr_1fr] lg:gap-[20px] ${FOCUS}`}>
        <div style={hueStyle(150)} className={`${PANEL} sheet-paper sm:bg-primary sm:text-primary-foreground max-sm:!pb-0`}>
          <SheetTab Icon={Camera} at="right" />
          <PaperTexture className="max-sm:hidden opacity-25 [mask-image:linear-gradient(transparent_36%,black_56%)]" />
          <div className="relative px-[20px] sm:p-[40px] sm:pb-0">
            <h2 className="font-display text-balance text-[32px] font-extrabold leading-none tracking-[-0.03em] sm:text-[46px]">Take a photo. The date fills itself in.</h2>
            <p className="mt-[16px] max-w-[46ch] text-pretty text-[17px] leading-[1.5]">
              On your phone, Tresor reads the expiry date and document number from the photo.
              That happens on your phone, and you check the details before saving.
            </p>
            <div className="mt-[28px] h-[470px] overflow-hidden sm:h-[440px]">
              <img
                src={shot("scan-phone", theme)} width={390} height={830} loading="lazy"
                alt="The add-document form on a phone, with the expiry date and passport number filled in from a photo."
                className="mx-auto h-auto w-[300px] rounded-[36px] border-[7px] border-[#1d1b19] bg-[#1d1b19] sm:w-[320px]"
              />
            </div>
          </div>
        </div>

        <div style={hueStyle(285)} className={`${PANEL} sheet-paper flex flex-col sm:bg-secondary`}>
          <SheetTab Icon={Paperclip} at="left" />
          <div className="px-[20px] sm:p-[40px] sm:pb-0">
            <h2 className="font-display text-balance text-[32px] font-extrabold leading-none tracking-[-0.03em] text-foreground sm:text-[46px]">One PDF for the whole application</h2>
            <p className="mt-[16px] max-w-[46ch] text-pretty text-[17px] leading-[1.5] text-muted-foreground">
              Group what a visa, a loan or a new job asks for into a kit. Export it as a single
              PDF, in the order you chose.
            </p>
          </div>
          <div role="img" aria-label="Example kit: a birth certificate, a passport and an ID clipped together as one PDF"
            className="relative mx-auto mt-auto h-[430px] w-[420px] max-sm:left-1/2 max-sm:mx-0 max-sm:mt-[28px] max-sm:-translate-x-1/2">
            {KIT_PAPERS.map(({ Paper, place }, i) => (
              <div key={i} className={`absolute drop-shadow-[0_10px_16px_rgba(0,0,0,0.25)] ${place}`}><Paper /></div>
            ))}
            <svg viewBox="0 0 40 110" className="absolute left-[238px] top-[-2px] h-[104px] w-[38px] rotate-[8deg] text-[#8d97a5] drop-shadow-[0_3px_3px_rgba(0,0,0,0.3)]" fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round">
              <path d="M12 32v50a9 9 0 0 0 18 0V20a13 13 0 0 0-26 0v64a17 17 0 0 0 33 4V36" />
            </svg>
            <div className="absolute bottom-[34px] left-[44px] flex items-center gap-[12px] rounded-[14px] bg-foreground px-[20px] py-[16px] text-[18px] font-semibold text-background shadow-[0_16px_30px_rgba(0,0,0,0.35)]">
              <FileText size={22} className="shrink-0" /> Visa application.pdf
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Security ─────────────────────────────────────────────────────────── */

/** The files are inside the sealed envelope; the label on the outside can still be read. */
function Envelope() {
  return (
    <div className="relative mx-auto w-full max-w-[520px]" aria-hidden="true">
      <svg viewBox="0 0 520 350" className="block h-auto w-full drop-shadow-[0_22px_30px_rgba(0,0,0,0.28)]">
        <defs><clipPath id="envelope"><rect width={520} height={350} rx={18} /></clipPath></defs>
        <g clipPath="url(#envelope)">
          <rect width={520} height={350} className="fill-primary" />
          <g className="text-primary-foreground" opacity={0.22}><Waves width={520} height={350} gap={12} /></g>
          <path d="M0 0h520L278 178a30 30 0 0 1-36 0z" className="fill-primary" />
          <path d="M0 0L242 178a30 30 0 0 0 36 0L520 0" fill="none" className="stroke-primary-foreground" strokeWidth={2} opacity={0.55} />
        </g>
        <circle cx={260} cy={168} r={44} className="fill-primary-foreground" />
        <g transform="translate(260 168) scale(0.21)" className="text-primary" opacity={0.45}><RosetteLines strokeWidth={2} /></g>
      </svg>
      <Lock className="absolute left-1/2 top-[48%] size-[7.5%] -translate-x-1/2 -translate-y-1/2 text-primary" strokeWidth={2.6} />
      <div className="absolute bottom-[7%] left-[6%] rotate-[-2deg] rounded-[8px] bg-white px-[clamp(10px,3.6vw,16px)] py-[clamp(6px,2.2vw,10px)] text-[clamp(12px,3.6vw,14px)] leading-[1.4] text-[#26221d] shadow-[0_4px_10px_rgba(0,0,0,0.2)] sm:text-[16px]">
        <span className="block font-semibold">Philippine Passport</span>
        <span className="block whitespace-nowrap">No. P1234567A, expires 17 Jan 2027</span>
      </div>
    </div>
  );
}

function SecuritySection() {
  return (
    <section id="security" style={hueStyle(250)} className="sheet sheet-paper scroll-mt-[64px] sm:bg-card sm:py-[104px]">
      <SheetTab Icon={Lock} at="middle" />
      <div className={`${WRAP} grid items-center gap-[40px] lg:grid-cols-[minmax(0,500px)_minmax(0,1fr)] lg:gap-[88px]`}>
        <Envelope />
        <div className="sm:max-lg:row-start-1">
          <h2 className={H2}>What's locked, and what isn't</h2>
          <p className={`${BODY} mt-[18px]`}>
            Give your profile a password and its files are encrypted on your device before they
            sync. The key is made from that password and is never sent to us.
          </p>
          <dl className="mt-[28px] grid gap-[24px]">
            <div>
              <dt className="flex items-center gap-[10px] text-[20px] font-semibold text-foreground">
                <Lock size={20} className="shrink-0 text-primary" aria-hidden="true" /> Inside the envelope: only you can open it
              </dt>
              <dd className="ml-0 mt-[8px] max-w-[62ch] text-[17px] leading-[1.6] text-muted-foreground">
                The files themselves: scans, photos and PDFs in a password-protected profile. We
                can't read them, and we can't recover them if you forget the password.
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-[10px] text-[20px] font-semibold text-foreground">
                <LockOpen size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" /> On the label: not encrypted
              </dt>
              <dd className="ml-0 mt-[8px] max-w-[62ch] text-[17px] leading-[1.6] text-muted-foreground">
                Document names, tags, notes, dates and ID numbers, so the app can search and sort
                them. Leave out anything you'd rather not store that way.
              </dd>
            </div>
          </dl>
          <p className="mt-[28px] text-[16px] text-muted-foreground">
            Read the{" "}
            <a href="/privacy" onClick={handleNav} className={`text-link ${FOCUS}`}>privacy policy</a>
            {" "}or{" "}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={`text-link ${FOCUS}`}>look at the code</a>.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ── Questions ────────────────────────────────────────────────────────── */

const QUESTIONS = [
  {
    q: "Can my family use one account?",
    a: "Yes. Make a profile for each person. Every profile has its own documents and can have its own password.",
  },
  {
    q: "How do I put it on my phone?",
    a: "Open Tresor in your phone's browser. On iPhone, tap Share, then Add to Home Screen. On Android, choose Install app or Add to Home screen from the browser menu.",
  },
  {
    q: "Does it work without internet?",
    a: "The Windows app keeps your files on your computer. On the web and on your phone, you need to be online to open or add files.",
  },
  {
    q: "Why does Windows warn me when I install it?",
    a: "Windows shows “Windows protected your PC” for apps that aren't signed with a paid certificate, and Tresor isn't. If you downloaded it from our GitHub page, choose More info, then Run anyway. You can also use Tresor in your browser instead.",
  },
  {
    q: "Can I take my documents out again?",
    a: "Yes. Download any file, or export everything as one ZIP from Backup & Restore. You can delete your account and its files from Account settings.",
  },
] as const;

function QuestionsSection() {
  return (
    <section id="questions" className="sheet scroll-mt-[64px] bg-background sm:py-[112px]">
      <SheetTab Icon={CircleHelp} at="right" />
      <div className={`${WRAP} grid gap-[32px] lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:gap-[80px]`}>
        <h2 className={H2}>Questions</h2>
        <div className="border-t border-border">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q} className="group border-b border-border">
              <summary className={`flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-[16px] rounded-[6px] py-[16px] text-[18px] font-medium text-foreground hover:text-foreground [&::-webkit-details-marker]:hidden ${FOCUS}`}>
                {q}
                <ChevronDown size={20} className="shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <p className={`${BODY} pb-[24px]`}>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Closing call to action ───────────────────────────────────────────── */

function StartSection({ theme }: { theme: Theme }) {
  const [canInstall, setCanInstall] = useState(false);
  useEffect(() => subscribeInstallPrompt(e => setCanInstall(e !== null)), []);

  return (
    <section id="start" className="sheet relative overflow-hidden bg-primary text-primary-foreground max-sm:!pb-0 sm:pt-[88px]">
      <Rosette className="absolute -right-[200px] -top-[190px] h-[380px] w-[380px] opacity-30 sm:-right-[180px] sm:-top-[260px] sm:h-[900px] sm:w-[900px]" strokeWidth={0.8} />
      <div className={`${WRAP} relative flex flex-col gap-[32px] lg:flex-row lg:items-end lg:justify-between`}>
        <div>
          <h2 className="font-display text-balance text-[44px] font-extrabold leading-[0.96] tracking-[-0.035em] sm:text-[76px]">Start with one document.</h2>
          <p className="mt-[14px] max-w-[46ch] text-[18px] leading-[1.5]">Your passport is a good one. It takes a minute, and you'll know when it needs renewing.</p>
        </div>
        <div className="flex shrink-0 flex-col gap-[12px] sm:flex-row">
          <CreateVaultLink className={`${BUTTON} start-focus bg-primary-foreground font-semibold text-primary hover:opacity-90`} />
          <DownloadLink className={`${BUTTON} start-focus border border-primary-foreground bg-primary font-semibold text-primary-foreground hover:bg-primary-foreground hover:text-primary max-md:hidden`} />
          {canInstall && (
            <button type="button" onClick={() => void promptInstall()} className={`${BUTTON} start-focus cursor-pointer border border-primary-foreground bg-transparent !text-[16px] font-semibold text-primary-foreground md:hidden`}>
              Install on this phone
            </button>
          )}
        </div>
      </div>
      <div className={`${WRAP} relative mt-[44px] sm:mt-[64px]`}>
        <div className="h-[190px] overflow-hidden rounded-t-[18px] border-[7px] border-b-0 border-[#1d1b19] bg-[#1d1b19] shadow-[0_-10px_50px_rgba(0,0,0,0.25)] sm:h-[420px]">
          <img src={shot("vault-desktop", theme)} width={1240} height={800} loading="lazy"
            alt="Tresor on a computer, with every category in a sidebar and the documents beside it."
            className="block h-auto w-full max-sm:w-[680px] max-sm:max-w-none" />
        </div>
      </div>
    </section>
  );
}

/* ── Footer ───────────────────────────────────────────────────────────── */

const FOOTER_LINK = `inline-flex min-h-[44px] items-center rounded-[6px] text-[15px] text-muted-foreground no-underline transition-colors hover:text-foreground ${FOCUS}`;

function FooterSection() {
  return (
    <footer className="bg-background py-[32px]">
      <div className={`${WRAP} flex flex-col gap-[12px] sm:flex-row sm:items-center sm:justify-between`}>
        <span className="text-[15px] text-muted-foreground">© {new Date().getFullYear()} Tresor. All rights reserved.</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-[28px]">
          <a href="/privacy" onClick={handleNav} className={FOOTER_LINK}>Privacy</a>
          <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>Windows app</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>GitHub</a>
        </nav>
      </div>
    </footer>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

/* ── Phone call to action ─────────────────────────────────────────────── */

/** Keeps "Create your vault" in thumb reach once the hero's own button has scrolled away. */
function PhoneStartBar() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero-start");
    const start = document.getElementById("start");
    if (!hero || !start) return;
    // "Passed" means on screen now, or already scrolled above it
    const passed = new Map<Element, boolean>();
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const above = e.boundingClientRect.bottom <= 0;
        passed.set(e.target, e.target === hero ? above : above || e.isIntersecting);
      }
      setShown(!!passed.get(hero) && !passed.get(start));
    });
    observer.observe(hero);
    observer.observe(start);
    return () => observer.disconnect();
  }, []);

  return (
    <div role="region" aria-label="Get started" inert={!shown}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background px-[20px] pt-[10px] pb-[max(10px,env(safe-area-inset-bottom))] transition-transform duration-200 motion-reduce:transition-none sm:hidden ${shown ? "" : "translate-y-full"}`}>
      <CreateVaultLink className={`${PRIMARY} w-full`} />
    </div>
  );
}

export default function LandingPage() {
  const [theme, setTheme] = useState<Theme>(loadTheme);

  const picked = useRef(theme);

  async function chooseTheme(next: Theme) {
    picked.current = next;
    // Let the page and its screenshots fade together, but never keep the visitor waiting
    await Promise.race([preloadShot(next), new Promise(done => setTimeout(done, 300))]);
    if (picked.current === next) fadeToTheme(next, () => setTheme(next));
  }

  // On phones the browser's own bar takes the color of the header
  useEffect(() => {
    const header = document.querySelector("header");
    if (header) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(header).backgroundColor);
    return () => applyTheme(loadTheme());
  }, [theme]);

  return (
    <div id="top" className="landing min-h-dvh bg-background text-foreground antialiased">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-[12px] focus:top-[12px] focus:z-[100] focus:rounded-[8px] focus:bg-primary focus:px-[16px] focus:py-[10px] focus:text-[15px] focus:font-semibold focus:text-primary-foreground">
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <HeroSection theme={theme} onThemeChange={chooseTheme} />
        <DocumentsSection />
        <ExpirySection />
        <PaperworkSection theme={theme} />
        <SecuritySection />
        <QuestionsSection />
        <StartSection theme={theme} />
      </main>
      <FooterSection />
      <PhoneStartBar />
    </div>
  );
}
