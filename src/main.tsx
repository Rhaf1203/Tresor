import React, { Suspense, lazy, useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./index.css";
// Eager import: captures beforeinstallprompt before lazy chunks load
import "./lib/installPrompt";

// Each route is its own chunk: visitors to the landing page must not download
// the full vault app (pdf-lib, jszip, Supabase, …).
const App          = lazy(() => import("./App"));
const LandingPage  = lazy(() => import("./landing/LandingPage"));
const PrivacyPage  = lazy(() => import("./landing/PrivacyPage"));
const NotFoundPage = lazy(() => import("./landing/NotFoundPage"));

const isTauri = "__TAURI_INTERNALS__" in window;

function ChunkLoading() {
  return (
    <div className="bg-background flex items-center justify-center h-screen" aria-label="Loading">
      <div className="w-[26px] h-[26px] rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

function Root() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const showApp     = isTauri || path.startsWith("/app");
  const showPrivacy = !isTauri && path.startsWith("/privacy");
  const showLanding = !isTauri && !showApp && !showPrivacy && path === "/";

  useEffect(() => {
    document.body.style.overflow = showApp ? "hidden" : "auto";
  }, [showApp]);

  return (
    <Suspense fallback={<ChunkLoading />}>
      {showApp ? <App />
        : showPrivacy ? <PrivacyPage />
        : showLanding ? <LandingPage />
        : <NotFoundPage />}
    </Suspense>
  );
}

// Theme: desktop restores saved theme; web landing always dark
if (isTauri) {
  const saved = localStorage.getItem("fv_theme") ?? "dark";
  document.documentElement.classList.toggle("dark", saved !== "light");
} else {
  document.documentElement.classList.add("dark");
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <TooltipProvider delayDuration={400}>
      <Root />
    </TooltipProvider>
  </React.StrictMode>,
);
