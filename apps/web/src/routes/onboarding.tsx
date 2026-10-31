import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Building2, CheckCircle2, FlaskConical, User } from "lucide-react";
import { Logo, LogoLink } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { PlanSelector, DEFAULT_PLAN_CHOICE } from "@/components/plan-selection";
import { cn } from "@/lib/utils";
import {
  getCurrentUser,
  updateCurrentUser,
  signOut,
  type FaipPlanChoice,
  type FaipRole,
  type FaipUser,
} from "@/lib/mock-auth";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Set Up Your Workspace — FAIP" },
      {
        name: "description",
        content: "Set up your FAIP workspace: personal details, role, usage, workspace and plan.",
      },
      { property: "og:title", content: "Set Up Your Workspace — FAIP" },
      {
        property: "og:description",
        content: "Set up your FAIP workspace: personal details, role, usage, workspace and plan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OnboardingScreen,
});

const STEPS = ["Personal Information", "Role", "Usage", "Workspace", "Plan", "Welcome"] as const;

const USAGE_OPTIONS = [
  "Hydrate risk assessments",
  "Shutdown & restart analysis",
  "Pipeline asset management",
  "Scenario comparison",
  "Technical reporting",
  "Exploration & research",
];

const ROLE_CARDS: { role: FaipRole; icon: typeof User; title: string; body: string }[] = [
  {
    role: "individual-engineer",
    icon: User,
    title: "Individual Engineer",
    body: "Running assessments on your own assets or projects.",
  },
  {
    role: "researcher",
    icon: FlaskConical,
    title: "Researcher",
    body: "Scenario exploration, study and documentation.",
  },
  {
    role: "organisation",
    icon: Building2,
    title: "Organisation",
    body: "Managing a company workspace for an engineering team.",
  },
];

interface Draft {
  firstName: string;
  lastName: string;
  jobTitle: string;
  role: FaipRole;
  usage: string[];
  workspaceName: string;
  plan: FaipPlanChoice;
}

