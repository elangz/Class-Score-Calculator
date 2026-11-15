import type { LetterGradeBoundary, Category, Course } from '@/types/course';

export const DEFAULT_LETTER_GRADE_SCALE: LetterGradeBoundary[] = [
  { letter: 'A+', minPercentage: 90, maxPercentage: 100 },
  { letter: 'A', minPercentage: 85, maxPercentage: 89.99 },
  { letter: 'A-', minPercentage: 80, maxPercentage: 84.99 },
  { letter: 'B+', minPercentage: 77, maxPercentage: 79.99 },
  { letter: 'B', minPercentage: 73, maxPercentage: 76.99 },
  { letter: 'B-', minPercentage: 70, maxPercentage: 72.99 },
  { letter: 'C+', minPercentage: 67, maxPercentage: 69.99 },
  { letter: 'C', minPercentage: 63, maxPercentage: 66.99 },
  { letter: 'C-', minPercentage: 60, maxPercentage: 62.99 },
  { letter: 'D', minPercentage: 50, maxPercentage: 59.99 },
  { letter: 'F', minPercentage: 0, maxPercentage: 49.99 },
];

export const DEFAULT_TARGET_GRADE = 80;

export const CURRENT_SCHEMA_VERSION = 1;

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
    letterGradeScale: [...DEFAULT_LETTER_GRADE_SCALE],
    categories: [],
    schemaVersion: CURRENT_SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
  };
}
