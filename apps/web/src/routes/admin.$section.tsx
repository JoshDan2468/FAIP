import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  adminSectionSchema,
  adminSearchSchema,
  getServerAdminReport,
  type AdminSearch,
} from "@/lib/admin";
import {
  ReportHeader,
  ReportError,
  DirectoryFilters,
  UserDirectory,
  OrganisationDirectory,
  AuditFilters,
  AuditDirectory,
  Pagination,
  HealthReport,
  UnavailableReport,
} from "@/components/admin/AdminReports";
import { adminTitles } from "@/lib/admin-navigation";
import { SubscriptionReport } from "@/components/admin/SubscriptionReport";
import { ModelDemonstration } from "@/components/admin/ModelDemonstration";
export const Route = createFileRoute("/admin/$section")({
  params: { parse: (params) => ({ section: adminSectionSchema.parse(params.section) }) },
  validateSearch: adminSearchSchema,
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ params, deps }) =>
    getServerAdminReport({ data: { section: params.section, search: deps.search } }),
  staleTime: 0,
  gcTime: 0,
  component: Report,
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading protected report…
    </p>
  ),
  errorComponent: ErrorView,
});
function ErrorView() {
  const router = useRouter();
  return (
    <ReportError
      retry={() => {
        void router.invalidate();
      }}
    />
  );
}
function Report() {
  const report = Route.useLoaderData(),
    search = Route.useSearch(),
    { section } = Route.useParams(),
    navigate = Route.useNavigate();
  const apply = (value: AdminSearch) => {
    void navigate({ search: value });
  };
  if (report.kind === "health") return <HealthReport data={report.data} />;
  if (report.kind === "model-operations")
    return <ModelDemonstration enabled={report.data.enabled} baseline={report.data.baseline} />;
  if (report.kind === "subscriptions")
    return (
      <>
        <SubscriptionReport data={report.data} />
        <Pagination data={report.data} onPage={(page) => apply({ ...search, page })} />
      </>
    );
  if (report.kind === "users" || report.kind === "organisations")
    return (
      <>
        <ReportHeader
          title={adminTitles[report.kind]}
          description={
            report.kind === "users"
              ? "Registered identities across the platform. Account changes and suspension are disabled."
              : "Organisation lifecycle and active membership summaries. This directory does not open tenant engineering data."
          }
        />
        <DirectoryFilters
          key={JSON.stringify(search)}
          kind={report.kind}
          search={search}
          onApply={apply}
        />
        {report.kind === "users" ? (
          <UserDirectory data={report.data} />
        ) : (
          <OrganisationDirectory data={report.data} />
        )}
        <Pagination data={report.data} onPage={(page) => apply({ ...search, page })} />
      </>
    );
  if (report.kind === "audit")
    return (
      <>
        <ReportHeader
          title="Audit logs"
          description="Persisted platform and organisation events with minimal actor, target and correlation identifiers. Sensitive payloads and event metadata are excluded."
        />
        <AuditFilters key={JSON.stringify(search)} search={search} onApply={apply} />
        <AuditDirectory data={report.data} />
        <Pagination data={report.data} onPage={(page) => apply({ ...search, page })} />
      </>
    );
  return (
    <UnavailableReport
      section={section as "subscriptions" | "usage" | "model-operations" | "settings"}
    />
  );
}
