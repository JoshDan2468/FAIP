import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PasswordGuidance } from "@/components/auth/PasswordGuidance";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AuthenticationError, authRequest } from "@/lib/auth-client";
import { feedback } from "@/lib/feedback";
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: "New Password — FAIP" }, { name: "referrer", content: "no-referrer" }],
  }),
  component: ResetPassword,
});
function ResetPassword() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const mismatch = confirmation.length > 0 && password !== confirmation;
  const initialized = useRef(false);
  const pending = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const value = new URLSearchParams(window.location.search).get("token");
    setToken(value ?? "");
    setReady(true);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return (
    <AuthShell>
      <div className="auth-form-heading">
        <h1>Choose a new password</h1>
      </div>
      {done ? (
        <p className="mt-6">
          Password updated. All previous sessions have been revoked.{" "}
          <Link to="/login" className="text-teal-strong">
            Sign in
          </Link>
        </p>
      ) : ready && !token ? (
        <p role="alert" className="mt-6">
          This link is invalid.{" "}
          <Link to="/forgot-password" className="text-teal-strong">
            Request a new link
          </Link>
          .
        </p>
      ) : (
        <form
          method="post"
          noValidate
          className="mt-8 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending.current || !ready || !token) return;
            if (password.length < 12 || password.length > 128) {
              setError("Use 12 to 128 characters for your new password.");
              return;
            }
            if (!confirmation) {
              setError("Confirm your password.");
              return;
            }
            if (password !== confirmation) {
              setError("Passwords do not match.");
              return;
            }
            pending.current = true;
            setBusy(true);
            setError("");
            try {
              await authRequest("/reset-password", { token, newPassword: password });
              setToken("");
              setPassword("");
              setConfirmation("");
              setDone(true);
              feedback.success("password-reset", "Password updated.");
            } catch (cause) {
              setError(
                cause instanceof AuthenticationError
                  ? cause.message
                  : "Unable to update your password. Please try again.",
              );
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          {error && (
            <p id="reset-password-error" role="alert" className="text-destructive">
              {error}{" "}
              {error.startsWith("The link") && <Link to="/forgot-password">Request link</Link>}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <PasswordInput
              visibilityLabel="new password"
              id="new-password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (!error.startsWith("The link")) setError("");
              }}
              aria-describedby={[
                "reset-password-hint",
                password && "reset-password-guidance",
                error.startsWith("Use ") && "reset-password-error",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-invalid={error.startsWith("Use ")}
              required
            />
            <p id="reset-password-hint" className="text-xs text-muted-foreground">
              Use 12 to 128 characters. A long, unique password is recommended.
            </p>
            <PasswordGuidance password={password} id="reset-password-guidance" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm password</Label>
            <PasswordInput
              visibilityLabel="confirm password"
              id="confirm-password"
              name="confirmation"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value);
                if (error === "Passwords do not match." || error === "Confirm your password.")
                  setError("");
              }}
              aria-invalid={
                mismatch ||
                error === "Passwords do not match." ||
                error === "Confirm your password."
              }
              aria-describedby={
                mismatch
                  ? "reset-confirm-mismatch"
                  : error === "Confirm your password."
                    ? "reset-password-error"
                    : undefined
              }
              required
            />
            {mismatch && (
              <p id="reset-confirm-mismatch" className="text-sm text-destructive">
                Passwords do not match.
              </p>
            )}
          </div>
          <Button type="submit" disabled={!ready || busy} className="w-full">
            {busy ? "Updating…" : "Update password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
