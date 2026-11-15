/**
 * Unit tests for grade calculation functions.
 * Covers all 18 required test cases plus additional edge cases.
 */

import { describe, it, expect } from 'vitest';
import {
  calculateCategoryPercentage,
  calculateCategoryContribution,
  calculateWeightedPointsEarned,
  calculateCompletedWeight,
  calculateCurrentGrade,
  calculatePointsBasedGrade,
  calculateRequiredAverage,
  calculateBestCaseGrade,
  calculateWorstCaseGrade,
  calculateCourseGrade,
  calculateRequiredScoreForTarget,
  calculateScenarioResult,
  getLetterGrade,
  validateCategoryWeights,
  distributeWeightsEvenly,
  normalizeWeights,
  getGradedAssignments,
  formatPercentage,
} from './calculations';
import type { Assignment, Category, Course } from '@/types/course';
import { DEFAULT_LETTER_GRADE_SCALE } from '@/constants/defaults';

// ============================================================================
// TEST HELPERS
// ============================================================================

function createAssignment(overrides: Partial<Assignment> = {}): Assignment {
  return {
    id: 'test-assignment',
    name: 'Test Assignment',
    scoreEarned: 80,
    pointsPossible: 100,
    status: 'graded',
    ...overrides,
  };
}

function createCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: 'test-category',
    name: 'Test Category',
    weight: 25,
    assignments: [],
    order: 0,
    ...overrides,
  };
}

function createCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 'test-course',
    name: 'Test Course',
    gradingMode: 'categoryWeighted',
    targetGrade: 80,
    allowExtraCredit: false,
    letterGradeScale: DEFAULT_LETTER_GRADE_SCALE,
    categories: [],
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

// ============================================================================
// TEST CASE 1: One category with graded assignments
// ============================================================================

describe('Single category with graded assignments', () => {
  it('calculates category percentage correctly', () => {
    const assignments: Assignment[] = [
      createAssignment({ scoreEarned: 85, pointsPossible: 100 }),
      createAssignment({ id: 'a2', scoreEarned: 90, pointsPossible: 100 }),
    ];
    
    // 175 / 200 = 87.5%
    expect(calculateCategoryPercentage(assignments)).toBe(87.5);
  });

  it('calculates contribution to final grade', () => {
    // 87.5% in a 25% weighted category = 21.875 points toward final
    expect(calculateCategoryContribution(87.5, 25)).toBe(21.875);
  });

  it('handles single assignment', () => {
    const assignments = [createAssignment({ scoreEarned: 70, pointsPossible: 100 })];
    expect(calculateCategoryPercentage(assignments)).toBe(70);
  });
});

// ============================================================================
// TEST CASE 2: Multiple categories with different weights
// ============================================================================

describe('Multiple categories with different weights', () => {
  it('calculates weighted points earned correctly', () => {
    const categories: Category[] = [
      createCategory({
        id: 'homework',
        name: 'Homework',
        weight: 25,
        assignments: [
          createAssignment({ scoreEarned: 80, pointsPossible: 100 }),
        ],
      }),
      createCategory({
        id: 'quizzes',
        name: 'Quizzes',
        weight: 20,
        assignments: [
          createAssignment({ scoreEarned: 90, pointsPossible: 100 }),
        ],
      }),
    ];
    
    // Homework: 80% * 25 / 100 = 20
    // Quizzes: 90% * 20 / 100 = 18
    // Total: 38
    expect(calculateWeightedPointsEarned(categories)).toBe(38);
  });

  it('calculates completed weight correctly', () => {
    const categories: Category[] = [
      createCategory({ weight: 25, assignments: [createAssignment()] }),
      createCategory({ id: 'c2', weight: 20, assignments: [createAssignment({ id: 'a2' })] }),
    ];
    
    expect(calculateCompletedWeight(categories)).toBe(45);
  });

  // THE SPECIFIED EXAMPLE TEST
  it('matches the specification example: 80% homework, 90% quizzes', () => {
    const categories: Category[] = [
      createCategory({
        id: 'homework',
        name: 'Homework',
        weight: 25,
        assignments: [
          createAssignment({ scoreEarned: 80, pointsPossible: 100 }),
        ],
      }),
      createCategory({
        id: 'quizzes',
        name: 'Quizzes',
        weight: 20,
        assignments: [
          createAssignment({ id: 'quiz1', scoreEarned: 90, pointsPossible: 100 }),
        ],
      }),
    ];
    
    const weightedPointsEarned = calculateWeightedPointsEarned(categories);
    const completedWeight = calculateCompletedWeight(categories);
    const currentGrade = calculateCurrentGrade(weightedPointsEarned, completedWeight);
    
    expect(weightedPointsEarned).toBe(38);
    expect(completedWeight).toBe(45);
    // 38 / 45 * 100 = 84.4444...
    expect(currentGrade).toBeCloseTo(84.4444, 4);
  });
});

