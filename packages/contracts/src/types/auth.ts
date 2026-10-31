export type FaipRole =
  "individual-engineer" | "researcher" | "organisation" | "platform-admin" | "org-admin";

export interface FaipPlanChoice {
  plan: "Free" | "Professional Team" | "Enterprise";
  billing: "monthly" | "annual";
  seats: number;
}

export interface FaipUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: FaipRole;
  jobTitle?: string;
  organisation?: string;
  usage?: string[];
  workspaceName?: string;
  teamSize?: number;
  companyName?: string;
  plan?: FaipPlanChoice | null;
  onboarded?: boolean;
  createdAt: string;
}
