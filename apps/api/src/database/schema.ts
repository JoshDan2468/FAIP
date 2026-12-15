import { desc, sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  timestamp,
  unique,
  index,
  check,
  foreignKey,
  jsonb,
  uniqueIndex,
  boolean,
  integer,
  bigint,
  doublePrecision,
} from "drizzle-orm/pg-core";

export const accountStatus = pgEnum("account_status", ["active", "suspended", "disabled"]);
export const organisationStatus = pgEnum("organisation_status", [
  "active",
  "suspended",
  "archived",
]);
export const organisationRole = pgEnum("organisation_role", [
  "owner",
  "admin",
  "engineer",
  "viewer",
]);
export const membershipStatus = pgEnum("membership_status", [
  "invited",
  "active",
  "suspended",
  "removed",
]);
export const invitationStatus = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);
export const engineeringAssessmentStatus = pgEnum("engineering_assessment_status", [
  "draft",
  "awaiting_scientific_authorization",
  "queued",
  "running",
  "completed",
  "failed",
]);
const timestamps = () => ({
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    displayName: text("display_name").notNull(),
    status: accountStatus("status").notNull().default("active"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    emailVerified: boolean("email_verified").notNull().default(false),
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
    image: text("image"),
    persona: text("persona").notNull().default("individual-engineer"),
    discipline: text("discipline").notNull().default(""),
    jobTitle: text("job_title").notNull().default(""),
    companyName: text("company_name").notNull().default(""),
    country: text("country").notNull().default(""),
    experienceRange: text("experience_range").notNull().default(""),
    intendedUse: text("intended_use").notNull().default(""),
    professionalMembership: text("professional_membership").notNull().default(""),
    profileVersion: integer("profile_version").notNull().default(1),
    profileCompletedAt: timestamp("profile_completed_at", { withTimezone: true }),
    onboardingKind: text("onboarding_kind").notNull().default("individual"),
    onboardingProjectName: text("onboarding_project_name").notNull().default(""),
    onboardingProjectId: uuid("onboarding_project_id"),
    onboardingRequired: boolean("onboarding_required").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    check(
      "users_email_normalized",
      sql`${t.email} = lower(btrim(${t.email})) AND length(${t.email}) BETWEEN 3 AND 320 AND position('@' in ${t.email}) > 1`,
    ),
    check("users_name_length", sql`length(btrim(${t.displayName})) BETWEEN 1 AND 200`),
    check(
      "users_persona",
      sql`${t.persona} IN ('individual-engineer','researcher','organisation')`,
    ),
    check(
      "users_registration_profile",
      sql`length(${t.discipline})<=100 AND length(${t.jobTitle})<=120 AND length(${t.companyName})<=200 AND length(${t.onboardingProjectName})<=200 AND ${t.onboardingKind} IN ('individual','new-company','existing-project')`,
    ),
    check(
      "users_professional_profile",
      sql`length(${t.country})<=100 AND length(${t.professionalMembership})<=500 AND ${t.experienceRange} IN ('','0-2','3-5','6-10','11-20','20+') AND ${t.intendedUse} IN ('','engineering','research','training','other') AND ${t.profileVersion}>0`,
    ),
  ],
);

// Better Auth's documented core schema. IDs remain database-generated UUIDs.
export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...timestamps(),
  },
  (t) => [index("auth_sessions_user").on(t.userId), index("auth_sessions_expiry").on(t.expiresAt)],
);
// Better Auth two-factor plugin storage; ciphertext only, identity-role access.
export const authTwoFactors = pgTable("auth_two_factors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(false),
  failedVerificationCount: integer("failed_verification_count").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});
