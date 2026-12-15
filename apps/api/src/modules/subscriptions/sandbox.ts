import { randomUUID } from "node:crypto";
import type { Database } from "../../database/client.js";
import { ProrationConsentRequired, type BillingAdapter, type BillingCommand } from "./provider.js";

export interface SandboxIntegration {
  database: Database;
  adapter: BillingAdapter;
}
export async function checkPaymentsDatabase(db: Database) {
  const result = await db.pool.query(
    `select pg_has_role(current_user,'faip_payments','MEMBER') AND NOT pg_has_role(current_user,'faip_runtime','MEMBER') AND NOT pg_has_role(current_user,'faip_auth','MEMBER') AND NOT pg_has_role(current_user,'faip_billing','MEMBER') AND NOT pg_has_role(current_user,'faip_reporting','MEMBER') AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreatedb AND NOT rolcreaterole AND NOT has_table_privilege(current_user,'sandbox_billing_accounts','UPDATE') AND NOT has_any_column_privilege(current_user,'auth_sessions','SELECT') AND NOT has_any_column_privilege(current_user,'organisation_memberships','SELECT') as safe FROM pg_roles WHERE rolname=current_user`,
  );
  const schema = await db.pool.query(
    `select count(*)=4 AND bool_and(relrowsecurity AND relforcerowsecurity AND NOT pg_has_role(current_user,relowner,'MEMBER')) as safe from pg_class where oid=ANY(ARRAY['public.sandbox_billing_accounts'::regclass,'public.sandbox_billing_operations'::regclass,'public.sandbox_billing_events'::regclass,'public.sandbox_billing_transactions'::regclass])`,
  );
  if (result.rows[0]?.safe !== true || schema.rows[0]?.safe !== true)
    throw new Error("Unsafe payment principal");
}

