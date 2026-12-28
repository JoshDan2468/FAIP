import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { workspaceCreateSchema } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { workspaceRequest } from "@/lib/workspace-client";
import { z } from "zod";

export function WorkspaceCreateForm({
  kind,
  defaultName = "",
  onCreated,
  initialSetup = false,
}: {
  kind: "personal" | "company";
  initialSetup?: boolean;
  defaultName?: string;
  onCreated(organisationId: string): Promise<void>;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdId, setCreatedId] = useState<string | null>(null);
  return (
    <form
      className="mt-5 space-y-4"
      method="post"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending.current || createdId) return;
        const form = new FormData(event.currentTarget);
        const input =
          kind === "personal"
            ? {
                kind,
                name: String(form.get("name") ?? ""),
              }
            : {
                kind,
                name: String(form.get("name") ?? ""),
                country: String(form.get("country") ?? ""),
                industry: String(form.get("industry") ?? ""),
                organisationSize: String(form.get("organisationSize") ?? ""),
                website: String(form.get("website") ?? ""),
                registrationNumber: String(form.get("registrationNumber") ?? ""),
                emailDomain: String(form.get("emailDomain") ?? ""),
              };
        const parsed = workspaceCreateSchema.safeParse(input);
        if (!parsed.success) {
          setError("Check the required workspace details and optional website or domain.");
          return;
        }
        pending.current = true;
        setBusy(true);
        setError("");
        try {
          const result = await workspaceRequest(
            "/workspaces",
            z.object({ organisationId: z.string().uuid() }),
            "POST",
            parsed.data,
          );
          setCreatedId(result.organisationId);
          try {
            await onCreated(result.organisationId);
          } catch {
            setError(
              "Workspace created, but it could not be opened. Use the button below to try opening it again.",
            );
          }
        } catch (cause) {
          setError(
            cause instanceof Error ? cause.message : "Unable to create the workspace. Try again.",
          );
        } finally {
          pending.current = false;
          setBusy(false);
        }
      }}
    >
      <div className="auth-form-heading">
        <h2 className="text-lg font-semibold">
          {kind === "personal" ? "Personal workspace" : "Company workspace"}
        </h2>
        <p>
          {kind === "personal"
            ? "Your projects stay within this workspace. You can join company workspaces separately."
            : "The account creating this workspace becomes its initial owner."}
        </p>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="workspace-name">
          {kind === "personal" ? "Workspace name" : "Registered or trading company name"}
        </Label>
        <Input
          id="workspace-name"
          name="name"
          defaultValue={defaultName}
          maxLength={200}
          required
          autoComplete={kind === "company" ? "organization" : "off"}
        />
      </div>
      {kind === "company" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="workspace-country">Country</Label>
              <Input
                id="workspace-country"
                name="country"
                autoComplete="country-name"
                maxLength={100}
                minLength={2}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="workspace-industry">Industry or business category</Label>
              <Input
                id="workspace-industry"
                name="industry"
                maxLength={100}
                minLength={2}
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="workspace-size">Organisation size</Label>
            <select
              id="workspace-size"
              name="organisationSize"
              required
              defaultValue=""
              className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select team size</option>
              <option value="solo">1 person</option>
              <option value="2-10">2 to 10</option>
              <option value="11-50">11 to 50</option>
              <option value="51-200">51 to 200</option>
              <option value="201+">201+</option>
            </select>
          </div>
          {!initialSetup && (
            <details className="space-y-4">
              <summary className="cursor-pointer text-sm font-medium">
                Optional company details
              </summary>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="workspace-website">
                    Official website{" "}
                    <span className="text-xs font-normal text-muted-foreground">Optional</span>
                  </Label>
                  <Input
                    id="workspace-website"
                    name="website"
                    type="url"
                    maxLength={300}
                    inputMode="url"
                    aria-describedby="workspace-website-hint"
                  />
                  <p id="workspace-website-hint" className="text-xs text-muted-foreground">
                    Use an https address.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="workspace-domain">
                    Company email domain{" "}
                    <span className="text-xs font-normal text-muted-foreground">Optional</span>
                  </Label>
                  <Input
                    id="workspace-domain"
                    name="emailDomain"
                    maxLength={253}
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="workspace-registration">
                  Business registration number{" "}
                  <span className="text-xs font-normal text-muted-foreground">Optional</span>
                </Label>
                <Input id="workspace-registration" name="registrationNumber" maxLength={120} />
              </div>
            </details>
          )}
          <p className="text-xs leading-5 text-muted-foreground">
            Company details are self declared. Verification has not been requested. Creating a
            workspace does not establish legal company status.
          </p>
        </>
      )}
      {createdId ? (
        <Button
          type="button"
          disabled={busy}
          className="w-full"
          onClick={async () => {
            if (pending.current) return;
            pending.current = true;
            setBusy(true);
            setError("");
            try {
              await onCreated(createdId);
            } catch {
              setError("Workspace created, but it could not be opened. Try opening it again.");
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? "Opening workspace…" : "Open created workspace"}
        </Button>
      ) : (
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Creating workspace…" : "Create workspace"}
          {!busy && <ArrowRight aria-hidden="true" />}
        </Button>
      )}
    </form>
  );
}