// Server-established evidence of successful library verification for THIS session.
export const authMfaSessions = pgTable(
  "auth_mfa_sessions",
  {
    sessionId: uuid("session_id")
      .primaryKey()
      .references(() => authSessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
    method: text("method").notNull(),
  },
  (t) => [
    check("mfa_method", sql`${t.method} IN ('totp','recovery')`),
    index("mfa_sessions_user").on(t.userId),
  ],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    ...timestamps(),
  },
  (t) => [
    unique("auth_accounts_provider_account").on(t.providerId, t.accountId),
    index("auth_accounts_user").on(t.userId),
  ],
);
export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ...timestamps(),
  },
  (t) => [
    index("auth_verifications_identifier").on(t.identifier),
    index("auth_verifications_expiry").on(t.expiresAt),
  ],
);
export const authRateLimits = pgTable("auth_rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
export const platformAdministrators = pgTable(
  "platform_administrators",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "restrict" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    reasonCode: text("reason_code").notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [check("platform_admin_reason", sql`${t.reasonCode} ~ '^[A-Z][A-Z0-9_]{0,63}$'`)],
);
export const organisations = pgTable(
  "organisations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    status: organisationStatus("status").notNull().default("active"),
    industry: text("industry").notNull().default(""),
    country: text("country").notNull().default(""),
    description: text("description").notNull().default(""),
    workspaceKind: text("workspace_kind").notNull().default("legacy"),
    organisationSize: text("organisation_size").notNull().default(""),
    website: text("website").notNull().default(""),
    registrationNumber: text("registration_number").notNull().default(""),
    emailDomain: text("email_domain").notNull().default(""),
    verificationStatus: text("verification_status").notNull().default("not_requested"),
    version: integer("version").notNull().default(1),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    ...timestamps(),
  },
  (t) => [
    check("organisations_name_length", sql`length(btrim(${t.name})) BETWEEN 1 AND 200`),
    check(
      "organisations_profile_length",
      sql`length(${t.industry})<=100 AND length(${t.country})<=100 AND length(${t.description})<=500 AND ${t.version}>0`,
    ),
    check(
      "organisations_workspace_profile",
      sql`${t.workspaceKind} IN ('legacy','personal','company') AND ${t.organisationSize} IN ('','solo','2-10','11-50','51-200','201+') AND length(${t.website})<=300 AND (${t.website}='' OR ${t.website} ~ '^https://[^[:space:]]+$') AND length(${t.registrationNumber})<=120 AND length(${t.emailDomain})<=253 AND (${t.emailDomain}='' OR ${t.emailDomain} ~ '^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$') AND ${t.verificationStatus} IN ('not_applicable','not_requested','pending','verified','needs_information','rejected') AND (${t.workspaceKind}<>'personal' OR (${t.industry}='' AND ${t.country}='' AND ${t.organisationSize}='' AND ${t.website}='' AND ${t.registrationNumber}='' AND ${t.emailDomain}='' AND ${t.verificationStatus}='not_applicable')) AND (${t.workspaceKind}<>'company' OR (length(btrim(${t.industry}))>=2 AND length(btrim(${t.country}))>=2 AND ${t.organisationSize}<>''))`,
    ),
    index("organisations_creator").on(t.createdByUserId),
  ],
);
export const memberships = pgTable(
  "organisation_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    role: organisationRole("role").notNull().default("viewer"),
    status: membershipStatus("status").notNull().default("invited"),
    invitedAt: timestamp("invited_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    unique("memberships_org_user").on(t.organisationId, t.userId),
    unique("memberships_org_id").on(t.organisationId, t.id),
    index("memberships_user_status").on(t.userId, t.status),
    check(
      "memberships_active_accepted",
      sql`${t.status} <> 'active' OR ${t.acceptedAt} IS NOT NULL`,
    ),
    check(
      "memberships_invitation_times",
      sql`${t.invitedAt} IS NULL OR ${t.acceptedAt} IS NULL OR ${t.acceptedAt} >= ${t.invitedAt}`,
    ),
  ],
);
export const invitations = pgTable(
  "organisation_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "restrict" }),
    email: text("email").notNull(),
    invitedByUserId: uuid("invited_by_user_id").notNull(),
    role: organisationRole("role").notNull().default("viewer"),
    status: invitationStatus("status").notNull().default("pending"),
    tokenDigest: text("token_digest").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedByUserId: uuid("accepted_by_user_id").references(() => users.id, {
      onDelete: "restrict",
    }),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "invitations_tenant_inviter",
      columns: [t.organisationId, t.invitedByUserId],
      foreignColumns: [memberships.organisationId, memberships.userId],
    }),
    index("invitations_inviter").on(t.organisationId, t.invitedByUserId),
    index("invitations_acceptor").on(t.acceptedByUserId),
    index("invitations_expiry").on(t.expiresAt),
    uniqueIndex("invitations_pending_email")
      .on(t.organisationId, t.email)
      .where(sql`${t.status} = 'pending'`),
    check("invitations_digest", sql`${t.tokenDigest} ~ '^[a-f0-9]{64}$'`),
    check(
      "invitations_email_normalized",
      sql`${t.email} = lower(btrim(${t.email})) AND length(${t.email}) BETWEEN 3 AND 320 AND position('@' in ${t.email}) > 1`,
    ),
    check("invitations_expiry_order", sql`${t.expiresAt} > ${t.createdAt}`),
    check("invitations_no_owner_grant", sql`${t.role} <> 'owner'`),
    check(
      "invitations_acceptance",
      sql`(${t.status} = 'accepted' AND ${t.acceptedAt} IS NOT NULL AND ${t.acceptedByUserId} IS NOT NULL AND ${t.acceptedAt} >= ${t.createdAt} AND ${t.acceptedAt} < ${t.expiresAt}) OR (${t.status} <> 'accepted' AND ${t.acceptedAt} IS NULL AND ${t.acceptedByUserId} IS NULL)`,
    ),
  ],
);
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scope: text("scope").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
    organisationId: uuid("organisation_id").references(() => organisations.id, {
      onDelete: "restrict",
    }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb("metadata")
      .$type<{ requestId?: string; outcome?: "success" | "denied"; reasonCode?: string }>()
      .notNull()
      .default({}),
  },
  (t) => [
    index("audit_org_time").on(t.organisationId, t.occurredAt),
    index("audit_actor").on(t.actorUserId),
    check(
      "audit_scope",
      sql`(${t.scope} = 'organisation' AND ${t.organisationId} IS NOT NULL) OR (${t.scope} = 'platform' AND ${t.organisationId} IS NULL)`,
    ),
    check(
      "audit_action",
      sql`${t.action} ~ '^[a-z][a-z0-9_.]{1,99}$' AND ${t.targetType} ~ '^[a-z][a-z0-9_]{1,49}$'`,
    ),
    check(
      "audit_metadata",
      sql`jsonb_typeof(${t.metadata}) = 'object' AND (${t.metadata} - ARRAY['requestId','outcome','reasonCode']::text[]) = '{}'::jsonb AND octet_length(${t.metadata}::text) <= 1024`,
    ),
    check(
      "audit_metadata_values",
      sql`(NOT (${t.metadata} ? 'requestId') OR (${t.metadata}->>'requestId') ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$') AND (NOT (${t.metadata} ? 'outcome') OR (${t.metadata}->>'outcome') IN ('success','denied')) AND (NOT (${t.metadata} ? 'reasonCode') OR (${t.metadata}->>'reasonCode') ~ '^[A-Z][A-Z0-9_]{0,63}$')`,
    ),
  ],
);

