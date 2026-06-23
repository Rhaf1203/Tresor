import { describe, it, expect } from "vitest";
import { formatDeviceLabel } from "./device";

describe("formatDeviceLabel", () => {
  const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
  const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";
  const AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8)";

  it("names the OS and form factor for the desktop app", () => {
    expect(formatDeviceLabel(WIN, true)).toBe("Windows desktop");
    expect(formatDeviceLabel(MAC, true)).toBe("Mac desktop");
  });

  it("names the OS and browser for the web app", () => {
    expect(formatDeviceLabel(WIN, false)).toBe("Windows browser");
    expect(formatDeviceLabel(IOS, false)).toBe("iOS browser");
  });

  it("detects Android before the Linux substring it contains", () => {
    expect(formatDeviceLabel(AND, false)).toBe("Android browser");
  });

  it("falls back when the OS is unknown", () => {
    expect(formatDeviceLabel("something weird", true)).toBe("Desktop app");
    expect(formatDeviceLabel("something weird", false)).toBe("Web browser");
  });
});
