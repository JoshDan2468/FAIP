import type { ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Building2,
  Clock3,
  Database,
  LockKeyhole,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  AdminOverview,
  AdminUsers,
  AdminOrganisations,
  AdminAudit,
  AdminHealth,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import type { AdminSearch } from "@/lib/admin";

const date = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value)) + " UTC";
const number = (value: number) => new Intl.NumberFormat("en-GB").format(value);
export function ReportHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-7">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">
        Platform intelligence
      </p>
      <h1 className="text-3xl font-semibold tracking-tight text-navy">{title}</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}
export function ReportError({ retry }: { retry(): void }) {
  return (
    <div role="alert" className="rounded-lg border border-border bg-background p-6">
      <h2 className="font-semibold">Reporting unavailable</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Your access may have changed, your sign-in may need refreshing, or the reporting service is
        unavailable.
      </p>
      <Button className="mt-4" variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-background px-5 py-12 text-center">
      <Database className="mx-auto mb-4 h-8 w-8 text-teal-strong" aria-hidden="true" />
      <h2 className="font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{children}</p>
    </div>
  );
}
export function OverviewReport({ data }: { data: AdminOverview }) {
  const metrics = [
    {
      title: "Registered users",
      value: data.totalUsers,
      detail: "All registered accounts",
      icon: Users,
    },
    {
      title: "Verified users",
      value: data.verifiedUsers,
      detail: "Email verification recorded",
      icon: ShieldCheck,
    },
    {
      title: "Organisations",
      value: data.totalOrganisations,
      detail: `${number(data.activeOrganisations)} currently active`,
      icon: Building2,
    },
    {
      title: "Memberships",
      value: data.memberships,
      detail: `${number(data.activeMemberships)} active memberships`,
      icon: Users,
    },
  ];
  return (
    <>
      <ReportHeader
        title="Platform overview"
        description="A current view of FAIP identities and organisations. Reporting reads the platform database; commercial and prediction activity remain unavailable."
      />
      <p className="mb-5 flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
        Snapshot: {date(data.asOf)}
      </p>
      <dl className="grid overflow-hidden rounded-lg border border-border bg-background sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ title, value, detail, icon: Icon }) => (
          <div
            key={title}
            className="border-b border-border p-5 last:border-b-0 sm:even:border-l xl:border-b-0 xl:[&:not(:first-child)]:border-l"
          >
            <div className="flex items-center justify-between gap-2">
              <dt className="text-sm font-medium text-muted-foreground">{title}</dt>
              <Icon className="h-4 w-4 text-teal-strong" aria-hidden="true" />
            </div>
            <dd className="mt-3 font-mono text-4xl font-medium tracking-tight text-navy">
              {number(value)}
            </dd>
            <dd className="mt-2 text-xs text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1.7fr]">
        <section className="rounded-lg border border-border bg-navy p-6 text-white">
          <p className="text-sm text-white/75">New registrations · past 30 days</p>
          <p className="mt-3 font-mono text-4xl">{number(data.newRegistrations)}</p>
          <p className="mt-5 text-xs leading-6 text-white/75">
            Accounts created from {date(data.windowStart)} through {date(data.asOf)}. Includes every
            account status.
          </p>
        </section>
        <section className="min-w-0 rounded-lg border border-border bg-background">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <Activity className="h-4 w-4 text-teal-strong" aria-hidden="true" />
            <h2 className="font-semibold">Recent organisation activity</h2>
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted-foreground">
              No recorded organisation activity in this 30-day window.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.recentActivity.map((event) => (
                <li
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="break-all text-sm font-medium">{event.action}</p>
                    <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                      {event.organisationId}
                    </p>
                  </div>
                  <time className="text-xs text-muted-foreground" dateTime={event.occurredAt}>
                    {date(event.occurredAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="mt-6 flex items-start gap-3 rounded-lg border border-teal/25 bg-teal-soft p-4 text-sm">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-teal-strong" aria-hidden="true" />
        <p>
          Read-only access. Account changes, organisation actions and other administrative mutations
          remain disabled until their separate authorisation and approval controls are implemented.
        </p>
      </div>
    </>
  );
}

const control = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
export function DirectoryFilters({
  kind,
  search,
  onApply,
}: {
  kind: "users" | "organisations";
  search: AdminSearch;
  onApply(value: AdminSearch): void;
}) {
  return (
    <form
      className="mb-5 grid gap-3 rounded-lg border border-border bg-background p-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        onApply({
          ...search,
          page: 1,
          q: String(values.get("q") ?? ""),
          status: String(values.get("status")) as AdminSearch["status"],
          sort: String(values.get("sort")) as AdminSearch["sort"],
          direction: String(values.get("direction")) as AdminSearch["direction"],
          verified:
            kind === "users" ? (String(values.get("verified")) as AdminSearch["verified"]) : "all",
        });
      }}
    >
      <label className="text-xs font-medium">
        Search
        <input
          name="q"
          aria-label={`Search ${kind}`}
          defaultValue={search.q}
          maxLength={100}
          placeholder={kind === "users" ? "Name or email" : "Organisation name"}
          className={`${control} mt-1`}
        />
      </label>
      <label className="text-xs font-medium">
        Status
        <select name="status" defaultValue={search.status} className={`${control} mt-1`}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value={kind === "users" ? "disabled" : "archived"}>
            {kind === "users" ? "Disabled" : "Archived"}
          </option>
        </select>
      </label>
      <label className="text-xs font-medium">
        Sort by
        <select name="sort" defaultValue={search.sort} className={`${control} mt-1`}>
          <option value="createdAt">Registration date</option>
          <option value="name">Name</option>
          {kind === "users" && <option value="email">Email</option>}
          <option value="status">Status</option>
        </select>
      </label>
      <label className="text-xs font-medium">
        Order
        <select name="direction" defaultValue={search.direction} className={`${control} mt-1`}>
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
      </label>
      {kind === "users" && (
        <label className="text-xs font-medium">
          Verification
          <select name="verified" defaultValue={search.verified} className={`${control} mt-1`}>
            <option value="all">All accounts</option>
            <option value="yes">Verified</option>
            <option value="no">Unverified</option>
          </select>
        </label>
      )}
      <Button className="self-end" type="submit">
        Apply filters
        <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </form>
  );
}
function Table({
  children,
  headings,
  caption,
}: {
  children: ReactNode;
  headings: string[];
  caption: string;
}) {
  return (
    <div className="max-w-full overflow-x-auto rounded-lg border border-border bg-background">
      <table className="w-full min-w-[700px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-alt text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {headings.map((heading) => (
              <th className="border-b border-border px-5 py-3 font-medium" key={heading}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border [&_td]:px-5 [&_td]:py-4 [&_td]:align-top">
          {children}
        </tbody>
      </table>
    </div>
  );
}
function Id({ children }: { children: string | null }) {
  return (
    <span className="break-all font-mono text-xs text-muted-foreground">
      {children ?? "Not recorded"}
    </span>
  );
}
function Status({ children }: { children: string }) {
  return (
    <span
      className={`inline-flex rounded border px-2 py-0.5 text-xs capitalize ${children === "active" ? "border-teal/25 bg-teal-soft text-teal-strong" : "border-border bg-surface-alt text-muted-foreground"}`}
    >
      {children}
    </span>
  );
}
export function UserDirectory({ data }: { data: AdminUsers }) {
  return data.items.length ? (
    <Table
      headings={["Account", "Status", "Verification", "Registered", "Last activity"]}
      caption="Registered platform users"
    >
      {data.items.map((user) => (
        <tr key={user.id}>
          <td>
            <p className="font-medium">{user.displayName}</p>
            <p className="mt-1">{user.email}</p>
            <Id>{user.id}</Id>
          </td>
          <td>
            <Status>{user.status}</Status>
          </td>
          <td>{user.verified ? "Verified" : "Unverified"}</td>
          <td>{date(user.createdAt)}</td>
          <td className="text-muted-foreground">Not recorded reliably</td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty title="No users match these filters">
      Try a different search or status. No account records are shown for this result.
    </Empty>
  );
}
export function OrganisationDirectory({ data }: { data: AdminOrganisations }) {
  return data.items.length ? (
    <Table
      headings={["Organisation", "Status", "Created", "Active members", "Owners"]}
      caption="Platform organisations"
    >
      {data.items.map((org) => (
        <tr key={org.id}>
          <td>
            <p className="font-medium">{org.name}</p>
            <Id>{org.id}</Id>
          </td>
          <td>
            <Status>{org.status}</Status>
          </td>
          <td>{date(org.createdAt)}</td>
          <td className="font-mono">{number(org.memberCount)}</td>
          <td>
            <p>{org.ownerSummary ?? "No active owner recorded"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {number(org.ownerCount)} active owner memberships
            </p>
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty title="No organisations match these filters">
      Try another name or lifecycle status. This directory does not grant access to tenant
      engineering information.
    </Empty>
  );
}
export function AuditFilters({
  search,
  onApply,
}: {
  search: AdminSearch;
  onApply(value: AdminSearch): void;
}) {
  return (
    <form
      className="mb-5 grid gap-3 rounded-lg border border-border bg-background p-4 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_2fr_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        onApply({
          ...search,
          page: 1,
          action: String(values.get("action") ?? ""),
          scope: String(values.get("scope")) as AdminSearch["scope"],
          organisationId: String(values.get("organisationId") ?? ""),
        });
      }}
    >
      <label className="text-xs font-medium">
        Event type
        <input
          name="action"
          defaultValue={search.action}
          pattern="[a-z0-9_.]*"
          maxLength={100}
          placeholder="organisation.created"
          className={`${control} mt-1`}
        />
      </label>
      <label className="text-xs font-medium">
        Scope
        <select name="scope" defaultValue={search.scope} className={`${control} mt-1`}>
          <option value="all">All scopes</option>
          <option value="platform">Platform</option>
          <option value="organisation">Organisation</option>
        </select>
      </label>
      <label className="text-xs font-medium">
        Organisation identifier
        <input
          name="organisationId"
          defaultValue={search.organisationId}
          pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
          placeholder="Optional UUID"
          className={`${control} mt-1`}
        />
      </label>
      <Button type="submit" className="self-end">
        Apply filters
      </Button>
    </form>
  );
}
export function AuditDirectory({ data }: { data: AdminAudit }) {
  return data.items.length ? (
    <Table
      headings={["Event / timestamp", "Actor", "Target resource", "Organisation", "Correlation"]}
      caption="Sanitized platform audit events"
    >
      {data.items.map((event) => (
        <tr key={event.id}>
          <td>
            <p className="font-medium">{event.action}</p>
            <p className="mt-1 text-xs text-muted-foreground">{date(event.occurredAt)}</p>
            <Status>{event.scope}</Status>
          </td>
          <td>
            <Id>{event.actorUserId}</Id>
          </td>
          <td>
            <p>{event.targetType}</p>
            <Id>{event.targetId}</Id>
          </td>
          <td>
            <Id>{event.organisationId}</Id>
          </td>
          <td>
            <Id>{event.requestId}</Id>
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty title="No audit events match these filters">
      Only persisted, sanitized events appear here. Request correlation is shown only when recorded.
    </Empty>
  );
}
export function Pagination({
  data,
  onPage,
}: {
  data: { page: number; size: number; total: number; asOf: string };
  onPage(page: number): void;
}) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
      <p>
        {number(data.total)} matching records · page {number(data.page)}
        <span className="mt-1 block">Snapshot {date(data.asOf)}</span>
      </p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={data.page <= 1}
          onClick={() => onPage(data.page - 1)}
        >
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={data.page * data.size >= data.total || data.page >= 10000}
          onClick={() => onPage(data.page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
export function HealthReport({ data }: { data: AdminHealth }) {
  return (
    <>
      <ReportHeader
        title="System health"
        description="A point-in-time API and database check. This view does not replace production monitoring or an incident management system."
      />
      <dl className="divide-y divide-border rounded-lg border border-border bg-background px-5 [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-3 [&>div]:py-5">
        <div>
          <dt>API process</dt>
          <dd className="font-medium text-teal-strong">Responding</dd>
        </div>
        <div>
          <dt>Database connectivity</dt>
          <dd
            className={
              data.database === "ok"
                ? "font-medium text-teal-strong"
                : "font-medium text-destructive"
            }
          >
            {data.database === "ok" ? "Connected" : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt>Application version</dt>
          <dd className="font-mono">{data.applicationVersion}</dd>
        </div>
        <div>
          <dt>Recent error count</dt>
          <dd>Unavailable · telemetry not configured</dd>
        </div>
        <div>
          <dt>Checked at</dt>
          <dd>{date(data.asOf)}</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm text-muted-foreground">
        No infrastructure credentials, deployment settings or customer engineering payloads are
        included.
      </p>
    </>
  );
}
export function UnavailableReport({
  section,
}: {
  section: "subscriptions" | "usage" | "model-operations" | "settings";
}) {
  const content = {
    subscriptions: {
      title: "Subscriptions",
      description:
        "Commercial reporting will appear when authoritative subscription and billing records exist.",
      empty: "Subscription reporting is not connected",
      detail:
        "No subscription ledger, payment events or billing failures are recorded by this foundation. Revenue and paid-seat statistics are unavailable.",
    },
    usage: {
      title: "Assessment usage",
      description:
        "Engineering usage must come from persisted, tenant-authorised assessment records.",
      empty: "No assessment usage source is configured",
      detail:
        "Assessment request, completion and failure events are not persisted yet. No usage totals are inferred from demonstration screens.",
    },
    "model-operations": {
      title: "Model operations",
      description:
        "Operational reporting is reserved for an approved, instrumented inference workflow.",
      empty: "Prediction monitoring is not connected",
      detail:
        "Prediction request counts, latency, errors and served model versions require a reliable event source. Customer-facing predictions remain inactive.",
    },
    settings: {
      title: "Platform settings",
      description: "The control room currently permits reporting only.",
      empty: "Administrative changes are locked",
      detail:
        "Account MFA and recovery are available through Account security. Account suspension, grants and platform configuration changes remain unavailable pending their separate authorisation and approval controls.",
    },
  }[section];
  return (
    <>
      <ReportHeader title={content.title} description={content.description} />
      <Empty title={content.empty}>{content.detail}</Empty>
    </>
  );
}
