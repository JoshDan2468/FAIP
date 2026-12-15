import { describe, it, expect } from "vitest";
import { entitlementDecision, lifecycle } from "../modules/subscriptions/service.js";
import { subscriptionConfigurationSchema, subscriptionStateSchema } from "@faip/contracts";

describe("subscription admission decisions",()=>{
  const input={feature:"assessments.write" as const,roleAllowed:true,status:"active" as const,enabled:true,limit:2,used:1};
  it("combines roles, lifecycle, plan permission and usage",()=>{
    expect(entitlementDecision(input).allowed).toBe(true);
    expect(entitlementDecision({...input,roleAllowed:false}).reason).toBe("role_denied");
    expect(entitlementDecision({...input,status:null}).reason).toBe("no_subscription");
    for(const status of ["pending_activation","past_due","cancelled","expired","suspended"] as const)
      expect(entitlementDecision({...input,status}).reason).toBe("subscription_inactive");
    expect(entitlementDecision({...input,enabled:false}).reason).toBe("plan_denied");
    expect(entitlementDecision({...input,used:2}).reason).toBe("usage_exhausted");
  });
  it("never opens model execution for any plan or lifecycle state",()=>{
    for(const status of subscriptionStateSchema.options)
      expect(entitlementDecision({...input,status,feature:"predictions.execute",limit:null}).reason).toBe("model_validation_required");
  });
  it("keeps workspace reading available to authorised existing members",()=>{
    expect(entitlementDecision({...input,feature:"workspace.read",status:null,enabled:false}).allowed).toBe(true);
  });
  it("rejects browser-controlled lifecycle fields and invalid capacities",()=>{
    const config={planVersionId:"70a00000-0000-4000-8000-000000000002",seatQuantity:2,expectedVersion:0};
    expect(subscriptionConfigurationSchema.safeParse(config).success).toBe(true);
    for(const extra of [{status:"active"},{seatQuantity:0},{seatQuantity:1.5},{expectedVersion:-1}])
      expect(subscriptionConfigurationSchema.safeParse({...config,...extra}).success).toBe(false);
    expect(lifecycle.active).not.toContain("pending_activation");
    expect(lifecycle.pending_activation).toContain("active");
  });
});
