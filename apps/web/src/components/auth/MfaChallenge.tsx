import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthenticationError, authRequest } from "@/lib/auth-client";
import { feedback } from "@/lib/feedback";

export function MfaChallenge({
  onSuccess,
  allowRecovery = true,
}: {
  onSuccess(): Promise<void>;
  allowRecovery?: boolean;
}) {
  const pending = useRef(false);
  const [recovery, setRecovery] = useState(false),
    [code, setCode] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [verified, setVerified] = useState(false);
  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending.current || verified) return;
        pending.current = true;
        setError("");
        setBusy(true);
        try {
          await authRequest(`/two-factor/${recovery ? "verify-backup-code" : "verify-totp"}`, {
            code: code.trim(),
          });
          setCode("");
          setVerified(true);
          try {
            await onSuccess();
            setVerified(false);
          } catch {
            feedback.warning(
              "mfa-refresh",
              "Verification succeeded, but the page could not refresh. Reload to continue; do not reuse a recovery code.",
            );
          }
        } catch (error) {
          setError(
            error instanceof AuthenticationError
              ? error.message
              : "Verification could not be completed.",
          );
        } finally {
          pending.current = false;
          setBusy(false);
        }
      }}
    >
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="mfa-code">{recovery ? "Recovery code" : "Authenticator code"}</Label>
        <Input
          id="mfa-code"
          type={recovery ? "password" : "text"}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="one-time-code"
          inputMode={recovery ? "text" : "numeric"}
          pattern={recovery ? undefined : "[0-9]{6}"}
          minLength={recovery ? 1 : 6}
          maxLength={recovery ? 128 : 6}
          required
          spellCheck={false}
          autoCapitalize="none"
        />
        <p className="text-xs leading-5 text-muted-foreground">
          {recovery
            ? "A recovery code can be used once. Enter it exactly as saved."
            : "Enter the current six-digit code from your authenticator app."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || verified}>
          {busy ? "Verifying…" : verified ? "Verified" : "Verify second factor"}
        </Button>
        {allowRecovery && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || verified}
            onClick={() => {
              setRecovery(!recovery);
              setCode("");
              setError("");
            }}
          >
            {recovery ? "Use authenticator instead" : "Use a recovery code"}
          </Button>
        )}
      </div>
    </form>
  );
}
