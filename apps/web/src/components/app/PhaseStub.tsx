import { Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Placeholder screen for workspace sections that are built in later phases of
 * the prototype roadmap.
 */
export function PhaseStub({
  phase,
  title,
  description,
  backLabel = "Back to Overview",
}: {
  phase: number;
  title: string;
  description: string;
  backLabel?: string;
}) {
  return (
    <div>
      <header className="border-b border-border bg-background px-6 py-5 lg:px-10">
        <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          FAIP Workspace
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{title}</h1>
      </header>
      <div className="px-6 py-16 lg:px-10">
        <div className="mx-auto max-w-md rounded-xl border border-border bg-background p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-soft">
            <Clock className="h-6 w-6 text-teal-strong" strokeWidth={1.8} />
          </span>
          <h2 className="mt-5 text-lg font-semibold tracking-tight text-foreground">
            Coming in Phase {phase}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
          <Button asChild variant="outline" className="mt-6">
            <Link to="/app">{backLabel}</Link>
          </Button>
          <p className="mt-4 text-[11px] text-muted-foreground">
            Prototype note — this section is scoped for a later build phase.
          </p>
        </div>
      </div>
    </div>
  );
}
