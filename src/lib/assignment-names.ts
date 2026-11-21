import type { Category } from "@/types/course";

/**
 * Default name for a new assignment in a category: the category's own name
 * ("Final", "Midterm"). If that's taken, the next free number is added
 * ("Quizzes 2", "Quizzes 3") so names stay distinct.
 */
export function defaultAssignmentName(category: Pick<Category, "name" | "assignments">): string {
  const base = category.name.trim() || "Assignment";
  const taken = new Set(category.assignments.map((a) => a.name.trim().toLowerCase()));

  if (!taken.has(base.toLowerCase())) return base;

  let n = 2;
  while (taken.has(`${base} ${n}`.toLowerCase())) n += 1;
  return `${base} ${n}`;
}
