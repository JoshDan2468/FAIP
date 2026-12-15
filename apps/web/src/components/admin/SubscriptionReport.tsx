import type { z } from "zod";
import type { adminSubscriptionsSchema } from "@faip/contracts";
import { ReportHeader } from "./AdminReports";

export function SubscriptionReport({ data }: { data: z.infer<typeof adminSubscriptionsSchema> }) {
  return (
    <>
      <ReportHeader
        title="Subscriptions"
        description="Actual organisation plan configurations and seat capacity. Paid activation and payment processing remain unavailable."
      />
      <dl className="grid overflow-hidden rounded-lg border border-border bg-background sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Subscriptions", data.totals.subscriptions],
          ["Allocated seats", data.totals.allocatedSeats],
          ["Available seats", data.totals.availableSeats],
          ["Unconfigured organisations", data.totals.unconfiguredOrganisations],
        ].map(([label, value]) => (
          <div
            key={label}
            className="border-b border-border p-5 sm:even:border-l xl:border-b-0 xl:[&:not(:first-child)]:border-l"
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-3 font-mono text-3xl text-navy">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border border-border bg-background p-5">
          <h2 className="font-semibold">Organisations by plan</h2>
          <ul className="mt-3 divide-y divide-border">
            {data.byPlan.map((item) => (
              <li key={item.code} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{item.name}</span>
                <span className="font-mono">
                  {item.subscriptions} organisations · {item.allocatedSeats} /{" "}
                  {item.allocatedSeats + item.availableSeats} seats
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-border bg-background p-5">
          <h2 className="font-semibold">Subscription status</h2>
          {data.byStatus.length ? (
            <ul className="mt-3 divide-y divide-border">
              {data.byStatus.map((item) => (
                <li key={item.status} className="flex justify-between gap-2 py-3 text-sm">
                  <span className="capitalize">{item.status.replaceAll("_", " ")}</span>
                  <span className="font-mono">{item.subscriptions}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No subscription states recorded.</p>
          )}
        </section>
      </div>
      <section className="mt-6 min-w-0 rounded-lg border border-border bg-background">
        <h2 className="border-b border-border px-5 py-4 font-semibold">
          Organisation configurations
        </h2>
        {data.items.length === 0 ? (
          <p className="px-5 py-10 text-sm text-muted-foreground">
            No subscription records on this page. Organisations appear here after an owner
            configures a plan.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Organisation subscriptions and seat usage</caption>
              <thead className="bg-surface-alt text-xs text-muted-foreground">
                <tr>
                  {["Organisation", "Plan", "Status", "Quantity", "Allocated", "Available"].map(
                    (label) => (
                      <th key={label} className="whitespace-nowrap px-5 py-3 font-medium">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((item) => (
                  <tr key={item.organisationId}>
                    <th scope="row" className="min-w-44 px-5 py-4 font-medium">
                      {item.organisationName}
                    </th>
                    <td className="whitespace-nowrap px-5 py-4 capitalize">
                      {item.planCode.replaceAll("_", " ")}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 capitalize">
                      {item.status.replaceAll("_", " ")}
                    </td>
                    <td className="px-5 py-4 font-mono">{item.seatQuantity}</td>
                    <td className="px-5 py-4 font-mono">{item.allocatedSeats}</td>
                    <td className="px-5 py-4 font-mono">{item.availableSeats}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-4 text-xs leading-6 text-muted-foreground">
        Snapshot: {new Date(data.asOf).toLocaleString("en-GB", { timeZone: "UTC" })} UTC. Seat
        capacity is not a revenue metric. Pending invitations reserve no seats.
      </p>
    </>
  );
}
