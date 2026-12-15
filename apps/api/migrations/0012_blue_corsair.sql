CREATE TABLE "sandbox_billing_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider_subscription_id" text,
	"customer_id" text,
	"interval" text NOT NULL,
	"seats" integer NOT NULL,
	"status" text DEFAULT 'pending_activation' NOT NULL,
	"paid_until" timestamp with time zone,
	"recovery_until" timestamp with time zone,
	"pending_seats" integer,
	"change_at" timestamp with time zone,
	"cancel_at" timestamp with time zone,
	"observed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sandbox_billing_accounts_organisation_id_unique" UNIQUE("organisation_id"),
	CONSTRAINT "sandbox_billing_accounts_provider_subscription_id_unique" UNIQUE("provider_subscription_id"),
	CONSTRAINT "sandbox_account_valid" CHECK ("sandbox_billing_accounts"."seats" BETWEEN 2 AND 100000 AND ("sandbox_billing_accounts"."pending_seats" IS NULL OR "sandbox_billing_accounts"."pending_seats" BETWEEN 2 AND "sandbox_billing_accounts"."seats") AND "sandbox_billing_accounts"."interval" IN ('month','year') AND "sandbox_billing_accounts"."status" IN ('pending_activation','active','past_due','cancelled','expired','suspended') AND "sandbox_billing_accounts"."version">0)
);
--> statement-breakpoint
CREATE TABLE "sandbox_billing_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"resource_id" text NOT NULL,
	"digest" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"lease_id" uuid,
	"lease_until" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"retry_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sandbox_event_valid" CHECK ("sandbox_billing_events"."state" IN ('pending','processing','done','quarantined','ignored') AND "sandbox_billing_events"."digest" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
CREATE TABLE "sandbox_billing_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"state" text DEFAULT 'queued' NOT NULL,
	"seats" integer NOT NULL,
	"interval" text NOT NULL,
	"transaction_id" text,
	"lease_id" uuid,
	"lease_until" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reason_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sandbox_billing_operations_transaction_id_unique" UNIQUE("transaction_id"),
	CONSTRAINT "sandbox_command_key" UNIQUE("organisation_id","request_id"),
	CONSTRAINT "sandbox_command_valid" CHECK ("sandbox_billing_operations"."kind" IN ('checkout','increase','decrease','cancel') AND "sandbox_billing_operations"."state" IN ('queued','submitting','accepted','unknown','failed','applied') AND "sandbox_billing_operations"."interval" IN ('month','year') AND "sandbox_billing_operations"."seats" BETWEEN 2 AND 100000)
);
--> statement-breakpoint
CREATE TABLE "sandbox_billing_transactions" (
	"provider_id" text PRIMARY KEY NOT NULL,
	"organisation_id" uuid NOT NULL,
	"provider_subscription_id" text NOT NULL,
	"status" text NOT NULL,
	"seats" integer NOT NULL,
	"interval" text NOT NULL,
	"subtotal" bigint NOT NULL,
	"tax" bigint NOT NULL,
	"total" bigint NOT NULL,
	"refunded" bigint DEFAULT 0 NOT NULL,
	"period_start" timestamp with time zone,
	"period_end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sandbox_transaction_money" CHECK ("sandbox_billing_transactions"."subtotal">=0 AND "sandbox_billing_transactions"."tax">=0 AND "sandbox_billing_transactions"."total"="sandbox_billing_transactions"."subtotal"+"sandbox_billing_transactions"."tax" AND "sandbox_billing_transactions"."refunded" BETWEEN 0 AND "sandbox_billing_transactions"."total" AND ("sandbox_billing_transactions"."period_end" IS NULL OR "sandbox_billing_transactions"."period_end">"sandbox_billing_transactions"."period_start"))
);
--> statement-breakpoint
ALTER TABLE "sandbox_billing_accounts" ADD CONSTRAINT "sandbox_billing_accounts_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sandbox_billing_operations" ADD CONSTRAINT "sandbox_billing_operations_organisation_id_sandbox_billing_accounts_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."sandbox_billing_accounts"("organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sandbox_billing_transactions" ADD CONSTRAINT "sandbox_billing_transactions_organisation_id_sandbox_billing_accounts_organisation_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."sandbox_billing_accounts"("organisation_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sandbox_pending_events" ON "sandbox_billing_events" USING btree ("state","retry_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sandbox_one_pending_command" ON "sandbox_billing_operations" USING btree ("organisation_id") WHERE "sandbox_billing_operations"."state" IN ('queued','submitting','unknown');--> statement-breakpoint
CREATE INDEX "sandbox_transactions_org" ON "sandbox_billing_transactions" USING btree ("organisation_id","created_at");