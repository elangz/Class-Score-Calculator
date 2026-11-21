/**
 * PUT /api/courses/:id saves one course to the signed-in account.
 * DELETE /api/courses/:id removes it.
 *
 * Both check the session and that the request comes from this site.
 * Saves are last-write-wins on the course's updatedAt.
 */
import { getAuthDeps, getCurrentUser } from "@/lib/auth/server";
import { isSameOrigin } from "@/lib/auth/origin";
import { COURSE_ID_PATTERN, parseSavedCourse } from "@/lib/import";

/** Most courses one account can store. */
const MAX_COURSES_PER_USER = 200;
/** Largest course body accepted, in bytes. A big course is well under 100 KB. */
const MAX_BODY_BYTES = 512 * 1024;

const noStore = { "Cache-Control": "no-store" };

function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers: noStore });
}

async function authorize(request: Request, params: Promise<{ id: string }>) {
  if (!isSameOrigin(request.headers)) return { response: error(403, "Cross-site request refused.") };
  const user = await getCurrentUser();
  if (!user) return { response: error(401, "Not signed in.") };
  const { id } = await params;
  if (!COURSE_ID_PATTERN.test(id)) return { response: error(400, "Invalid course id.") };
  return { user, id };
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, params);
  if ("response" in auth) return auth.response;

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return error(413, "This course is too large to save.");
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return error(400, "The request body isn't valid JSON.");
  }

  const parsed = parseSavedCourse(body);
  if (!parsed.success) return error(400, `Invalid course: ${parsed.error}`);
  if (parsed.course.id !== auth.id) return error(400, "The course id doesn't match the URL.");

  const { repo } = getAuthDeps();
  if ((await repo.countCourses(auth.user.id)) >= MAX_COURSES_PER_USER) {
    // At the cap, only updates to a course that's already saved are allowed.
    const existing = await repo.listCourses(auth.user.id);
    if (!existing.some((c) => c.courseId === auth.id)) {
      return error(409, `An account can store at most ${MAX_COURSES_PER_USER} courses.`);
    }
  }

  await repo.upsertCourse(auth.user.id, auth.id, parsed.course, new Date(parsed.course.updatedAt));
  return new Response(null, { status: 204, headers: noStore });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authorize(request, params);
  if ("response" in auth) return auth.response;
  await getAuthDeps().repo.deleteCourse(auth.user.id, auth.id);
  return new Response(null, { status: 204, headers: noStore });
}