// Commercial prices and payment records are deliberately absent until Phase 7B.
export const billingPlans = pgTable(
  "billing_plans",
  {
    code: text("code").primaryKey(),
    name: text("name").notNull(),
    enabled: boolean("enabled").notNull().default(true),
  },
  (t) => [check("billing_plan_code", sql`${t.code} IN ('free','professional_team','enterprise')`)],
);
export const billingPlanVersions = pgTable(
  "billing_plan_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planCode: text("plan_code")
      .notNull()
      .references(() => billingPlans.code),
    version: integer("version").notNull(),
    minimumSeats: integer("minimum_seats").notNull(),
    maximumSeats: integer("maximum_seats"),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("billing_version_number").on(t.planCode, t.version),
    unique("billing_version_code").on(t.id, t.planCode),
    check(
      "billing_version_limits",
      sql`${t.version}>0 AND ${t.minimumSeats}>0 AND (${t.maximumSeats} IS NULL OR ${t.maximumSeats}>=${t.minimumSeats}) AND (${t.planCode}<>'professional_team' OR ${t.minimumSeats}>=2) AND (${t.planCode}<>'free' OR (${t.minimumSeats}=1 AND ${t.maximumSeats} IS NOT NULL AND ${t.maximumSeats}=1))`,
    ),
  ],
);
export const planEntitlements = pgTable(
  "plan_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planVersionId: uuid("plan_version_id")
      .notNull()
      .references(() => billingPlanVersions.id),
    feature: text("feature").notNull(),
    enabled: boolean("enabled").notNull(),
    monthlyLimit: integer("monthly_limit"),
  },
  (t) => [
    unique("plan_feature").on(t.planVersionId, t.feature),
    check(
      "plan_feature_key",
      sql`${t.feature} IN ('workspace.read','assessments.write','predictions.execute') AND (${t.monthlyLimit} IS NULL OR ${t.monthlyLimit}>=0)`,
    ),
  ],
);
export const organisationSubscriptions = pgTable(
  "organisation_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .unique()
      .references(() => organisations.id),
    planVersionId: uuid("plan_version_id").notNull(),
    planCode: text("plan_code").notNull(),
    status: text("status").notNull(),
    seatQuantity: integer("seat_quantity").notNull(),
    version: integer("version").notNull().default(1),
    ...timestamps(),
  },
  (t) => [
    unique("subscription_org_id").on(t.organisationId, t.id),
    foreignKey({
      name: "subscription_plan_version",
      columns: [t.planVersionId, t.planCode],
      foreignColumns: [billingPlanVersions.id, billingPlanVersions.planCode],
    }),
    check(
      "subscription_state",
      sql`${t.status} IN ('free','trialing','pending_activation','active','past_due','cancelled','expired','suspended') AND (${t.status}<>'free' OR ${t.planCode}='free') AND (${t.planCode}<>'free' OR ${t.status} IN ('free','cancelled','expired','suspended'))`,
    ),
    check(
      "subscription_seats",
      sql`${t.seatQuantity} BETWEEN 1 AND 100000 AND ${t.version}>0 AND (${t.planCode}<>'professional_team' OR ${t.seatQuantity}>=2) AND (${t.planCode}<>'free' OR ${t.seatQuantity}=1)`,
    ),
    index("subscription_plan_status").on(t.planCode, t.status),
  ],
);
export const subscriptionSeatAllocations = pgTable(
  "subscription_seat_allocations",
  {
    membershipId: uuid("membership_id").primaryKey(),
    organisationId: uuid("organisation_id").notNull(),
    subscriptionId: uuid("subscription_id").notNull(),
    allocatedAt: timestamp("allocated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "seat_membership_tenant",
      columns: [t.organisationId, t.membershipId],
      foreignColumns: [memberships.organisationId, memberships.id],
    }),
    foreignKey({
      name: "seat_subscription_tenant",
      columns: [t.organisationId, t.subscriptionId],
      foreignColumns: [organisationSubscriptions.organisationId, organisationSubscriptions.id],
    }),
    index("seats_subscription").on(t.subscriptionId),
  ],
);
export const subscriptionUsageEvents = pgTable(
  "subscription_usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id").notNull(),
    subscriptionId: uuid("subscription_id").notNull(),
    feature: text("feature").notNull(),
    units: integer("units").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "usage_subscription_tenant",
      columns: [t.organisationId, t.subscriptionId],
      foreignColumns: [organisationSubscriptions.organisationId, organisationSubscriptions.id],
    }),
    unique("usage_idempotency").on(t.organisationId, t.idempotencyKey),
    index("usage_period").on(t.organisationId, t.feature, t.occurredAt),
    check(
      "usage_valid",
      sql`${t.units}>0 AND ${t.feature} IN ('assessments.write','predictions.execute')`,
    ),
  ],
);

