/**
 * Legacy CBJ workspaces had no anchor-plan identifier. Send those links to
 * the narrowest reliable plan catalog so the user can choose the plan whose
 * Connections view they need.
 */
export function legacyCbjExplorePath(agencyId?: string): string {
  const params = new URLSearchParams({ type: "plans" });
  if (agencyId && /^[1-9]\d*$/.test(agencyId)) {
    params.set("agency", agencyId);
  }
  return `/explore?${params.toString()}`;
}
