import { describe, it, expect, beforeEach } from 'vitest';
import { migrateCourse, loadCourse, COURSES_KEY } from './persistence';
import { importCourseJSON } from './import';
import { calculateCourseGrade, calculateScenarioResult } from './calculations';
import { CURRENT_SCHEMA_VERSION } from '@/constants/defaults';
import type { Course } from '@/types/course';

// A course saved before letter grades were removed (schema version 1).
const oldCourse = {
  id: 'old-course',
  name: 'Calculus',
  gradingMode: 'categoryWeighted',
  targetGrade: 80,
  allowExtraCredit: false,
  letterGradeScale: [{ letter: 'A+', minPercentage: 90, maxPercentage: 100 }],
  categories: [
    {
      id: 'quizzes',
      name: 'Quizzes',
      weight: 100,
      order: 0,
      assignments: [
        { id: 'q1', name: 'Quiz 1', scoreEarned: 95, pointsPossible: 100, status: 'graded' },
      ],
    },
  ],
  schemaVersion: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as unknown as Course;

describe('letter grades are removed', () => {
  beforeEach(() => localStorage.clear());

  it('results contain percentages only', () => {
    const result = calculateCourseGrade(migrateCourse(oldCourse));
    expect(result.currentGrade).toBeCloseTo(95);
    expect(result).not.toHaveProperty('letterGrade');

    const scenario = calculateScenarioResult(migrateCourse(oldCourse), 80, []);
    expect(scenario).not.toHaveProperty('projectedLetterGrade');
  });

  it('migration drops the old scale and leaves the original untouched', () => {
    const migrated = migrateCourse(oldCourse);
    expect(migrated).not.toHaveProperty('letterGradeScale');
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.categories[0].assignments[0].scoreEarned).toBe(95);
    expect(oldCourse).toHaveProperty('letterGradeScale');
  });

  it('a course saved in the browser before the change loads without it', () => {
    localStorage.setItem(`${COURSES_KEY}-${oldCourse.id}`, JSON.stringify(oldCourse));
    const loaded = loadCourse(oldCourse.id);
    expect(loaded?.name).toBe('Calculus');
    expect(loaded).not.toHaveProperty('letterGradeScale');
  });

  it('an older JSON export still imports, without the scale', () => {
    const result = importCourseJSON(JSON.stringify(oldCourse));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.course).not.toHaveProperty('letterGradeScale');
    expect(result.course.categories[0].name).toBe('Quizzes');
  });
});
