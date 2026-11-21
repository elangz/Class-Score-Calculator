/**
 * GET /api/courses: every course saved to the signed-in account.
 */
import { getAuthDeps, getCurrentUser } from "@/lib/auth/server";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Not signed in." }, { status: 401, headers: noStore });
  }
  const courses = await getAuthDeps().repo.listCourses(user.id);
  return Response.json({ courses: courses.map((c) => c.data) }, { headers: noStore });
}
