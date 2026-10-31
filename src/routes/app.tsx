import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Engineering Workspace — FAIP" },
      {
        name: "description",
        content:
          "The FAIP engineering workspace: pipeline assets, assessments, scenario comparison and reports.",
      },
      { property: "og:title", content: "Engineering Workspace — FAIP" },
      {
        property: "og:description",
        content:
          "The FAIP engineering workspace: pipeline assets, assessments, scenario comparison and reports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: WorkspacePlaceholder,
});

/** Interim screen: the full engineering workspace lands in Phase 3. */
function WorkspacePlaceholder() {
  return (
    <div className="flex min-h-svh flex-col bg-surface-alt">
      <div className="flex h-16 items-center border-b border-border bg-background px-4 sm:px-6">
        <LogoLink size="sm" />
      </div>
      <div className="flex flex-1 items-center justify-center px-4">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Engineering workspace
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            The dashboard, pipeline asset management, assessments, scenario comparison and reporting
            screens are built in Phases 3–5 of this prototype.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/">
                <ArrowLeft className="mr-1 h-4 w-4" />
                Back to Home
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
