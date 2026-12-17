/**
 * Page identity for the competitor diff.
 * www and a trailing slash do not make two URLs different pages.
 */

export function pageIdentity(url: URL): string {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "") || "/";
  return `${host}${path}${url.search}`;
}

export function sameAuditPage(a: URL, b: URL): boolean {
  return pageIdentity(a) === pageIdentity(b);
}