function OnboardingScreen() {
  const navigate = useNavigate();
  const [user, setUser] = useState<FaipUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>({
    firstName: "",
    lastName: "",
    jobTitle: "",
    role: "individual-engineer",
    usage: [],
    workspaceName: "",
    plan: DEFAULT_PLAN_CHOICE,
  });

  useEffect(() => {
    const current = getCurrentUser();
    if (!current) {
      void navigate({ to: "/signup" });
      return;
    }
    setUser(current);
    setDraft((d) => ({
      ...d,
      firstName: current.firstName || d.firstName,
      lastName: current.lastName || d.lastName,
      jobTitle: current.jobTitle || d.jobTitle,
      role: current.role,
      workspaceName: current.workspaceName || (current.companyName ?? ""),
      plan: current.plan ?? d.plan,
    }));
    setChecked(true);
  }, [navigate]);

  const stepError = useMemo(() => {
    if (step === 0) {
      if (!draft.firstName.trim() || !draft.lastName.trim())
        return "First and last name are required.";
      if (!draft.jobTitle.trim()) return "Job title is required.";
    }
    if (step === 2 && draft.usage.length === 0) return "Select at least one area of use.";
    if (step === 3 && !draft.workspaceName.trim()) return "Give your workspace a name.";
    return null;
  }, [step, draft]);

  function next() {
    if (stepError) return;
    if (step === 4) {
      // Persist everything when leaving the plan step.
      const updated = updateCurrentUser({
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        jobTitle: draft.jobTitle.trim(),
        role: draft.role,
        usage: draft.usage,
        workspaceName: draft.workspaceName.trim(),
        plan: draft.plan,
        onboarded: true,
      });
      setUser(updated);
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function finish() {
    void navigate({ to: "/app" });
  }

  function leave() {
    signOut();
    void navigate({ to: "/" });
  }

  if (!checked || !user) return null;

  const isWelcome = step === STEPS.length - 1;

  return (
    <div className="flex min-h-svh flex-col bg-surface-alt">
      {/* Header */}
      <header className="flex h-16 items-center justify-between border-b border-border bg-background px-4 sm:px-8">
        <LogoLink size="sm" />
        <div className="flex items-center gap-4">
          <span className="hidden font-mono text-xs uppercase tracking-widest text-muted-foreground sm:inline">
            Step {step + 1} of {STEPS.length}
          </span>
          <button
            type="button"
            onClick={leave}
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Exit setup
          </button>
        </div>
      </header>

      {/* Progress bar */}
      <div className="h-1 bg-border">
        <div
          className="h-full bg-teal transition-all duration-500"
          style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          aria-hidden="true"
        />
      </div>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-2xl">
          {!isWelcome && (
            <nav
              aria-label="Onboarding steps"
              className="mb-8 hidden flex-wrap gap-x-6 gap-y-2 sm:flex"
            >
              {STEPS.slice(0, -1).map((label, i) => (
                <span
                  key={label}
                  className={cn(
                    "font-mono text-[11px] uppercase tracking-widest",
                    i < step
                      ? "text-teal-strong"
                      : i === step
                        ? "text-foreground"
                        : "text-muted-foreground/50",
                  )}
                >
                  {i < step ? "✓ " : `${String(i + 1).padStart(2, "0")} `}
                  {label}
                </span>
              ))}
            </nav>
          )}

          {/* Step 1 — Personal information */}
          {step === 0 && (
            <section>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Personal information
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Used across your workspace and technical reports.
              </p>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ob-first">First name</Label>
                  <Input
                    id="ob-first"
                    value={draft.firstName}
                    onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-last">Last name</Label>
                  <Input
                    id="ob-last"
                    value={draft.lastName}
                    onChange={(e) => setDraft({ ...draft, lastName: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ob-title">Job title</Label>
                  <Input
                    id="ob-title"
                    placeholder="e.g. Flow Assurance Engineer"
                    value={draft.jobTitle}
                    onChange={(e) => setDraft({ ...draft, jobTitle: e.target.value })}
                  />
                </div>
              </div>
            </section>
          )}

          {/* Step 2 — Role */}
          {step === 1 && (
            <section>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">Your role</h1>
              <p className="mt-2 text-sm text-muted-foreground">How will you primarily use FAIP?</p>
              <div className="mt-8 space-y-3">
                {ROLE_CARDS.map((option) => (
                  <button
                    key={option.role}
                    type="button"
                    onClick={() => setDraft({ ...draft, role: option.role })}
                    aria-pressed={draft.role === option.role}
                    className={cn(
                      "flex w-full items-start gap-4 rounded-xl border bg-background p-4 text-left transition-all",
                      draft.role === option.role
                        ? "border-teal bg-teal-soft/40 ring-2 ring-teal/30"
                        : "border-border hover:border-teal/50",
                    )}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-soft text-teal-strong">
                      <option.icon className="h-5 w-5" strokeWidth={1.8} />
                    </span>
                    <span>
                      <span className="block font-medium text-foreground">{option.title}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {option.body}
                      </span>
                    </span>
                    <CheckCircle2
                      className={cn(
                        "ml-auto mt-1 h-5 w-5",
                        draft.role === option.role ? "text-teal" : "text-border",
                      )}
                      strokeWidth={1.8}
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Step 3 — Usage */}
          {step === 2 && (
            <section>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Areas of use
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Select everything that applies — this tailors your workspace.
              </p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {USAGE_OPTIONS.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border bg-background p-4 text-sm transition-colors",
                      draft.usage.includes(option)
                        ? "border-teal bg-teal-soft/40"
                        : "border-border hover:border-teal/40",
                    )}
                  >
                    <Checkbox
                      checked={draft.usage.includes(option)}
                      onCheckedChange={(v) =>
                        setDraft({
                          ...draft,
                          usage: v
                            ? [...draft.usage, option]
                            : draft.usage.filter((u) => u !== option),
                        })
                      }
                    />
                    {option}
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Step 4 — Workspace */}
          {step === 3 && (
            <section>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Your workspace
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {draft.role === "organisation"
                  ? "Name the workspace for your organisation."
                  : "Name your personal workspace. You can invite collaborators later on a team plan."}
              </p>
              <div className="mt-8 space-y-1.5">
                <Label htmlFor="ob-workspace">Workspace name</Label>
                <Input
                  id="ob-workspace"
                  placeholder={
                    draft.role === "organisation"
                      ? "e.g. Atlantic Flow Group"
                      : "e.g. Daniel's Flow Lab"
                  }
                  value={draft.workspaceName}
                  onChange={(e) => setDraft({ ...draft, workspaceName: e.target.value })}
                />
              </div>
              <div className="mt-4 rounded-xl border border-border bg-background p-4 text-xs leading-relaxed text-muted-foreground">
                <Logo size="sm" /> appears as a preview above — the workspace name is shown in the
                app sidebar in the demonstration workspace.
              </div>
            </section>
          )}

          {/* Step 5 — Plan */}
          {step === 4 && (
            <section>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Choose your plan
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Illustrative pricing — you can change this later from the workspace settings.
              </p>
              <div className="mt-8">
                <PlanSelector
                  value={draft.plan}
                  onChange={(plan) => setDraft({ ...draft, plan })}
                />
              </div>
            </section>
          )}

          {/* Step 6 — Welcome */}
          {isWelcome && (
            <section className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-soft">
                <CheckCircle2 className="h-7 w-7 text-teal-strong" strokeWidth={1.8} />
              </span>
              <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">
                You're all set, {draft.firstName}.
              </h1>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                Your workspace{" "}
                <span className="font-medium text-foreground">{draft.workspaceName}</span> is ready
                on the <span className="font-medium text-foreground">{draft.plan.plan}</span> plan
                {draft.plan.plan === "Professional Team" ? ` · ${draft.plan.seats} seats` : ""}
                {draft.plan.plan === "Enterprise"
                  ? " — our team will contact you to scope the rollout"
                  : ""}
                .
              </p>
              <dl className="mx-auto mt-8 max-w-sm divide-y divide-border rounded-xl border border-border bg-background text-left text-sm">
                <div className="flex justify-between px-5 py-3">
                  <dt className="text-muted-foreground">Workspace</dt>
                  <dd className="font-medium text-foreground">{draft.workspaceName}</dd>
                </div>
                <div className="flex justify-between px-5 py-3">
                  <dt className="text-muted-foreground">Role</dt>
                  <dd className="font-medium capitalize text-foreground">
                    {draft.role.replace("-", " ")}
                  </dd>
                </div>
                <div className="flex justify-between px-5 py-3">
                  <dt className="text-muted-foreground">Plan</dt>
                  <dd className="font-medium text-foreground">{draft.plan.plan}</dd>
                </div>
              </dl>
              <Button size="lg" className="mt-8" onClick={finish}>
                Go to Workspace
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <p className="mt-4 text-[11px] text-muted-foreground">
                Prototype note — the workspace currently contains demonstration data.
              </p>
            </section>
          )}

          {/* Navigation */}
          {!isWelcome && (
            <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep((s) => Math.max(s - 1, 0))}
                disabled={step === 0}
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Back
              </Button>
              <div>
                {stepError && <p className="mr-4 inline text-xs text-destructive">{stepError}</p>}
                <Button type="button" onClick={next}>
                  {step === 4 ? "Create Workspace" : "Continue"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {!isWelcome && step === 0 && (
            <p className="mt-4 text-center text-xs text-muted-foreground">
              Signed in as {user.email} ·{" "}
              <Link to="/login" className="text-teal-strong hover:underline" onClick={leave}>
                Not you? Switch account
              </Link>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
