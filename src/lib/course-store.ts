/**
 * Where the calculator keeps courses.
 *
 * - localStore: this browser's localStorage, used when signed out.
 * - remote store: the signed-in account, through /api/courses. Courses are
 *   held in memory only, never written to localStorage, because every site on
 *   a shared domain (like csclub.uwaterloo.ca/~user) can read localStorage.
 */
import type { Course } from "@/types/course";
import {
  deleteCourse,
  ensureCourseName,
  getActiveCourseId,
  getCourseList,
  loadCourse,
  migrateCourse,
  saveCourse,
  setActiveCourseId,
  type CourseIndex,
} from "@/lib/persistence";
import { COURSE_ID_PATTERN } from "@/lib/import";
import { CURRENT_SCHEMA_VERSION } from "@/constants/defaults";
import { generateId } from "@/lib/utils";

export type SyncStatus = "local" | "saving" | "saved" | "error";

export interface Account {
  id: string;
  email: string;
  isAdmin: boolean;
}

export interface CourseStore {
  readonly kind: "local" | "remote";
  list(): CourseIndex[];
  load(id: string): Course | null;
  /** `keepalive` lets a save finish while the page is closing. */
  save(course: Course, options?: { keepalive?: boolean }): void | Promise<void>;
  remove(id: string): void | Promise<void>;
  getActiveId(): string | null;
  setActiveId(id: string): void;
}

export interface RemoteCourseStore extends CourseStore {
  readonly kind: "remote";
  /** Copies courses into the account. Ids the server won't accept get new ones. */
  importCourses(courses: Course[]): Promise<{
    imported: Course[];
    importedOriginalIds: string[];
    failed: number;
  }>;
}

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * fetch() and window.location don't add the base path the way <Link> does,
 * so add it here. `path` must start with "/".
 */
export function withBasePath(path: string): string {
  return `${BASE_PATH}${path}`;
}

export function appHomeUrl(): string {
  return BASE_PATH ? `${BASE_PATH}/` : "/";
}

/**
 * Signs out, then fully reloads the calculator. A full reload, not a client
 * navigation, so no copy of the account's courses stays in memory.
 */
export async function signOutAndReload(): Promise<void> {
  try {
    await fetch(withBasePath("/api/session"), { method: "DELETE" });
  } catch {
    // Reload anyway; the account page shows whether it worked.
  }
  window.location.assign(appHomeUrl());
}

export const localStore: CourseStore = {
  kind: "local",
  list: () => getCourseList(),
  load: (id) => loadCourse(id),
  save: (course) => saveCourse(course),
  remove: (id) => deleteCourse(id),
  getActiveId: () => getActiveCourseId(),
  setActiveId: (id) => setActiveCourseId(id),
};

/** The signed-in account, or null if signed out or the server can't be reached. */
export async function fetchAccount(): Promise<Account | null> {
  try {
    const response = await fetch(withBasePath("/api/session"), { cache: "no-store" });
    if (!response.ok) return null;
    const body = (await response.json()) as { user: Account | null };
    return body.user ?? null;
  } catch {
    return null;
  }
}

const ACTIVE_REMOTE_KEY = "class-score-calculator-active-account-course";

function toIndex(course: Course): CourseIndex {
  return { id: course.id, name: course.name, updatedAt: course.updatedAt };
}

/**
 * Loads the account's courses and returns a store that saves each change to
 * the server. Throws if the courses can't be loaded.
 *
 * A failed save isn't retried on its own; the next change to that course
 * sends it again. `onSync` reports progress and errors for the UI.
 */
export async function createRemoteStore(
  onSync: (status: SyncStatus, message: string | null) => void
): Promise<RemoteCourseStore> {
  const response = await fetch(withBasePath("/api/courses"), { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Couldn't load the account's courses (HTTP ${response.status}).`);
  }
  const body = (await response.json()) as { courses: Course[] };
  // Courses saved before version 2 still carry a letter grade scale.
  const cache = new Map<string, Course>(
    body.courses.map((stored) => {
      const migrated = stored.schemaVersion === CURRENT_SCHEMA_VERSION ? stored : migrateCourse(stored);
      const course = ensureCourseName(migrated);
      return [course.id, course];
    })
  );
  const failed = new Map<string, string>();
  let inFlight = 0;

  const report = () => {
    if (inFlight > 0) {
      onSync("saving", null);
      return;
    }
    const firstError = failed.values().next();
    if (firstError.done) onSync("saved", null);
    else onSync("error", firstError.value);
  };

  async function send(id: string, init: RequestInit): Promise<boolean> {
    inFlight += 1;
    report();
    try {
      const result = await fetch(withBasePath(`/api/courses/${encodeURIComponent(id)}`), init);
      if (result.ok) {
        failed.delete(id);
        return true;
      }
      const message =
        result.status === 401
          ? "You've been signed out, so changes aren't being saved. Sign in again."
          : ((await result.json().catch(() => null)) as { error?: string } | null)?.error ??
            `Saving failed (HTTP ${result.status}).`;
      failed.set(id, message);
      return false;
    } catch {
      failed.set(id, "Couldn't reach the server, so your latest changes aren't saved yet.");
      return false;
    } finally {
      inFlight -= 1;
      report();
    }
  }

  const put = (course: Course, keepalive = false) => {
    const json = JSON.stringify(course);
    return send(course.id, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: json,
      // Browsers cap keepalive bodies at 64 KB in total.
      keepalive: keepalive && json.length < 60_000,
    });
  };

  return {
    kind: "remote",
    list: () => [...cache.values()].map(toIndex),
    load: (id) => cache.get(id) ?? null,

    async save(course, options) {
      const cached = cache.get(course.id);
      if (cached && !failed.has(course.id) && JSON.stringify(cached) === JSON.stringify(course)) {
        return;
      }
      cache.set(course.id, course);
      await put(course, options?.keepalive);
    },

    async remove(id) {
      cache.delete(id);
      failed.delete(id);
      await send(id, { method: "DELETE" });
    },

    getActiveId() {
      try {
        return localStorage.getItem(ACTIVE_REMOTE_KEY);
      } catch {
        return null;
      }
    },

    setActiveId(id) {
      try {
        localStorage.setItem(ACTIVE_REMOTE_KEY, id);
      } catch {
        // Not critical: the first course opens next time instead.
      }
    },

    async importCourses(courses) {
      const imported: Course[] = [];
      const importedOriginalIds: string[] = [];
      let failedCount = 0;
      for (const original of courses) {
        const course = COURSE_ID_PATTERN.test(original.id) ? original : { ...original, id: generateId() };
        if (await put(course)) {
          cache.set(course.id, course);
          imported.push(course);
          importedOriginalIds.push(original.id);
        } else {
          failedCount += 1;
        }
      }
      return { imported, importedOriginalIds, failed: failedCount };
    },
  };
}
