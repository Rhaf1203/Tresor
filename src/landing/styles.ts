// The app's root font size is 13px, which makes rem-based text far too small
// for a public page. Type here is sized in px on purpose.

export const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background";
export const BUTTON = `inline-flex min-h-[48px] items-center justify-center gap-[8px] whitespace-nowrap rounded-[10px] px-[22px] text-[16px] no-underline transition duration-150 active:scale-[0.97] ${FOCUS}`;
export const PRIMARY = `${BUTTON} bg-primary font-semibold text-primary-foreground hover:bg-primary/90`;
export const SECONDARY = `${BUTTON} border border-border bg-transparent font-medium text-foreground hover:border-muted-foreground hover:bg-secondary`;
export const WRAP = "mx-auto w-full max-w-[1160px] px-[max(20px,env(safe-area-inset-left))] sm:px-[max(32px,env(safe-area-inset-left))]";
export const H2 = "font-display text-balance text-[36px] font-extrabold leading-[1] tracking-[-0.03em] text-foreground sm:text-[54px]";
export const BODY = "max-w-[62ch] text-pretty text-[17px] leading-[1.6] text-muted-foreground";
