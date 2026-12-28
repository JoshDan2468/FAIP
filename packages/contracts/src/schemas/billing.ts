import { z } from "zod";

export const billingPlanCodeSchema = z.enum(["free", "professional_team", "enterprise"]);
export const subscriptionStateSchema = z.enum([
  "free",
  "trialing",
  "pending_activation",
  "active",
  "past_due",
  "cancelled",
  "expired",
  "suspended",
]);
export const featureKeySchema = z.enum([
  "workspace.read",
  "assessments.write",
  "predictions.execute",
]);
export const planEntitlementSchema = z
  .object({
    feature: featureKeySchema,
    enabled: z.boolean(),
    monthlyLimit: z.number().int().nonnegative().nullable(),
  })
  .strict();
export const billingPlanSchema = z
  .object({
    id: z.string().uuid(),
    code: billingPlanCodeSchema,
    name: z.string(),
    version: z.number().int().positive(),
    minimumSeats: z.number().int().positive(),
    maximumSeats: z.number().int().positive().nullable(),
    entitlements: z.array(planEntitlementSchema),
    commercialTerms: z.enum(["no_payment_required", "not_configured", "negotiated"]),
  })
  .strict();
export const billingPlansSchema = z
  .object({ plans: z.array(billingPlanSchema), paymentsEnabled: z.literal(false) })
  .strict();
export const subscriptionConfigurationSchema = z
  .object({
    planVersionId: z.string().uuid(),
    seatQuantity: z.number().int().min(1).max(100000),
    expectedVersion: z.number().int().nonnegative(),
  })
  .strict();
export const subscriptionCancellationSchema = z
  .object({ expectedVersion: z.number().int().positive() })
  .strict();
export const billingSubscriptionSchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    planVersionId: z.string().uuid(),
    planCode: billingPlanCodeSchema,
    status: subscriptionStateSchema,
    seatQuantity: z.number().int().positive(),
    version: z.number().int().positive(),
    updatedAt: z.string().datetime({ offset: true }),
  })
  .strict();
export const seatUsageSchema = z
  .object({
    quantity: z.number().int().positive().nullable(),
    allocated: z.number().int().nonnegative(),
    available: z.number().int().nonnegative().nullable(),
    activeMembers: z.number().int().nonnegative(),
    pendingInvitations: z.number().int().nonnegative(),
    reservationPolicy: z.literal("active_members_only"),
  })
  .strict();
export const currentSubscriptionSchema = z
  .object({
    subscription: billingSubscriptionSchema.nullable(),
    seats: seatUsageSchema,
    canManage: z.boolean(),
    paymentsEnabled: z.literal(false),
  })
  .strict();
export const customerSubscriptionSummarySchema = z
  .object({
    subscription: z
      .object({ planCode: billingPlanCodeSchema, status: subscriptionStateSchema })
      .strict()
      .nullable(),
    canManage: z.boolean(),
    paymentsEnabled: z.literal(false),
  })
  .strict();
export const entitlementDecisionSchema = z
  .object({
    feature: featureKeySchema,
    allowed: z.boolean(),
    reason: z.enum([
      "allowed",
      "role_denied",
      "no_subscription",
      "subscription_inactive",
      "plan_denied",
      "usage_exhausted",
      "model_validation_required",
    ]),
    monthlyLimit: z.number().int().nonnegative().nullable(),
    used: z.number().int().nonnegative(),
  })
  .strict();
export const currentEntitlementsSchema = z
  .object({
    organisationId: z.string().uuid(),
    decisions: z.array(entitlementDecisionSchema),
    modelValidationApproved: z.literal(false),
  })
  .strict();
export const subscriptionPageQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    size: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict();
const seatTotals = {
  subscriptions: z.number().int().nonnegative(),
  allocatedSeats: z.number().int().nonnegative(),
  availableSeats: z.number().int().nonnegative(),
};
export const adminSubscriptionsSchema = z
  .object({
    asOf: z.string().datetime({ offset: true }),
    page: z.number().int(),
    size: z.number().int(),
    total: z.number().int().nonnegative(),
    items: z.array(
      z
        .object({
          organisationId: z.string().uuid(),
          organisationName: z.string(),
          planCode: billingPlanCodeSchema,
          status: subscriptionStateSchema,
          seatQuantity: z.number().int(),
          allocatedSeats: z.number().int(),
          availableSeats: z.number().int(),
        })
        .strict(),
    ),
    totals: z
      .object({ ...seatTotals, unconfiguredOrganisations: z.number().int().nonnegative() })
      .strict(),
    byPlan: z.array(
      z.object({ code: billingPlanCodeSchema, name: z.string(), ...seatTotals }).strict(),
    ),
    byStatus: z.array(
      z
        .object({ status: subscriptionStateSchema, subscriptions: z.number().int().nonnegative() })
        .strict(),
    ),
  })
  .strict();
export type BillingPlan = z.infer<typeof billingPlanSchema>;
export type CurrentSubscription = z.infer<typeof currentSubscriptionSchema>;
export type CustomerSubscriptionSummary = z.infer<typeof customerSubscriptionSummarySchema>;
export type EntitlementDecision = z.infer<typeof entitlementDecisionSchema>;
export type SubscriptionState = z.infer<typeof subscriptionStateSchema>;
export type SubscriptionConfiguration = z.infer<typeof subscriptionConfigurationSchema>;
