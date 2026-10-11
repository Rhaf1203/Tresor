import { ArrowRight } from "lucide-react";
import TresorIcon from "@/components/TresorIcon";

function navigateTo(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function NotFoundPage() {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center antialiased"
      style={{ background: "#0f0e0c", color: "#f0ebe0", fontFamily: "'Inter', system-ui, sans-serif" }}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-[14px]"
           style={{ background: "rgba(232,160,32,0.12)" }}>
        <TresorIcon size={30} className="text-[#E8A020]" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold tracking-widest text-[#a89f91]">404</p>
        <h1 className="text-3xl font-bold tracking-tight">This page doesn't exist.</h1>
        <p className="max-w-sm text-sm leading-relaxed text-[#a89f91]">
          The address may be mistyped, or the page may have moved.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => navigateTo("/")}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] px-6
                     text-[0.9375rem] font-semibold text-[#0f0e0c] cursor-pointer border-none
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
          style={{ background: "#E8A020" }}
        >
          Back to homepage
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => navigateTo("/app")}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-[#2a2520]
                     bg-transparent px-6 text-[0.9375rem] font-medium text-[#f0ebe0] cursor-pointer
                     transition-colors hover:bg-[#1a1815]
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
        >
          Open your vault
        </button>
      </div>
    </div>
  );
}
