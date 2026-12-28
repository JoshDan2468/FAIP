import { useEffect, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { ProfessionalProfile } from "@faip/contracts";
import { MfaSettings } from "@/components/auth/MfaSettings";
import { ProfessionalProfileForm } from "@/components/auth/ProfessionalProfileForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppearance, type AppearancePreference } from "@/components/ui/appearance-provider";
import { getProfile, saveProfile } from "@/lib/profile";
import { getServerMfaStatus } from "@/lib/mfa";
import { getServerOrganisations, getServerWorkspace } from "@/lib/workspaces";
import { getServerWorkspaceBillingSummary } from "@/lib/billing";
import { EngineeringHeader } from "@/components/app/Engineering";
import { WorkspaceNavigation } from "@/components/app/WorkspaceNavigation";
import { Route as AppRoute } from "./app";

export const Route = createFileRoute("/app/profile")({
  loader: async () => {
    const [status, organisations] = await Promise.all([
      getServerMfaStatus(),
      getServerOrganisations(),
    ]);
    const firstOrganisation = organisations.items[0];
    const [workspace, billing] = firstOrganisation
      ? await Promise.all([
          getServerWorkspace({ data: { organisationId: firstOrganisation.id } }),
          getServerWorkspaceBillingSummary({
            data: { organisationId: firstOrganisation.id },
          }).catch(() => null),
        ])
      : [null, null];
    return { status, organisations, workspace, billing };
  },
  staleTime: 0,
  gcTime: 0,
  head: () => ({
    meta: [{ title: "Settings: FAIP" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: ProfileSettingsPage,
});

function ProfileSettingsPage() {
  const { status, organisations, workspace, billing } = Route.useLoaderData();
  const { user } = AppRoute.useRouteContext();
  const router = useRouter();
  const appearance = useAppearance();
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [name, setName] = useState(user.displayName);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void getProfile()
      .then((value) => {
        if (!active) return;
        setProfile(value);
        setName(value.fullName || user.displayName);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Unable to load your profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.displayName]);

  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || busy) return;
    const fullName = name.trim();
    if (!fullName) {
      setError("Enter your full name.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { version, required, completedAt, ...values } = profile;
    void required;
    void completedAt;
    try {
      const updated = await saveProfile({ ...values, fullName, expectedVersion: version });
      setProfile(updated);
      setName(updated.fullName);
      setNotice("Profile saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save your profile. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function refreshSecurity() {
    router.options.context.queryClient.clear();
    await router.invalidate();
  }

  const organisation = workspace?.organisation;

  return (
    <div className={organisation ? "engineering-workspace" : undefined}>
      {organisation && workspace && (
        <WorkspaceNavigation
          organisationId={organisation.id}
          workspaceName={organisation.name}
          personal={organisation.workspaceKind === "personal"}
          permissions={workspace.permissions}
          organisations={organisations.items}
          billing={billing}
        />
      )}
      <div className={organisation ? "engineering-content" : undefined}>
        <div className="engineering-settings-page">
          <EngineeringHeader title="Settings" description="Manage your account and preferences." />
          <Tabs defaultValue="profile" className="engineering-settings-tabs-root">
            <TabsList aria-label="Settings sections" className="engineering-settings-tabs">
              <TabsTrigger className="engineering-settings-tab" value="profile">
                Profile
              </TabsTrigger>
              <TabsTrigger className="engineering-settings-tab" value="professional">
                Professional
              </TabsTrigger>
              <TabsTrigger className="engineering-settings-tab" value="security">
                Security
              </TabsTrigger>
              <TabsTrigger className="engineering-settings-tab" value="preferences">
                Preferences
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="engineering-settings-panel">
              <section className="engineering-settings-card">
                <h2>Personal profile</h2>
                <p>Edit your account details.</p>
                {loading ? (
                  <p role="status" className="engineering-settings-message">
                    Loading profile…
                  </p>
                ) : (
                  <form
                    className="engineering-personal-form"
                    onSubmit={(event) => void saveName(event)}
                  >
                    {error && (
                      <p role="alert" className="engineering-settings-error">
                        {error}
                      </p>
                    )}
                    {notice && (
                      <p role="status" className="engineering-settings-notice">
                        {notice}
                      </p>
                    )}
                    <div className="engineering-settings-field">
                      <Label htmlFor="settings-full-name">Full name</Label>
                      <Input
                        id="settings-full-name"
                        name="fullName"
                        autoComplete="name"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={200}
                        required
                      />
                    </div>
                    <div className="engineering-settings-actions">
                      <Button type="submit" disabled={busy || !profile}>
                        {busy ? "Saving…" : "Save changes"}
                      </Button>
                    </div>
                  </form>
                )}
              </section>
            </TabsContent>

            <TabsContent value="professional" className="engineering-settings-panel">
              <section className="engineering-settings-card">
                <h2>Professional information</h2>
                <p>Manage the engineering details associated with your account.</p>
                {loading ? (
                  <p role="status" className="engineering-settings-message">
                    Loading profile…
                  </p>
                ) : profile ? (
                  <ProfessionalProfileForm initial={profile} editing onSaved={setProfile} />
                ) : (
                  <p role="alert" className="engineering-settings-error">
                    {error || "Professional profile is unavailable."}
                  </p>
                )}
              </section>
            </TabsContent>

            <TabsContent value="security" className="engineering-settings-panel">
              <section className="engineering-settings-card engineering-security-settings-card">
                <MfaSettings
                  embedded
                  status={status}
                  refresh={refreshSecurity}
                  signedOut={async () => {
                    router.options.context.queryClient.clear();
                    await router.invalidate();
                    await router.navigate({ to: "/login" });
                  }}
                />
              </section>
            </TabsContent>

            <TabsContent value="preferences" className="engineering-settings-panel">
              <section className="engineering-settings-card">
                <h2>Preferences</h2>
                <p>Choose how FAIP appears on this device.</p>
                <fieldset className="engineering-appearance-options">
                  <legend>Appearance</legend>
                  {(
                    [
                      ["light", "Light"],
                      ["dark", "Dark"],
                      ["system", "System"],
                    ] as const
                  ).map(([value, label]) => (
                    <label key={value}>
                      <input
                        type="radio"
                        name="settings-appearance"
                        value={value}
                        checked={appearance.preference === value}
                        onChange={() => appearance.setPreference(value as AppearancePreference)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
              </section>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
