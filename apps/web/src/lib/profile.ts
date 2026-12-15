import { professionalProfileSchema, type ProfessionalProfile } from "@faip/contracts";
import { workspaceRequest } from "@/lib/workspace-client";

export function getProfile() {
  return workspaceRequest("/me/profile", professionalProfileSchema);
}

export function saveProfile(
  input: Omit<ProfessionalProfile, "version" | "required" | "completedAt"> & {
    expectedVersion: number;
  },
) {
  return workspaceRequest("/me/profile", professionalProfileSchema, "PATCH", input);
}

export function completeProfile() {
  return workspaceRequest("/me/profile/complete", professionalProfileSchema, "POST", {});
}
