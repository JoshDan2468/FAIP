import { redirectAuthenticatedUser } from "@/lib/auth-routing";
import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthenticationError, signIn } from "@/lib/auth-client";
import { useRouter } from "@tanstack/react-router";
import { getPendingInvitation } from "@/lib/pending-invitation";

export const Route = createFileRoute("/login")({
  validateSearch: (input: Record<string, unknown>): { reauthenticate?: boolean } =>
    input["reauthenticate"] === true || input["reauthenticate"] === "true"
      ? { reauthenticate: true }
      : {},
  beforeLoad: ({ search }) => (search.reauthenticate ? undefined : redirectAuthenticatedUser()),
  head: () => ({
    meta: [
      { title: "Sign In: FAIP" },
      { name: "description", content: "Sign in to manage FAIP pipeline assessments and engineering records." },
      { property: "og:title", content: "Sign In: FAIP" },
      { property: "og:description", content: "Sign in to manage FAIP pipeline assessments and engineering records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginScreen,
});

function LoginScreen() {
  const navigate = useNavigate();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    const emailField = e.currentTarget.querySelector<HTMLInputElement>("#email");
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = "Enter your email address.";
    else if (!emailField?.validity.valid) errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Enter your password.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    pending.current = true;
    setError(null);
    setBusy(true);
    try {
      const result = await signIn(email, password);
      setPassword("");
      router.options.context.queryClient.clear();
      await router.invalidate();
      if (result.twoFactorRedirect) await navigate({ to: "/two-factor" });
      else {
        const pending = await getPendingInvitation().catch(() => ({ pending: false as const }));
        if (pending.pending)
          await navigate({ to: "/accept-invitation", search: { organisationId: "" } });
        else await navigate({ to: "/app" });
      }
    } catch (err) {
      setError(
        err instanceof AuthenticationError ? err.message : "Something went wrong. Try again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthShell
      mode="login"
      footer={
        <>
          New to FAIP?{" "}
          <Link to="/signup" className="font-medium text-teal-strong hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <div className="auth-form-heading">
        <h1>Sign in to FAIP</h1>
        <p>Access your pipeline assessments and engineering records.</p>
      </div>

      <form method="post" noValidate onSubmit={submit} className="mt-7 space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            required
          />
          {fieldErrors.email && (
            <p id="login-email-error" role="alert" className="text-sm text-destructive">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" className="text-xs text-teal-strong hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            visibilityLabel="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
            required
          />
          {fieldErrors.password && (
            <p id="login-password-error" role="alert" className="text-sm text-destructive">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign In"}
          {!busy && <ArrowRight aria-hidden="true" />}
        </Button>
        <Link
          to="/verify-email"
          className="block text-center text-sm text-teal-strong hover:underline"
        >
          Need a verification code?
        </Link>
      </form>
    </AuthShell>
  );
}
