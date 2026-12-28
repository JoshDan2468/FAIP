import { createFileRoute } from "@tanstack/react-router";
import { EngineeringHeader } from "@/components/app/Engineering";

export const Route = createFileRoute("/app/workspaces/$organisationId/help")({
  head: () => ({ meta: [{ title: "Help & Support: FAIP" }] }),
  component: HelpAndSupportPage,
});

function HelpAndSupportPage() {
  return (
    <div className="engineering-help-page">
      <EngineeringHeader title="Help & support" description="Find guidance for working in FAIP." />
      <section className="engineering-help-page-card">
        <h2>Getting started</h2>
        <p>
          Prepare a project, enter operating data and review your analysis. Model execution depends
          on approved scientific authorization.
        </p>
      </section>
    </div>
  );
}
