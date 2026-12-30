import { useEffect, useRef, useState } from "react";
import {
  Shield, RefreshCw, Users, Download, ArrowRight,
  FileText, Heart, CreditCard, Globe, Car,
  Home, Receipt, Stethoscope, Building2,
  BookOpen, Umbrella, Bell, FolderOpen, CheckCircle,
  Menu, X, Minus, Maximize2, Square, Plus, Search, Settings, ChevronDown,
} from "lucide-react";
import TresorIcon from "@/components/TresorIcon";
import { subscribeInstallPrompt, promptInstall } from "@/lib/installPrompt";
import { CATEGORY_COUNT } from "@/lib/categories";

/* ── Constants ───────────────────────────────────────────────────────── */

const AMBER = "#E8A020";
const AMBER_DIM = "rgba(232,160,32,0.12)";
const AMBER_GLOW = "rgba(232,160,32,0.08)";
const DOWNLOAD_URL = "https://github.com/Rhaf1203/Tresor/releases/latest";

/* ── Navigation helper for SPA ───────────────────────────────────────── */

function handleNav(e: React.MouseEvent<HTMLAnchorElement>, path: string) {
  if (path.startsWith("#") || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/* ── Hook: PWA install prompt ────────────────────────────────────────── */

function useInstallPrompt() {
  const [available, setAvailable] = useState(false);
  useEffect(() => subscribeInstallPrompt(e => setAvailable(e !== null)), []);
  return { canInstall: available, install: promptInstall };
}

/* ── Static platform detection ───────────────────────────────────────── */

const isIos = typeof navigator !== "undefined" &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) &&
  (typeof window !== "undefined" && !window.matchMedia("(display-mode: standalone)").matches);

/* ── Data ─────────────────────────────────────────────────────────────── */

const features = [
  {
    icon: FolderOpen,
    tag: "Visual Checklist",
    title: "Track every document",
    body: `${CATEGORY_COUNT} built-in categories show you exactly what you have and what's still missing — at a glance.`,
  },
  {
    icon: Bell,
    tag: "Smart Alerts",
    title: "Never miss an expiry",
    body: "Tresor flags documents before they expire. Your driver's license won't catch you off guard.",
  },
  {
    icon: Shield,
    tag: "AES-GCM-256",
    title: "Locked by your password",
    body: "Files are encrypted before they leave your device. Only your password can open them.",
  },
  {
    icon: RefreshCw,
    tag: "Cloud Sync",
    title: "Desktop and web, in sync",
    body: "Add a file on your laptop. Open it from your phone. Everything stays up to date.",
  },
  {
    icon: Users,
    tag: "Zero-Knowledge",
    title: "One profile per person",
    body: "Separate vaults for you, your partner, your kids. Each one completely private.",
  },
  {
    icon: CheckCircle,
    tag: "Completion Bar",
    title: "See what's complete",
    body: `A progress bar shows how many of your ${CATEGORY_COUNT} categories have files attached.`,
  },
] as const;

const categories = [
  { icon: CreditCard,  label: "IDs",         example: "National ID, Driver's License" },
  { icon: Globe,       label: "Passports",   example: "Passports, Visas" },
  { icon: Shield,      label: "Insurance",   example: "Health, Life, Home" },
  { icon: Heart,       label: "Medical",     example: "Vaccines, Prescriptions" },
  { icon: Home,        label: "Property",    example: "Deeds, Lease contracts" },
  { icon: Car,         label: "Vehicle",     example: "Registration, Title" },
  { icon: Receipt,     label: "Receipts",    example: "Warranties, Major purchases" },
  { icon: Stethoscope, label: "Health",      example: "Lab results, Records" },
  { icon: BookOpen,    label: "Education",   example: "Diplomas, Certificates" },
  { icon: Building2,   label: "Work",        example: "Contracts, Payslips" },
  { icon: Umbrella,    label: "Policies",    example: "Liability, Coverage" },
  { icon: FileText,    label: "Other",       example: "Custom files & notes" },
] as const;

const steps = [
  { n: "01", label: "Create a profile",  detail: "Add your name, a photo, and a password. Your vault is ready in seconds." },
  { n: "02", label: "Attach your files", detail: "Pick a document category, drag in your file. Tresor locks it immediately." },
  { n: "03", label: "Stay on top of it", detail: "See what's expiring, what's missing, and what's complete — all in one view." },
] as const;

/* ── App Mockup Preview ──────────────────────────────────────────────── */

function AppMockup() {
  const navRows = [
    { name: "Birth Certificate", Icon: FileText, count: "1", active: true },
    { name: "Passport",          Icon: Globe,    count: "2" },
    { name: "Driver's License",  Icon: Car,      count: "1", dot: "#ef4444" },
    { name: "Insurance",         Icon: Umbrella, count: "2" },
    { name: "Medical Records",   Icon: Stethoscope, count: "1" },
  ];

  const cards = [
    { name: "Birth Certificate.pdf", type: "PDF", Icon: FileText,    cat: "Birth Certificate", badge: null },
    { name: "Passport 2026.pdf",     type: "PDF", Icon: Globe,       cat: "Passport",          badge: { t: "Active",   c: "#22c55e" } },
    { name: "Driver's License.png",  type: "PNG", Icon: Car,         cat: "Driver's License",  badge: { t: "Expired",  c: "#ef4444" } },
    { name: "Health Insurance.pdf",  type: "PDF", Icon: Umbrella,    cat: "Insurance",         badge: { t: "Expiring", c: "#eab308" } },
    { name: "Lab Results.pdf",       type: "PDF", Icon: Stethoscope, cat: "Medical Records",   badge: null },
    { name: "Property Deed.pdf",     type: "PDF", Icon: Building2,    cat: "Property",          badge: { t: "Active",   c: "#22c55e" } },
  ];

  const chips = [
    { label: "Active",   n: "3", c: "#22c55e" },
    { label: "Expiring", n: "1", c: "#eab308" },
    { label: "Expired",  n: "1", c: "#ef4444" },
  ];

  return (
    <div
      className="float-window mx-auto mt-14 w-full max-w-[780px] overflow-hidden rounded-xl border border-[#2a2520] text-left shadow-[0_32px_80px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.03)]"
      style={{ background: "#0f0e0c" }}
      aria-hidden="true"
    >
      {/* Title bar with Windows controls */}
      <div className="flex h-9 items-center justify-between border-b border-[#2a2520] bg-[#141210] px-3 select-none">
        <div className="flex items-center gap-2">
          <TresorIcon size={14} className="text-[#E8A020]" />
          <span className="text-xs font-semibold tracking-wider text-[#E8A020]">Tresor</span>
          <span className="hidden sm:inline text-[11px] text-[#9e9484]">· Personal Document Vault</span>
        </div>
        <div className="flex items-center gap-1">
          {([Minus, Maximize2, X] as const).map((Icon, i) => (
            <div key={i} className="flex h-[26px] w-[26px] items-center justify-center rounded text-[#9e9484]">
              <Icon size={11} />
            </div>
          ))}
        </div>
      </div>

      {/* Main App Workspace */}
      <div className="flex min-h-[380px] sm:h-[400px]">
        {/* Sidebar */}
        <div className="hidden sm:flex w-[200px] shrink-0 flex-col border-r border-[#2a2520] bg-[#141210]">
          {/* Profile Card */}
          <div className="border-b border-[#2a2520] p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8A020] text-xs font-bold text-[#0f0e0c]">
                ER
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#f0ebe0]">Enzo Rhaf</p>
                <p className="text-[10px] text-[#9e9484]">5 files · 🔒 Encrypted</p>
                <p className="mt-0.5 text-[10px] text-[#E8A020] font-medium">33% filled</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className="flex-1 p-2 flex flex-col gap-0.5 overflow-hidden">
            <div className="flex h-8 items-center gap-2 rounded-lg bg-[#E8A020]/15 px-2.5 text-xs font-semibold text-[#E8A020]">
              <FolderOpen size={14} />
              <span className="flex-1">All Documents</span>
              <span className="text-[10px]">9</span>
            </div>
            <p className="px-2 pb-1 pt-2 text-[9px] font-semibold uppercase tracking-widest text-[#9e9484]">Categories</p>
            {navRows.map(({ name, Icon, count, dot, active }) => (
              <div
                key={name}
                className={`flex h-7 items-center gap-2 rounded-md px-2 text-xs transition-colors ${
                  active ? "bg-[#E8A020]/10 text-[#E8A020]" : "text-[#d5ccc0] hover:bg-[#1a1815]"
                }`}
              >
                <Icon size={13} className="shrink-0 text-[#9e9484]" />
                <span className="flex-1 truncate text-[11px]">{name}</span>
                {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
                <span className="text-[10px] text-[#9e9484]">{count}</span>
              </div>
            ))}
          </div>

          {/* Tools & settings row */}
          <div className="border-t border-[#2a2520] p-2">
            <div className="flex h-7 items-center gap-2 px-2 text-xs text-[#9e9484]">
              <Settings size={13} />
              <span className="flex-1 text-[11px]">Tools &amp; Settings</span>
              <ChevronDown size={11} />
            </div>
          </div>
        </div>

        {/* Content Pane */}
        <div className="flex flex-1 min-w-0 flex-col bg-[#0f0e0c]">
          {/* Header */}
          <div className="flex flex-col gap-2.5 border-b border-[#2a2520] px-3.5 pt-3 pb-2.5 sm:px-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-bold text-[#f0ebe0] leading-tight">All Documents</p>
                <p className="text-[11px] text-[#9e9484]">9 files · 5/{CATEGORY_COUNT} categories filled</p>
              </div>
              <div className="hidden sm:flex h-8 items-center gap-1.5 rounded-lg border border-[#2a2520] px-2.5 text-xs text-[#9e9484]">
                <Square size={13} /> Select
              </div>
              <div className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#E8A020] px-3 text-xs font-semibold text-[#0f0e0c]">
                <Plus size={14} /> Add Document
              </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="flex items-center gap-2">
              <div className="relative min-w-[130px] flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9e9484]" />
                <div className="h-8 rounded-lg border border-[#2a2520] bg-[#1a1815] pl-8 pr-2 flex items-center text-[11px] text-[#9e9484] truncate">
                  Search name, tag, or document…
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-1.5">
                {chips.map(({ label, n, c }) => (
                  <div key={label} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#2a2520] px-2.5 text-[11px] text-[#9e9484]">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
                    <span>{label}</span>
                    <span className="text-[#9e9484]">{n}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cards Grid */}
          <div className="grid flex-1 grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-2 p-3 sm:p-4 content-start overflow-hidden">
            {cards.map(({ name, type, Icon, cat, badge }) => (
              <div
                key={name}
                className="flex flex-col gap-2 rounded-xl border border-[#2a2520] bg-[#141210] p-2.5 sm:p-3 min-w-0"
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-[#1a1815] text-[#E8A020]">
                    <Icon size={15} />
                  </div>
                  {badge && (
                    <span
                      className="shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold"
                      style={{ color: badge.c, borderColor: `${badge.c}55`, background: `${badge.c}1a` }}
                    >
                      {badge.t}
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-xs font-medium text-[#f0ebe0] leading-snug">{name}</p>
                <div className="flex items-center justify-between gap-1 text-[10px]">
                  <span className="rounded border border-[#2a2520] px-1.5 py-0.5 text-[9px] text-[#9e9484]">{type}</span>
                  <span className="truncate text-[#9e9484]">{cat}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Navbar ───────────────────────────────────────────────────────────── */

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#what",     label: "Categories" },
  { href: "#how",      label: "How it works" },
] as const;

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [menuOpen]);

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-50 border-b border-[#221e1a] transition-colors duration-200"
      style={{
        background: "rgba(15,14,12,0.92)",
        backdropFilter: "blur(14px)",
      }}
    >
      <div className="relative mx-auto flex h-14 max-w-5xl items-center px-6">
        <a
          href="#top"
          className="flex shrink-0 items-center gap-2 rounded-md px-1 no-underline transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          style={{ color: "#f0ebe0" }}
        >
          <TresorIcon size={18} className="text-[#E8A020]" />
          <span className="text-[14px] font-semibold tracking-tight">Tresor</span>
        </a>

        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 md:flex" aria-label="Main">
          {NAV_LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="nav-link rounded-md px-3 py-2 text-[13px] font-medium transition-colors">
              {label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#2a2520] bg-transparent text-[#c5b89a] transition-colors hover:bg-[#1a1815] md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
          <a
            href="/app"
            target="_blank"
            rel="noopener noreferrer"
            className="shimmer-btn inline-flex h-9 min-w-[120px] items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-[#0f0e0c] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            aria-label="Open Tresor web vault in a new tab"
          >
            Open Vault
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {menuOpen && (
        <nav className="mx-auto flex max-w-5xl flex-col px-6 pb-3 md:hidden" aria-label="Mobile Main">
          {NAV_LINKS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className="nav-link rounded-md px-3 py-3 text-[14px] font-medium transition-colors"
            >
              {label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ── Hero ─────────────────────────────────────────────────────────────── */

function HeroSection() {
  const { canInstall, install } = useInstallPrompt();

  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 pb-0 pt-20 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "radial-gradient(rgba(232,160,32,0.06) 1px, transparent 1px)", backgroundSize: "28px 28px" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[480px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `radial-gradient(closest-side, ${AMBER_GLOW}, transparent)` }}
      />

      <div className="relative flex max-w-3xl flex-col items-center gap-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2a2520] bg-[#1a1815] px-4 py-1.5 text-xs font-medium text-[#a89f91]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: AMBER }} aria-hidden="true" />
          Your personal document treasury
        </div>

        <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-[#f0ebe0] sm:text-5xl md:text-[3.75rem]">
          Every document,
          <br />
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: `linear-gradient(135deg, ${AMBER}, #f5c842)` }}
          >
            in one safe place.
          </span>
        </h1>

        <p className="max-w-xl text-lg leading-relaxed text-[#a89f91]">
          Tresor organizes your passports, insurance cards, contracts,
          and medical records — tracks what's missing, alerts you when
          things expire, and keeps everything locked by your password.
        </p>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <a
            href="/app"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open Tresor web vault in a new tab"
            className="shimmer-btn inline-flex min-h-[44px] items-center gap-2 rounded-[8px] px-6 text-[0.9375rem] font-semibold text-[#0f0e0c] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          >
            Open Your Vault
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
          <a
            href={DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Download Tresor — desktop app"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-[#2a2520] bg-transparent px-6 text-[0.9375rem] font-medium text-[#f0ebe0] no-underline transition-colors hover:border-[#3a3530] hover:bg-[#1a1815] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Desktop
          </a>
        </div>

        <p className="max-w-md text-xs leading-relaxed text-[#9e9484]">
          On first launch Windows may say “Windows protected your PC”. Tresor is open-source and
          unsigned — click <span className="font-semibold text-[#f0ebe0]">More info → Run anyway</span> to continue.
        </p>

        {canInstall && (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[44px] items-center rounded px-3 text-xs text-[#a89f91] underline underline-offset-4 transition-colors hover:text-[#f0ebe0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          >
            Or install the web app on this device — works offline
          </button>
        )}

        {isIos && (
          <p className="text-xs text-[#9e9484]">
            On iPhone or iPad: tap <span className="font-medium text-[#f0ebe0]">Share</span>, then
            <span className="font-medium text-[#f0ebe0]"> Add to Home Screen</span> to install Tresor — works offline.
          </p>
        )}
      </div>

      <AppMockup />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
        style={{ background: "linear-gradient(to top, #0f0e0c, transparent)" }}
      />
    </section>
  );
}

/* ── Features ─────────────────────────────────────────────────────────── */

function FeaturesSection() {
  return (
    <section id="features" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-14 text-center">
          <p className="mb-3 text-sm font-medium uppercase tracking-widest" style={{ color: AMBER }}>Features</p>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            More than just storage
          </h2>
          <p className="mt-4 text-[#a89f91]">
            Tresor knows what documents matter and keeps you on top of all of them.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="group relative overflow-hidden rounded-[10px] border border-[#1e1c18] bg-[#141210] p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[rgba(232,160,32,0.4)] hover:shadow-[0_12px_24px_-8px_rgba(0,0,0,0.5),0_0_20px_-6px_rgba(232,160,32,0.12)]"
            >
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{ background: `linear-gradient(90deg, transparent, ${AMBER}, transparent)` }}
              />
              <div className="mb-5 flex items-center justify-between">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-[8px] transition-transform duration-300 group-hover:scale-110"
                  style={{ background: AMBER_DIM }}
                >
                  <f.icon className="h-5 w-5" style={{ color: AMBER }} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <span className="rounded-full border border-[#2a2520] bg-[#1a1815] px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-[#a89f91] transition-colors group-hover:border-[rgba(232,160,32,0.4)] group-hover:text-[#E8A020]">
                  {f.tag}
                </span>
              </div>
              <h3 className="mb-2 text-base font-semibold text-[#f0ebe0] transition-colors group-hover:text-white">{f.title}</h3>
              <p className="text-sm leading-relaxed text-[#a89f91]">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Categories ───────────────────────────────────────────────────────── */

function CategoriesSection() {
  return (
    <section id="what" className="px-6 py-16">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0]">
            {CATEGORY_COUNT} categories, already set up
          </h2>
          <p className="mt-3 text-[#a89f91]">
            Tresor comes with every category you'll ever need. Just attach your files.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {categories.map((c) => (
            <div
              key={c.label}
              title={`${c.label}: ${c.example}`}
              className="group flex cursor-default flex-col items-center gap-2 rounded-[8px] border border-[#1e1c18] bg-[#141210] px-3 py-4 transition-all duration-200 hover:-translate-y-1 hover:border-[rgba(232,160,32,0.4)] hover:shadow-[0_8px_20px_-4px_rgba(232,160,32,0.14)]"
            >
              <c.icon
                className="h-5 w-5 text-[#9e9484] transition-all duration-200 group-hover:scale-110 group-hover:text-[#E8A020]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-[#d5ccc0] transition-colors group-hover:text-[#f0ebe0]">{c.label}</span>
              <span className="text-[10px] text-[#9e9484] transition-colors group-hover:text-[#a89f91] truncate max-w-full text-center">
                {c.example.split(",")[0]}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── How it works ─────────────────────────────────────────────────────── */

function HowItWorksSection() {
  return (
    <section id="how" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-16 text-center">
          <p className="mb-3 text-sm font-medium uppercase tracking-widest" style={{ color: AMBER }}>How it works</p>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            Set up in minutes
          </h2>
        </div>
        <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {steps.map((step, i) => (
            <li
              key={step.n}
              className="group relative flex flex-col items-center gap-4 text-center md:items-start md:text-left"
            >
              {i !== steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className="absolute right-[-12px] top-5 hidden h-px w-1/2 md:block"
                  style={{ background: "linear-gradient(90deg, #2a2520, transparent)" }}
                />
              )}
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums transition-all duration-300 group-hover:scale-110"
                style={{ borderColor: "rgba(232,160,32,0.4)", background: AMBER_DIM, color: AMBER }}
                aria-hidden="true"
              >
                {step.n}
              </div>
              <div>
                <p className="mb-1.5 font-semibold text-[#f0ebe0]">{step.label}</p>
                <p className="text-sm leading-relaxed text-[#a89f91]">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ── CTA ──────────────────────────────────────────────────────────────── */

function CtaSection() {
  return (
    <section className="px-6 py-24">
      <div
        className="relative mx-auto max-w-5xl overflow-hidden rounded-[16px] border border-[#2a2520]"
        style={{ background: "linear-gradient(135deg, #1a1815 0%, #0f0e0c 100%)" }}
      >
        {[10, 30, 50, 70, 90].map(pos => (
          <div
            key={pos}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-px"
            style={{ left: `${pos}%`, background: `linear-gradient(to bottom, transparent, ${AMBER_GLOW}, transparent)` }}
          />
        ))}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: `radial-gradient(closest-side, ${AMBER_GLOW}, transparent)` }}
        />

        <div className="relative flex flex-col items-center gap-6 px-8 py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[14px]" style={{ background: AMBER_DIM }}>
            <TresorIcon size={30} className="text-[#E8A020]" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            Start your vault today.
          </h2>
          <p className="max-w-md text-[#a89f91]">
            Free on web and desktop. Your documents, organized and protected.
          </p>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <a
              href="/app"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open Tresor web vault in a new tab"
              className="shimmer-btn inline-flex min-h-[44px] items-center gap-2 rounded-[8px] px-6 text-[0.9375rem] font-semibold text-[#0f0e0c] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            >
              Open Your Vault
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href={DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Download Tresor — desktop app"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-[#2a2520] bg-transparent px-6 text-[0.9375rem] font-medium text-[#f0ebe0] no-underline transition-colors hover:bg-[#1a1815] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Desktop
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Footer ───────────────────────────────────────────────────────────── */

function FooterSection() {
  const cols = [
    { heading: "Get Tresor", links: [{ label: "Web App", href: "/app", external: true }, { label: "Desktop App", href: DOWNLOAD_URL, external: true }] },
    { heading: "On this page", links: [{ label: "Features", href: "#features", external: false }, { label: "Categories", href: "#what", external: false }, { label: "How it works", href: "#how", external: false }] },
    { heading: "Legal", links: [{ label: "Privacy", href: "/privacy", external: false }] },
  ] as const;

  return (
    <footer className="border-t border-[#1e1c18] bg-[#0c0b09] px-6 pb-10 pt-16">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 grid grid-cols-2 gap-10 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-1">
            <a
              href="#top"
              className="mb-4 inline-flex items-center gap-2 font-semibold text-[#f0ebe0] no-underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            >
              <TresorIcon size={18} className="text-[#E8A020]" />
              Tresor
            </a>
            <p className="text-sm leading-relaxed text-[#9e9484]">
              Your personal<br />document treasury.
            </p>
          </div>
          {cols.map(col => (
            <div key={col.heading}>
              <h3 className="mb-4 text-[11px] font-semibold uppercase tracking-widest text-[#a89f91]">
                {col.heading}
              </h3>
              <ul className="flex flex-col gap-2">
                {col.links.map(link => (
                  <li key={link.label}>
                    {link.external ? (
                      <a
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[32px] items-center py-1 text-sm text-[#9e9484] no-underline transition-colors hover:text-[#f0ebe0] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <a
                        href={link.href}
                        onClick={(e) => handleNav(e, link.href)}
                        className="inline-flex min-h-[32px] items-center py-1 text-sm text-[#9e9484] no-underline transition-colors hover:text-[#f0ebe0] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t border-[#1e1c18] pt-8 text-sm text-[#9e9484] sm:flex-row">
          <span>© {new Date().getFullYear()} Tresor. All rights reserved.</span>
          <span>Your personal document treasury.</span>
        </div>
      </div>
    </footer>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────── */

export default function LandingPage() {
  return (
    <div id="top" className="min-h-screen antialiased" style={{ background: "#0f0e0c", color: "#f0ebe0", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-[#E8A020] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0f0e0c]"
      >
        Skip to content
      </a>
      <Navbar />
      <main id="main">
        <HeroSection />
        <FeaturesSection />
        <CategoriesSection />
        <HowItWorksSection />
        <CtaSection />
      </main>
      <FooterSection />
    </div>
  );
}