export const sandboxBillingAccounts = pgTable(
  "sandbox_billing_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .unique()
      .references(() => organisations.id),
    providerSubscriptionId: text("provider_subscription_id").unique(),
    customerId: text("customer_id"),
    interval: text("interval").notNull(),
    seats: integer("seats").notNull(),
    status: text("status").notNull().default("pending_activation"),
    paidUntil: timestamp("paid_until", { withTimezone: true }),
    recoveryUntil: timestamp("recovery_until", { withTimezone: true }),
    pendingSeats: integer("pending_seats"),
    changeAt: timestamp("change_at", { withTimezone: true }),
    cancelAt: timestamp("cancel_at", { withTimezone: true }),
    observedAt: timestamp("observed_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    ...timestamps(),
  },
  (t) => [
    check(
      "sandbox_account_valid",
      sql`${t.seats} BETWEEN 2 AND 100000 AND (${t.pendingSeats} IS NULL OR ${t.pendingSeats} BETWEEN 2 AND ${t.seats}) AND ${t.interval} IN ('month','year') AND ${t.status} IN ('pending_activation','active','past_due','cancelled','expired','suspended') AND ${t.version}>0`,
    ),
  ],
);
export const sandboxBillingOperations = pgTable(
  "sandbox_billing_operations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => sandboxBillingAccounts.organisationId),
    requestId: uuid("request_id").notNull(),
    kind: text("kind").notNull(),
    state: text("state").notNull().default("queued"),
    seats: integer("seats").notNull(),
    interval: text("interval").notNull(),
    transactionId: text("transaction_id").unique(),
    leaseId: uuid("lease_id"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    reasonCode: text("reason_code"),
    ...timestamps(),
    maximumChargeMinor: integer("maximum_charge_minor"),
  },
  (t) => [
    unique("sandbox_command_key").on(t.organisationId, t.requestId),
    check(
      "sandbox_command_valid",
      sql`${t.kind} IN ('checkout','increase','decrease','cancel') AND ${t.state} IN ('queued','submitting','accepted','unknown','failed','applied') AND ${t.interval} IN ('month','year') AND ${t.seats} BETWEEN 2 AND 100000`,
    ),
    uniqueIndex("sandbox_one_pending_command")
      .on(t.organisationId)
      .where(sql`${t.state} IN ('queued','submitting','unknown')`),
  ],
);
export const sandboxBillingEvents = pgTable(
  "sandbox_billing_events",
  {
    eventId: text("event_id").primaryKey(),
    eventType: text("event_type").notNull(),
    resourceId: text("resource_id").notNull(),
    digest: text("digest").notNull(),
    state: text("state").notNull().default("pending"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    leaseId: uuid("lease_id"),
    leaseUntil: timestamp("lease_until", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    retryAt: timestamp("retry_at", { withTimezone: true }).notNull().defaultNow(),
    reasonCode: text("reason_code"),
    ...timestamps(),
  },
  (t) => [
    check(
      "sandbox_event_valid",
      sql`${t.state} IN ('pending','processing','done','quarantined','ignored') AND ${t.digest} ~ '^[a-f0-9]{64}$'`,
    ),
    index("sandbox_pending_events").on(t.state, t.retryAt),
  ],
);
export const sandboxBillingTransactions = pgTable(
  "sandbox_billing_transactions",
  {
    providerId: text("provider_id").primaryKey(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => sandboxBillingAccounts.organisationId),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    status: text("status").notNull(),
    seats: integer("seats").notNull(),
    interval: text("interval").notNull(),
    subtotal: bigint("subtotal", { mode: "number" }).notNull(),
    tax: bigint("tax", { mode: "number" }).notNull(),
    total: bigint("total", { mode: "number" }).notNull(),
    refunded: bigint("refunded", { mode: "number" }).notNull().default(0),
    periodStart: timestamp("period_start", { withTimezone: true }),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    check(
      "sandbox_transaction_money",
      sql`${t.subtotal}>=0 AND ${t.tax}>=0 AND ${t.total}=${t.subtotal}+${t.tax} AND ${t.refunded} BETWEEN 0 AND ${t.total} AND (${t.periodEnd} IS NULL OR ${t.periodEnd}>${t.periodStart})`,
    ),
    index("sandbox_transactions_org").on(t.organisationId, t.createdAt),
  ],
);

const engineeringMetadata = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  organisationId: uuid("organisation_id")
    .notNull()
    .references(() => organisations.id),
  version: integer("version").notNull().default(1),
  createdByUserId: uuid("created_by_user_id")
    .notNull()
    .references(() => users.id),
  updatedByUserId: uuid("updated_by_user_id")
    .notNull()
    .references(() => users.id),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  ...timestamps(),
});
export const engineeringProjects = pgTable(
  "engineering_projects",
  {
    ...engineeringMetadata(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull(),
  },
  (t) => [
    unique("engineering_project_tenant_id").on(t.organisationId, t.id),
    index("engineering_projects_tenant").on(t.organisationId, t.id),
    index("engineering_projects_recent_active")
      .on(t.organisationId, desc(t.updatedAt), desc(t.id))
      .where(sql`${t.deletedAt} is null`),
    check(
      "engineering_project_valid",
      sql`length(btrim(${t.name})) BETWEEN 1 AND 200 AND length(${t.description})<=2000 AND ${t.status} IN ('draft','active','archived') AND ${t.version}>0`,
    ),
  ],
);
export const pipelineAssets = pgTable(
  "pipeline_assets",
  {
    ...engineeringMetadata(),
    projectId: uuid("project_id").notNull(),
    identifier: text("identifier").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    assetType: text("asset_type").notNull(),
    status: text("status").notNull(),
    material: text("material").notNull(),
    insulation: text("insulation").notNull().default(""),
    lengthM: doublePrecision("length_m").notNull(),
    outerDiameterMm: doublePrecision("outer_diameter_mm").notNull(),
    wallThicknessMm: doublePrecision("wall_thickness_mm").notNull(),
    designPressureBarg: doublePrecision("design_pressure_barg").notNull(),
    designTemperatureC: doublePrecision("design_temperature_c").notNull(),
    waterDepthM: doublePrecision("water_depth_m").notNull(),
  },
  (t) => [
    unique("pipeline_asset_tenant_id").on(t.organisationId, t.id),
    unique("pipeline_asset_tenant_project_identity").on(t.organisationId, t.id, t.projectId),
    unique("pipeline_asset_identifier").on(t.organisationId, t.identifier),
    foreignKey({
      name: "pipeline_asset_project_tenant",
      columns: [t.organisationId, t.projectId],
      foreignColumns: [engineeringProjects.organisationId, engineeringProjects.id],
    }),
    index("pipeline_assets_project").on(t.organisationId, t.projectId, t.id),
    index("pipeline_assets_recent_active")
      .on(t.organisationId, desc(t.updatedAt), desc(t.id))
      .where(sql`${t.deletedAt} is null`),
    check(
      "pipeline_asset_valid",
      sql`length(${t.identifier}) BETWEEN 1 AND 80 AND ${t.identifier} ~ '^[A-Z0-9][A-Z0-9._/-]*$' AND length(btrim(${t.name})) BETWEEN 1 AND 200 AND length(${t.description})<=2000 AND length(btrim(${t.material})) BETWEEN 1 AND 200 AND length(${t.insulation})<=200 AND ${t.assetType} IN ('flowline','export_pipeline','riser','jumper') AND ${t.status} IN ('draft','active','retired') AND ${t.version}>0`,
    ),
    check(
      "pipeline_asset_dimensions",
      sql`${t.lengthM}>0 AND ${t.lengthM}<=9007199254740991 AND ${t.outerDiameterMm}>0 AND ${t.outerDiameterMm}<=9007199254740991 AND ${t.wallThicknessMm}>0 AND ${t.wallThicknessMm}*2<${t.outerDiameterMm} AND ${t.designPressureBarg}>0 AND ${t.designPressureBarg}<=9007199254740991 AND ${t.designTemperatureC}>=-273.15 AND ${t.designTemperatureC}<=9007199254740991 AND ${t.waterDepthM}>=0 AND ${t.waterDepthM}<=9007199254740991`,
    ),
  ],
);
export const operatingScenarios = pgTable(
  "operating_scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id),
    assetId: uuid("asset_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("draft"),
    modelInputs: jsonb("model_inputs").notNull().default({}),
    inputSources: jsonb("input_sources").notNull().default({}),
    version: integer("version").notNull().default(1),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id),
    updatedByUserId: uuid("updated_by_user_id")
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    unique("operating_scenario_tenant_id").on(t.organisationId, t.id),
    unique("operating_scenario_tenant_asset_identity").on(t.organisationId, t.assetId, t.id),
    foreignKey({
      name: "operating_scenario_asset_tenant",
      columns: [t.organisationId, t.assetId],
      foreignColumns: [pipelineAssets.organisationId, pipelineAssets.id],
    }),
    index("operating_scenarios_asset_cursor").on(t.organisationId, t.assetId, t.id),
    check(
      "operating_scenario_valid",
      sql`length(btrim(${t.name})) BETWEEN 1 AND 160 AND length(${t.description})<=2000 AND ${t.status}='draft' AND ${t.version}>0 AND jsonb_typeof(${t.modelInputs})='object' AND jsonb_typeof(${t.inputSources})='object'`,
    ),
  ],
);
const engineeringRevision = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  organisationId: uuid("organisation_id")
    .notNull()
    .references(() => organisations.id),
  recordId: uuid("record_id").notNull(),
  version: integer("version").notNull(),
  action: text("action").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  changedByUserId: uuid("changed_by_user_id")
    .notNull()
    .references(() => users.id),
});
export const projectRevisions = pgTable(
  "engineering_project_revisions",
  engineeringRevision(),
  (t) => [
    unique("project_revision_version").on(t.recordId, t.version),
    foreignKey({
      name: "project_revision_tenant",
      columns: [t.organisationId, t.recordId],
      foreignColumns: [engineeringProjects.organisationId, engineeringProjects.id],
    }),
    check(
      "project_revision_valid",
      sql`${t.version}>0 AND ${t.action} IN ('created','updated','deleted')`,
    ),
  ],
);
export const assetRevisions = pgTable("pipeline_asset_revisions", engineeringRevision(), (t) => [
  unique("asset_revision_version").on(t.recordId, t.version),
  foreignKey({
    name: "asset_revision_tenant",
    columns: [t.organisationId, t.recordId],
    foreignColumns: [pipelineAssets.organisationId, pipelineAssets.id],
  }),
  check(
    "asset_revision_valid",
    sql`${t.version}>0 AND ${t.action} IN ('created','updated','deleted')`,
  ),
]);
export const operatingScenarioRevisions = pgTable(
  "operating_scenario_revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id),
    scenarioId: uuid("scenario_id").notNull(),
    version: integer("version").notNull(),
    action: text("action").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
    changedByUserId: uuid("changed_by_user_id")
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    unique("operating_scenario_revision_version").on(t.scenarioId, t.version),
    unique("operating_scenario_revision_tenant_version").on(
      t.organisationId,
      t.scenarioId,
      t.version,
    ),
    foreignKey({
      name: "operating_scenario_revision_tenant",
      columns: [t.organisationId, t.scenarioId],
      foreignColumns: [operatingScenarios.organisationId, operatingScenarios.id],
    }),
    check(
      "operating_scenario_revision_valid",
      sql`${t.version}>0 AND ${t.action} IN ('created','updated') AND jsonb_typeof(${t.snapshot})='object'`,
    ),
  ],
);

