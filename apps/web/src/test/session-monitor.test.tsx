import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionMonitor } from "@/components/auth/SessionMonitor";
import { announceLogout, channelName } from "@/lib/session-events";

const mocks = vi.hoisted(() => ({
  clear: vi.fn(),
  navigate: vi.fn(),
  pathname: "/app",
  signOut: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => {
  const router = {
    options: { context: { queryClient: { clear: mocks.clear } } },
    navigate: mocks.navigate,
  };
  return {
    useLocation: ({ select }: { select(value: { pathname: string }): string }) =>
      select({ pathname: mocks.pathname }),
    useRouter: () => router,
  };
});
vi.mock("@/lib/auth-client", () => ({ signOut: mocks.signOut }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
  mocks.pathname = "/app";
});

function status(seconds: number) {
  return Response.json({
    serverTime: new Date(Date.now()).toISOString(),
    expiresAt: new Date(Date.now() + seconds * 1000).toISOString(),
    absoluteExpiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(),
    warningSeconds: 120,
  });
}

describe("session warning and cross-tab events", () => {
  it("warns two minutes before expiry and renews only on the explicit action", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(status(90)));
    vi.stubGlobal("fetch", fetcher);
    render(<SessionMonitor />);
    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText(/Your session is expiring/)).toBeInTheDocument();
    expect(fetcher.mock.calls[0]?.[1].method).toBe("GET");
    fireEvent.keyDown(window, { key: "a" });
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockImplementation(() => Promise.resolve(status(1800)));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
      await Promise.resolve();
    });
    expect(fetcher).toHaveBeenLastCalledWith(
      "/api/v1/me/session/activity",
      expect.objectContaining({ method: "POST", body: "{}" }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByText(/Your session is expiring/)).not.toBeInTheDocument();
  });

  it("background checks remain reads and public screens make no session requests", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(status(1700)));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<SessionMonitor />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(fetcher.mock.calls.every((call) => call[1].method === "GET")).toBe(true);
    view.unmount();
    mocks.pathname = "/login";
    fetcher.mockClear();
    render(<SessionMonitor />);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("clears cached workspace data and routes to sign in when the session check returns 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    render(<SessionMonitor />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(mocks.clear).toHaveBeenCalledOnce();
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login" });
  });

  it("announces logout across tabs without writing credentials", () => {
    const send = vi.fn(),
      close = vi.fn();
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        postMessage = send;
        close = close;
      },
    );
    announceLogout();
    expect(send).toHaveBeenCalledWith({ type: "logout" });
    expect(JSON.parse(localStorage.getItem(channelName)!)).toEqual({
      type: "logout",
      nonce: expect.any(Number),
    });
    expect(close).toHaveBeenCalled();
  });
});
