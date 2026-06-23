import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WalkthroughOverlay, { TOUR_KEY, shouldShowTour } from "./WalkthroughOverlay";

const TIP_W = 272;
const TIP_H = 158;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("shouldShowTour", () => {
  beforeEach(() => localStorage.clear());

  it("shows for a fresh account with no local flag", () => {
    expect(shouldShowTour(false)).toBe(true);
  });

  it("hides once the account has seen it (cloud flag)", () => {
    expect(shouldShowTour(true)).toBe(false);
  });

  it("hides when the local flag is set, even without the cloud flag", () => {
    localStorage.setItem(TOUR_KEY, "1");
    expect(shouldShowTour(false)).toBe(false);
  });
});

describe("WalkthroughOverlay navigation", () => {
  it("walks every panel step and only finishes on the last one", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<WalkthroughOverlay onDone={onDone} layout="panel" />);

    // Panel tour has six steps.
    expect(screen.getByText("1 / 6")).toBeTruthy();
    expect(screen.getByText("Welcome to Tresor")).toBeTruthy();

    for (let i = 1; i < 6; i++) {
      await user.click(screen.getByRole("button", { name: /next/i }));
      expect(screen.getByText(`${i + 1} / 6`)).toBeTruthy();
    }

    // Last step shows Done and only here does the tour complete.
    expect(onDone).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /done/i }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(TOUR_KEY)).toBe("1");
  });

  it("uses the five-step classic tour when layout is classic", () => {
    render(<WalkthroughOverlay onDone={vi.fn()} layout="classic" />);
    expect(screen.getByText("1 / 5")).toBeTruthy();
  });

  it("Escape skips the tour and records that it was seen", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<WalkthroughOverlay onDone={onDone} layout="panel" />);

    await user.keyboard("{Escape}");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(TOUR_KEY)).toBe("1");
  });

  it("Skip on the first step finishes immediately", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<WalkthroughOverlay onDone={onDone} layout="panel" />);

    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe("WalkthroughOverlay tooltip placement", () => {
  let rectSpy: ReturnType<typeof vi.spyOn>;

  afterEach(() => rectSpy?.mockRestore());

  function tooltip() {
    const el = document.querySelector<HTMLElement>(`div[style*="width: ${TIP_W}px"]`);
    if (!el) throw new Error("tooltip card not found");
    return { left: parseFloat(el.style.left), top: parseFloat(el.style.top) };
  }

  /** Regression: a full-height target (the sidebar) must not push the card off-screen. */
  it("keeps the card inside the viewport for a tall target", () => {
    // Simulate a target taller than 60% of the viewport — the sidebar case.
    rectSpy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 238, height: 700, right: 238, bottom: 700, toJSON: () => ({}),
    } as DOMRect);

    render(
      <>
        <aside data-tour="tour-profile" />
        <WalkthroughOverlay onDone={vi.fn()} layout="panel" />
      </>,
    );

    const { left, top } = tooltip();
    expect(left).toBeGreaterThanOrEqual(8);
    expect(left).toBeLessThanOrEqual(window.innerWidth - TIP_W - 8);
    expect(top).toBeGreaterThanOrEqual(8);
    expect(top).toBeLessThanOrEqual(window.innerHeight - TIP_H - 8);
  });

  it("centres the card when the target cannot be found", () => {
    render(<WalkthroughOverlay onDone={vi.fn()} layout="panel" />);
    const { left, top } = tooltip();
    expect(left).toBeCloseTo(window.innerWidth / 2 - TIP_W / 2, 0);
    expect(top).toBeCloseTo(window.innerHeight / 2 - TIP_H / 2, 0);
  });
});
