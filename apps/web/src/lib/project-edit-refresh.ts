export async function refreshAfterProjectEdit(
  invalidate: () => Promise<unknown>,
  onRefreshFailure: () => void,
): Promise<void> {
  try {
    await invalidate();
  } catch {
    onRefreshFailure();
  }
}
