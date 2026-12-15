import { redirectAuthenticatedUser } from "@/lib/auth-routing";
import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PasswordGuidance } from "@/components/auth/PasswordGuidance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthenticationError, signUp } from "@/lib/auth-client";
import { getPendingInvitation } from "@/lib/pending-invitation";
export const Route = createFileRoute("/signup")({
  beforeLoad: redirectAuthenticatedUser,
  validateSearch: (input: Record<string, unknown>): { type?: "company" } =>
    input["type"] === "company" ? { type: "company" } : {},
  head: () => ({ meta: [{ title: "Create Account — FAIP" }] }),
  component: SignupScreen,
});
type SignupFieldErrors = {
  name?: string;
  email?: string;
  password?: string;
  confirmation?: string;
  privacy?: string;
};

function SignupScreen() {
  const [error, setError] = useState("");
  const [existingEmail, setExistingEmail] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SignupFieldErrors>({});
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const mismatch = confirmation.length > 0 && password !== confirmation;
  const [accountType, setAccountType] = useState<"individual" | "company" | null>(null);
  const [invited, setInvited] = useState(false);
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setChecking(true);
    setError("");
    void getPendingInvitation()
      .then((pending) => {
        if (!active) return;
        setInvited(pending.pending);
        let remembered: string | null = null;
        try {
          remembered = sessionStorage.getItem("faip.registrationType");
        } catch {
          /* Optional draft hint. */
        }
        const type = new URLSearchParams(window.location.search).get("type");
        setAccountType(
          pending.pending || type === "company"
            ? "company"
            : remembered === "individual" || remembered === "company"
              ? remembered
              : null,
        );
      })
      .catch(() => {
        if (active)
          setError("Unable to check registration context. Please retry before continuing.");
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);
  function choose(type: "individual" | "company") {
    setAccountType(type);
    try {
      sessionStorage.setItem("faip.registrationType", type);
    } catch {
      /* Persisted at signup. */
    }
  }
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const navigate = Route.useNavigate();
  if (checking || (!accountType && error))
    return (
      <AuthShell>
        <h1 className="text-2xl font-semibold">Create your account</h1>
        {checking ? (
          <p role="status" className="mt-4">
            Checking registration context...
          </p>
        ) : (
          <>
            <p role="alert" className="mt-4">
              {error}
            </p>
            <Button className="mt-4" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </Button>
          </>
        )}
      </AuthShell>
    );
  if (!accountType)
    return (
      <AuthShell
        footer={
          <Link to="/login">
            Already registered? Sign in to create or join a company workspace.
          </Link>
        }
      >
        <div className="auth-form-heading">
          <h1>Choose your account type</h1>
          <p>Start with your own workspace or create a workspace for your company.</p>
        </div>
        <div className="mt-6 grid gap-4">
          <Button
            variant="outline"
            className="h-auto whitespace-normal p-5 text-left"
            onClick={() => choose("individual")}
          >
            Individual - your personal engineering workspace
          </Button>
          <Button
            variant="outline"
            className="h-auto whitespace-normal p-5 text-left"
            onClick={() => choose("company")}
          >
            Company - create a workspace for your team
          </Button>
        </div>
      </AuthShell>
    );
  return (
    <AuthShell
      footer={
        <>
          Already registered? Sign in to create or join a company workspace.{" "}
          <Link to="/login" className="font-medium text-teal-strong">
            Sign in
          </Link>
        </>
      }
    >
      <div className="auth-form-heading">
        <h1>Create your account</h1>
        <p>
          {invited
            ? "Company registration / join your invited team"
            : accountType === "company"
              ? "Company registration / set up your company after verification"
              : "Individual registration / your personal workspace is created after sign-in"}
        </p>
        {!invited && (
          <button
            type="button"
            className="mt-3 text-sm underline"
            onClick={() => setAccountType(null)}
          >
            Change account type
          </button>
        )}
      </div>
      <form
        method="post"
        noValidate
        className="mt-6 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending.current) return;
          const form = new FormData(event.currentTarget);
          setError("");
          setExistingEmail(false);
          const name = String(form.get("name") ?? "").trim();
          const emailInput = event.currentTarget.elements.namedItem("email") as HTMLInputElement;
          const errors: SignupFieldErrors = {};
          if (!name) errors.name = "Enter your full name.";
          if (!emailInput.value.trim()) errors.email = "Enter your email address.";
          else if (!emailInput.validity.valid) errors.email = "Enter a valid email address.";
          if (password.length < 12 || password.length > 128)
            errors.password = "Use 12 to 128 characters.";
          if (!confirmation) errors.confirmation = "Confirm your password.";
          else if (password !== confirmation) errors.confirmation = "Passwords do not match.";
          if (form.get("privacyAccepted") !== "on")
            errors.privacy = "Please agree to the Privacy Policy.";
          setFieldErrors(errors);
          if (Object.keys(errors).length) return;
          pending.current = true;
          setBusy(true);
          try {
            await signUp({
              fullName: String(form.get("name") ?? ""),
              email: String(form.get("email") ?? ""),
              privacyAccepted: form.get("privacyAccepted") === "on",
              password: String(form.get("password") ?? ""),
              persona: accountType === "company" ? "organisation" : "individual-engineer",
              onboardingKind: invited
                ? "existing-project"
                : accountType === "company"
                  ? "new-company"
                  : "individual",
            });
            try {
              sessionStorage.setItem(
                "faip.verificationEmail",
                String(form.get("email")).trim().toLowerCase(),
              );
              sessionStorage.setItem("faip.registrationType", accountType);
            } catch {
              /* Verification supports entering the registered email directly. */
            }
            await navigate({ to: "/verify-email" });
          } catch (cause) {
            setExistingEmail(
              cause instanceof AuthenticationError && cause.code === "EMAIL_ALREADY_REGISTERED",
            );
            setError(
              cause instanceof AuthenticationError
                ? cause.message
                : "Unable to register. Try again.",
            );
          } finally {
            pending.current = false;
            setBusy(false);
          }
        }}
      >
        {error && (
          <div role="alert" className="text-sm text-destructive">
            <p>{error}</p>
            {existingEmail && (
              <p className="mt-2">
                <Link to="/login" className="underline">
                  Sign in
                </Link>
                {" or "}
                <Link to="/forgot-password" className="underline">
                  reset your password
                </Link>
                . If you have not verified your email,{" "}
                <Link to="/verify-email" className="underline">
                  request a verification code
                </Link>
                .
              </p>
            )}
          </div>
        )}
        {Object.values(fieldErrors).some(Boolean) && (
          <p role="alert" className="text-sm text-destructive">
            Check the highlighted fields below.
          </p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="signup-name">Full name</Label>
          <Input
            id="signup-name"
            name="name"
            autoComplete="name"
            maxLength={200}
            required
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? "signup-name-error" : undefined}
          />
          {fieldErrors.name && (
            <p id="signup-name-error" className="text-sm text-destructive">
              {fieldErrors.name}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-email">Email address</Label>
          <Input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={320}
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
            required
          />
          {fieldErrors.email && (
            <p id="signup-email-error" className="text-sm text-destructive">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-password">Password</Label>
          <PasswordInput
            id="signup-password"
            name="password"
            visibilityLabel="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors((errors) => {
                const next = { ...errors };
                delete next.password;
                delete next.confirmation;
                return next;
              });
            }}
            aria-invalid={!!fieldErrors.password}
            aria-describedby={[
              "signup-password-hint",
              password && "signup-password-guidance",
              fieldErrors.password && "signup-password-error",
            ]
              .filter(Boolean)
              .join(" ")}
            required
          />
          <p id="signup-password-hint" className="text-xs text-muted-foreground">
            Use 12 to 128 characters. A long, unique password is recommended.
          </p>
          <PasswordGuidance password={password} id="signup-password-guidance" />
          {fieldErrors.password && (
            <p id="signup-password-error" className="text-sm text-destructive">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-confirm-password">Confirm password</Label>
          <PasswordInput
            id="signup-confirm-password"
            name="confirmPassword"
            visibilityLabel="confirm password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
              setFieldErrors((errors) => {
                const next = { ...errors };
                delete next.confirmation;
                return next;
              });
            }}
            aria-invalid={!!fieldErrors.confirmation || mismatch}
            aria-describedby={
              fieldErrors.confirmation || mismatch ? "signup-confirm-error" : undefined
            }
            required
          />
          {(fieldErrors.confirmation || mismatch) && (
            <p id="signup-confirm-error" className="text-sm text-destructive">
              {fieldErrors.confirmation || "Passwords do not match."}
            </p>
          )}
        </div>
        <div className="flex items-start gap-2">
          <input
            id="privacy-accepted"
            name="privacyAccepted"
            type="checkbox"
            required
            aria-invalid={!!fieldErrors.privacy}
            aria-describedby={fieldErrors.privacy ? "signup-privacy-error" : undefined}
            className="mt-0.5"
          />
          <Label htmlFor="privacy-accepted">
            I agree to the{" "}
            <a className="underline" href="/privacy-policy" target="_blank" rel="noopener">
              Privacy Policy
            </a>
            .
          </Label>
        </div>
        {fieldErrors.privacy && (
          <p id="signup-privacy-error" className="text-sm text-destructive">
            {fieldErrors.privacy}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating account…" : "Register"}
          {!busy && <ArrowRight aria-hidden="true" />}
        </Button>
      </form>
    </AuthShell>
  );
}
