import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { User } from "@supabase/supabase-js";

type AuthListener = (event: string, session: { user: User } | null) => void;

const mocks = vi.hoisted(() => ({
  listener: { current: null as unknown },
  pullAllData: vi.fn(),
  signOut: vi.fn(),
  getSyncState: vi.fn(),
}));

vi.mock("./lib/supabase", () => {
  const channel = { on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() };
  return {
    supabase: {
      auth: {
        signOut: mocks.signOut,
        getSession: vi.fn(() => new Promise(() => {})),
        onAuthStateChange: vi.fn((cb: unknown) => {
          mocks.listener.current = cb;
          return { data: { subscription: { unsubscribe: vi.fn() } } };
        }),
      },
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
    },
  };
});
vi.mock("./lib/sync", async importOriginal => ({
  ...(await importOriginal<typeof import("./lib/sync")>()),
  pullAllData: mocks.pullAllData,
}));
vi.mock("./lib/syncQueue", async importOriginal => ({
  ...(await importOriginal<typeof import("./lib/syncQueue")>()),
  getSyncState: mocks.getSyncState,
}));
vi.mock("./components/SplashScreen", async () => {
  const { useEffect } = await import("react");
  function InstantSplash({ onDone }: { onDone: () => void }) {
    useEffect(onDone, []);
    return null;
  }
  return { default: InstantSplash };
});

import App from "./App";

// Supabase hands out a fresh user object with every event
const signIn = (id: string) => act(async () => {
  (mocks.listener.current as AuthListener)("SIGNED_IN", { user: { id, email: "a@b.co" } as User });
});

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  mocks.signOut.mockReset().mockResolvedValue({ error: null });
  mocks.getSyncState.mockReset().mockReturnValue({ status: "idle", pending: 0 });
  mocks.pullAllData.mockReset().mockResolvedValue({
    profiles: [{ id: "p1", name: "Maria", avatar: "", color: "#E8A020" }],
    documents: {}, folders: {}, kits: {},
  });
});

describe("App session handling", () => {
  it("does not re-sync when the same user is reported again on tab refocus", async () => {
    render(<App />);
    await signIn("u1");
    await screen.findByText("Select Profile");

    await signIn("u1");
    expect(mocks.pullAllData).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Select Profile")).toBeTruthy();
  });

  it("syncs again when a different user signs in", async () => {
    render(<App />);
    await signIn("u1");
    await screen.findByText("Select Profile");
    await signIn("u2");
    expect(mocks.pullAllData).toHaveBeenCalledTimes(2);
  });
});

describe("App sign-out", () => {
  const cached = () => localStorage.getItem("fv_docs_p1");

  async function openPicker() {
    mocks.pullAllData.mockResolvedValue({
      profiles: [{ id: "p1", name: "Maria", avatar: "", color: "#E8A020" }],
      documents: { p1: [{ id: "d1", name: "Passport", docNumber: "P1234567A" }] }, folders: {}, kits: {},
    });
    render(<App />);
    await signIn("u1");
    await screen.findByText("Select Profile");
    expect(cached()).toContain("P1234567A");
    return userEvent.setup();
  }

  it("removes the cached vault from the device", async () => {
    const user = await openPicker();
    await user.click(screen.getByRole("button", { name: "Sign Out" }));
    await waitFor(() => expect(cached()).toBeNull());
    expect(localStorage.getItem("fv_profiles")).toBeNull();
  });

  it("warns before discarding unsynced changes", async () => {
    mocks.getSyncState.mockReturnValue({ status: "pending", pending: 2 });
    const user = await openPicker();
    await user.click(screen.getByRole("button", { name: "Sign Out" }));
    expect(mocks.signOut).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Stay signed in" }));
    expect(cached()).toContain("P1234567A");

    await user.click(screen.getByRole("button", { name: "Sign Out" }));
    await user.click(await screen.findByRole("button", { name: "Sign out anyway" }));
    await waitFor(() => expect(cached()).toBeNull());
  });

  it("keeps the cache and says so when the server can't be reached", async () => {
    mocks.signOut.mockResolvedValue({ error: new Error("offline") });
    const user = await openPicker();
    await user.click(screen.getByRole("button", { name: "Sign Out" }));
    expect(await screen.findByText(/still signed in/)).toBeTruthy();
    expect(cached()).toContain("P1234567A");
  });

  it("never shows one account's cached vault to another", async () => {
    await openPicker();
    mocks.pullAllData.mockRejectedValue(new Error("offline"));
    await signIn("u2");
    await waitFor(() => expect(screen.queryByText("Maria")).toBeNull());
    expect(cached()).toBeNull();
  });
});
