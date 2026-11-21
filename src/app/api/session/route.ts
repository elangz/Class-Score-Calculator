/**
 * GET /api/session: who is signed in, so the calculator knows whether to save
 * courses to the account or to this browser.
 * DELETE /api/session: signs out this browser.
 */
import { clearSessionCookie, getAuthDeps, getCurrentUser, getSessionToken } from "@/lib/auth/server";
import { isSameOrigin } from "@/lib/auth/origin";
import { logOut } from "@/lib/auth/service";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  return Response.json(
    { user: user ? { id: user.id, email: user.email, isAdmin: user.isAdmin } : null },
    { headers: noStore }
  );
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request.headers)) {
    return Response.json({ error: "Cross-site request refused." }, { status: 403, headers: noStore });
  }
  const token = await getSessionToken();
  if (token) await logOut(getAuthDeps(), token);
  await clearSessionCookie();
  return new Response(null, { status: 204, headers: noStore });
}
