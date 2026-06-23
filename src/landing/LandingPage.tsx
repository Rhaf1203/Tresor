import { useEffect, useRef, useState } from "react";
import {
  Shield, RefreshCw, Users, Download, ArrowRight, Search,
  FileText, Heart, CreditCard, Globe, Car,
  Home, Receipt, Stethoscope, Building2,
  BookOpen, Umbrella, Bell, FolderOpen, CheckCircle,
  Plus, ChevronDown, Minus, Maximize2, X, Square, Settings, Menu,
} from "lucide-react";
import TresorIcon from "@/components/TresorIcon";
import { subscribeInstallPrompt, promptInstall } from "@/lib/installPrompt";
import { CATEGORY_COUNT } from "@/lib/categories";

/* ── Navigation ───────────────────────────────────────────────────────── */

function navigateTo(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/* ── Hooks ────────────────────────────────────────────────────────────── */

function useSpotlight(sectionRef: React.RefObject<HTMLElement | null>) {
  const [pos, setPos] = useState({ x: -1000, y: -1000 });
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("mousemove", onMove);
    return () => el.removeEventListener("mousemove", onMove);
  }, [sectionRef]);
  return pos;
}

function useFadeInUp<T extends HTMLElement>(delay = 0) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setVisible(true); io.disconnect(); }
    }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return {
    ref,
    className: visible ? "fade-in-up" : "opacity-0",
    style: visible ? ({ animationDelay: `${delay}ms` } as React.CSSProperties) : {},
  };
}

/* ── Design tokens ───────────────────────────────────────────────────── */

const AMBER = "#E8A020";
const AMBER_DIM = "rgba(232,160,32,0.12)";
const AMBER_GLOW = "rgba(232,160,32,0.08)";
const RELEASES_PAGE = "https://github.com/Rhaf1203/FileVault/releases/latest";

/* ── Hook: PWA install prompt (event captured eagerly in lib/installPrompt) ── */

function useInstallPrompt() {
  const [available, setAvailable] = useState(false);
  useEffect(() => subscribeInstallPrompt(e => setAvailable(e !== null)), []);
  return { canInstall: available, install: promptInstall };
}

/* ── Hook: iOS Safari has no install prompt event, so detect it for a manual hint ── */

function useIsIos() {
  const [isIos, setIsIos] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    const iOS = /iphone|ipad|ipod/i.test(ua)
      // iPadOS reports as desktop Safari but has touch points
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const inStandalone = window.matchMedia("(display-mode: standalone)").matches;
    setIsIos(iOS && !inStandalone);
  }, []);
  return isIos;
}

/* ── Hook: resolves the latest .exe download URL from GitHub releases ── */

function useLatestDownloadUrl() {
  const [url, setUrl] = useState(RELEASES_PAGE);
  useEffect(() => {
    fetch("https://api.github.com/repos/Rhaf1203/FileVault/releases/latest")
      .then(r => r.json())
      .then(data => {
        const exe = (data.assets as { name: string; browser_download_url: string }[] | undefined)
          ?.find(a => a.name.endsWith(".exe"));
        if (exe?.browser_download_url) setUrl(exe.browser_download_url);
      })
      .catch(() => {});
  }, []);
  return url;
}

/* ── Data ─────────────────────────────────────────────────────────────── */

const features = [
  {
    icon: FolderOpen,
    title: "Track every document",
    body: `${CATEGORY_COUNT} built-in categories show you exactly what you have and what's still missing — at a glance.`,
  },
  {
    icon: Bell,
    title: "Never miss an expiry",
    body: "Tresor flags documents before they expire. Your driver's license won't catch you off guard.",
  },
  {
    icon: Shield,
    title: "Locked by your password",
    body: "Files are encrypted before they leave your device. Only your password can open them.",
  },
  {
    icon: RefreshCw,
    title: "Desktop and web, in sync",
    body: "Add a file on your laptop. Open it from your phone. Everything stays up to date.",
  },
  {
    icon: Users,
    title: "One profile per person",
    body: "Separate vaults for you, your partner, your kids. Each one completely private.",
  },
  {
    icon: CheckCircle,
    title: "See what's complete",
    body: `A progress bar shows how many of your ${CATEGORY_COUNT} categories have files attached.`,
  },
] as const;