// ============================================================================
// TEST CASE 3: Categories with no graded assignments
// ============================================================================

describe('Categories with no graded assignments', () => {
  it('returns null for category percentage when no graded work', () => {
    const assignments: Assignment[] = [
      createAssignment({ status: 'ungraded' }),
    ];
    expect(calculateCategoryPercentage(assignments)).toBeNull();
  });

  it('excludes ungraded categories from completed weight', () => {
    const categories: Category[] = [
      createCategory({ weight: 25, assignments: [createAssignment()] }),
      createCategory({ 
        id: 'c2', 
        weight: 30, 
        assignments: [createAssignment({ id: 'a2', status: 'ungraded' })] 
      }),
    ];
    
    // Only the first category has graded work
    expect(calculateCompletedWeight(categories)).toBe(25);
  });

  it('returns null for current grade when no work completed', () => {
    expect(calculateCurrentGrade(0, 0)).toBeNull();
  });
});

// ============================================================================
// TEST CASE 4: Legitimate graded zero
// ============================================================================

describe('Legitimate graded zero', () => {
  it('counts zero score as graded work', () => {
    const assignments = [
      createAssignment({ scoreEarned: 0, pointsPossible: 100, status: 'graded' }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBe(0);
  });

  it('includes zero in weighted calculations', () => {
    const categories: Category[] = [
      createCategory({
        weight: 50,
        assignments: [createAssignment({ scoreEarned: 0, pointsPossible: 100 })],
      }),
    ];
    
    expect(calculateWeightedPointsEarned(categories)).toBe(0);
    expect(calculateCompletedWeight(categories)).toBe(50);
  });

  it('distinguishes zero score from blank score', () => {
    const zeroAssignment = createAssignment({ scoreEarned: 0 });
    const blankAssignment = createAssignment({ scoreEarned: null });
    
    const graded = getGradedAssignments([zeroAssignment, blankAssignment]);
    
    // Only the zero score should count
    expect(graded).toHaveLength(1);
    expect(graded[0].scoreEarned).toBe(0);
  });
});

// ============================================================================
// TEST CASE 5: Dropped and excused assignments
// ============================================================================

describe('Dropped and excused assignments', () => {
  it('excludes dropped assignments from calculations', () => {
    const assignments = [
      createAssignment({ scoreEarned: 100, pointsPossible: 100 }),
      createAssignment({ id: 'a2', scoreEarned: 50, pointsPossible: 100, status: 'dropped' }),
    ];
    
    // Only the 100/100 should count
    expect(calculateCategoryPercentage(assignments)).toBe(100);
  });

  it('excludes excused assignments from calculations', () => {
    const assignments = [
      createAssignment({ scoreEarned: 80, pointsPossible: 100 }),
      createAssignment({ id: 'a2', scoreEarned: 60, pointsPossible: 100, status: 'excused' }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBe(80);
  });

  it('handles mix of all statuses', () => {
    const assignments = [
      createAssignment({ id: 'a1', scoreEarned: 90, pointsPossible: 100, status: 'graded' }),
      createAssignment({ id: 'a2', scoreEarned: 70, pointsPossible: 100, status: 'graded' }),
      createAssignment({ id: 'a3', scoreEarned: 50, pointsPossible: 100, status: 'dropped' }),
      createAssignment({ id: 'a4', scoreEarned: 40, pointsPossible: 100, status: 'excused' }),
      createAssignment({ id: 'a5', scoreEarned: null, pointsPossible: 100, status: 'ungraded' }),
    ];
    
    // Only graded: 90 + 70 = 160 out of 200 = 80%
    expect(calculateCategoryPercentage(assignments)).toBe(80);
  });
});

// ============================================================================
// TEST CASE 6: Decimal scores
// ============================================================================

describe('Decimal scores', () => {
  it('handles decimal earned scores', () => {
    const assignments = [
      createAssignment({ scoreEarned: 87.5, pointsPossible: 100 }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBe(87.5);
  });

  it('handles decimal possible scores', () => {
    const assignments = [
      createAssignment({ scoreEarned: 9, pointsPossible: 12.5 }),
    ];
    
    // 9 / 12.5 = 72%
    expect(calculateCategoryPercentage(assignments)).toBe(72);
  });

  it('maintains precision in weighted calculations', () => {
    const categories: Category[] = [
      createCategory({
        weight: 33.33,
        assignments: [createAssignment({ scoreEarned: 87.5, pointsPossible: 100 })],
      }),
    ];
    
    // 87.5 * 33.33 / 100 = 29.16375
    expect(calculateWeightedPointsEarned(categories)).toBeCloseTo(29.16375, 5);
  });
});

// ============================================================================
// TEST CASE 7: Extra credit
// ============================================================================

describe('Extra credit', () => {
  it('allows score to exceed points possible when calculating percentage', () => {
    const assignments = [
      createAssignment({ scoreEarned: 110, pointsPossible: 100 }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBeCloseTo(110, 5);
  });

  it('results in over 100% weighted contribution', () => {
    const categories: Category[] = [
      createCategory({
        weight: 25,
        assignments: [createAssignment({ scoreEarned: 110, pointsPossible: 100 })],
      }),
    ];
    
    // 110% * 25 / 100 = 27.5 (more than the 25 weight)
    expect(calculateWeightedPointsEarned(categories)).toBeCloseTo(27.5, 5);
  });

  it('can result in over 100% final grade', () => {
    const categories: Category[] = [
      createCategory({
        id: 'c1',
        weight: 50,
        assignments: [createAssignment({ scoreEarned: 110, pointsPossible: 100 })],
      }),
      createCategory({
        id: 'c2',
        weight: 50,
        assignments: [createAssignment({ id: 'a2', scoreEarned: 105, pointsPossible: 100 })],
      }),
    ];
    
    const weighted = calculateWeightedPointsEarned(categories);
    const completed = calculateCompletedWeight(categories);
    const grade = calculateCurrentGrade(weighted, completed);
    
    // (55 + 52.5) / 100 * 100 = 107.5%
    expect(grade).toBe(107.5);
  });
});

// ============================================================================
// TEST CASE 8: Weights below 100%
// ============================================================================

describe('Weights below 100%', () => {
  it('validates weights under 100%', () => {
    const categories = [
      createCategory({ weight: 40 }),
      createCategory({ id: 'c2', weight: 30 }),
    ];
    
    const result = validateCategoryWeights(categories);
    
    expect(result.isValid).toBe(false);
    expect(result.totalWeight).toBe(70);
    expect(result.difference).toBe(30);
    expect(result.message).toContain('unallocated');
  });

  it('still calculates grades correctly with incomplete weights', () => {
    const categories: Category[] = [
      createCategory({
        weight: 40,
        assignments: [createAssignment({ scoreEarned: 80, pointsPossible: 100 })],
      }),
    ];
    
    const result = calculateCourseGrade(createCourse({ categories }));
    
    // Should still work, just with 40% completed
    expect(result.weightedPointsEarned).toBe(32); // 80% * 40
    expect(result.completedWeight).toBe(40);
    expect(result.currentGrade).toBe(80);
  });
});

// ============================================================================
// TEST CASE 9: Weights above 100%
// ============================================================================

describe('Weights above 100%', () => {
  it('validates weights over 100%', () => {
    const categories = [
      createCategory({ weight: 60 }),
      createCategory({ id: 'c2', weight: 50 }),
    ];
    
    const result = validateCategoryWeights(categories);
    
    expect(result.isValid).toBe(false);
    expect(result.totalWeight).toBe(110);
    expect(result.difference).toBe(-10);
    expect(result.message).toContain('over 100%');
  });

  it('marks weights as invalid in course calculation', () => {
    const categories: Category[] = [
      createCategory({ weight: 60, assignments: [createAssignment()] }),
      createCategory({ id: 'c2', weight: 50, assignments: [createAssignment({ id: 'a2' })] }),
    ];
    
    const result = calculateCourseGrade(createCourse({ categories }));
    
    expect(result.weightsValid).toBe(false);
    expect(result.totalWeight).toBe(110);
  });
});

// ============================================================================
// TEST CASE 10: Exactly 100% total weight
// ============================================================================

describe('Exactly 100% weight', () => {
  it('validates weights at exactly 100%', () => {
    const categories = [
      createCategory({ weight: 25 }),
      createCategory({ id: 'c2', weight: 25 }),
      createCategory({ id: 'c3', weight: 25 }),
      createCategory({ id: 'c4', weight: 25 }),
    ];
    
    const result = validateCategoryWeights(categories);
    
    expect(result.isValid).toBe(true);
    expect(result.totalWeight).toBe(100);
  });

  it('handles floating point near 100%', () => {
    const categories = [
      createCategory({ weight: 33.33 }),
      createCategory({ id: 'c2', weight: 33.33 }),
      createCategory({ id: 'c3', weight: 33.34 }),
    ];
    
    const result = validateCategoryWeights(categories);
    
    // 33.33 + 33.33 + 33.34 = 100.00
    expect(result.isValid).toBe(true);
  });
});

// ============================================================================
// TEST CASE 11: No remaining course weight
// ============================================================================

describe('No remaining course weight', () => {
  it('returns final status when all weight completed and target met', () => {
    const { status } = calculateRequiredAverage(80, 85, 0);
    expect(status).toBe('secured');
  });

  it('returns final status when all weight completed and target not met', () => {
    const { status } = calculateRequiredAverage(80, 70, 0);
    expect(status).toBe('final');
  });

  it('shows 0% remaining in course calculation', () => {
    const categories: Category[] = [
      createCategory({
        id: 'c1',
        weight: 50,
        assignments: [createAssignment()],
      }),
      createCategory({
        id: 'c2',
        weight: 50,
        assignments: [createAssignment({ id: 'a2' })],
      }),
    ];
    
    const result = calculateCourseGrade(createCourse({ categories }));
    
    expect(result.remainingWeight).toBe(0);
  });
});

// ============================================================================
// TEST CASE 12: Target already secured
// ============================================================================

describe('Target already secured', () => {
  it('returns secured status when earned exceeds target', () => {
    // Target: 80, already earned 85 points with 10% remaining
    const { average, status } = calculateRequiredAverage(80, 85, 10);
    
    expect(status).toBe('secured');
    expect(average).toBe(0);
  });

  it('returns secured when exactly at target with work remaining', () => {
    const { status } = calculateRequiredAverage(80, 80, 20);
    expect(status).toBe('secured');
  });
});

// ============================================================================
// TEST CASE 13: Attainable target
// ============================================================================

describe('Attainable target', () => {
  it('calculates required average for achievable target', () => {
    // Target: 80, earned: 38, remaining: 55
    // Need: (80 - 38) / 55 * 100 = 76.36%
    const { average, status } = calculateRequiredAverage(80, 38, 55);
    
    expect(status).toBe('achievable');
    expect(average).toBeCloseTo(76.36, 2);
  });

  it('marks difficult but possible targets', () => {
    // Target: 90, earned: 40, remaining: 55
    // Need: (90 - 40) / 55 * 100 = 90.91%
    const { average, status } = calculateRequiredAverage(90, 40, 55);
    
    expect(status).toBe('difficult');
    expect(average).toBeCloseTo(90.91, 2);
  });
});

// ============================================================================
// TEST CASE 14: Impossible target
// ============================================================================

describe('Impossible target', () => {
  it('marks target as impossible when required average exceeds 100%', () => {
    // Target: 95, earned: 30, remaining: 50
    // Need: (95 - 30) / 50 * 100 = 130%
    const { average, status } = calculateRequiredAverage(95, 30, 50);
    
    expect(status).toBe('impossible');
    expect(average).toBe(130);
  });

  it('handles extreme impossible cases', () => {
    // Target: 90, earned: 10, remaining: 20
    // Need: (90 - 10) / 20 * 100 = 400%
    const { average, status } = calculateRequiredAverage(90, 10, 20);
    
    expect(status).toBe('impossible');
    expect(average).toBe(400);
  });
});

// ============================================================================
// TEST CASE 15: Blank inputs
// ============================================================================

describe('Blank inputs', () => {
  it('excludes assignments with null scores', () => {
    const assignments = [
      createAssignment({ scoreEarned: null }),
      createAssignment({ id: 'a2', scoreEarned: 80, pointsPossible: 100 }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBe(80);
  });

  it('returns null when all scores are blank', () => {
    const assignments = [
      createAssignment({ scoreEarned: null }),
      createAssignment({ id: 'a2', scoreEarned: null }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBeNull();
  });

  it('handles empty assignments array', () => {
    expect(calculateCategoryPercentage([])).toBeNull();
  });

  it('handles empty categories array', () => {
    expect(calculateWeightedPointsEarned([])).toBe(0);
    expect(calculateCompletedWeight([])).toBe(0);
  });
});

// ============================================================================
// TEST CASE 16: Points possible equal to zero
// ============================================================================

describe('Points possible edge cases', () => {
  it('excludes assignments with zero points possible', () => {
    const assignments = [
      createAssignment({ scoreEarned: 50, pointsPossible: 0 }),
      createAssignment({ id: 'a2', scoreEarned: 80, pointsPossible: 100 }),
    ];
    
    // Only the valid assignment should count
    expect(calculateCategoryPercentage(assignments)).toBe(80);
  });

  it('returns null when only zero-possible assignments exist', () => {
    const assignments = [
      createAssignment({ scoreEarned: 50, pointsPossible: 0 }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBeNull();
  });

  it('excludes negative points possible', () => {
    const assignments = [
      createAssignment({ scoreEarned: 50, pointsPossible: -10 }),
      createAssignment({ id: 'a2', scoreEarned: 70, pointsPossible: 100 }),
    ];
    
    expect(calculateCategoryPercentage(assignments)).toBe(70);
  });
});

// ============================================================================
// TEST CASE 17: Import validation (tested via schemas in validation.ts)
// ============================================================================

// Note: Full import validation is tested in validation.test.ts
// Here we test that calculation functions handle edge cases gracefully

describe('Graceful handling of edge case data', () => {
  it('handles course with no categories', () => {
    const course = createCourse({ categories: [] });
    const result = calculateCourseGrade(course);
    
    expect(result.currentGrade).toBeNull();
    expect(result.weightedPointsEarned).toBe(0);
    expect(result.requiredAverageStatus).toBe('no-data');
  });

  it('handles category with empty assignments', () => {
    const course = createCourse({
      categories: [createCategory({ assignments: [] })],
    });
    const result = calculateCourseGrade(course);
    
    expect(result.currentGrade).toBeNull();
    expect(result.completedWeight).toBe(0);
  });
});

// ============================================================================
// TEST CASE 18: Rounding only at display layer
// ============================================================================

describe('Precision and rounding', () => {
  it('maintains full precision in calculations', () => {
    const categories: Category[] = [
      createCategory({
        weight: 33.333333,
        assignments: [createAssignment({ scoreEarned: 87, pointsPossible: 100 })],
      }),
    ];
    
    const weighted = calculateWeightedPointsEarned(categories);
    
    // Should not be rounded: 87 * 33.333333 / 100 = 28.999999...
    expect(weighted).toBeCloseTo(28.999999, 5);
  });

  it('formatPercentage rounds for display', () => {
    expect(formatPercentage(84.44444444, 2)).toBe('84.44%');
    expect(formatPercentage(84.44444444, 0)).toBe('84%');
    expect(formatPercentage(84.44444444, 4)).toBe('84.4444%');
  });

  it('formatPercentage handles null', () => {
    expect(formatPercentage(null)).toBe('—');
  });
});

// ============================================================================
// LETTER GRADE TESTS
// ============================================================================

describe('Letter grade assignment', () => {
  it('assigns correct letter grades at boundaries', () => {
    expect(getLetterGrade(90, DEFAULT_LETTER_GRADE_SCALE)).toBe('A+');
    expect(getLetterGrade(89.99, DEFAULT_LETTER_GRADE_SCALE)).toBe('A');
    expect(getLetterGrade(85, DEFAULT_LETTER_GRADE_SCALE)).toBe('A');
    expect(getLetterGrade(80, DEFAULT_LETTER_GRADE_SCALE)).toBe('A-');
    expect(getLetterGrade(50, DEFAULT_LETTER_GRADE_SCALE)).toBe('D');
    expect(getLetterGrade(49.99, DEFAULT_LETTER_GRADE_SCALE)).toBe('F');
  });

  it('returns null for null percentage', () => {
    expect(getLetterGrade(null, DEFAULT_LETTER_GRADE_SCALE)).toBeNull();
  });

  it('handles extra credit over 100%', () => {
    expect(getLetterGrade(105, DEFAULT_LETTER_GRADE_SCALE)).toBe('A+');
  });

  it('handles negative percentages', () => {
    expect(getLetterGrade(-5, DEFAULT_LETTER_GRADE_SCALE)).toBe('F');
  });
});

// ============================================================================
// WEIGHT UTILITIES
// ============================================================================

describe('Weight utilities', () => {
  it('distributes weights evenly', () => {
    const categories = [
      createCategory({ id: 'c1', weight: 10 }),
      createCategory({ id: 'c2', weight: 20 }),
      createCategory({ id: 'c3', weight: 30 }),
      createCategory({ id: 'c4', weight: 40 }),
    ];
    
    const distributed = distributeWeightsEvenly(categories);
    
    expect(distributed[0].weight).toBe(25);
    expect(distributed[1].weight).toBe(25);
    expect(distributed[2].weight).toBe(25);
    expect(distributed[3].weight).toBe(25);
  });

  it('normalizes weights to 100%', () => {
    const categories = [
      createCategory({ id: 'c1', weight: 20 }),
      createCategory({ id: 'c2', weight: 30 }),
    ];
    
    const normalized = normalizeWeights(categories);
    
    // 20/50 * 100 = 40, 30/50 * 100 = 60
    expect(normalized[0].weight).toBe(40);
    expect(normalized[1].weight).toBe(60);
  });

  it('handles empty categories in distribution', () => {
    expect(distributeWeightsEvenly([])).toEqual([]);
  });

  it('handles zero total weight in normalization', () => {
    const categories = [
      createCategory({ id: 'c1', weight: 0 }),
      createCategory({ id: 'c2', weight: 0 }),
    ];
    
    // Should fall back to even distribution
    const normalized = normalizeWeights(categories);
    expect(normalized[0].weight).toBe(50);
    expect(normalized[1].weight).toBe(50);
  });
});

// ============================================================================
// BEST/WORST CASE PROJECTIONS
// ============================================================================

describe('Grade projections', () => {
  it('calculates best case grade', () => {
    // Earned 40 points, 30% remaining
    expect(calculateBestCaseGrade(40, 30)).toBe(70);
  });

  it('calculates worst case grade', () => {
    expect(calculateWorstCaseGrade(40)).toBe(40);
  });

  it('handles 100% complete', () => {
    expect(calculateBestCaseGrade(85, 0)).toBe(85);
    expect(calculateWorstCaseGrade(85)).toBe(85);
  });
});

// ============================================================================
// FULL COURSE CALCULATION
// ============================================================================

describe('Full course calculation', () => {
  it('calculates complete course result', () => {
    const course = createCourse({
      targetGrade: 85,
      categories: [
        createCategory({
          id: 'homework',
          name: 'Homework',
          weight: 25,
          assignments: [
            createAssignment({ id: 'h1', scoreEarned: 80, pointsPossible: 100 }),
          ],
        }),
        createCategory({
          id: 'quizzes',
          name: 'Quizzes',
          weight: 20,
          assignments: [
            createAssignment({ id: 'q1', scoreEarned: 90, pointsPossible: 100 }),
          ],
        }),
        createCategory({
          id: 'midterm',
          name: 'Midterm',
          weight: 25,
          assignments: [],
        }),
        createCategory({
          id: 'final',
          name: 'Final Exam',
          weight: 30,
          assignments: [],
        }),
      ],
    });
    
    const result = calculateCourseGrade(course);
    
    expect(result.weightedPointsEarned).toBe(38);
    expect(result.completedWeight).toBe(45);
    expect(result.remainingWeight).toBe(55);
    expect(result.currentGrade).toBeCloseTo(84.44, 2);
    expect(result.letterGrade).toBe('A-');
    expect(result.weightsValid).toBe(true);
    
    // Required to reach 85: (85 - 38) / 55 * 100 = 85.45%
    expect(result.requiredAverage).toBeCloseTo(85.45, 2);
    expect(result.requiredAverageStatus).toBe('difficult');
    
    expect(result.bestCaseGrade).toBe(93); // 38 + 55
    expect(result.worstCaseGrade).toBe(38);
    
    expect(result.categoryBreakdown).toHaveLength(4);
  });
});

// ============================================================================
// POINTS-BASED MODE
// ============================================================================

describe('Points-based grading mode', () => {
  it('calculates simple points-based grade', () => {
    const categories: Category[] = [
      createCategory({
        assignments: [
          createAssignment({ id: 'a1', scoreEarned: 85, pointsPossible: 100 }),
          createAssignment({ id: 'a2', scoreEarned: 42, pointsPossible: 50 }),
        ],
      }),
    ];
    
    // 127 / 150 = 84.67%
    expect(calculatePointsBasedGrade(categories)).toBeCloseTo(84.67, 2);
  });

  it('ignores category weights in points-based mode', () => {
    const course = createCourse({
      gradingMode: 'pointsBased',
      categories: [
        createCategory({
          weight: 10, // Should be ignored
          assignments: [createAssignment({ scoreEarned: 80, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'c2',
          weight: 90, // Should be ignored
          assignments: [createAssignment({ id: 'a2', scoreEarned: 80, pointsPossible: 100 })],
        }),
      ],
    });
    
    const result = calculateCourseGrade(course);
    
    // Both categories contribute equally in points mode
    // 160 / 200 = 80%
    expect(result.currentGrade).toBe(80);
  });
});

// ============================================================================
// REQUIRED SCORE FOR TARGET
// ============================================================================

describe('Required score for target', () => {
  it('calculates required score in category-weighted mode', () => {
    const course = createCourse({
      targetGrade: 80,
      categories: [
        createCategory({
          id: 'homework',
          weight: 50,
          assignments: [createAssignment({ scoreEarned: 70, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'exam',
          weight: 50,
          assignments: [],
        }),
      ],
    });
    
    // Currently: 35 points from homework (70% * 50)
    // Need 80 total, so need 45 points from exam (50% weight)
    // 45 / 50 * 100 = 90% on exam
    const result = calculateRequiredScoreForTarget(course, 'exam', 100, 80);
    
    expect(result.isAchievable).toBe(true);
    expect(result.requiredScore).toBeCloseTo(90, 1);
  });

  it('marks impossible target in required score calculation', () => {
    const course = createCourse({
      targetGrade: 95,
      allowExtraCredit: false,
      categories: [
        createCategory({
          id: 'homework',
          weight: 50,
          assignments: [createAssignment({ scoreEarned: 70, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'exam',
          weight: 50,
          assignments: [],
        }),
      ],
    });
    
    // Need 95 - 35 = 60 points from 50% weight
    // 60 / 50 * 100 = 120% - impossible
    const result = calculateRequiredScoreForTarget(course, 'exam', 100, 95);
    
    expect(result.isAchievable).toBe(false);
    expect(result.requiredScore).toBeNull();
  });

  it('allows impossible score when extra credit enabled', () => {
    const course = createCourse({
      targetGrade: 95,
      allowExtraCredit: true,
      categories: [
        createCategory({
          id: 'homework',
          weight: 50,
          assignments: [createAssignment({ scoreEarned: 70, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'exam',
          weight: 50,
          assignments: [],
        }),
      ],
    });
    
    const result = calculateRequiredScoreForTarget(course, 'exam', 100, 95);
    
    expect(result.isAchievable).toBe(true);
    expect(result.requiredScore).toBeCloseTo(120, 1);
  });
});

// ============================================================================
// SCENARIO CALCULATIONS
// ============================================================================

describe('Scenario calculations', () => {
  it('calculates scenario with hypothetical assignments', () => {
    const course = createCourse({
      categories: [
        createCategory({
          id: 'homework',
          weight: 50,
          assignments: [createAssignment({ scoreEarned: 80, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'exam',
          weight: 50,
          assignments: [],
        }),
      ],
    });
    
    const result = calculateScenarioResult(course, 85, [
      {
        id: 'hypo1',
        categoryId: 'exam',
        name: 'Final Exam',
        pointsPossible: 100,
        expectedScore: 90,
      },
    ]);
    
    // Homework: 80% * 50 = 40 points
    // Exam: 90% * 50 = 45 points
    // Total: 85 points
    expect(result.projectedGrade).toBe(85);
  });

  it('applies expected average to remaining weight', () => {
    const course = createCourse({
      categories: [
        createCategory({
          id: 'homework',
          weight: 40,
          assignments: [createAssignment({ scoreEarned: 80, pointsPossible: 100 })],
        }),
        createCategory({
          id: 'exam',
          weight: 60,
          assignments: [],
        }),
      ],
    });
    
    // 32 points earned, 60% remaining, expect 70% on remaining
    // 32 + (70% * 60) = 32 + 42 = 74
    const result = calculateScenarioResult(course, 70, []);
    
    expect(result.projectedGrade).toBe(74);
  });
});
