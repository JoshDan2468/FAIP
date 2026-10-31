export type PlanTier = "Free" | "Professional Team" | "Enterprise";

export type BillingInterval = "monthly" | "annual";

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "cancelled";

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  tagline: string;
  monthlyPricePerSeat: number;
  annualPricePerSeat: number;
  minSeats: number;
  features: string[];
}

export interface SubscriptionDetails {
  plan: PlanTier;
  billing: BillingInterval;
  seats: number;
  status: SubscriptionStatus;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
}

