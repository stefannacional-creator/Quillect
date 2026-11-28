import { describe, expect, it } from "vitest";

import { friendlyAuthError, safeNextPath } from "@/lib/auth-utils";

describe("safeNextPath", () => {
  it("keeps normal in-app paths, with query and hash", () => {
    expect(safeNextPath("/inventory/1")).toBe("/inventory/1");
    expect(safeNextPath("/inventory?tag=a&page=2#top")).toBe(
      "/inventory?tag=a&page=2#top"
    );
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "/\\/evil.com",
    "/%09/evil.com".replace("%09", "\t"),
    "/\n/evil.com",
    "/\r/evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
    "",
  ])("falls back for %j", (value) => {
    expect(safeNextPath(value)).toBe("/dashboard");
  });

  it("falls back for null and undefined", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath(undefined)).toBe("/dashboard");
  });

  it("never sends people back to auth pages", () => {
    for (const path of ["/login", "/login?x=1", "/register", "/auth/callback", "/reset-password"]) {
      expect(safeNextPath(path)).toBe("/dashboard");
    }
  });

  it("uses a custom fallback", () => {
    expect(safeNextPath("//x.com", "/inventory")).toBe("/inventory");
  });
});

describe("friendlyAuthError", () => {
  it("maps known codes", () => {
    expect(friendlyAuthError({ message: "x", code: "invalid_credentials" })).toBe(
      "Incorrect email or password."
    );
  });

  it("explains a missing PKCE verifier", () => {
    expect(
      friendlyAuthError({ message: "PKCE code verifier not found in storage" })
    ).toMatch(/same browser/);
  });

  it("passes unknown messages through", () => {
    expect(friendlyAuthError({ message: "Something odd" })).toBe("Something odd");
  });
});
