import { useRef, useState } from "react";
import { organisationInputSchema, organisationUpdateSchema, type Workspace } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
export function OrganisationForm({
  workspace,
  personal = false,
  className = "max-w-2xl rounded-xl border border-border bg-background p-5 sm:p-8",
  onSave,
}: {
  workspace?: Workspace;
  personal?: boolean;
  className?: string;
  onSave(
    input:
      | ReturnType<typeof organisationUpdateSchema.parse>
      | ReturnType<typeof organisationInputSchema.parse>,
  ): Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const submitting = useRef(false);
  const profile = workspace?.organisation;
  const isPersonal = personal || profile?.workspaceKind === "personal";
  const isCompany = profile?.workspaceKind === "company";
  return (
    <form
      method="post"
      className={`space-y-5 ${className}`}
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current) return;
        const values = new FormData(event.currentTarget);
        const input = {
          name: String(values.get("name")),
          industry: String(values.get("industry") ?? ""),
          country: String(values.get("country") ?? ""),
          description: String(values.get("description") ?? ""),
          ...(isCompany
            ? {
                organisationSize: String(values.get("organisationSize") ?? ""),
                website: String(values.get("website") ?? ""),
                registrationNumber: String(values.get("registrationNumber") ?? ""),
                emailDomain: String(values.get("emailDomain") ?? ""),
              }
            : {}),
        };
        const parsed = workspace
          ? organisationUpdateSchema.safeParse({
              ...input,
              version: workspace.organisation.version,
            })
          : organisationInputSchema.safeParse(input);
        if (!parsed.success) {
          setError("Enter a workspace name and keep profile fields within the displayed limits.");
          return;
        }
        submitting.current = true;
        setBusy(true);
        setError("");
        setSaved(false);
        try {
          await onSave(parsed.data);
          setSaved(true);
        } catch (error) {
          setError(error instanceof Error ? error.message : "Unable to save workspace.");
        } finally {
          submitting.current = false;
          setBusy(false);
        }
      }}
    >
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-primary">
          Workspace details saved.
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="org-name">{isPersonal ? "Workspace name" : "Organisation name"}</Label>
        <Input
          id="org-name"
          name="name"
          defaultValue={profile?.name}
          maxLength={200}
          required
          autoComplete="organization"
        />
      </div>
      {!isPersonal && (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="org-industry">Industry</Label>
              <Input
                id="org-industry"
                name="industry"
                defaultValue={profile?.industry}
                maxLength={100}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="org-country">Country</Label>
              <Input
                id="org-country"
                name="country"
                defaultValue={profile?.country}
                maxLength={100}
                autoComplete="country-name"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="org-description">Description</Label>
            <Textarea
              id="org-description"
              name="description"
              defaultValue={profile?.description}
              maxLength={500}
            />
            <p className="text-xs text-muted-foreground">Up to 500 characters.</p>
          </div>
          {isCompany && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="org-size">Organisation size</Label>
                  <select
                    id="org-size"
                    name="organisationSize"
                    defaultValue={profile?.organisationSize}
                    className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="solo">1 person</option>
                    <option value="2-10">2 to 10</option>
                    <option value="11-50">11 to 50</option>
                    <option value="51-200">51 to 200</option>
                    <option value="201+">201+</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-website">Official website</Label>
                  <Input
                    id="org-website"
                    name="website"
                    type="url"
                    defaultValue={profile?.website}
                    maxLength={300}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-registration">Business registration number</Label>
                  <Input
                    id="org-registration"
                    name="registrationNumber"
                    defaultValue={profile?.registrationNumber}
                    maxLength={120}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="org-domain">Company email domain</Label>
                  <Input
                    id="org-domain"
                    name="emailDomain"
                    defaultValue={profile?.emailDomain}
                    maxLength={253}
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Company information is self declared. Verification status:{" "}
                {profile?.verificationStatus === "verified" ? "verified" : "not verified"}.
              </p>
            </>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Creating a workspace does not activate a paid subscription or charge your account.
      </p>
      <Button type="submit" disabled={busy}>
        {busy
          ? "Saving…"
          : workspace
            ? "Save changes"
            : isPersonal
              ? "Create workspace"
              : "Create organisation"}
      </Button>
    </form>
  );
}
