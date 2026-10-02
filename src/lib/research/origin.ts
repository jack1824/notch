// The research routes answer only the Studio's own pages (the research judge report §3, stage 0):
// a request whose Origin is another site, or missing on a POST or DELETE, is refused, so another
// page cannot spend a student's searches or Assistant actions. NEXT_PUBLIC_SITE_URL is accepted
// too, for a deployment behind a proxy that rewrites the host.

/** A sentence to refuse the request with, or null when its Origin is the Studio's. */
export function checkResearchOrigin(request: Request, siteUrl: string | undefined = process.env.NEXT_PUBLIC_SITE_URL): string | null {
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET" ? null : "That request did not come from your Studio.";
  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // Never true for a request Next hands a route.
  }
  const host = request.headers.get("host");
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (siteUrl) {
    try {
      allowed.add(new URL(siteUrl).origin);
    } catch {
      // A malformed site address adds nothing.
    }
  }
  return allowed.has(origin) ? null : "That request did not come from your Studio.";
}
