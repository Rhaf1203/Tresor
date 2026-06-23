import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProfilePicker from "./ProfilePicker";
import { hashPassword } from "../lib/crypto";
import type { Profile } from "../types";

// ProfilePicker imports syncQueue → supabase, which throws without real env vars.
// The unlock flow being tested here never calls enqueueSync, so stub it out.
vi.mock("../lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() })),
    removeChannel: vi.fn(),
  },
}));

// PBKDF2 at the real work factor — each hash/verify takes a moment, so the
// waits below are generous.
const SLOW = { timeout: 20_000 };

let locked: Profile;

beforeAll(async () => {
  locked = {
    id: "p1", name: "Maria", avatar: "", color: "#E8A020",
    password: await hashPassword("correct-horse-8"),
  };
}, 30_000);

function renderPicker(onSelect = vi.fn()) {
  render(
    <ProfilePicker
      profiles={[locked]}
      onSelect={onSelect}
      onProfilesChange={vi.fn()}
    />,
  );
  return onSelect;
}

async function openPasswordOverlay(user: ReturnType<typeof userEvent.setup>) {
  await user.dblClick(screen.getByText("Maria"));
  await screen.findByText("Enter Password");
}

describe("ProfilePicker password unlock", () => {
  it("shows a busy state while verifying and rejects a wrong password", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    const onSelect = renderPicker();
    await openPasswordOverlay(user);

    await user.type(screen.getByPlaceholderText("••••••••"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "Unlock" }));

    // Verification runs 600k PBKDF2 iterations — the button must show it.
    const busy = screen.getByRole("button", { name: "Unlocking…" });
    expect((busy as HTMLButtonElement).disabled).toBe(true);

    await waitFor(() => expect(screen.getByText("Incorrect password.")).toBeTruthy(), SLOW);
    expect(onSelect).not.toHaveBeenCalled();
    // Recovered: the button is usable again.
    expect((screen.getByRole("button", { name: "Unlock" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("unlocks with the correct password", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    const onSelect = renderPicker();
    await openPasswordOverlay(user);

    await user.type(screen.getByPlaceholderText("••••••••"), "correct-horse-8");
    await user.click(screen.getByRole("button", { name: "Unlock" }));

    await waitFor(() => expect(onSelect).toHaveBeenCalledWith("p1", "correct-horse-8"), SLOW);
  });
});
