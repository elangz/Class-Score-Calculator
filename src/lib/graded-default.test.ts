import { describe, it, expect } from 'vitest';
import {
  calculateCourseGrade,
  calculatePointsBasedCompletedWeight,
} from './calculations';
import type { Assignment, Category, Course } from '@/types/course';

function a(scoreEarned: number | null, status: Assignment['status'] = 'graded'): Assignment {
  return { id: Math.random().toString(36), name: 'A', scoreEarned, pointsPossible: 100, status };
}

function cat(id: string, weight: number, assignments: Assignment[]): Category {
  return { id, name: id, weight, order: 0, assignments };
}

function course(categories: Category[], gradingMode: Course['gradingMode']): Course {
  return {
    id: 'c', name: 'C', gradingMode, targetGrade: 80, allowExtraCredit: false,
    categories, schemaVersion: 2,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('graded assignments with no score yet', () => {
  it('count as remaining work in points-based mode, like ungraded ones', () => {
    const blankGraded = [cat('q', 100, [a(80), a(null)])];
    const ungraded = [cat('q', 100, [a(80), a(null, 'ungraded')])];
    expect(calculatePointsBasedCompletedWeight(blankGraded)).toBeCloseTo(50);
    expect(calculatePointsBasedCompletedWeight(blankGraded)).toBe(
      calculatePointsBasedCompletedWeight(ungraded)
    );
  });

  it('do not lower the grade', () => {
    for (const mode of ['pointsBased', 'categoryWeighted'] as const) {
      const result = calculateCourseGrade(course([cat('q', 100, [a(80), a(null)])], mode));
      expect(result.currentGrade).toBeCloseTo(80);
    }
  });

  it('leave a category with no scores as not started', () => {
    const result = calculateCourseGrade(
      course([cat('final', 60, [a(null)]), cat('mid', 40, [a(90)])], 'categoryWeighted')
    );
    expect(result.completedWeight).toBe(40);
    expect(result.remainingWeight).toBe(60);
  });
});
