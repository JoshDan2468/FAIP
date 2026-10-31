import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PlanSelector,
  DEFAULT_PLAN_CHOICE,
  clampSeats,
  MIN_TEAM_SEATS,
} from "@/components/plan-selection";
import { MockAuthError, getCurrentUser, signUp, type FaipPlanChoice } from "@/lib/mock-auth";

export const Route = createFileRoute("/register-company")({
  head: () => ({
    meta: [
      { title: "Register Your Organisation — FAIP" },
      {
        name: "description",
        content:
          "Register your organisation for FAIP: company profile, administrator, team size and plan.",
      },
      { property: "og:title", content: "Register Your Organisation — FAIP" },
      {
        property: "og:description",
        content:
          "Register your organisation for FAIP: company profile, administrator, team size and plan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RegisterCompanyScreen,
});

const INDUSTRIES = [
  "Oil & Gas Operator",
  "Engineering Consultancy",
  "EPC / Contractor",
  "Research & Academia",
  "Other",
];
const COMPANY_SIZES = ["1–10", "11–50", "51–200", "201–1,000", "1,000+"];
const TEAM_SIZES = ["2–5 engineers", "6–15 engineers", "16–30 engineers", "31+ engineers"];

function RegisterCompanyScreen() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [industry, setIndustry] = useState<string>("");
  const [country, setCountry] = useState("");
  const [companySize, setCompanySize] = useState<string>("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [teamSize, setTeamSize] = useState<string>("");
  const [plan, setPlan] = useState<FaipPlanChoice>({ ...DEFAULT_PLAN_CHOICE, plan: "Enterprise" });

  useEffect(() => {
    if (getCurrentUser()) void navigate({ to: "/app" });
  }, [navigate]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!companyName.trim() || !industry || !country.trim() || !companySize) {
      setError("Complete the company profile section.");
      return;
    }
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !password) {
      setError("Complete the administrator details.");
      return;
    }
    if (!teamSize) {
      setError("Select your engineering team size.");
      return;
    }
    setBusy(true);
    try {
      signUp({
        firstName,
        lastName,
        email,
        password,
        role: "organisation",
        companyName: companyName.trim(),
      });
      // Persist the registration context for onboarding via the fresh session.
      const { updateCurrentUser } = await_import_shim();
      updateCurrentUser({
        organisation: companyName.trim(),
        workspaceName: companyName.trim(),
        teamSize: parseTeamSize(teamSize),
        plan,
        onboarded: true,
      });
      void navigate({ to: "/app" });
    } catch (err) {
      setError(err instanceof MockAuthError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function parseTeamSize(label: string): number {
    const n = parseInt(label, 10);
    return Number.isFinite(n) ? clampSeats(Math.max(n, MIN_TEAM_SEATS)) : MIN_TEAM_SEATS;
  }

  return (
    <div className="min-h-svh bg-surface-alt">
      <div className="flex h-16 items-center border-b border-border bg-background px-4 sm:px-6">
        <LogoLink size="sm" />
      </div>

      <form onSubmit={submit} className="mx-auto max-w-3xl px-4 py-10 sm:px-8">
        <button
          type="button"
          onClick={() => void navigate({ to: "/signup" })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to account types
        </button>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
          Register your organisation
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Set up a company workspace with an administrator account. Team members are invited after
          registration.
        </p>

        {error && (
          <Alert variant="destructive" className="mt-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Company profile */}
        <fieldset className="mt-10 rounded-xl border border-border bg-background p-6 sm:p-8">
          <legend className="px-2 font-mono text-xs uppercase tracking-widest text-teal-strong">
            01 · Company profile
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="co-name">Company name</Label>
              <Input
                id="co-name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Delta Marine Engineering"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-industry">Industry</Label>
              <Select value={industry} onValueChange={setIndustry}>
                <SelectTrigger id="co-industry">
                  <SelectValue placeholder="Select industry" />
                </SelectTrigger>
                <SelectContent>
                  {INDUSTRIES.map((i) => (
                    <SelectItem key={i} value={i}>
                      {i}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-country">Country</Label>
              <Input
                id="co-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Nigeria"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="co-size">Company size</Label>
              <Select value={companySize} onValueChange={setCompanySize}>
                <SelectTrigger id="co-size">
                  <SelectValue placeholder="Select size" />
                </SelectTrigger>
                <SelectContent>
                  {COMPANY_SIZES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s} people
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </fieldset>

        {/* Administrator */}
        <fieldset className="mt-6 rounded-xl border border-border bg-background p-6 sm:p-8">
          <legend className="px-2 font-mono text-xs uppercase tracking-widest text-teal-strong">
            02 · Administrator
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ad-first">First name</Label>
              <Input
                id="ad-first"
                autoComplete="given-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-last">Last name</Label>
              <Input
                id="ad-last"
                autoComplete="family-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-email">Work email</Label>
              <Input
                id="ad-email"
                type="email"
                autoComplete="email"
                placeholder="admin@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ad-password">Password</Label>
              <Input
                id="ad-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            The administrator manages members, roles and the subscription.
          </p>
        </fieldset>

        {/* Team size */}
        <fieldset className="mt-6 rounded-xl border border-border bg-background p-6 sm:p-8">
          <legend className="px-2 font-mono text-xs uppercase tracking-widest text-teal-strong">
            03 · Team size
          </legend>
          <div className="grid gap-3 sm:grid-cols-4">
            {TEAM_SIZES.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTeamSize(option)}
                aria-pressed={teamSize === option}
                className={
                  "rounded-xl border p-4 text-center text-sm transition-all " +
                  (teamSize === option
                    ? "border-teal bg-teal-soft/40 font-medium text-foreground ring-2 ring-teal/30"
                    : "border-border bg-background text-muted-foreground hover:border-teal/40")
                }
              >
                {option}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Professional Team plans start at {MIN_TEAM_SEATS} seats; Enterprise is scoped with our
            team.
          </p>
        </fieldset>

        {/* Plan */}
        <fieldset className="mt-6 rounded-xl border border-border bg-background p-6 sm:p-8">
          <legend className="px-2 font-mono text-xs uppercase tracking-widest text-teal-strong">
            04 · Plan
          </legend>
          <PlanSelector value={plan} onChange={setPlan} />
        </fieldset>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[11px] text-muted-foreground">
            Prototype build — registration lives only in this browser.{" "}
            <Link to="/login" className="text-teal-strong hover:underline">
              Already registered? Sign in
            </Link>
          </p>
          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Registering…" : "Register Organisation"}
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Local helper so the handler above can persist registration context without
 * restructuring; kept trivial on purpose.
 */
function await_import_shim() {
  return { updateCurrentUser: require_updateCurrentUser() };
}
function require_updateCurrentUser() {
  return mockAuthModule.updateCurrentUser;
}
import * as mockAuthModule from "@/lib/mock-auth";
