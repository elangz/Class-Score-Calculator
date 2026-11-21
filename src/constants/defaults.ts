import type { Category, Course } from '@/types/course';

export const DEFAULT_TARGET_GRADE = 80;

/** Version 2 removed letter grades from saved courses. */
export const CURRENT_SCHEMA_VERSION = 2;

export const STORAGE_KEY_PREFIX = 'class-score-calculator';

export const DEBOUNCE_SAVE_MS = 500;

// Sample categories for new courses
export const SAMPLE_CATEGORIES: Omit<Category, 'id'>[] = [
  { name: 'Homework', weight: 25, assignments: [], order: 0 },
  { name: 'Quizzes', weight: 20, assignments: [], order: 1 },
  { name: 'Midterm', weight: 25, assignments: [], order: 2 },
  { name: 'Final Exam', weight: 30, assignments: [], order: 3 },
];

export function createDefaultCourse(id: string, timestamp?: string): Course {
  // Use provided timestamp or placeholder for SSR (will be updated on client)
  const now = timestamp || "1970-01-01T00:00:00.000Z";
  return {
    id,
    name: 'New Course',
    gradingMode: 'categoryWeighted',
    targetGrade: DEFAULT_TARGET_GRADE,
    allowExtraCredit: false,
    categories: [],
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
  };
}
