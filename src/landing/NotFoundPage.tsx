import TresorIcon from "@/components/TresorIcon";
import { handleNav } from "./nav";
import { BODY, PRIMARY, SECONDARY, WRAP } from "./styles";

export default function NotFoundPage() {
  return (
    <main className="landing flex min-h-dvh items-center bg-background py-[48px] text-foreground antialiased">
      <div className={WRAP}>
        <TresorIcon size={44} className="text-primary" />
        <h1 className="mt-[28px] text-balance text-[38px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[56px]">We couldn't find that page</h1>
        <p className={`${BODY} mt-[16px]`}>The address may be mistyped, or the page may have moved. Your documents aren't affected.</p>
        <div className="mt-[32px] flex flex-col gap-[12px] sm:flex-row">
          <a href="/" onClick={handleNav} className={PRIMARY}>Go to the homepage</a>
          <a href="/app" onClick={handleNav} className={SECONDARY}>Open your vault</a>
        </div>
      </div>
    </main>
  );
}
