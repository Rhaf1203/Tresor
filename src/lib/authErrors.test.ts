import { describe, it, expect } from "vitest";
import { friendlyAuthError } from "./authErrors";

describe("friendlyAuthError", () => {
  it("maps the common Supabase auth errors to plain language", () => {
    expect(friendlyAuthError("Invalid login credentials")).toBe("Email or password is incorrect.");
    expect(friendlyAuthError("Email not confirmed")).toContain("Confirm your email");
    expect(friendlyAuthError("User already registered")).toContain("already exists");
    expect(friendlyAuthError("Too many requests")).toContain("Too many attempts");
  });

  it("maps network-level failures to a connection message", () => {
    expect(friendlyAuthError("AuthRetryableFetchError: fetch failed")).toContain("Check your internet connection");
    expect(friendlyAuthError("Network request timed out")).toContain("Check your internet connection");
  });

  it("falls back on empty or missing input", () => {
    expect(friendlyAuthError(undefined)).toBe("Something went wrong. Try again.");
    expect(friendlyAuthError("")).toBe("Something went wrong. Try again.");
  });

  it("falls back on long or technical-looking messages", () => {
    expect(friendlyAuthError(`{"code":500,"msg":"internal"}`)).toBe("Something went wrong. Try again.");
    expect(friendlyAuthError("x".repeat(120))).toBe("Something went wrong. Try again.");
  });

  it("passes short human-readable messages through unchanged", () => {
    expect(friendlyAuthError("New email address is the same as the old one."))
      .toBe("New email address is the same as the old one.");
  });

  it("accepts a custom fallback", () => {
    expect(friendlyAuthError(undefined, "Could not update password."))
      .toBe("Could not update password.");
  });
});
