import { redirectAuthenticatedUser } from "@/lib/auth-routing";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthenticationError, authRequest } from "@/lib/auth-client";

export const Route = createFileRoute("/verify-email")({
  beforeLoad: redirectAuthenticatedUser,
  head: () => ({
    meta: [{ title: "Email Verification: FAIP" }, { name: "referrer", content: "no-referrer" }],
  }),
  component: Verification,
});

function Verification() {
  const [email, setEmail] = useState("");
  const navigate = Route.useNavigate();
  const [code, setCode] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const codeInput = useRef<HTMLInputElement>(null);
  const success = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);

  useEffect(() => {
    const stored = sessionStorage.getItem("faip.verificationEmail");
    if (stored) {
      setEmail(stored);
      setDeadline(Date.now() + 60_000);
      setStatus(
        "If this address can be verified, check your inbox and spam folder for a six digit code. If you already have an account, sign in or reset your password.",
      );
    }
  }, []);

  useEffect(() => {
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);

  useEffect(() => {
    if (verified) success.current?.focus();
    else if (email) codeInput.current?.focus();
  }, [email, verified]);

  useEffect(() => {
    if (!verified) return;
    const timer = window.setTimeout(() => void navigate({ to: "/login" }), 2200);
    return () => window.clearTimeout(timer);
  }, [verified, navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const resend = action === "resend";
    const destination = email || String(data.get("email")).trim().toLowerCase();
    if (!email) {
      const emailInput = event.currentTarget.elements.namedItem("email") as HTMLInputElement;
      if (!destination || !emailInput.validity.valid) {
        setError(!destination ? "Enter your email address." : "Enter a valid email address.");
        return;
      }
    }
    if (!email && !resend) {
      setEmail(destination);
      setError("");
      return;
    }
    if ((!resend && !/^\d{6}$/.test(code)) || (resend && seconds > 0)) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (resend) {
        await authRequest("/send-verification-email", { email: destination });
        setEmail(destination);
        setCode("");
        setDeadline(Date.now() + 60_000);
        setStatus(
          "Code requested. Check your inbox and spam folder. If no code arrives, try again when the countdown ends.",
        );
        codeInput.current?.focus();
      } else {
        const result = await authRequest("/verify-email-code", { email, code });
        if (result["status"] !== true) {
          throw new AuthenticationError(
            "We could not confirm the verification response. It may already have completed. Try signing in first; if sign-in says your email is unverified, return here and request a new code.",
            "INVALID_RESPONSE",
          );
        }
        sessionStorage.removeItem("faip.verificationEmail");
        setCode("");
        setVerified(true);
      }
    } catch (cause) {
      setError(cause instanceof AuthenticationError ? cause.message : "Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const [local = "", domain = ""] = email.split("@");
  return (
    <AuthShell mode="verify">
      <div className="auth-form-heading">
        <h1 ref={success} tabIndex={-1}>
          {verified ? "Email verified" : "Verify your email"}
        </h1>
        <p>
          {verified
            ? "Sign in to continue setting up your engineering workspace."
            : email
              ? `Enter the six digit verification code for ${local.slice(0, 1)}•••@${domain}.`
              : "Enter your registered email to use an existing code or request a new one."}
        </p>
      </div>
      {verified ? (
        <Button asChild className="auth-action mt-6 w-full">
          <Link to="/login">Sign in</Link>
        </Button>
      ) : (
        <>
          <form className="mt-6 space-y-3" method="post" onSubmit={submit} noValidate>
            {status && (
              <p role="status" className="text-sm text-muted-foreground">
                {status}
              </p>
            )}
            {error && (
              <p id="verification-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {email ? (
              <>
                <Label htmlFor="verification-code">Six digit code</Label>
                <Input
                  ref={codeInput}
                  key="code"
                  id="verification-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  aria-describedby={error ? "verification-error" : undefined}
                  aria-invalid={!!error}
                  className="tracking-[0.35em]"
                />
                <Button type="submit" disabled={busy || code.length !== 6} className="w-full">
                  {busy ? "Please wait…" : "Verify email"}
                </Button>
              </>
            ) : (
              <>
                <Label htmlFor="verification-email">Email address</Label>
                <Input
                  key="email"
                  id="verification-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  aria-describedby={error ? "verification-error" : undefined}
                  aria-invalid={!!error}
                  required
                />
                <Button type="submit" className="w-full" disabled={busy}>
                  Enter existing code
                </Button>
              </>
            )}
            <Button
              type="submit"
              value="resend"
              variant="outline"
              disabled={busy || seconds > 0}
              className="w-full"
            >
              {email
                ? seconds > 0
                  ? `Resend code in ${seconds}s`
                  : "Resend code"
                : "Request code"}
            </Button>
          </form>
          <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm">
            <Link
              to="/signup"
              className="underline"
              onClick={() => sessionStorage.removeItem("faip.verificationEmail")}
            >
              Return to registration
            </Link>
            <Link to="/login" className="underline">
              Sign in
            </Link>
            <Link to="/forgot-password" className="underline">
              Reset password
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
