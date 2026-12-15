import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { ProfessionalProfile } from "@faip/contracts";
import { ProfessionalProfileForm } from "@/components/auth/ProfessionalProfileForm";
import { Button } from "@/components/ui/button";
import { getProfile } from "@/lib/profile";
import { EngineeringPageMain } from "@/components/app/Engineering";

export const Route = createFileRoute("/app/profile")({
  head: () => ({
    meta: [
      { title: "Professional Profile — FAIP" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true);
    setError("");
    try {
      setProfile(await getProfile());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load your profile.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <EngineeringPageMain>
      <section className="mx-auto max-w-3xl rounded-xl border border-border bg-background p-5 shadow-sm sm:p-8">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">Your account</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Professional profile</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Keep your professional details current. These details do not change your workspace
          permissions.
        </p>
        {loading ? (
          <p role="status" className="mt-6 text-sm text-muted-foreground">
            Loading profile…
          </p>
        ) : error ? (
          <div className="mt-6 space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : profile ? (
          <ProfessionalProfileForm initial={profile} editing onSaved={setProfile} />
        ) : null}
      </section>
    </EngineeringPageMain>
  );
}
