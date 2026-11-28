import { beforeEach, describe, expect, it, vi } from "vitest";

// vi.mock is hoisted above imports, so the mocks it uses must be hoisted too.
const { signOut, getSession } = vi.hoisted(() => ({
  signOut: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { getSession, signOut } },
}));

import { getDashboardStats } from "@/lib/api";

function respond(status: number, body: unknown = {}) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  signOut.mockReset();
  signOut.mockResolvedValue({});
  getSession.mockResolvedValue({ data: { session: { access_token: "tok-123" } } });
});

describe("api client", () => {
  it("sends the access token as a bearer header", async () => {
    const fetchMock = respond(200, { total_documents: 0 });
    vi.stubGlobal("fetch", fetchMock);

    await getDashboardStats();

    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer tok-123");
  });

  it("signs the user out and explains when the backend answers 401", async () => {
    vi.stubGlobal("fetch", respond(401, { detail: "Invalid authentication credentials" }));

    await expect(getDashboardStats()).rejects.toThrow(/session has expired/i);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("does not sign out for other errors, and surfaces the server message", async () => {
    vi.stubGlobal("fetch", respond(500, { detail: "Database is down" }));

    await expect(getDashboardStats()).rejects.toThrow("Database is down");
    expect(signOut).not.toHaveBeenCalled();
  });

  it("asks the user to sign in again when there is no session", async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    vi.stubGlobal("fetch", respond(200));

    await expect(getDashboardStats()).rejects.toThrow(/sign in again/i);
  });
});
