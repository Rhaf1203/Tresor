import { expect, it } from "vitest";
import vercel from "../../vercel.json";

const headers = Object.fromEntries(vercel.headers[0].headers.map(h => [h.key, h.value]));

it("enforces the web content security policy instead of only reporting", () => {
  expect(headers["Content-Security-Policy"]).toBeTruthy();
  expect(headers["Content-Security-Policy-Report-Only"]).toBeUndefined();
});

it("runs scripts from our own origin only, and allows live sync", () => {
  const csp = headers["Content-Security-Policy"];
  expect(csp.match(/script-src[^;]*/)?.[0]).not.toMatch(/https?:|'unsafe-inline'/);
  expect(csp).toContain("wss://*.supabase.co");
});
