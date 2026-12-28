import { useRef, useState } from "react";
import { ArrowRight, Save } from "lucide-react";
import { professionalProfileInputSchema, type ProfessionalProfile } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { completeProfile, saveProfile } from "@/lib/profile";

const disciplines = [
  "Flow Assurance Engineering",
  "Petroleum Engineering",
  "Production Engineering",
  "Subsea Engineering",
  "Pipeline Engineering",
  "Process Engineering",
  "Reservoir Engineering",
  "Mechanical Engineering",
  "Research / Academia",
  "Student / Graduate",
];

export function ProfessionalProfileForm({
  initial,
  editing = false,
  onSaved,
  onCompleted,
}: {
  initial: ProfessionalProfile;
  editing?: boolean;
  onSaved?(profile: ProfessionalProfile): void;
  onCompleted?(profile: ProfessionalProfile): void;
}) {
  const pending = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [profile, setProfile] = useState(initial);
  const [working, setWorking] = useState<"draft" | "complete" | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function persist(complete: boolean) {
    if (!formRef.current || pending.current) return;
    const values = new FormData(formRef.current);
    const parsed = professionalProfileInputSchema.safeParse({
      fullName: String(values.get("fullName") ?? ""),
      jobTitle: String(values.get("jobTitle") ?? ""),
      discipline: String(values.get("discipline") ?? ""),
      country: String(values.get("country") ?? ""),
      experienceRange: String(values.get("experienceRange") ?? ""),
      intendedUse: String(values.get("intendedUse") ?? ""),
      companyName: String(values.get("companyName") ?? ""),
      professionalMembership: String(values.get("professionalMembership") ?? ""),
      expectedVersion: profile.version,
    });
    if (!parsed.success) {
      setError("Check the profile fields and their length limits.");
      return;
    }
    if (
      complete &&
      !editing &&
      (!parsed.data.jobTitle ||
        !parsed.data.discipline ||
        !parsed.data.country ||
        !parsed.data.intendedUse)
    ) {
      setError(
        "Add your professional title, discipline, country, and intended use before continuing.",
      );
      return;
    }
    setError("");
    setSaved(false);
    pending.current = true;
    setWorking(complete ? "complete" : "draft");
    try {
      let updated = await saveProfile(parsed.data);
      setProfile(updated);
      onSaved?.(updated);
      if (complete && !editing) {
        updated = await completeProfile();
        setProfile(updated);
        onCompleted?.(updated);
      } else setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save your profile. Try again.");
    } finally {
      pending.current = false;
      setWorking(null);
    }
  }

  return (
    <form
      ref={formRef}
      method="post"
      className="mt-6 space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void persist(true);
      }}
    >
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-lg border border-teal/25 bg-teal/5 p-3 text-sm">
          Profile saved. You can return and continue later.
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-full-name">
            Full name <span aria-hidden="true">*</span>
          </Label>
          <Input
            id="profile-full-name"
            name="fullName"
            autoComplete="name"
            defaultValue={initial.fullName}
            maxLength={200}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-job-title">
            Professional title {editing ? "(optional)" : <span aria-hidden="true">*</span>}
          </Label>
          <Input
            id="profile-job-title"
            name="jobTitle"
            autoComplete="organization-title"
            defaultValue={initial.jobTitle}
            maxLength={120}
            required={!editing}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-discipline">
            Engineering discipline {editing ? "(optional)" : <span aria-hidden="true">*</span>}
          </Label>
          <Input
            id="profile-discipline"
            name="discipline"
            list="profile-discipline-options"
            defaultValue={initial.discipline}
            maxLength={100}
            required={!editing}
            aria-describedby="profile-discipline-hint"
          />
          <datalist id="profile-discipline-options">
            {disciplines.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <p id="profile-discipline-hint" className="text-xs text-muted-foreground">
            Choose a suggestion or enter your own discipline.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-country">
            Country {editing ? "(optional)" : <span aria-hidden="true">*</span>}
          </Label>
          <Input
            id="profile-country"
            name="country"
            autoComplete="country-name"
            defaultValue={initial.country}
            maxLength={100}
            required={!editing}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-intended-use">
            Intended use {editing ? "(optional)" : <span aria-hidden="true">*</span>}
          </Label>
          <select
            id="profile-intended-use"
            name="intendedUse"
            defaultValue={initial.intendedUse}
            required={!editing}
            className="flex w-full border border-input bg-background px-3 text-sm"
          >
            <option value="">Select one</option>
            <option value="engineering">Engineering projects</option>
            <option value="research">Research</option>
            <option value="training">Learning or training</option>
            <option value="other">Other professional use</option>
          </select>
        </div>
      </div>
      <details
        className="space-y-4 rounded-lg border border-border p-4"
        open={editing || undefined}
      >
        <summary className="cursor-pointer text-sm font-medium">
          Optional professional details
        </summary>
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="profile-experience">
              Experience range{" "}
              <span className="text-xs font-normal text-muted-foreground">Optional</span>
            </Label>
            <select
              id="profile-experience"
              name="experienceRange"
              defaultValue={initial.experienceRange}
              className="flex w-full border border-input bg-background px-3 text-sm"
            >
              <option value="">Prefer not to say</option>
              <option value="0-2">0 to 2 years</option>
              <option value="3-5">3 to 5 years</option>
              <option value="6-10">6 to 10 years</option>
              <option value="11-20">11 to 20 years</option>
              <option value="20+">More than 20 years</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-company">
              Organisation or employer{" "}
              <span className="text-xs font-normal text-muted-foreground">Optional</span>
            </Label>
            <Input
              id="profile-company"
              name="companyName"
              autoComplete="organization"
              defaultValue={initial.companyName}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-membership">
              Professional membership or certification{" "}
              <span className="text-xs font-normal text-muted-foreground">Optional</span>
            </Label>
            <Input
              id="profile-membership"
              name="professionalMembership"
              defaultValue={initial.professionalMembership}
              maxLength={500}
            />
          </div>
        </div>
      </details>
      <p className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        Profile details are self declared. FAIP does not verify qualifications or professional
        memberships during signup.
      </p>
      <div className="flex flex-wrap gap-3">
        {!editing && (
          <Button
            type="button"
            variant="outline"
            disabled={!!working}
            onClick={() => void persist(false)}
          >
            <Save aria-hidden="true" />
            {working === "draft" ? "Saving…" : "Save draft"}
          </Button>
        )}
        <Button type="submit" disabled={!!working}>
          {working === "complete" ? "Saving…" : editing ? "Save profile" : "Continue to workspace"}
          {!working && <ArrowRight aria-hidden="true" />}
        </Button>
      </div>
    </form>
  );
}
