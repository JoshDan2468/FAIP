import { createFileRoute, useRouter } from "@tanstack/react-router";
import { getServerAdminOverview } from "@/lib/admin";
import { OverviewReport, ReportError } from "@/components/admin/AdminReports";
export const Route = createFileRoute("/admin/")({
  loader: () => getServerAdminOverview(),
  staleTime: 0,
  gcTime: 0,
  component: Overview,
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading platform snapshot…
    </p>
  ),
  errorComponent: ErrorView,
});
function Overview() {
  return <OverviewReport data={Route.useLoaderData()} />;
}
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
