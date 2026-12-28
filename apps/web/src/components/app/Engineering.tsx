import { useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { workspaceRequest } from "@/lib/workspace-client";
import { dateTime } from "@/lib/engineering";
import { z } from "zod";

export function EngineeringPageMain({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <main className={className}>{children}</main>;
}

export function EngineeringHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="engineering-page-header mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="engineering-page-title">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {children}
    </header>
  );
}

export function EngineeringEmpty({
  title,
  children,
  icon = "projects-briefcase.png",
  className = "",
  page = false,
}: {
  title: string;
  children: ReactNode;
  icon?: string;
  className?: string;
  page?: boolean;
}) {
  return (
    <div className={`engineering-empty-state${page ? " is-page-empty" : ""} ${className}`}>
      <img
        src={`/icons/fluent-emoji-3d/${icon}`}
        alt=""
        aria-hidden="true"
        width={56}
        height={56}
      />
      <h3 className="font-semibold">{title}</h3>
      <div className="engineering-empty-state-copy mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

export function EngineeringError({ error }: { error: unknown }) {
  const router = useRouter();
  return (
    <section role="alert" className="rounded-xl border border-border bg-background p-6">
      <h2 className="font-semibold">Engineering records unavailable</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error
          ? error.message
          : "Unable to load engineering records. Please try again."}
      </p>
      <Button className="mt-4" variant="outline" onClick={() => void router.invalidate()}>
        <RotateCcw aria-hidden="true" /> Try again
      </Button>
    </section>
  );
}

export function RecordMetadata({
  record,
}: {
  record: {
    version: number;
    createdAt: string;
    updatedAt: string;
    createdByUserId: string;
    updatedByUserId: string;
    createdByDisplayName?: string | undefined;
    updatedByDisplayName?: string | undefined;
  };
  displayActorNames?: boolean;
}) {
  const createdBy = record.createdByDisplayName ?? "Workspace member";
  const updatedBy = record.updatedByDisplayName ?? "Workspace member";
  return (
    <dl className="mt-6 grid gap-4 border-t border-border pt-5 text-xs sm:grid-cols-2">
      <div>
        <dt className="text-muted-foreground">Current revision</dt>
        <dd className="mt-1 font-medium">{record.version}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Last updated</dt>
        <dd className="mt-1">{dateTime(record.updatedAt)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Created</dt>
        <dd className="mt-1">{dateTime(record.createdAt)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Created by</dt>
        <dd className="mt-1">{createdBy}</dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-muted-foreground">Last updated by</dt>
        <dd className="mt-1">{updatedBy}</dd>
      </div>
    </dl>
  );
}

const revisionSchema = z.object({
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  recordId: z.string().uuid(),
  version: z.number().int().positive(),
  action: z.enum(["created", "updated", "deleted"]),
  changedAt: z.string().datetime(),
  changedByUserId: z.string().uuid(),
  changedByDisplayName: z.string().min(1).max(200).optional(),
  snapshot: z.record(z.string(), z.unknown()),
});
const revisionsSchema = z.object({
  items: z.array(revisionSchema),
  nextCursor: z.string().uuid().nullable(),
});
type RevisionPage = z.infer<typeof revisionsSchema>;

export function RecordHistory({
  initial,
  path,
}: {
  initial: RevisionPage;
  path: string;
  displayActorNames?: boolean;
}) {
  const [page, setPage] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section
      className="mt-6 rounded-xl border border-border bg-background p-5 sm:p-6"
      aria-label="Revision history"
    >
      <h3 className="font-semibold">Revision history</h3>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        Saved snapshots preserve the record at each change.
      </p>
      <ol className="mt-4 divide-y divide-border">
        {page.items.map((revision) => (
          <li key={revision.id} className="py-3">
            <details>
              <summary className="cursor-pointer rounded-sm text-sm focus-visible:outline-2 focus-visible:outline-ring">
                <span className="font-medium">Revision {revision.version}</span>{" "}
                <span className="capitalize text-muted-foreground">· {revision.action}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {dateTime(revision.changedAt)}
                </span>
              </summary>
              <p className="mt-3 break-all text-xs text-muted-foreground">
                Changed by {revision.changedByDisplayName ?? "Workspace member"}
              </p>
              <pre
                role="region"
                className="mt-3 max-h-80 overflow-auto rounded-lg bg-surface-alt p-3 text-xs leading-5"
                tabIndex={0}
                aria-label={`Revision ${revision.version} snapshot`}
              >
                {JSON.stringify(
                  Object.fromEntries(
                    Object.entries(revision.snapshot).filter(
                      ([key]) =>
                        ![
                          "id",
                          "organisationId",
                          "projectId",
                          "assetId",
                          "createdByUserId",
                          "updatedByUserId",
                        ].includes(key),
                    ),
                  ),
                  null,
                  2,
                )}
              </pre>
            </details>
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {page.nextCursor && (
        <Button
          className="mt-3"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const next = await workspaceRequest(
                `${path}?after=${page.nextCursor}`,
                revisionsSchema,
              );
              setPage({ items: [...page.items, ...next.items], nextCursor: next.nextCursor });
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Unable to load revisions.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Loading…" : "Load earlier revisions"}
        </Button>
      )}
    </section>
  );
}

export function BackButton({ onClick }: { onClick(): void }) {
  return (
    <Button variant="ghost" className="mb-4 -ml-3" onClick={onClick}>
      <ArrowLeft aria-hidden="true" /> Back to list
    </Button>
  );
}
