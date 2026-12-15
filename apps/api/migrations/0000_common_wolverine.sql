CREATE TYPE "public"."account_status" AS ENUM('active', 'suspended', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."invitation_status" AS ENUM('pending', 'accepted', 'revoked', 'expired');--> statement-breakpoint
CREATE TYPE "public"."membership_status" AS ENUM('invited', 'active', 'suspended', 'removed');--> statement-breakpoint
CREATE TYPE "public"."organisation_role" AS ENUM('owner', 'admin', 'engineer', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."organisation_status" AS ENUM('active', 'suspended', 'archived');--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"actor_user_id" uuid,
	"organisation_id" uuid,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "audit_scope" CHECK (("audit_events"."scope" = 'organisation' AND "audit_events"."organisation_id" IS NOT NULL) OR ("audit_events"."scope" = 'platform' AND "audit_events"."organisation_id" IS NULL)),
	CONSTRAINT "audit_action" CHECK ("audit_events"."action" ~ '^[a-z][a-z0-9_.]{1,99}$' AND "audit_events"."target_type" ~ '^[a-z][a-z0-9_]{1,49}$'),
	CONSTRAINT "audit_metadata" CHECK (jsonb_typeof("audit_events"."metadata") = 'object' AND ("audit_events"."metadata" - ARRAY['requestId','outcome','reasonCode']::text[]) = '{}'::jsonb AND octet_length("audit_events"."metadata"::text) <= 1024)
);
--> statement-breakpoint
CREATE TABLE "organisation_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"email" text NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"role" "organisation_role" DEFAULT 'viewer' NOT NULL,
	"status" "invitation_status" DEFAULT 'pending' NOT NULL,
	"token_digest" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisation_invitations_token_digest_unique" UNIQUE("token_digest"),
	CONSTRAINT "invitations_digest" CHECK ("organisation_invitations"."token_digest" ~ '^[a-f0-9]{64}$'),
	CONSTRAINT "invitations_email_normalized" CHECK ("organisation_invitations"."email" = lower(btrim("organisation_invitations"."email")) AND length("organisation_invitations"."email") BETWEEN 3 AND 320 AND position('@' in "organisation_invitations"."email") > 1),
	CONSTRAINT "invitations_expiry_order" CHECK ("organisation_invitations"."expires_at" > "organisation_invitations"."created_at"),
	CONSTRAINT "invitations_no_owner_grant" CHECK ("organisation_invitations"."role" <> 'owner'),
	CONSTRAINT "invitations_acceptance" CHECK (("organisation_invitations"."status" = 'accepted') = ("organisation_invitations"."accepted_at" IS NOT NULL AND "organisation_invitations"."accepted_by_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "organisation_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "organisation_role" DEFAULT 'viewer' NOT NULL,
	"status" "membership_status" DEFAULT 'invited' NOT NULL,
	"invited_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_org_user" UNIQUE("organisation_id","user_id"),
	CONSTRAINT "memberships_org_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "memberships_active_accepted" CHECK ("organisation_memberships"."status" <> 'active' OR "organisation_memberships"."accepted_at" IS NOT NULL),
	CONSTRAINT "memberships_invitation_times" CHECK ("organisation_memberships"."invited_at" IS NULL OR "organisation_memberships"."accepted_at" IS NULL OR "organisation_memberships"."accepted_at" >= "organisation_memberships"."invited_at")
);
--> statement-breakpoint
CREATE TABLE "organisations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "organisation_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organisations_name_length" CHECK (length(btrim("organisations"."name")) BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"status" "account_status" DEFAULT 'active' NOT NULL,
	"email_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_normalized" CHECK ("users"."email" = lower(btrim("users"."email")) AND length("users"."email") BETWEEN 3 AND 320 AND position('@' in "users"."email") > 1),
	CONSTRAINT "users_name_length" CHECK (length(btrim("users"."display_name")) BETWEEN 1 AND 200)
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_invitations" ADD CONSTRAINT "organisation_invitations_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_invitations" ADD CONSTRAINT "organisation_invitations_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_invitations" ADD CONSTRAINT "invitations_tenant_inviter" FOREIGN KEY ("organisation_id","invited_by_user_id") REFERENCES "public"."organisation_memberships"("organisation_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_memberships" ADD CONSTRAINT "organisation_memberships_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organisation_memberships" ADD CONSTRAINT "organisation_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_org_time" ON "audit_events" USING btree ("organisation_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_actor" ON "audit_events" USING btree ("actor_user_id");--> statement-breakpoint
CREATE INDEX "invitations_inviter" ON "organisation_invitations" USING btree ("organisation_id","invited_by_user_id");--> statement-breakpoint
CREATE INDEX "invitations_acceptor" ON "organisation_invitations" USING btree ("accepted_by_user_id");--> statement-breakpoint
CREATE INDEX "invitations_expiry" ON "organisation_invitations" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_pending_email" ON "organisation_invitations" USING btree ("organisation_id","email") WHERE "organisation_invitations"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "memberships_user_status" ON "organisation_memberships" USING btree ("user_id","status");