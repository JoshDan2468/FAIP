CREATE TABLE "billing_plan_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_code" text NOT NULL,
	"version" integer NOT NULL,
	"minimum_seats" integer NOT NULL,
	"maximum_seats" integer,
	"published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_version_number" UNIQUE("plan_code","version"),
	CONSTRAINT "billing_version_code" UNIQUE("id","plan_code"),
	CONSTRAINT "billing_version_limits" CHECK ("billing_plan_versions"."version">0 AND "billing_plan_versions"."minimum_seats">0 AND ("billing_plan_versions"."maximum_seats" IS NULL OR "billing_plan_versions"."maximum_seats">="billing_plan_versions"."minimum_seats") AND ("billing_plan_versions"."plan_code"<>'professional_team' OR "billing_plan_versions"."minimum_seats">=2) AND ("billing_plan_versions"."plan_code"<>'free' OR ("billing_plan_versions"."minimum_seats"=1 AND "billing_plan_versions"."maximum_seats"=1)))
);
--> statement-breakpoint
CREATE TABLE "billing_plans" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "billing_plan_code" CHECK ("billing_plans"."code" IN ('free','professional_team','enterprise'))
);
--> statement-breakpoint
CREATE TABLE "organisation_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"plan_version_id" uuid NOT NULL,
	"plan_code" text NOT NULL,
	"status" text NOT NULL,
	"seat_quantity" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisation_subscriptions_organisation_id_unique" UNIQUE("organisation_id"),
	CONSTRAINT "subscription_org_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "subscription_state" CHECK ("organisation_subscriptions"."status" IN ('free','trialing','pending_activation','active','past_due','cancelled','expired','suspended') AND ("organisation_subscriptions"."status"<>'free' OR "organisation_subscriptions"."plan_code"='free') AND ("organisation_subscriptions"."plan_code"<>'free' OR "organisation_subscriptions"."status" IN ('free','cancelled','expired','suspended'))),
	CONSTRAINT "subscription_seats" CHECK ("organisation_subscriptions"."seat_quantity" BETWEEN 1 AND 100000 AND "organisation_subscriptions"."version">0 AND ("organisation_subscriptions"."plan_code"<>'professional_team' OR "organisation_subscriptions"."seat_quantity">=2) AND ("organisation_subscriptions"."plan_code"<>'free' OR "organisation_subscriptions"."seat_quantity"=1))
);
--> statement-breakpoint
CREATE TABLE "plan_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_version_id" uuid NOT NULL,
	"feature" text NOT NULL,
	"enabled" boolean NOT NULL,
	"monthly_limit" integer,
	CONSTRAINT "plan_feature" UNIQUE("plan_version_id","feature"),
	CONSTRAINT "plan_feature_key" CHECK ("plan_entitlements"."feature" IN ('workspace.read','assessments.write','predictions.execute') AND ("plan_entitlements"."monthly_limit" IS NULL OR "plan_entitlements"."monthly_limit">=0))
);
--> statement-breakpoint
CREATE TABLE "subscription_seat_allocations" (
	"membership_id" uuid PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"allocated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"feature" text NOT NULL,
	"units" integer NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_idempotency" UNIQUE("organisation_id","idempotency_key"),
	CONSTRAINT "usage_valid" CHECK ("subscription_usage_events"."units">0 AND "subscription_usage_events"."feature" IN ('assessments.write','predictions.execute'))
);
--> statement-breakpoint
ALTER TABLE "billing_plan_versions" ADD CONSTRAINT "billing_plan_versions_plan_code_billing_plans_code_fk" FOREIGN KEY ("plan_code") REFERENCES "public"."billing_plans"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_subscriptions" ADD CONSTRAINT "organisation_subscriptions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_subscriptions" ADD CONSTRAINT "subscription_plan_version" FOREIGN KEY ("plan_version_id","plan_code") REFERENCES "public"."billing_plan_versions"("id","plan_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_entitlements" ADD CONSTRAINT "plan_entitlements_plan_version_id_billing_plan_versions_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."billing_plan_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_seat_allocations" ADD CONSTRAINT "seat_membership_tenant" FOREIGN KEY ("organisation_id","membership_id") REFERENCES "public"."organisation_memberships"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_seat_allocations" ADD CONSTRAINT "seat_subscription_tenant" FOREIGN KEY ("organisation_id","subscription_id") REFERENCES "public"."organisation_subscriptions"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_usage_events" ADD CONSTRAINT "usage_subscription_tenant" FOREIGN KEY ("organisation_id","subscription_id") REFERENCES "public"."organisation_subscriptions"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "subscription_plan_status" ON "organisation_subscriptions" USING btree ("plan_code","status");--> statement-breakpoint
CREATE INDEX "seats_subscription" ON "subscription_seat_allocations" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "usage_period" ON "subscription_usage_events" USING btree ("organisation_id","feature","occurred_at");