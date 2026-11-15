import { describe, it, expect } from 'vitest';
import { applyDropPolicy, getKeepCount, describeDropPolicy } from './drop-policies';
import {
  calculateCategoryPercentage,
  calculateCategoryResult,
  calculateCourseGrade,
  calculatePointsBasedGrade,
  calculatePointsBasedCompletedWeight,
  calculateRequiredScoreForTarget,
  calculateScenarioResult,
} from './calculations';
import { importCourseJSON } from './import';
import type { Assignment, Category, Course, DropPolicy } from '@/types/course';
import { DEFAULT_LETTER_GRADE_SCALE } from '@/constants/defaults';

let nextId = 0;
function a(scoreEarned: number | null, pointsPossible = 10, overrides: Partial<Assignment> = {}): Assignment {
  nextId += 1;
  return {
    id: `a${nextId}`,
    name: `Quiz ${nextId}`,
    scoreEarned,
    pointsPossible,
    status: scoreEarned === null ? 'ungraded' : 'graded',
    ...overrides,
  };
}

function cat(assignments: Assignment[], dropPolicy?: DropPolicy, overrides: Partial<Category> = {}): Category {
  return { id: 'quizzes', name: 'Quizzes', weight: 100, order: 0, assignments, dropPolicy, ...overrides };
}

