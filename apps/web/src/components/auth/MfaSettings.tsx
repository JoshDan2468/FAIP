import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { z } from "zod";
import { mfaStatusSchema } from "@faip/contracts";
import { ShieldCheck, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthenticationError, authRequest } from "@/lib/auth-client";
import { MfaChallenge } from "./MfaChallenge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Status = z.infer<typeof mfaStatusSchema>;
const backupSchema = z.object({ backupCodes: z.array(z.string()).min(1).max(100) });
const setupSchema = backupSchema.extend({
  method: z.literal("totp"),
  totpURI: z.string().url().startsWith("otpauth://"),
});
export function MfaSettings({
  status,
  refresh,
  signedOut,
  embedded = false,
}: {
  status: Status;
  refresh(): Promise<void>;
  signedOut(): Promise<void>;
  embedded?: boolean;
}) {
  // Secrets exist only in component memory. Never loader data, URL or browser storage.
  const [password, setPassword] = useState(""),
    [setup, setSetup] = useState<z.infer<typeof setupSchema> | null>(null);
  const [codes, setCodes] = useState<string[]>([]),
    [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [dialog, setDialog] = useState<"replace" | "disable" | null>(null);
  const [disabledConfirmed, setDisabledConfirmed] = useState(false);
  const pending = useRef(false);
  async function manage(action: "enable" | "generate-backup-codes" | "disable") {
    if (pending.current || disabledConfirmed) return;
    pending.current = true;
    setError("");
    setBusy(true);
    let accepted = false;
    try {
      const result = await authRequest(`/two-factor/${action}`, {
        password,
        ...(action === "enable" ? { method: "totp" } : {}),
      });
      accepted = true;
      if (action === "enable") {
        setSetup(setupSchema.parse(result));
        setSaved(false);
      }
      if (action === "generate-backup-codes") {
        setCodes(backupSchema.parse(result).backupCodes);
        setSaved(false);
      }
      if (action === "disable") {
        setSetup(null);
        setCodes([]);
        setDisabledConfirmed(true);
        try {
          await signedOut();
        } catch {
          setError(
            "MFA was disabled, but the sign-out page could not open. Sign in again to continue.",
          );
        }
      }
    } catch (error) {
      setError(
        accepted && action === "generate-backup-codes"
          ? "The recovery-code request was accepted, but the response could not be read. Earlier codes may no longer work. Sign in again and check your security settings."
          : error instanceof AuthenticationError
            ? error.message
            : "Security change could not be completed.",
      );
    } finally {
      pending.current = false;
      setPassword("");
      setBusy(false);
    }
  }
  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-strong">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Account protection
        </div>
        {embedded ? (
          <h2 className="text-2xl font-semibold tracking-tight">Account security</h2>
        ) : (
          <h1 className="text-3xl font-semibold tracking-tight">Account security</h1>
        )}
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          Use an authenticator app and keep recovery codes somewhere safe. Platform reporting
          requires a fresh sign in and a second factor within five minutes. Other administrative
          changes remain disabled.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className="rounded border border-border bg-background px-3 py-1.5 text-sm font-medium">
            Authenticator: {status.enabled ? "Enabled" : "Not enabled"}
          </span>
          <span className="text-xs text-muted-foreground">
            {status.verifiedAt
              ? `Last verified: ${status.verifiedAt}`
              : "No second factor verification recorded for this session"}
          </span>
        </div>
      </section>
      <p className="rounded-md border border-teal/30 bg-teal/5 px-4 py-3 text-sm leading-6">
        Security changes require your current password and a recent sign in. Enabling MFA requires
        an authenticator code. Replacing recovery codes or disabling MFA also requires a fresh
        second factor.{" "}
        <Link
          to="/login"
          search={{ reauthenticate: true }}
          className="font-medium text-teal-strong underline underline-offset-4"
        >
          Sign in again
        </Link>{" "}
        if needed.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!status.enabled && !setup && (
        <section className="max-w-xl">
          <h2 className="text-lg font-semibold">Set up an authenticator</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Your authenticator can work offline. The account is protected only after you confirm a
            generated code.
          </p>
          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void manage("enable");
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="setup-password">Current password</Label>
              <Input
                id="setup-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </div>
            <Button disabled={busy} type="submit">
              {busy ? "Preparing…" : "Set up authenticator"}
            </Button>
          </form>
        </section>
      )}
      {setup && (
        <section className="max-w-2xl space-y-5 rounded-lg border border-border bg-background p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Finish authenticator setup</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Add an account in your authenticator app using this setup key. Keep it private. FAIP
            does not save it in browser storage.
          </p>
          <div className="space-y-2">
            <Label htmlFor="authenticator-key">Authenticator setup key</Label>
            <Input
              id="authenticator-key"
              readOnly
              value={new URL(setup.totpURI).searchParams.get("secret") ?? ""}
              className="font-mono text-sm"
              autoComplete="off"
              spellCheck={false}
              onFocus={(event) => event.currentTarget.select()}
            />
          </div>
          <RecoveryCodes codes={setup.backupCodes} />
          <label className="flex items-start gap-3 text-sm leading-6">
            <input
              type="checkbox"
              className="mt-1"
              checked={saved}
              onChange={(event) => setSaved(event.target.checked)}
            />
            I stored these recovery codes safely outside this browser.
          </label>
          {saved ? (
            <MfaChallenge
              allowRecovery={false}
              onSuccess={async () => {
                setSetup(null);
                setSaved(false);
                await refresh();
              }}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              Save your recovery codes before verifying your authenticator.
            </p>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              setSetup(null);
              setSaved(false);
            }}
          >
            Hide setup details
          </Button>
        </section>
      )}
      {disabledConfirmed && (
        <p role="status" className="text-sm">
          MFA was disabled.{" "}
          <Link to="/login" className="underline">
            Sign in again
          </Link>
          .
        </p>
      )}
      {status.enabled && !disabledConfirmed && (
        <>
          <section className="max-w-xl">
            <h2 className="text-lg font-semibold">Verify a sensitive session</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Enter your authenticator code or use one saved recovery code. The server verifies the
              result; this page cannot grant platform permissions.
            </p>
            <MfaChallenge onSuccess={refresh} />
          </section>
          <section className="max-w-xl border-t border-border pt-6">
            <h2 className="text-lg font-semibold">Recovery and revocation</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              New recovery codes replace the old set. Disabling MFA signs out every session, and
              platform access remains blocked until MFA is enrolled again.
            </p>
            <div className="mt-5 space-y-2">
              <Label htmlFor="manage-password">Current password</Label>
              <Input
                id="manage-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                maxLength={128}
              />
            </div>
            <Button
              className="mt-4"
              variant="outline"
              disabled={busy || !password}
              onClick={() => setDialog("replace")}
            >
              {busy ? "Working…" : "Replace recovery codes"}
            </Button>
            {codes.length > 0 && (
              <div className="mt-5 space-y-3">
                <RecoveryCodes codes={codes} />
                <Button variant="outline" onClick={() => setCodes([])}>
                  I stored these codes: hide them
                </Button>
              </div>
            )}
            <label className="mt-6 flex items-start gap-3 text-sm leading-6">
              <input
                className="mt-1"
                type="checkbox"
                checked={confirmDisable}
                onChange={(event) => setConfirmDisable(event.target.checked)}
              />
              I understand that disabling MFA signs me out everywhere and removes platform reporting
              access.
            </label>
            <Button
              className="mt-3"
              variant="destructive"
              disabled={busy || !password || !confirmDisable}
              onClick={() => setDialog("disable")}
            >
              Disable MFA and sign out
            </Button>
          </section>
        </>
      )}
      <Dialog open={dialog !== null} onOpenChange={(open) => !busy && !open && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "replace" ? "Replace recovery codes?" : "Disable MFA?"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "replace"
                ? "Your current recovery codes will stop working when new codes are created. Save the new codes securely."
                : "Disabling MFA signs out all sessions and removes platform reporting access."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>
              Keep current security
            </Button>
            <Button
              disabled={busy}
              variant={dialog === "disable" ? "destructive" : "default"}
              onClick={() => {
                const action = dialog === "replace" ? "generate-backup-codes" : "disable";
                setDialog(null);
                void manage(action);
              }}
            >
              {dialog === "replace" ? "Confirm replacement" : "Confirm disabling MFA"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="flex flex-wrap gap-5 border-t border-border pt-6 text-sm">
        <Link to="/app" className="font-medium text-teal-strong">
          Return to workspaces
        </Link>
        {status.platformAdministrator && (
          <Link to="/admin" className="font-medium text-teal-strong">
            Open platform control room
          </Link>
        )}
      </div>
    </div>
  );
}
function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-md border border-border bg-surface-alt p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        Save your recovery codes
      </h3>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        Store these offline or in an approved password manager. Each code works once. These codes
        are not kept after you leave this page.
      </p>
      <ul aria-label="Recovery codes" className="mt-3 grid gap-2 font-mono text-sm sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code} className="break-all">
            {code}
          </li>
        ))}
      </ul>
    </div>
  );
}
