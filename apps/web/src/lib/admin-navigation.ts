import type { AdminSection } from "@/lib/admin";
export const adminTitles: Record<AdminSection | "overview", string> = {
  overview: "Overview",
  users: "Users",
  organisations: "Organisations",
  subscriptions: "Subscriptions",
  usage: "Assessment Usage",
  "model-operations": "Model Operations",
  audit: "Audit Logs",
  health: "System Health",
  settings: "Settings",
};