function course(categories: Category[], overrides: Partial<Course> = {}): Course {
  return {
    id: 'c',
    name: 'Course',
    gradingMode: 'categoryWeighted',
    targetGrade: 90,
    allowExtraCredit: false,
    letterGradeScale: DEFAULT_LETTER_GRADE_SCALE,
    categories,
    schemaVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const best9: DropPolicy = { type: 'keepHighest', count: 9 };
const top75: DropPolicy = { type: 'keepTopPercent', percent: 75 };

describe('getKeepCount', () => {
  it('keeps best N, or everything when fewer are graded', () => {
    expect(getKeepCount(best9, 10)).toBe(9);
    expect(getKeepCount(best9, 4)).toBe(4);
    expect(getKeepCount(best9, 0)).toBe(0);
  });

  it('rounds top percent up and keeps at least one', () => {
    expect(getKeepCount(top75, 10)).toBe(8); // 7.5 -> 8
    expect(getKeepCount(top75, 4)).toBe(3);
    expect(getKeepCount(top75, 8)).toBe(6); // exact, no float creep to 7
    expect(getKeepCount({ type: 'keepTopPercent', percent: 1 }, 3)).toBe(1);
    expect(getKeepCount({ type: 'keepTopPercent', percent: 100 }, 5)).toBe(5);
  });

  it('keeps everything with no policy', () => {
    expect(getKeepCount(undefined, 7)).toBe(7);
    expect(getKeepCount({ type: 'none' }, 7)).toBe(7);
  });
});

describe('applyDropPolicy', () => {
  it('ranks by percentage, not raw points', () => {
    const big = a(40, 50); // 80%
    const small = a(9, 10); // 90%
    const low = a(5, 10); // 50%
    const { counted, dropped } = applyDropPolicy([big, small, low], { type: 'keepHighest', count: 2 });
    expect(counted).toEqual([big, small]);
    expect(dropped).toEqual([low]);
  });

  it('on a tie keeps the assignment worth more points', () => {
    const small = a(5, 10);
    const large = a(10, 20);
    const { dropped } = applyDropPolicy([a(10, 10), small, large], { type: 'keepHighest', count: 2 });
    expect(dropped).toEqual([small]);
  });

  it('describes policies for display', () => {
    expect(describeDropPolicy(best9)).toBe('Best 9');
    expect(describeDropPolicy(top75)).toBe('Top 75%');
    expect(describeDropPolicy(undefined)).toBeNull();
  });
});

describe('category calculations with drop policies', () => {
  const tenQuizzes = () => [...Array.from({ length: 9 }, () => a(10)), a(0)];

  it('best 9 of 10 drops the zero', () => {
    expect(calculateCategoryPercentage(tenQuizzes())).toBeCloseTo(90);
    expect(calculateCategoryPercentage(tenQuizzes(), best9)).toBeCloseTo(100);
  });

  it('top 75% of 4 attempts keeps the best 3', () => {
    const attempts = [a(6), a(8), a(10), a(9)];
    expect(calculateCategoryPercentage(attempts, top75)).toBeCloseTo(90);
  });

  it('reports dropped assignments and counted points', () => {
    const quizzes = tenQuizzes();
    const result = calculateCategoryResult(cat(quizzes, best9));
    expect(result.droppedCount).toBe(1);
    expect(result.droppedAssignmentIds).toEqual([quizzes[9].id]);
    expect(result.gradedCount).toBe(10);
    expect(result.pointsEarned).toBe(90);
    expect(result.pointsPossible).toBe(90);
  });

  it('applies the policy after excluded statuses are removed', () => {
    const quizzes = [a(10), a(2, 10, { status: 'excused' }), a(4), a(8)];
    const result = calculateCategoryResult(cat(quizzes, { type: 'keepHighest', count: 2 }));
    expect(result.percentage).toBeCloseTo(90);
    expect(result.droppedAssignmentIds).toEqual([quizzes[2].id]);
  });

  it('flows into the course grade', () => {
    const c = course([
      cat(tenQuizzes(), best9, { weight: 50 }),
      cat([a(80, 100)], undefined, { id: 'exam', name: 'Exam', weight: 50 }),
    ]);
    const result = calculateCourseGrade(c);
    expect(result.weightedPointsEarned).toBeCloseTo(90);
    expect(result.currentGrade).toBeCloseTo(90);
  });

  it('flows into scenarios: a hypothetical low score can be dropped', () => {
    const c = course([cat([a(10), a(10)], { type: 'keepHighest', count: 2 })]);
    const scenario = calculateScenarioResult(c, 0, [
      { id: 'h1', categoryId: 'quizzes', name: 'Next quiz', pointsPossible: 10, expectedScore: 0 },
    ]);
    expect(scenario.weightedPointsEarned).toBeCloseTo(100);
    expect(scenario.categoryBreakdown[0].droppedAssignmentIds).toEqual(['h1']);
  });
});

describe('points-based mode with drop policies', () => {
  it('drops within the category before pooling points', () => {
    const categories = [
      cat([a(10), a(0)], { type: 'keepHighest', count: 1 }),
      cat([a(5)], undefined, { id: 'hw', name: 'HW' }),
    ];
    // Counted: 10/10 + 5/10 = 15/20
    expect(calculatePointsBasedGrade(categories)).toBeCloseTo(75);
  });

  it('counts only the remaining slots that will count toward completion', () => {
    // 10 quizzes, best 9: 5 graded, 5 ungraded. 9 will count, 5 already do,
    // so 4 more slots of 10 points remain: 50 / 90.
    const quizzes = [...Array.from({ length: 5 }, () => a(10)), ...Array.from({ length: 5 }, () => a(null))];
    expect(calculatePointsBasedCompletedWeight([cat(quizzes, best9)])).toBeCloseTo((50 / 90) * 100);
  });

  it('matches the old completion figure when there is no policy', () => {
    const quizzes = [a(10), a(null), a(null)];
    expect(calculatePointsBasedCompletedWeight([cat(quizzes)])).toBeCloseTo((10 / 30) * 100);
  });
});

describe('required score with drop policies', () => {
  const keep2 = { type: 'keepHighest', count: 2 } as const;

  it('accounts for the new score pushing out the lowest one', () => {
    // Best 2 of {50, 100, x} must average 90 -> x >= 80
    const c = course([cat([a(50, 100), a(100, 100)], keep2)]);
    const result = calculateRequiredScoreForTarget(c, 'quizzes', 100, 90);
    expect(result.isAchievable).toBe(true);
    expect(result.requiredScore).toBeCloseTo(80, 4);
  });

  it('is secured when the new score could be dropped', () => {
    const c = course([cat([a(50, 100), a(100, 100)], keep2)]);
    const result = calculateRequiredScoreForTarget(c, 'quizzes', 100, 70);
    expect(result.requiredScore).toBe(0);
  });

  it('is impossible when a perfect score is not enough', () => {
    const c = course([cat([a(50, 100), a(60, 100)], keep2)]);
    const result = calculateRequiredScoreForTarget(c, 'quizzes', 100, 95);
    expect(result.isAchievable).toBe(false);
    expect(result.requiredScore).toBeNull();
  });

  it('works in points-based mode', () => {
    const c = course([cat([a(50, 100), a(100, 100)], keep2)], { gradingMode: 'pointsBased' });
    const result = calculateRequiredScoreForTarget(c, 'quizzes', 100, 90);
    expect(result.requiredScore).toBeCloseTo(80, 4);
  });
});

describe('import', () => {
  const json = (dropPolicy: unknown) =>
    JSON.stringify({
      name: 'Course',
      gradingMode: 'categoryWeighted',
      targetGrade: 90,
      allowExtraCredit: false,
      categories: [{ name: 'Quizzes', weight: 100, assignments: [], dropPolicy }],
    });

  it('keeps a valid drop policy', () => {
    const result = importCourseJSON(json({ type: 'keepTopPercent', percent: 75 }));
    expect(result.success && result.course.categories[0].dropPolicy).toEqual({
      type: 'keepTopPercent',
      percent: 75,
    });
  });

  it('rejects invalid drop policies', () => {
    expect(importCourseJSON(json({ type: 'keepHighest', count: 0 })).success).toBe(false);
    expect(importCourseJSON(json({ type: 'keepTopPercent', percent: 150 })).success).toBe(false);
  });

  it('leaves dropPolicy off when absent', () => {
    const result = importCourseJSON(json(undefined));
    expect(result.success && 'dropPolicy' in result.course.categories[0]).toBe(false);
  });
});
