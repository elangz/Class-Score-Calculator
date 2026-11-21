/**
 * CSRF check for the JSON API routes: true only if the request's Origin is
 * this site. Browsers always send Origin on PUT, POST and DELETE requests,
 * and a page on another site can't change it.
 *
 * Behind Apache the site's public host arrives in X-Forwarded-Host, and
 * Apache may append to a value the client sent, so any listed host counts.
 * That's still safe: a cross-site page can't set X-Forwarded-Host without a
 * CORS preflight, which these routes never approve.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  if (!origin) return false;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    // Includes the literal "null" origin from sandboxed pages.
    return false;
  }

  const hosts = [...(headers.get("x-forwarded-host") ?? "").split(","), headers.get("host") ?? ""]
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

  return hosts.includes(originHost);
}
