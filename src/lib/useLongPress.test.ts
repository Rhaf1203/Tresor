import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useLongPress, LONG_PRESS_MS, MOVE_TOLERANCE_PX } from "./useLongPress";

function touchEvent(x: number, y: number) {
  return {
    touches: [{ clientX: x, clientY: y }],
    preventDefault: vi.fn(),
  } as unknown as React.TouchEvent & { preventDefault: ReturnType<typeof vi.fn> };
}

describe("useLongPress", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup() {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress<string>(onLongPress));
    return { onLongPress, handlersFor: result.current };
  }

  it("fires with the pressed target and position after the hold delay", () => {
    const { onLongPress, handlersFor } = setup();
    const h = handlersFor("doc-1");

    h.onTouchStart(touchEvent(40, 80));
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledWith("doc-1", 40, 80);
  });

  it("does not fire when released early", () => {
    const { onLongPress, handlersFor } = setup();
    const h = handlersFor("doc-1");

    h.onTouchStart(touchEvent(40, 80));
    vi.advanceTimersByTime(LONG_PRESS_MS - 50);
    h.onTouchEnd(touchEvent(40, 80));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("does not fire when the finger moves — that is a scroll, not a press", () => {
    const { onLongPress, handlersFor } = setup();
    const h = handlersFor("doc-1");

    h.onTouchStart(touchEvent(40, 80));
    h.onTouchMove(touchEvent(40, 80 + MOVE_TOLERANCE_PX + 5));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("suppresses the release click after firing, so the row underneath doesn't open", () => {
    const { handlersFor } = setup();
    const h = handlersFor("doc-1");

    h.onTouchStart(touchEvent(40, 80));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    const end = touchEvent(40, 80);
    h.onTouchEnd(end);
    expect(end.preventDefault).toHaveBeenCalled();
  });

  it("does not suppress the click for a normal tap", () => {
    const { handlersFor } = setup();
    const h = handlersFor("doc-1");

    h.onTouchStart(touchEvent(40, 80));
    const end = touchEvent(40, 80);
    h.onTouchEnd(end);
    expect(end.preventDefault).not.toHaveBeenCalled();
  });
});