export const bounded = async <T>(work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Provider timeout")), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};
// Only this worker uses the dedicated payment connection. No user-supplied identity context.
export async function runSandboxCycle(integration: SandboxIntegration) {
  const { database: db, adapter } = integration;
  // Interrupted external mutations are UNKNOWN and never blindly resubmitted.
  await db.pool.query("select public.faip_sandbox_expire_leases()");
  const commands = await db.pool.query(
    `select o.*,a.provider_subscription_id from sandbox_billing_operations o join sandbox_billing_accounts a using(organisation_id) where o.state='queued' order by o.created_at limit 10`,
  );
  for (const op of commands.rows) {
    const lease = randomUUID();
    const claimed = await db.pool.query("select public.faip_sandbox_claim($1,$2,$3) ok", [
      "operation",
      op.id,
      lease,
    ]);
    if (!claimed.rows[0].ok) continue;
    if (op.kind === "increase") {
      await db.pool.query("select public.faip_sandbox_block_increase($1,$2)", [op.id, lease]);
      continue;
    }
    try {
      const result = await bounded(
        adapter.execute({
          id: op.id,
          kind: op.kind,
          seats: op.seats,
          interval: op.interval,
          subscriptionId: op.provider_subscription_id,
          maximumChargeMinor: op.maximum_charge_minor,
        } as BillingCommand),
      );
      await db.pool.query("select public.faip_sandbox_finish($1,$2,$3,$4)", [
        op.id,
        lease,
        "accepted",
        result.transactionId,
      ]);
    } catch (error) {
      if (error instanceof ProrationConsentRequired)
        await db.pool.query("select public.faip_sandbox_quote_rejected($1,$2)", [op.id, lease]);
      else
        await db.pool.query("select public.faip_sandbox_finish($1,$2,$3,$4)", [
          op.id,
          lease,
          "unknown",
          null,
        ]);
    }
  }
  const events = await db.pool.query(
    `select * from sandbox_billing_events where (state='pending' and retry_at<=now()) or (state='processing' and lease_until<now()) order by occurred_at limit 20`,
  );
  for (const event of events.rows) {
    const lease = randomUUID(),
      claimed = await db.pool.query("select public.faip_sandbox_claim($1,$2,$3) ok", [
        "event",
        event.event_id,
        lease,
      ]);
    if (!claimed.rows[0].ok) continue;
    try {
      if (event.resource_id.startsWith("sub_"))
        await reconcileAgreement(integration, event.resource_id);
      else {
        const id = event.resource_id.startsWith("adj_")
          ? await bounded(adapter.adjustmentTransaction(event.resource_id))
          : event.resource_id;
        await applyPayment(integration, id);
      }
      await db.pool.query("select public.faip_sandbox_event_result($1,$2,true,$3)", [
        event.event_id,
        lease,
        "VERIFIED",
      ]);
    } catch {
      await db.pool.query("select public.faip_sandbox_event_result($1,$2,false,$3)", [
        event.event_id,
        lease,
        "VERIFICATION_DEFERRED",
      ]);
    }
  }
}
async function applyPayment(integration: SandboxIntegration, id: string) {
  const state = await bounded(integration.adapter.transactionState(id));
  if (state.operationId)
    await integration.database.pool.query("select public.faip_sandbox_checkout_outcome($1,$2,$3)", [
      state.operationId,
      id,
      state.status,
    ]);
  if (state.status !== "completed") {
    return;
  }
  const payment = await bounded(integration.adapter.payment(id));
  if (!payment.periodStart || !payment.periodEnd) {
    const prior = await integration.database.pool.query(
      "select period_start,period_end from sandbox_billing_transactions where provider_id=$1",
      [id],
    );
    if (prior.rows[0]?.period_start && prior.rows[0]?.period_end) {
      payment.periodStart = new Date(prior.rows[0].period_start).toISOString();
      payment.periodEnd = new Date(prior.rows[0].period_end).toISOString();
    }
  }
  const agreement = await bounded(integration.adapter.agreement(payment.subscriptionId));
  // Record money even for terminal/unmapped agreements. The transactional apply guard
  // prohibits terminal provider states from granting access, including first collection.
  await integration.database.pool.query("select public.faip_sandbox_apply($1::jsonb)", [
    JSON.stringify({ ...payment, providerStatus: agreement.status }),
  ]);
  if (["canceled", "paused"].includes(agreement.status)) {
    await integration.database.pool.query("select public.faip_sandbox_observe($1::jsonb)", [
      JSON.stringify(agreement),
    ]);
  }
}
async function reconcileAgreement(integration: SandboxIntegration, id: string) {
  const agreement = await bounded(integration.adapter.agreement(id));
  // Prevent old successful payments clearing cancellation/security holds.
  await integration.database.pool.query("select public.faip_sandbox_observe($1::jsonb)", [
    JSON.stringify(agreement),
  ]);
  for (const tx of await bounded(integration.adapter.transactionIds(id)))
    await applyPayment(integration, tx);
}
export async function reconcileSandbox(integration: SandboxIntegration) {
  const accounts = await integration.database.pool.query(
    "select organisation_id,provider_subscription_id from sandbox_billing_accounts where provider_subscription_id is not null",
  );
  for (const a of accounts.rows) {
    let ok = false;
    try {
      await reconcileAgreement(integration, a.provider_subscription_id);
      ok = true;
    } catch {
      /* deferred, audited below */
    }
    await integration.database.pool.query("select public.faip_sandbox_reconcile_receipt($1,$2)", [
      a.organisation_id,
      ok,
    ]);
  }
  const checkouts = await integration.database.pool.query(
    `select id,organisation_id,transaction_id from sandbox_billing_operations where kind='checkout' and state in ('accepted','unknown','submitting')`,
  );
  for (const op of checkouts.rows)
    try {
      const id = op.transaction_id ?? (await bounded(integration.adapter.findCheckout(op.id)));
      if (id) await applyPayment(integration, id);
    } catch {
      await integration.database.pool.query(
        "select public.faip_sandbox_reconcile_receipt($1,false)",
        [op.organisation_id],
      );
    }
}
