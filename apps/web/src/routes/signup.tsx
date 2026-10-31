import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, ArrowRight, Building2, FlaskConical, User } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { MockAuthError, getCurrentUser, signUp, type FaipRole } from "@/lib/mock-auth";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create Account — FAIP" },
      {
        name: "description",
        content: "Create a FAIP account as an individual engineer, researcher or organisation.",
      },
      { property: "og:title", content: "Create Account — FAIP" },
      {
        property: "og:description",
        content: "Create a FAIP account as an individual engineer, researcher or organisation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SignupScreen,
});

const ROLE_OPTIONS: {
  role: FaipRole;
  icon: typeof User;
  title: string;
  body: string;
  orgOnly?: boolean;
}[] = [
  {
    role: "individual-engineer",
    icon: User,
    title: "Individual Engineer",
    body: "Practising engineer running assessments on your own assets or projects.",
  },
  {
    role: "researcher",
    icon: FlaskConical,
    title: "Researcher",
    body: "Academic or research use — scenario exploration and documentation.",
  },
  {
    role: "organisation",
    icon: Building2,
    title: "Organisation",
    body: "Register a company workspace for a team — continues with organisation registration.",
    orgOnly: true,
  },
];

function SignupScreen() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<FaipRole | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getCurrentUser()) void navigate({ to: "/app" });
  }, [navigate]);

  function chooseRole(next: FaipRole) {
    if (next === "organisation") {
      void navigate({ to: "/register-company" });
      return;
    }
    setRole(next);
    setError(null);
    setStep(2);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!role) return;
    setError(null);
    setBusy(true);
    try {
      signUp({ firstName, lastName, email, password, role });
      void navigate({ to: "/onboarding" });
    } catch (err) {
      setError(err instanceof MockAuthError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (step === 1) {
    return (
      <AuthShell
        footer={
          <>
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-teal-strong hover:underline">
              Sign in
            </Link>
          </>
        }
      >
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Create your FAIP account
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          First, tell us how you plan to use the platform.
        </p>

        <div className="mt-8 space-y-3">
          {ROLE_OPTIONS.map((option) => (
            <button
              key={option.role}
              type="button"
              onClick={() => chooseRole(option.role)}
              className={cn(
                "group flex w-full items-start gap-4 rounded-xl border border-border bg-background p-4 text-left transition-all",
                "hover:border-teal/60 hover:bg-teal-soft/30",
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-soft text-teal-strong">
                <option.icon className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span>
                <span className="block font-medium text-foreground">{option.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {option.body}
                </span>
              </span>
              <ArrowRight className="mt-2 ml-auto h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-teal-strong hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <button
        type="button"
        onClick={() => setStep(1)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">Your details</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Registering as{" "}
        <span className="font-medium text-foreground">
          {ROLE_OPTIONS.find((r) => r.role === role)?.title}
        </span>
        . Next, a short onboarding sets up your workspace and plan.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lastName">Last name</Label>
            <Input
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
            />
          </div>
        </div>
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
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
          />
          <p className="text-xs text-muted-foreground">At least 8 characters.</p>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Creating account…" : "Create Account"}
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Prototype build — accounts live only in this browser.
        </p>
      </form>
    </AuthShell>
  );
}
