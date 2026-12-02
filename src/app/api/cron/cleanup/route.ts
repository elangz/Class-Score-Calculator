/**
 * GET /api/cron/cleanup: deletes expired sessions and reset links.
 * Run once a day by Vercel Cron (vercel.json). Vercel sends
 * "Authorization: Bearer $CRON_SECRET", and anything else is refused.
 */
import { timingSafeEqual } from "node:crypto";
import { getAuthDeps } from "@/lib/auth/server";

const noStore = { "Cache-Control": "no-store" };

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized." }, { status: 401, headers: noStore });
  }
  const deleted = await getAuthDeps().repo.deleteExpiredSessions(new Date());
  console.info(JSON.stringify({ event: "CLEANUP", deleted, at: new Date().toISOString() }));
  return Response.json({ deleted }, { headers: noStore });
}
