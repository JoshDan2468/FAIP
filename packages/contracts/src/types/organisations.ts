export type OrgMemberRole = "admin" | "engineer" | "viewer";

export interface Organisation {
  id: string;
  name: string;
  industry: string;
  country: string;
  companySize: string;
  teamSize: number;
  seatsTotal: number;
  seatsUsed: number;
  createdAt: string;
}

export interface OrganisationMember {
  id: string;
  orgId: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: OrgMemberRole;
  joinedAt: string;
  status: "active" | "invited" | "suspended";
}

