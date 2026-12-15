import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth/AuthShell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { authRequest } from "@/lib/auth-client";
export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: [{ title: "Recover Account — FAIP" }] }),
  component: ForgotPassword,
});
function ForgotPassword() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState("");
  return (
    <AuthShell
      footer={
        <Link to="/login" className="text-teal-strong">
          Back to sign in
        </Link>
      }
    >
      <div className="auth-form-heading">
        <h1>Reset your password</h1>
        <p>Enter your email to request a recovery link.</p>
      </div>
      {sent ? (
        <p role="status" className="mt-6">
          If an account exists, check your inbox for a reset link. If it does not arrive, try again
          later.
        </p>
      ) : (
        <form
          method="post"
          noValidate
          className="mt-8 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending.current) return;
            const email = String(new FormData(event.currentTarget).get("email"))
              .trim()
              .toLowerCase();
            const emailField = event.currentTarget.elements.namedItem("email") as HTMLInputElement;
            if (!email || !emailField.validity.valid) {
              setError(!email ? "Enter your email address." : "Enter a valid email address.");
              return;
            }
            pending.current = true;
            setBusy(true);
            setError("");
            try {
              await authRequest("/request-password-reset", {
                email,
                redirectTo: `${window.location.origin}/reset-password`,
              });
              setSent(true);
            } catch {
              setError("Unable to send the request. Please wait and try again.");
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          {error && (
            <p id="recovery-error" role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="recovery-email">Email address</Label>
            <Input
              id="recovery-email"
              name="email"
              type="email"
              autoComplete="email"
              aria-invalid={!!error}
              aria-describedby={error ? "recovery-error" : undefined}
              required
            />
          </div>
          <Button disabled={busy} type="submit" className="w-full">
            {busy ? "Sending…" : "Send recovery link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
