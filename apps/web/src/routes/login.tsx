import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MockAuthError, getCurrentUser, signIn, signInDemoUser } from "@/lib/mock-auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign In — FAIP" },
      { name: "description", content: "Sign in to the FAIP flow assurance workspace." },
      { property: "og:title", content: "Sign In — FAIP" },
      { property: "og:description", content: "Sign in to the FAIP flow assurance workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginScreen,
});

function LoginScreen() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getCurrentUser()) void navigate({ to: "/app" });
  }, [navigate]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      signIn(email, password);
      void navigate({ to: "/app" });
    } catch (err) {
      setError(err instanceof MockAuthError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function continueWithDemo() {
    setError(null);
    signInDemoUser();
    void navigate({ to: "/app" });
  }

  return (
    <AuthShell
      footer={
        <>
          Prototype authentication — accounts are stored locally in this browser and are not
          production credentials.
        </>
      }
    >
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">Sign in to FAIP</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        New to the platform?{" "}
        <Link to="/signup" className="font-medium text-teal-strong hover:underline">
          Create an account
        </Link>
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <span className="text-xs text-muted-foreground">
              Password reset lands with the production build
            </span>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign In"}
        </Button>
      </form>

      <div className="mt-6 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
        <span className="text-xs text-muted-foreground">or</span>
        <span className="h-px flex-1 bg-border" aria-hidden="true" />
      </div>

      <Button type="button" variant="outline" className="mt-6 w-full" onClick={continueWithDemo}>
        Continue with the demonstration account
      </Button>
      <p className="mt-6 text-center text-[11px] text-muted-foreground">
        Reviewing the prototype? The demonstration account skips registration.
      </p>
    </AuthShell>
  );
}
