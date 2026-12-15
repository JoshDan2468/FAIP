export const channelName = "faip-session-events";
export function clearTabDrafts() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith("faip-draft:")) sessionStorage.removeItem(key);
    }
  } catch {
    /* Browser storage may be unavailable. */
  }
}
export function announceLogout() {
  clearTabDrafts();
  try {
    localStorage.setItem(channelName, JSON.stringify({ type: "logout", nonce: Date.now() }));
  } catch {
    /* The server session is already revoked when browser storage is unavailable. */
  }
  const channel =
    typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName);
  channel?.postMessage({ type: "logout" });
  channel?.close();
}
