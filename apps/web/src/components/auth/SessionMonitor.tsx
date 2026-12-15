import { useEffect, useRef, useState } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";
import { channelName, clearTabDrafts } from "@/lib/session-events";

const sessionStatus = z.object({
  expiresAt: z.string().datetime(),
  absoluteExpiresAt: z.string().datetime(),
  serverTime: z.string().datetime(),
  warningSeconds: z.number(),
});

export function SessionMonitor() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const protectedPage = /^\/(app|onboarding|security|admin)(\/|$)/.test(pathname);
  const router = useRouter();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const deadline = useRef(0);
  const warning = useRef(120);
  const lastActivity = useRef(0);
  const request = useRef<((activity?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!protectedPage) {
      setRemaining(null);
      return;
    }
    let disposed = false;
    let pending = false;
    let queuedActivity = false;
    let leaving = false;
    const channel =
      typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName);
    function leave() {
      if (leaving || disposed) return;
      leaving = true;
      router.options.context.queryClient.clear();
      void router.navigate({ to: "/login" });
    }
    async function check(activity = false) {
      if (disposed || leaving) return;
      if (pending) {
        queuedActivity ||= activity;
        return;
      }
      pending = true;
      try {
        const response = await fetch(
          activity ? "/api/v1/me/session/activity" : "/api/v1/me/session",
          {
            method: activity ? "POST" : "GET",
            credentials: "include",
            cache: "no-store",
            ...(activity ? { headers: { "Content-Type": "application/json" }, body: "{}" } : {}),
          },
        );
        if (response.status === 401) {
          leave();
          return;
        }
        if (!response.ok) throw new Error("Session service unavailable");
        const state = sessionStatus.parse(await response.json());
        if (disposed) return;
        const next = Date.now() + Date.parse(state.expiresAt) - Date.parse(state.serverTime);
        deadline.current = next;
        warning.current = state.warningSeconds;
        setFailure("");
        if (activity) channel?.postMessage({ type: "activity" });
      } catch {
        if (!disposed)
          setFailure("Unable to check your session. Check your connection and save any draft.");
      } finally {
        pending = false;
        if (queuedActivity && !disposed && !leaving) {
          queuedActivity = false;
          void check(true);
        }
      }
    }
    request.current = check;
    function activity(event: Event) {
      if (
        !event.isTrusted ||
        document.visibilityState !== "visible" ||
        Date.now() - lastActivity.current < 30_000
      )
        return;
      lastActivity.current = Date.now();
      void check(true);
    }
    function message(event: MessageEvent) {
      if (event.data?.type === "logout") {
        clearTabDrafts();
        leave();
      }
      if (event.data?.type === "activity") void check();
    }
    function storage(event: StorageEvent) {
      if (event.key === channelName && event.newValue) {
        clearTabDrafts();
        leave();
      }
    }
    function visible() {
      if (document.visibilityState === "visible") void check();
    }
    channel?.addEventListener("message", message);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((name) => window.addEventListener(name, activity, { passive: true }));
    void check();
    const poll = window.setInterval(() => void check(), 60_000);
    const timer = window.setInterval(() => {
      if (!deadline.current) return;
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(seconds <= warning.current ? seconds : null);
      if (seconds === 0) void check();
    }, 1000);
    return () => {
      disposed = true;
      request.current = null;
      deadline.current = 0;
      clearInterval(poll);
      clearInterval(timer);
      channel?.close();
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", visible);
      events.forEach((name) => window.removeEventListener(name, activity));
    };
  }, [protectedPage, router]);

  if (!protectedPage || (remaining === null && !failure)) return null;
  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-xl border border-amber-300/40 bg-slate-950 p-5 text-slate-100 shadow-2xl"
    >
      <h2 className="text-sm font-semibold">
        {remaining === null ? "Session connection" : "Your session is expiring"}
      </h2>
      <p className="mt-2 text-sm text-slate-300">
        {failure ||
          `Sign-in is required in ${remaining} seconds. Save your draft before your session ends.`}
      </p>
      <div className="mt-4 flex gap-3">
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await request.current?.(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          Stay signed in
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await signOut();
              window.location.assign("/login");
            } catch {
              setFailure("Unable to sign out. Please try again.");
              setBusy(false);
            }
          }}
        >
          Sign out
        </Button>
      </div>
    </aside>
  );
}