const categories = [
  { icon: CreditCard,  label: "IDs" },
  { icon: Globe,       label: "Passports" },
  { icon: Shield,      label: "Insurance" },
  { icon: Heart,       label: "Medical" },
  { icon: Home,        label: "Property" },
  { icon: Car,         label: "Vehicle" },
  { icon: Receipt,     label: "Receipts" },
  { icon: Stethoscope, label: "Health" },
  { icon: BookOpen,    label: "Education" },
  { icon: Building2,   label: "Work" },
  { icon: Umbrella,    label: "Policies" },
  { icon: FileText,    label: "Other" },
] as const;

const steps = [
  { n: "01", label: "Create a profile",    detail: "Add your name, a photo, and a password. Your vault is ready in seconds." },
  { n: "02", label: "Attach your files",   detail: "Pick a document category, drag in your file. Tresor locks it immediately." },
  { n: "03", label: "Stay on top of it",   detail: "See what's expiring, what's missing, and what's complete — all in one view." },
] as const;

/* ── App mockup ───────────────────────────────────────────────────────── */

function AppMockup() {
  const ATTACHED = 5;
  const PCT      = Math.round((ATTACHED / CATEGORY_COUNT) * 100);
  const BG     = "#0f0e0c";
  const CARD   = "#141210";
  const BORDER = "#2a2520";
  const SEC    = "#1a1815";
  const FG     = "#f0ebe0";
  const MUTED  = "#6b6358";
  const MUTED2 = "#4a453d";

  const navRows = [
    { name: "Birth Certificate", Icon: FileText, count: "1", active: true },
    { name: "Passport",          Icon: Globe,    count: "2" },
    { name: "Driver's License",  Icon: Car,      count: "1", dot: "#ef4444" },
    { name: "Insurance",         Icon: Umbrella, count: "–", dim: true },
    { name: "Medical Records",   Icon: Stethoscope, count: "–", dim: true },
  ];

  const cards = [
    { name: "Birth Certificate.pdf", type: "PDF", Icon: FileText,    cat: "Birth Certificate", badge: null },
    { name: "Passport 2024.pdf",     type: "PDF", Icon: Globe,       cat: "Passport",          badge: { t: "Active",   c: "#22c55e" } },
    { name: "License Front.png",     type: "PNG", Icon: Car,         cat: "Driver's License",  badge: { t: "Expired",  c: "#ef4444" } },
    { name: "Insurance Card.jpg",    type: "JPG", Icon: Umbrella,    cat: "Insurance",         badge: { t: "Expiring", c: "#eab308" } },
    { name: "Lab Results.pdf",       type: "PDF", Icon: Stethoscope, cat: "Medical Records",   badge: null },
    { name: "Property Title.pdf",    type: "PDF", Icon: Building2,    cat: "Property",          badge: { t: "Active",   c: "#22c55e" } },
  ];

  const chips = [
    { label: "Active",   n: "3", c: "#22c55e" },
    { label: "Expiring", n: "1", c: "#eab308" },
    { label: "Expired",  n: "1", c: "#ef4444" },
  ];

  return (
    <div
      className="float-window mx-auto mt-16 w-full max-w-[760px] overflow-hidden text-left
                 rounded-[10px] border border-[#2a2520]
                 shadow-[0_32px_80px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.03)]"
      style={{ background: BG }}
      aria-hidden="true"
    >
      {/* Title bar */}
      <div className="h-8 flex items-center justify-between px-3 border-b select-none"
           style={{ background: CARD, borderColor: BORDER }}>
        <div className="flex items-center gap-1.5">
          <TresorIcon size={13} className="text-[#E8A020]" />
          <span className="text-xs font-semibold tracking-wider" style={{ color: AMBER }}>Tresor</span>
        </div>
        <div className="flex gap-0.5">
          {([Minus, Maximize2, X] as const).map((Icon, i) => (
            <div key={i} className="w-[28px] h-[28px] flex items-center justify-center rounded-sm"
                 style={{ color: MUTED2 }}>
              <Icon size={10} />
            </div>
          ))}
        </div>
      </div>

      {/* Workspace: sidebar + content */}
      <div className="flex" style={{ height: 392 }}>
        {/* Sidebar */}
        <div className="w-[208px] shrink-0 flex flex-col border-r" style={{ background: CARD, borderColor: BORDER }}>
          {/* Profile card */}
          <div className="relative px-3 py-3 border-b overflow-hidden" style={{ borderColor: BORDER }}>
            <div className="absolute inset-0 pointer-events-none"
                 style={{ background: `linear-gradient(160deg, ${AMBER}22 0%, transparent 60%)` }} />
            <div className="relative flex items-center gap-3">
              <div className="relative shrink-0 w-[52px] h-[52px]">
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 52 52" style={{ transform: "rotate(-90deg)" }}>
                  <circle cx="26" cy="26" r="23.5" fill="none" stroke={AMBER} strokeWidth="3" strokeOpacity={0.2} />
                  <circle cx="26" cy="26" r="23.5" fill="none" stroke={AMBER} strokeWidth="3" strokeLinecap="round"
                          strokeDasharray={147.7} strokeDashoffset={147.7 * (1 - PCT / 100)} />
                </svg>
                <div className="absolute top-[5px] left-[5px] w-[42px] h-[42px] rounded-full flex items-center justify-center"
                     style={{ background: AMBER }}>
                  <span className="text-base font-bold" style={{ color: "#000" }}>ER</span>
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate" style={{ color: FG }}>Enzo Rhaf</p>
                <p className="text-[10px] truncate" style={{ color: MUTED }}>5 files · 🔒 Encrypted</p>
                <p className="text-[10px] truncate mt-0.5">
                  <span className="font-semibold" style={{ color: AMBER }}>{PCT}%</span>
                  <span style={{ color: MUTED }}> · {ATTACHED}/{CATEGORY_COUNT} filled</span>
                </p>
              </div>
            </div>
          </div>

          {/* Nav */}
          <div className="flex-1 px-2 py-2 flex flex-col gap-0.5 overflow-hidden">
            <div className="flex items-center gap-2.5 h-8 px-2 rounded-lg"
                 style={{ background: `${AMBER}26`, color: AMBER }}>
              <FolderOpen size={15} />
              <span className="flex-1 text-xs font-semibold">All Documents</span>
              <span className="text-[10px]">9</span>
            </div>
            <p className="text-[9px] font-semibold tracking-widest uppercase px-2 pt-2 pb-1"
               style={{ color: `${MUTED}99` }}>Categories</p>
            {navRows.map(({ name, Icon, count, dot, dim, active }) => (
              <div key={name} className="flex items-center gap-2.5 h-8 px-2 rounded-lg"
                   style={active ? { background: `${AMBER}1f`, color: AMBER } : { color: dim ? MUTED2 : FG }}>
                <Icon size={15} />
                <span className="flex-1 text-xs truncate">{name}</span>
                {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />}
                <span className="text-[10px]" style={{ color: active ? AMBER : MUTED }}>{count}</span>
              </div>
            ))}
          </div>

          {/* Tools row */}
          <div className="border-t px-2 py-2" style={{ borderColor: BORDER }}>
            <div className="flex items-center gap-2.5 h-8 px-2.5 rounded-lg" style={{ color: MUTED }}>
              <Settings size={14} />
              <span className="flex-1 text-xs">Tools &amp; Settings</span>
              <ChevronDown size={12} />
            </div>
          </div>
        </div>

        {/* Content pane */}
        <div className="flex-1 min-w-0 flex flex-col" style={{ background: BG }}>
          {/* Header */}
          <div className="px-4 pt-3 pb-2.5 border-b flex flex-col gap-2.5" style={{ borderColor: BORDER }}>
            <div className="flex items-center gap-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-base font-bold leading-tight" style={{ color: FG }}>All Documents</p>
                <p className="text-[11px]" style={{ color: MUTED }}>9 files · {ATTACHED}/{CATEGORY_COUNT} categories filled</p>
              </div>
              <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs"
                   style={{ borderColor: BORDER, color: MUTED }}>
                <Square size={13} /> Select
              </div>
              <div className="flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium"
                   style={{ background: AMBER, color: "#0f0e0c" }}>
                <Plus size={14} /> Add Document
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: MUTED2 }} />
                <div className="h-8 pl-8 flex items-center rounded-lg text-[11px]"
                     style={{ background: SEC, color: MUTED2, border: `1px solid ${BORDER}` }}>
                  Search name, tag, or document number…
                </div>
              </div>
              {chips.map(({ label, n, c }) => (
                <div key={label} className="flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-[11px]"
                     style={{ borderColor: `${BORDER}`, color: MUTED }}>
                  <span className="w-2 h-2 rounded-full" style={{ background: c }} />
                  {label}<span style={{ color: MUTED2 }}>{n}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Card grid */}
          <div className="flex-1 p-4 grid gap-2 content-start"
               style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            {cards.map(({ name, type, Icon, cat, badge }) => (
              <div key={name} className="flex flex-col gap-2 p-3 rounded-xl border"
                   style={{ background: CARD, borderColor: `${BORDER}` }}>
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                       style={{ background: SEC, color: AMBER }}>
                    <Icon size={16} />
                  </div>
                  {badge && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded border"
                          style={{ color: badge.c, borderColor: `${badge.c}55`, background: `${badge.c}1a` }}>
                      {badge.t}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium leading-snug line-clamp-2" style={{ color: FG }}>{name}</p>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] px-1.5 py-0.5 rounded border"
                        style={{ color: MUTED, borderColor: BORDER }}>{type}</span>
                  <span className="text-[10px] truncate" style={{ color: MUTED2 }}>{cat}</span>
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
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className="sticky top-0 z-50 transition-colors duration-200"
      style={{
        background: "rgba(15,14,12,0.92)",
        backdropFilter: "blur(14px)",
        borderBottom: `1px solid ${scrolled || menuOpen ? "#2a2520" : "#1a1815"}`,
      }}
    >
      <div className="relative mx-auto flex h-14 max-w-5xl items-center px-6">
        <a href="#top"
           className="flex shrink-0 items-center gap-2 no-underline transition-opacity hover:opacity-80"
           style={{ color: "#f0ebe0" }}>
          <TresorIcon size={18} className="text-[#E8A020]" />
          <span className="text-[14px] font-semibold tracking-tight">Tresor</span>
        </a>

        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-0.5 md:flex"
             aria-label="Main">
          {NAV_LINKS.map(({ href, label }) => (
            <a key={href} href={href}
               className="nav-link rounded-md px-3 py-2 text-[13px] font-medium transition-colors">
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
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2a2520]
                       bg-transparent text-[#c5b89a] transition-colors hover:bg-[#1a1815] md:hidden
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          >
            {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => navigateTo("/app")}
            className="shimmer-btn inline-flex h-9 min-w-[120px] items-center justify-center
                       gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-[#0f0e0c]
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            aria-label="Open Tresor web vault">
            Open Vault
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mx-auto flex max-w-5xl flex-col px-6 pb-3 md:hidden" aria-label="Main">
          {NAV_LINKS.map(({ href, label }) => (
            <a key={href} href={href} onClick={() => setMenuOpen(false)}
               className="nav-link rounded-md px-3 py-3 text-[14px] font-medium transition-colors">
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
  const ref = useRef<HTMLElement | null>(null);
  const { x, y } = useSpotlight(ref as React.RefObject<HTMLElement>);
  const downloadUrl = useLatestDownloadUrl();
  const { canInstall, install } = useInstallPrompt();
  const isIos = useIsIos();

  return (
    <section
      ref={ref}
      className="relative flex min-h-screen flex-col items-center justify-center
                 overflow-hidden px-6 pb-0 pt-20 text-center"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0"
           style={{ backgroundImage: "radial-gradient(rgba(232,160,32,0.06) 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0"
           style={{ background: `radial-gradient(600px circle at ${x}px ${y}px, rgba(232,160,32,0.06), transparent 70%)` }} />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/3 h-[480px] w-[700px]
                 -translate-x-1/2 -translate-y-1/2 rounded-full"
           style={{ background: `radial-gradient(closest-side, ${AMBER_GLOW}, transparent)` }} />

      <div className="relative flex max-w-3xl flex-col items-center gap-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#2a2520]
                        bg-[#1a1815] px-4 py-1.5 text-xs font-medium text-[#6b6358]">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: AMBER }} aria-hidden="true" />
          Your personal document treasury
        </div>

        <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-[#f0ebe0]
                       sm:text-5xl md:text-[3.75rem]">
          Every document,
          <br />
          <span className="bg-clip-text text-transparent"
                style={{ backgroundImage: `linear-gradient(135deg, ${AMBER}, #f5c842)` }}>
            in one safe place.
          </span>
        </h1>

        <p className="max-w-xl text-lg leading-relaxed text-[#6b6358]">
          Tresor organizes your passports, insurance cards, contracts,
          and medical records — tracks what's missing, alerts you when
          things expire, and keeps everything locked by your password.
        </p>

        <div className="flex flex-col items-center gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => navigateTo("/app")}
            aria-label="Open Tresor — web version"
            className="shimmer-btn inline-flex min-h-[44px] items-center gap-2
                       rounded-[8px] px-6 text-[0.9375rem] font-semibold text-[#0f0e0c]
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]">
            Open Your Vault
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <a href={downloadUrl}
             target="_blank"
             rel="noopener noreferrer"
             aria-label="Download Tresor — desktop app"
             className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px]
                        border border-[#2a2520] bg-transparent px-6 text-[0.9375rem]
                        font-medium text-[#f0ebe0] transition-colors
                        hover:bg-[#1a1815] hover:border-[#3a3530]
                        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]">
            <Download className="h-4 w-4" aria-hidden="true" />
            Download Desktop
          </a>
        </div>

        {/* First-run reassurance: the desktop build is unsigned, so Windows shows a warning */}
        <p className="max-w-md text-xs leading-relaxed text-[#5a5249]">
          On first launch Windows may say “Windows protected your PC”. Tresor is open-source and
          unsigned — click <span className="text-[#8a8175]">More info → Run anyway</span> to continue.
        </p>

        {canInstall && (
          <button
            type="button"
            onClick={install}
            className="text-xs text-[#6b6358] underline underline-offset-4 bg-transparent border-none
                       cursor-pointer hover:text-[#c5b89a] transition-colors
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020] rounded"
          >
            Or install the web app on this device — works offline
          </button>
        )}

        {isIos && (
          <p className="text-xs text-[#6b6358]">
            On iPhone or iPad: tap <span className="text-[#c5b89a]">Share</span>, then
            <span className="text-[#c5b89a]"> Add to Home Screen</span> to install Tresor — works offline.
          </p>
        )}
      </div>

      <AppMockup />

      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40"
           style={{ background: "linear-gradient(to top, #0f0e0c, transparent)" }} />
    </section>
  );
}

/* ── Features ─────────────────────────────────────────────────────────── */

function FeatureCard({ feature: f, delay }: { feature: (typeof features)[number]; delay: number }) {
  const fade = useFadeInUp<HTMLDivElement>(delay);
  return (
    <div ref={fade.ref}
         className={`${fade.className} group relative overflow-hidden rounded-[10px]
                    border border-[#1e1c18] p-6 transition-all duration-300
                    hover:-translate-y-1 hover:border-[rgba(232,160,32,0.4)]`}
         style={{ ...fade.style, background: "#141210" }}>
      <div aria-hidden="true"
           className="absolute inset-x-0 top-0 h-px opacity-0 transition-opacity duration-300 group-hover:opacity-100"
           style={{ background: `linear-gradient(90deg, transparent, ${AMBER}, transparent)` }} />
      <div className="mb-5 flex h-10 w-10 items-center justify-center rounded-[8px]
                     transition-transform duration-300 group-hover:scale-110"
           style={{ background: AMBER_DIM }}>
        <f.icon className="h-5 w-5" style={{ color: AMBER }} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h3 className="mb-2 text-base font-semibold text-[#f0ebe0]">{f.title}</h3>
      <p className="text-sm leading-relaxed text-[#6b6358]">{f.body}</p>
    </div>
  );
}

function FeaturesSection() {
  const heading = useFadeInUp<HTMLDivElement>();
  return (
    <section id="features" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div ref={heading.ref} className={`${heading.className} mb-14 text-center`} style={heading.style}>
          <p className="mb-3 text-sm font-medium uppercase tracking-widest" style={{ color: AMBER }}>Features</p>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            More than just storage
          </h2>
          <p className="mt-4 text-[#6b6358]">
            Tresor knows what documents matter and keeps you on top of all of them.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {features.map((f, i) => <FeatureCard key={f.title} feature={f} delay={i * 70} />)}
        </div>
      </div>
    </section>
  );
}

/* ── Categories ───────────────────────────────────────────────────────── */

function CategoriesSection() {
  const heading = useFadeInUp<HTMLDivElement>();
  return (
    <section id="what" className="px-6 py-16">
      <div className="mx-auto max-w-5xl">
        <div ref={heading.ref} className={`${heading.className} mb-12 text-center`} style={heading.style}>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0]">
            {CATEGORY_COUNT} categories, already set up
          </h2>
          <p className="mt-3 text-[#6b6358]">
            Tresor comes with every category you'll ever need. Just attach your files.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {categories.map((c) => (
            <div key={c.label}
                 className="group flex flex-col items-center gap-2 rounded-[8px] border
                            border-[#1e1c18] px-3 py-4 transition-all duration-200
                            hover:-translate-y-0.5 hover:border-[rgba(232,160,32,0.35)]
                            cursor-default"
                 style={{ background: "#141210" }}>
              <c.icon className="h-5 w-5 text-[#4a453d] transition-colors duration-200
                                 group-hover:text-[#E8A020]"
                      strokeWidth={1.5} aria-hidden="true" />
              <span className="text-xs font-medium text-[#c5b89a]">{c.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── How it works ─────────────────────────────────────────────────────── */

function StepItem({ step, delay, isLast }: { step: (typeof steps)[number]; delay: number; isLast: boolean }) {
  const fade = useFadeInUp<HTMLLIElement>(delay);
  return (
    <li ref={fade.ref}
        className={`${fade.className} group relative flex flex-col items-center
                   gap-4 text-center md:items-start md:text-left`}
        style={fade.style}>
      {!isLast && (
        <div aria-hidden="true"
             className="absolute right-[-12px] top-5 hidden h-px w-1/2 md:block"
             style={{ background: "linear-gradient(90deg, #2a2520, transparent)" }} />
      )}
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full
                     border text-sm font-bold tabular-nums transition-all duration-300
                     group-hover:scale-110"
           style={{ borderColor: "rgba(232,160,32,0.4)", background: AMBER_DIM, color: AMBER }}
           aria-hidden="true">
        {step.n}
      </div>
      <div>
        <p className="mb-1.5 font-semibold text-[#f0ebe0]">{step.label}</p>
        <p className="text-sm leading-relaxed text-[#6b6358]">{step.detail}</p>
      </div>
    </li>
  );
}

function HowItWorksSection() {
  const heading = useFadeInUp<HTMLDivElement>();
  return (
    <section id="how" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div ref={heading.ref} className={`${heading.className} mb-16 text-center`} style={heading.style}>
          <p className="mb-3 text-sm font-medium uppercase tracking-widest" style={{ color: AMBER }}>How it works</p>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            Set up in minutes
          </h2>
        </div>
        <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {steps.map((step, i) => (
            <StepItem key={step.n} step={step} delay={i * 100} isLast={i === steps.length - 1} />
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ── CTA ──────────────────────────────────────────────────────────────── */

function CtaSection() {
  const fade = useFadeInUp<HTMLDivElement>();
  const downloadUrl = useLatestDownloadUrl();
  return (
    <section className="px-6 py-24">
      <div ref={fade.ref}
           className={`${fade.className} relative mx-auto max-w-5xl overflow-hidden rounded-[16px]
                      border border-[#2a2520]`}
           style={{ ...fade.style, background: "linear-gradient(135deg, #1a1815 0%, #0f0e0c 100%)" }}>
        {[10, 30, 50, 70, 90].map(pos => (
          <div key={pos} aria-hidden="true"
               className="pointer-events-none absolute inset-y-0 w-px"
               style={{ left: `${pos}%`, background: `linear-gradient(to bottom, transparent, ${AMBER_GLOW}, transparent)` }} />
        ))}
        <div aria-hidden="true"
             className="pointer-events-none absolute left-1/2 top-1/2 h-80 w-80
                        -translate-x-1/2 -translate-y-1/2 rounded-full"
             style={{ background: `radial-gradient(closest-side, ${AMBER_GLOW}, transparent)` }} />

        <div className="relative flex flex-col items-center gap-6 px-8 py-20 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-[14px]"
               style={{ background: AMBER_DIM }}>
            <TresorIcon size={30} className="text-[#E8A020]" />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-[#f0ebe0] sm:text-4xl">
            Start your vault today.
          </h2>
          <p className="max-w-md text-[#6b6358]">
            Free on web and desktop. Your documents, organized and protected.
          </p>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => navigateTo("/app")}
              aria-label="Open Tresor — web version"
              className="shimmer-btn inline-flex min-h-[44px] items-center gap-2 rounded-[8px]
                         px-6 text-[0.9375rem] font-semibold text-[#0f0e0c]
                         focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]">
              Open Your Vault
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <a href={downloadUrl}
               target="_blank"
               rel="noopener noreferrer"
               aria-label="Download Tresor — desktop app"
               className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px]
                          border border-[#2a2520] bg-transparent px-6 text-[0.9375rem]
                          font-medium text-[#f0ebe0] transition-colors hover:bg-[#1a1815]
                          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]">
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
    { heading: "Get Tresor", links: [{ label: "Web App", href: "/app", external: false }, { label: "Desktop App", href: RELEASES_PAGE, external: true }] },
    { heading: "On this page", links: [{ label: "Features", href: "#features", external: false }, { label: "Categories", href: "#what", external: false }, { label: "How it works", href: "#how", external: false }] },
    { heading: "Legal", links: [{ label: "Privacy", href: "/privacy", external: false }] },
  ] as const;

  return (
    <footer className="border-t px-6 pb-10 pt-16" style={{ borderColor: "#1e1c18", background: "#0c0b09" }}>
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 grid grid-cols-2 gap-10 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-1">
            <a href="#top" className="mb-4 flex items-center gap-2 font-semibold text-[#f0ebe0]">
              <TresorIcon size={18} className="text-[#E8A020]" />
              Tresor
            </a>
            <p className="text-sm leading-relaxed text-[#4a453d]">
              Your personal<br />document treasury.
            </p>
          </div>
          {cols.map(col => (
            <div key={col.heading}>
              <p className="mb-4 text-[10px] font-semibold uppercase tracking-widest text-[#4a453d]">
                {col.heading}
              </p>
              <ul className="flex flex-col gap-3">
                {col.links.map(link => (
                  <li key={link.label}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer"
                         className="text-sm text-[#6b6358] transition-colors hover:text-[#f0ebe0]">
                        {link.label}
                      </a>
                    ) : link.href.startsWith("/") ? (
                      <button type="button" onClick={() => navigateTo(link.href)}
                              className="text-sm text-[#6b6358] transition-colors hover:text-[#f0ebe0]">
                        {link.label}
                      </button>
                    ) : (
                      <a href={link.href}
                         className="text-sm text-[#6b6358] transition-colors hover:text-[#f0ebe0]">
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center justify-between gap-3 border-t pt-8 text-sm sm:flex-row"
             style={{ borderColor: "#1e1c18", color: "#4a453d" }}>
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
    <div id="top" className="min-h-screen antialiased"
         style={{ background: "#0f0e0c", color: "#f0ebe0", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <style>{`
        html { scroll-behavior: smooth; }

        .nav-link { color: #6b6358; }
        .nav-link:hover { color: #c5b89a; background: #1a1815; }

        @keyframes shimmer-sweep {
          0%   { background-position: 200% center; }
          100% { background-position: -200% center; }
        }
        .shimmer-btn {
          background: linear-gradient(90deg, #c47d10 0%, #E8A020 30%, #f5c842 50%, #E8A020 70%, #c47d10 100%);
          background-size: 300% auto;
          animation: shimmer-sweep 3s linear infinite;
        }

        @keyframes float-window {
          0%, 100% { transform: translateY(0px); }
          50%       { transform: translateY(-7px); }
        }
        .float-window { animation: float-window 5s ease-in-out infinite; }

        @keyframes fade-in-up-kf {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .fade-in-up { animation: fade-in-up-kf 0.45s ease-out both; }

        @media (prefers-reduced-motion: reduce) {
          html          { scroll-behavior: auto; }
          .shimmer-btn  { animation: none; background: #E8A020; }
          .float-window { animation: none; }
          .fade-in-up   { animation: none; opacity: 1; }
        }
      `}</style>

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100]
                   focus:rounded-md focus:bg-[#E8A020] focus:px-4 focus:py-2 focus:text-sm
                   focus:font-semibold focus:text-[#0f0e0c]"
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
