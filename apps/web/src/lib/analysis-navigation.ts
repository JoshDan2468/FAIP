/** Full navigation loads the authorized server-rendered completed results route. */
export function openCompletedAnalysis(organisationId: string, assessmentId: string) {
  window.location.assign(
    `/app/workspaces/${encodeURIComponent(organisationId)}/results/${encodeURIComponent(assessmentId)}`,
  );
}
