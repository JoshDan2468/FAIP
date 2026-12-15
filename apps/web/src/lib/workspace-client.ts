export class WorkspaceError extends Error {}
const safeErrors: Record<string, string> = {
  UNAUTHENTICATED: "Your session is unavailable. Please sign in again.",
  PERMISSION_DENIED: "You do not have permission to perform this action.",
  SCIENTIFIC_APPROVAL_REQUIRED:
    "The model version is not scientifically approved for this analysis.",
  ASSESSMENT_EXECUTION_DISABLED:
    "Analysis execution is unavailable pending scientific authorization.",
  ASSESSMENT_EXECUTION_UNAVAILABLE: "Analysis execution is temporarily unavailable.",
  INVITATION_DELIVERY_FAILED: "The invitation could not be sent. Please try again.",
  INVITATION_EXISTS: "A pending invitation already exists for this email address.",
  INVITATION_UNAVAILABLE: "This invitation is unavailable or has expired.",
  INVITATION_CLOSED: "This invitation is no longer open.",
  MEMBERSHIP_EXISTS: "This person already belongs to the workspace.",
  PROJECT_HAS_ASSETS: "Move or delete linked assets before deleting this project.",
  LAST_OWNER: "The last workspace owner cannot be removed.",
  REAUTHENTICATION_REQUIRED: "A fresh sign-in is required for this action.",
  PROFILE_REQUIRED: "Complete the required profile details before continuing.",
  ASSESSMENT_INPUTS_INCOMPLETE:
    "Complete the required engineering inputs before preparing an assessment.",
  ASSESSMENT_PROVENANCE_INCOMPLETE:
    "Input source details are incomplete. Review the engineering inputs.",
  DEMONSTRATION_RATE_LIMITED: "Demonstration limit reached. Wait before starting another analysis.",
};
function safeFailure(status: number, code: unknown) {
  if (typeof code === "string" && safeErrors[code]) return safeErrors[code];
  if (status === 401) return "Your session is unavailable. Please sign in again.";
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "This record is unavailable or you do not have access to it.";
  if (status === 409)
    return "This record changed or the action conflicts with an existing record. Reload and try again.";
  if (status === 429) return "Too many requests. Please wait and try again.";
  if (status >= 500) return "The service is temporarily unavailable. Please try again.";
  return "Unable to complete this request. Check the details and try again.";
}
export async function workspaceRequest<T>(
  path: string,
  schema: { parse(value: unknown): T },
  method = "GET",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: "include",
      cache: "no-store",
      ...(method === "GET"
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
    });
  } catch {
    throw new WorkspaceError("Unable to connect. Please try again.");
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: { code?: unknown } } | null;
    throw new WorkspaceError(safeFailure(response.status, data?.error?.code));
  }
  try {
    return schema.parse(response.status === 204 ? null : await response.json());
  } catch {
    throw new WorkspaceError("The service returned an unexpected response. Please try again.");
  }
}
export const emptyResponse = { parse: () => undefined };
