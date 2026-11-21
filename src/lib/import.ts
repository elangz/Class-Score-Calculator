/**
 * Import course data from JSON with validation.
 */

import { z } from "zod";
import type { Course } from "@/types/course";
import { CURRENT_SCHEMA_VERSION } from "@/constants/defaults";
import { generateId } from "@/lib/utils";

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const AssignmentStatusSchema = z.enum(["graded", "ungraded", "excused", "dropped"]);

const AssignmentSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Assignment name is required"),
  scoreEarned: z.number().nullable(),
  pointsPossible: z.number().positive("Points possible must be greater than 0"),
  status: AssignmentStatusSchema,
  dueDate: z.string().optional(),
  notes: z.string().optional(),
});

const DropPolicySchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({
    type: z.literal("keepHighest"),
    count: z.number().int("Keep count must be a whole number").min(1, "Keep at least 1 assignment"),
  }),
  z.object({
    type: z.literal("keepTopPercent"),
    percent: z.number().gt(0, "Percent must be greater than 0").max(100, "Percent cannot exceed 100"),
  }),
]);

const CategorySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Category name is required"),
  weight: z.number().min(0, "Weight cannot be negative").max(200, "Weight cannot exceed 200%"),
  assignments: z.array(AssignmentSchema),
  order: z.number().optional(),
  dropPolicy: DropPolicySchema.optional(),
});

const GradingModeSchema = z.enum(["categoryWeighted", "pointsBased"]);

export const CourseSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Course name is required"),
  code: z.string().optional(),
  instructor: z.string().optional(),
  gradingMode: GradingModeSchema,
  targetGrade: z.number().min(0).max(100),
  allowExtraCredit: z.boolean(),
  // Older exports include a letterGradeScale. z.object drops unknown keys,
  // so those files still import, without it.
  categories: z.array(CategorySchema),
  schemaVersion: z.number().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type ImportResult =
  | { success: true; course: Course }
  | { success: false; error: string; details?: z.ZodError };

// ============================================================================
// IMPORT FUNCTIONS
// ============================================================================

/**
 * Parse and validate imported JSON data.
 */
export function importCourseJSON(jsonString: string): ImportResult {
  // Parse JSON
  let data: unknown;
  try {
    data = JSON.parse(jsonString);
  } catch {
    return { success: false, error: "Invalid JSON format" };
  }

  // Validate against schema
  const result = CourseSchema.safeParse(data);
  if (!result.success) {
    return {
      success: false,
      error: "Invalid course data structure",
      details: result.error,
    };
  }

  // Transform to ensure all required fields and generate IDs
  const course = normalizeCourse(result.data);
  return { success: true, course };
}

/**
 * Read a file and import its contents.
 */
export async function importCourseFromFile(file: File): Promise<ImportResult> {
  if (!file.name.endsWith(".json")) {
    return { success: false, error: "Only JSON files are supported" };
  }

  try {
    const text = await file.text();
    return importCourseJSON(text);
  } catch {
    return { success: false, error: "Failed to read file" };
  }
}

// ============================================================================
// SAVED COURSES (account sync)
// ============================================================================

/** Course ids the app generates: UUIDs or similar url-safe strings. */
export const COURSE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const SavedCourseSchema = CourseSchema.extend({
  id: z.string().regex(COURSE_ID_PATTERN, "Invalid course id"),
  updatedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Invalid updatedAt"),
});

/**
 * Validate a course sent to the server for saving. Unlike an import, it keeps
 * the course's own id and updatedAt, which last-write-wins sync relies on.
 */
export function parseSavedCourse(
  data: unknown
): { success: true; course: Course } | { success: false; error: string } {
  const result = SavedCourseSchema.safeParse(data);
  if (!result.success) {
    return { success: false, error: formatValidationErrors(result.error).join("; ") };
  }
  const course = normalizeCourse(result.data);
  return {
    success: true,
    course: { ...course, id: result.data.id, updatedAt: new Date(result.data.updatedAt).toISOString() },
  };
}

/**
 * Normalize imported course data to ensure all fields are present.
 */
function normalizeCourse(data: z.infer<typeof CourseSchema>): Course {
  const now = new Date().toISOString();

  return {
    id: data.id || generateId(),
    name: data.name,
    code: data.code,
    instructor: data.instructor,
    gradingMode: data.gradingMode,
    targetGrade: data.targetGrade,
    allowExtraCredit: data.allowExtraCredit,
    categories: data.categories.map((cat, idx) => ({
      id: cat.id || generateId(),
      name: cat.name,
      weight: cat.weight,
      order: cat.order ?? idx,
      ...(cat.dropPolicy ? { dropPolicy: cat.dropPolicy } : {}),
      assignments: cat.assignments.map((a) => ({
        id: a.id || generateId(),
        name: a.name,
        scoreEarned: a.scoreEarned,
        pointsPossible: a.pointsPossible,
        status: a.status,
        dueDate: a.dueDate,
        notes: a.notes,
      })),
    })),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: data.createdAt || now,
    updatedAt: now,
  };
}

/**
 * Format validation errors for display.
 */
export function formatValidationErrors(error: z.ZodError): string[] {
  return error.issues.map((e) => {
    const path = e.path.join(".");
    return path ? `${path}: ${e.message}` : e.message;
  });
}