export const engineeringAssessments = pgTable(
  "engineering_assessments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organisationId: uuid("organisation_id").notNull(),
    projectId: uuid("project_id").notNull(),
    assetId: uuid("asset_id").notNull(),
    scenarioId: uuid("scenario_id").notNull(),
    sourceScenarioRevision: integer("source_scenario_revision").notNull(),
    inputSnapshot: jsonb("input_snapshot").$type<Record<string, number>>().notNull(),
    inputProvenanceSnapshot: jsonb("input_provenance_snapshot")
      .$type<Record<string, string>>()
      .notNull(),
    inputSnapshotSha256: text("input_snapshot_sha256").notNull(),
    modelVersion: text("model_version").notNull(),
    status: engineeringAssessmentStatus("status")
      .notNull()
      .default("awaiting_scientific_authorization"),
    createdByUserId: uuid("created_by_user_id").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    executionRequestId: uuid("execution_request_id"),
    executionLeaseId: uuid("execution_lease_id"),
    executionLeaseUntil: timestamp("execution_lease_until", { withTimezone: true }),
    executionAttemptCount: integer("execution_attempt_count").notNull().default(0),
    executionNextAttemptAt: timestamp("execution_next_attempt_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    executionMetadata: jsonb("execution_metadata").$type<Record<string, unknown> | null>(),
    modelOutputSnapshot: jsonb("model_output_snapshot").$type<Record<string, unknown> | null>(),
    failureCode: text("failure_code"),
    failureMessage: text("failure_message"),
  },
  (t) => [
    unique("engineering_assessment_tenant_id").on(t.organisationId, t.id),
    unique("engineering_assessment_idempotency").on(t.organisationId, t.idempotencyKey),
    unique("engineering_assessment_scenario_revision_model").on(
      t.organisationId,
      t.scenarioId,
      t.sourceScenarioRevision,
      t.modelVersion,
    ),
    uniqueIndex("engineering_assessment_execution_request")
      .on(t.executionRequestId)
      .where(sql`${t.executionRequestId} IS NOT NULL`),
    foreignKey({
      name: "engineering_assessment_project_tenant",
      columns: [t.organisationId, t.projectId],
      foreignColumns: [engineeringProjects.organisationId, engineeringProjects.id],
    }),
    foreignKey({
      name: "engineering_assessment_asset_project_tenant",
      columns: [t.organisationId, t.assetId, t.projectId],
      foreignColumns: [pipelineAssets.organisationId, pipelineAssets.id, pipelineAssets.projectId],
    }),
    foreignKey({
      name: "engineering_assessment_scenario_asset_tenant",
      columns: [t.organisationId, t.assetId, t.scenarioId],
      foreignColumns: [
        operatingScenarios.organisationId,
        operatingScenarios.assetId,
        operatingScenarios.id,
      ],
    }),
    foreignKey({
      name: "engineering_assessment_source_revision_tenant",
      columns: [t.organisationId, t.scenarioId, t.sourceScenarioRevision],
      foreignColumns: [
        operatingScenarioRevisions.organisationId,
        operatingScenarioRevisions.scenarioId,
        operatingScenarioRevisions.version,
      ],
    }),
    foreignKey({
      name: "engineering_assessment_creator",
      columns: [t.createdByUserId],
      foreignColumns: [users.id],
    }),
    index("engineering_assessments_workspace_history").on(
      t.organisationId,
      desc(t.createdAt),
      desc(t.id),
    ),
    index("engineering_assessments_scenario_history").on(
      t.organisationId,
      t.scenarioId,
      desc(t.sourceScenarioRevision),
    ),
    check(
      "engineering_assessment_snapshot_valid",
      sql`${t.sourceScenarioRevision}>0 AND ${t.inputSnapshotSha256} ~ '^[a-f0-9]{64}$' AND ${t.modelVersion} ~ '^legacy-v2\\.1-[a-f0-9]{12}$' AND public.faip_assessment_payload_valid(${t.inputSnapshot},${t.inputProvenanceSnapshot})`,
    ),
    check(
      "engineering_assessment_lifecycle_valid",
      sql`(${t.status} IN ('draft','awaiting_scientific_authorization','queued','running') AND ${t.completedAt} IS NULL AND ${t.modelOutputSnapshot} IS NULL AND ${t.failureCode} IS NULL AND ${t.failureMessage} IS NULL) OR (${t.status}='completed' AND ${t.completedAt} IS NOT NULL AND ${t.modelOutputSnapshot} IS NOT NULL AND jsonb_typeof(${t.modelOutputSnapshot})='object' AND ${t.failureCode} IS NULL AND ${t.failureMessage} IS NULL) OR (${t.status}='failed' AND ${t.completedAt} IS NOT NULL AND ${t.modelOutputSnapshot} IS NULL AND ${t.failureCode} IN ('MODEL_UNAVAILABLE','MODEL_TIMEOUT','INVALID_MODEL_RESPONSE','EXECUTION_FAILED') AND ${t.failureMessage}='The assessment could not be completed.')`,
    ),
    check(
      "engineering_assessment_execution_metadata_object",
      sql`${t.executionMetadata} IS NULL OR jsonb_typeof(${t.executionMetadata})='object'`,
    ),
    check("engineering_assessment_attempt_count", sql`${t.executionAttemptCount} BETWEEN 0 AND 3`),
    check(
      "engineering_assessment_lease_pair",
      sql`(${t.executionLeaseId} IS NULL)=(${t.executionLeaseUntil} IS NULL)`,
    ),
  ],
);

// Deliberately has no grants for application roles. Scientific approval is a
// separately governed, exact-model-version record and has no seeded rows.
export const scientificModelApprovals = pgTable(
  "faip_scientific_model_approvals",
  {
    modelVersion: text("model_version").primaryKey(),
    status: text("status").notNull(),
    approvalReference: text("approval_reference").notNull(),
    recordedBy: text("recorded_by").notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("scientific_model_approval_version", sql`${t.modelVersion} ~ '^legacy-v2\\.1-[a-f0-9]{12}$'`),
    check("scientific_model_approval_status", sql`${t.status} IN ('approved','revoked')`),
    check(
      "scientific_model_approval_record",
      sql`length(btrim(${t.approvalReference})) BETWEEN 1 AND 500 AND length(btrim(${t.recordedBy})) BETWEEN 1 AND 200 AND ((${t.status}='approved')=(${t.approvedAt} IS NOT NULL))`,
    ),
  ],
);
