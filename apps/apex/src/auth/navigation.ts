type PageLocation = Pick<Location, "pathname" | "search" | "hash">;

export function loginPath({ pathname, search, hash }: PageLocation): string {
  return `/login?next=${encodeURIComponent(pathname + search + hash)}`;
}

// Only return to Apex pages. The API reference lives at /api, but its
// descendants are gateway endpoints and must never be login destinations.
const APEX_PAGE = /^\/(?:$|(?:api|pma-matches|search)\/?$|(?:explore|extraction|agencies|plans|cbj)(?:\/|$))/;

export function loginDestination({ search, hash }: Pick<PageLocation, "search" | "hash">): string {
  const value = new URLSearchParams(search).get("next") || "/";
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\r\n\t]/.test(value)) {
    return "/";
  }
  const url = new URL(value, "https://local.invalid");
  if (!APEX_PAGE.test(url.pathname)) return "/";
  // Browser fragments aren't sent to the gateway, so an HTTP redirect may
  // preserve the original hash on /login instead of inside its next parameter.
  if (!url.hash) url.hash = hash;
  return url.pathname + url.search + url.hash;
}
