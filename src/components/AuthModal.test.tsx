import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../lib/supabase", () => ({
  supabase: { auth: { signUp: vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null }) } },
}));

import AuthModal from "./AuthModal";

afterEach(cleanup);

it("tells a new user to check their email after signing up", async () => {
  const user = userEvent.setup();
  render(<AuthModal onAuth={vi.fn()} />);
  await user.click(screen.getByRole("button", { name: "Sign Up" }));
  await user.type(screen.getByLabelText("Email"), "a@b.co");
  await user.type(screen.getByLabelText("Password"), "longpass1");
  await user.type(screen.getByLabelText("Confirm Password"), "longpass1");
  await user.click(screen.getByRole("button", { name: "Create Account" }));

  expect(await screen.findByText(/Check your email/)).toBeTruthy();
  expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");
});

it("opens on sign-up when the website sends a new visitor", () => {
  window.history.replaceState({}, "", "/app?signup");
  render(<AuthModal onAuth={vi.fn()} />);
  expect(screen.getByRole("heading", { name: "Create your account" })).toBeTruthy();
  window.history.replaceState({}, "", "/");
});

it("submits with Enter and is labelled for password managers", async () => {
  const user = userEvent.setup();
  render(<AuthModal onAuth={vi.fn()} />);
  expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe("current-password");
  await user.type(screen.getByLabelText("Email"), "a@b.co{Enter}");
  expect((await screen.findByRole("alert")).textContent).toMatch(/Email and password are required/);
});
