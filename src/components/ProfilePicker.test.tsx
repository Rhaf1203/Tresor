import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ProfilePicker from "./ProfilePicker";
import { hashPassword } from "../lib/crypto";
import { saveDocs, saveProfiles } from "../storage";
import { enqueueSync } from "../lib/syncQueue";
import type { Document, Profile } from "../types";

vi.mock("../lib/syncQueue", () => ({
  enqueueSync: vi.fn(),
  subscribeSync: vi.fn(() => () => {}),
}));

// ProfilePicker imports AccountModal → supabase, which throws without real env vars.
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

describe("ProfilePicker password changes", () => {
  const open: Profile = { id: "p2", name: "Jose", avatar: "", color: "#E8A020" };
  const encryptedDoc: Document = {
    id: "d1", name: "Passport", folderId: "f1", tags: [], notes: "", filePath: "",
    originalName: "p.pdf", dateAdded: "", fileType: "pdf", fileSize: 1, encrypted: true,
  };

  beforeEach(() => { localStorage.clear(); vi.mocked(enqueueSync).mockClear(); });

  function renderFor(profile: Profile) {
    saveProfiles([profile]);
    render(<ProfilePicker profiles={[profile]} onSelect={vi.fn()} onProfilesChange={vi.fn()} userId="u1" />);
  }

  it("syncs a newly set password", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    renderFor(open);
    await user.click(screen.getByRole("button", { name: /^Set password for/ }));
    for (const field of screen.getAllByPlaceholderText("••••••••")) await user.type(field, "correct-horse-8");
    await user.click(screen.getByRole("button", { name: "Set Password" }));

    await waitFor(() => expect(enqueueSync).toHaveBeenCalledWith({
      kind: "pushProfile", userId: "u1",
      profile: expect.objectContaining({ id: "p2", password: expect.stringMatching(/^pbkdf2\$/) }),
    }), SLOW);
  });

  it("syncs a removed password when nothing is encrypted", { timeout: 30_000 }, async () => {
    const user = userEvent.setup();
    renderFor(locked);
    await user.click(screen.getByRole("button", { name: /^Remove password for/ }));
    await user.type(screen.getByPlaceholderText("••••••••"), "correct-horse-8");
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(enqueueSync).toHaveBeenCalledTimes(1), SLOW);
    const op = vi.mocked(enqueueSync).mock.calls[0][0];
    expect(op.kind === "pushProfile" && op.profile.password).toBeUndefined();
  });

  it("blocks removal while encrypted files still need the password", async () => {
    const user = userEvent.setup();
    saveDocs([encryptedDoc], "p1");
    renderFor(locked);
    await user.click(screen.getByRole("button", { name: /^Remove password for/ }));

    expect((screen.getByRole("button", { name: "Remove" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("note").textContent).toMatch(/1 encrypted file can only be opened with it/);
  });

  it("warns to reuse the old password when encrypted files already exist", async () => {
    const user = userEvent.setup();
    saveDocs([encryptedDoc], "p2");
    renderFor(open);
    await user.click(screen.getByRole("button", { name: /^Set password for/ }));
    expect(screen.getByRole("note").textContent).toMatch(/same password you used before/);
  });
});
