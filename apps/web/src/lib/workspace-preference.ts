// A user-scoped convenience hint, never authorization or identity state.
const key = (userId: string) => `faip:last-workspace:${userId}`;
export function preferredWorkspace(
  userId: string,
  authorisedIds: readonly string[],
): string | null {
  try {
    const value = localStorage.getItem(key(userId));
    if (value && authorisedIds.includes(value)) return value;
    if (value) localStorage.removeItem(key(userId));
  } catch {
    /* Storage can be disabled. Use the chooser. */
  }
  return null;
}
export function rememberWorkspace(userId: string, workspaceId: string) {
  try {
    localStorage.setItem(key(userId), workspaceId);
  } catch {
    /* Optional hint only. */
  }
}
