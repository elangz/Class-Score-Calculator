/**
 * Pure calculation functions for grade computation.
 * No side effects, no React dependencies.
 * All percentage values are 0-100 scale.
 */

import type {
  Assignment,
  Category,
  Course,
  DropPolicy,
  LetterGradeBoundary,
  HypotheticalAssignment,
} from '@/types/course';
import { applyDropPolicy, getKeepCount, hasActiveDropPolicy } from '@/lib/drop-policies';
import type {
  CalculationResult,
  CategoryResult,
  WeightValidationResult,
  RequiredAverageStatus,
  RequiredScoreResult,
  ScenarioResult,
} from '@/types/calculations';

// ============================================================================
// ASSIGNMENT HELPERS
// ============================================================================

/**
 * Filter assignments to only those that should be included in calculations.
 * Only 'graded' status with non-null scores count.
 */
export function getGradedAssignments(assignments: Assignment[]): Assignment[] {
  return assignments.filter(
    (a) => a.status === 'graded' && a.scoreEarned !== null && a.pointsPossible > 0
  );
}

/**
 * Graded assignments that count toward the grade after the drop policy is applied.
 */
export function getCountedAssignments(
  assignments: Assignment[],
  dropPolicy?: DropPolicy
): Assignment[] {
  return applyDropPolicy(getGradedAssignments(assignments), dropPolicy).counted;
}

/**
 * Check if an assignment has valid data for grading.
 */
export function isValidGradedAssignment(assignment: Assignment): boolean {
  return (
    assignment.status === 'graded' &&
    assignment.scoreEarned !== null &&
    assignment.pointsPossible > 0
  );
}

// ============================================================================
// CATEGORY CALCULATIONS
// ============================================================================

/**
 * Calculate the percentage score for a category.
 * Returns null if no graded assignments exist.
 * 
 * Formula: sum(points earned) / sum(points possible) * 100
 */
export function calculateCategoryPercentage(
  assignments: Assignment[],
  dropPolicy?: DropPolicy
): number | null {
  const graded = getCountedAssignments(assignments, dropPolicy);
  
  if (graded.length === 0) {
    return null;
  }
  
  const totalEarned = graded.reduce((sum, a) => sum + (a.scoreEarned ?? 0), 0);
  const totalPossible = graded.reduce((sum, a) => sum + a.pointsPossible, 0);
  
  if (totalPossible === 0) {
    return null;
  }
  
  return (totalEarned / totalPossible) * 100;
}

/**
 * Calculate the weighted contribution of a category to the final grade.
 * 
 * Formula: categoryPercentage * categoryWeight / 100
 */
export function calculateCategoryContribution(
  percentage: number | null,
  weight: number
): number {
  if (percentage === null) {
    return 0;
  }
  return (percentage * weight) / 100;
}

/**
 * Get full calculation result for a single category.
 */
export function calculateCategoryResult(category: Category): CategoryResult {
  const graded = getGradedAssignments(category.assignments);
  const { counted, dropped } = applyDropPolicy(graded, category.dropPolicy);
  const percentage = calculateCategoryPercentage(category.assignments, category.dropPolicy);
  const contribution = calculateCategoryContribution(percentage, category.weight);
  
  const pointsEarned = counted.reduce((sum, a) => sum + (a.scoreEarned ?? 0), 0);
  const pointsPossible = counted.reduce((sum, a) => sum + a.pointsPossible, 0);
  
  return {
    categoryId: category.id,
    categoryName: category.name,
    weight: category.weight,
    percentage,
    contribution,
    gradedCount: graded.length,
    totalCount: category.assignments.length,
    pointsEarned,
    pointsPossible,
    droppedCount: dropped.length,
    droppedAssignmentIds: dropped.map((a) => a.id),
  };
}

// ============================================================================
// COURSE-LEVEL CALCULATIONS (CATEGORY-WEIGHTED MODE)
// ============================================================================

/**
 * Calculate the sum of weighted contributions from all categories.
 * This is the "weighted points earned toward final grade."
 */
export function calculateWeightedPointsEarned(categories: Category[]): number {
  return categories.reduce((sum, cat) => {
    const percentage = calculateCategoryPercentage(cat.assignments, cat.dropPolicy);
    return sum + calculateCategoryContribution(percentage, cat.weight);
  }, 0);
}

/**
 * Calculate the total weight of categories that have graded work.
 * Categories with no graded assignments are excluded.
 */
export function calculateCompletedWeight(categories: Category[]): number {
  return categories.reduce((sum, cat) => {
    const hasGradedWork = getGradedAssignments(cat.assignments).length > 0;
    return sum + (hasGradedWork ? cat.weight : 0);
  }, 0);
}

/**
 * Calculate the current normalized grade based only on completed work.
 * 
 * Formula: weightedPointsEarned / completedWeight * 100
 * 
 * Returns null if no work is completed.
 */
export function calculateCurrentGrade(
  weightedPointsEarned: number,
  completedWeight: number
): number | null {
  if (completedWeight === 0) {
    return null;
  }
  return (weightedPointsEarned / completedWeight) * 100;
}

// ============================================================================
// COURSE-LEVEL CALCULATIONS (POINTS-BASED MODE)
// ============================================================================

/**
 * Calculate grade in points-based mode.
 * Simple: total earned / total possible across all assignments.
 */
export function calculatePointsBasedGrade(categories: Category[]): number | null {
  // Drop policies apply within each category before pooling points.
  const graded = categories.flatMap((c) => getCountedAssignments(c.assignments, c.dropPolicy));
  
  if (graded.length === 0) {
    return null;
  }
  
  const totalEarned = graded.reduce((sum, a) => sum + (a.scoreEarned ?? 0), 0);
  const totalPossible = graded.reduce((sum, a) => sum + a.pointsPossible, 0);
  
  if (totalPossible === 0) {
    return null;
  }
  
  return (totalEarned / totalPossible) * 100;
}

/**
 * For points-based mode, calculate "completed weight" as percentage of 
 * graded points vs total points (including ungraded).
 */
export function calculatePointsBasedCompletedWeight(categories: Category[]): number {
  let gradedPossible = 0;
  let totalPossible = 0;

  for (const cat of categories) {
    const graded = getGradedAssignments(cat.assignments);
    const counted = applyDropPolicy(graded, cat.dropPolicy).counted;
    const ungraded = cat.assignments.filter(
      (a) => a.status === 'ungraded' && a.pointsPossible > 0
    );
    const countedPossible = counted.reduce((sum, a) => sum + a.pointsPossible, 0);
    const ungradedPossible = ungraded.reduce((sum, a) => sum + a.pointsPossible, 0);

    let remainingPossible = ungradedPossible;
    if (hasActiveDropPolicy(cat.dropPolicy) && ungraded.length > 0) {
      // Once everything is graded, only keepCount assignments will count.
      // Estimate the remaining counted points from the average ungraded size.
      const finalKeep = getKeepCount(cat.dropPolicy, graded.length + ungraded.length);
      const remainingSlots = Math.min(
        ungraded.length,
        Math.max(0, finalKeep - counted.length)
      );
      remainingPossible = (ungradedPossible / ungraded.length) * remainingSlots;
    }

    gradedPossible += countedPossible;
    totalPossible += countedPossible + remainingPossible;
  }
  
  if (totalPossible === 0) {
    return 0;
  }
  
  return (gradedPossible / totalPossible) * 100;
}

// ============================================================================
// TARGET GRADE CALCULATIONS
// ============================================================================

/**
 * Calculate the required average on remaining work to achieve target grade.
 * 
 * Formula: (targetGrade - weightedPointsEarned) / remainingWeight * 100
 */
export function calculateRequiredAverage(
  targetGrade: number,
  weightedPointsEarned: number,
  remainingWeight: number
): { average: number | null; status: RequiredAverageStatus } {
  // No remaining weight means grade is final
  if (remainingWeight <= 0) {
    if (weightedPointsEarned >= targetGrade) {
      return { average: null, status: 'secured' };
    }
    return { average: null, status: 'final' };
  }
  
  const pointsNeeded = targetGrade - weightedPointsEarned;
  
  // Already secured
  if (pointsNeeded <= 0) {
    return { average: 0, status: 'secured' };
  }
  
  const requiredAvg = (pointsNeeded / remainingWeight) * 100;
  
  // Determine status
  let status: RequiredAverageStatus;
  if (requiredAvg <= 0) {
    status = 'secured';
  } else if (requiredAvg <= 85) {
    status = 'achievable';
  } else if (requiredAvg <= 100) {
    status = 'difficult';
  } else {
    status = 'impossible';
  }
  
  return { average: requiredAvg, status };
}

/**
 * Calculate best-case final grade (100% on all remaining work).
 */
export function calculateBestCaseGrade(
  weightedPointsEarned: number,
  remainingWeight: number
): number {
  return weightedPointsEarned + remainingWeight;
}

/**
 * Calculate worst-case final grade (0% on all remaining work).
 */
export function calculateWorstCaseGrade(weightedPointsEarned: number): number {
  return weightedPointsEarned;
}

/**
 * Calculate projected grade given an expected average on remaining work.
 */
export function calculateProjectedGrade(
  weightedPointsEarned: number,
  remainingWeight: number,
  expectedAverage: number
): number {
  const additionalPoints = (expectedAverage / 100) * remainingWeight;
  return weightedPointsEarned + additionalPoints;
}

// ============================================================================
// SINGLE FUTURE ASSESSMENT CALCULATION
// ============================================================================

/**
 * Calculate the minimum score needed on a future assignment to reach target grade.
 * Accounts for the assignment's effect on its category's point total.
 */
export function calculateRequiredScoreForTarget(
  course: Course,
  categoryId: string,
  pointsPossible: number,
  targetGrade: number
): RequiredScoreResult {
  const category = course.categories.find((c) => c.id === categoryId);
  if (category && hasActiveDropPolicy(category.dropPolicy)) {
    return calculateRequiredScoreWithDropPolicy(course, category, pointsPossible, targetGrade);
  }

  if (course.gradingMode === 'pointsBased') {
    return calculateRequiredScorePointsBased(course, pointsPossible, targetGrade);
  }
  
  return calculateRequiredScoreCategoryWeighted(
    course,
    categoryId,
    pointsPossible,
    targetGrade
  );
}

function calculateRequiredScorePointsBased(
  course: Course,
  newPointsPossible: number,
  targetGrade: number
): RequiredScoreResult {
  const allAssignments = course.categories.flatMap((c) => c.assignments);
  const graded = getGradedAssignments(allAssignments);
  
  const currentEarned = graded.reduce((sum, a) => sum + (a.scoreEarned ?? 0), 0);
  const currentPossible = graded.reduce((sum, a) => sum + a.pointsPossible, 0);
  
  // We need: (currentEarned + x) / (currentPossible + newPointsPossible) * 100 >= targetGrade
  // Solving for x: x >= targetGrade/100 * (currentPossible + newPointsPossible) - currentEarned
  
  const totalPossibleAfter = currentPossible + newPointsPossible;
  const requiredScore = (targetGrade / 100) * totalPossibleAfter - currentEarned;
  
  if (requiredScore <= 0) {
    return {
      requiredScore: 0,
      isAchievable: true,
      message: 'Target already secured. Any score will maintain or exceed it.',
    };
  }
  
  const isAchievable = course.allowExtraCredit 
    ? true 
    : requiredScore <= newPointsPossible;
  
  if (!isAchievable) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: `Impossible without extra credit. Would need ${requiredScore.toFixed(2)} out of ${newPointsPossible}.`,
    };
  }
  
  return {
    requiredScore: Math.max(0, requiredScore),
    isAchievable: true,
    message: `Score at least ${requiredScore.toFixed(2)} out of ${newPointsPossible} to reach ${targetGrade}%.`,
  };
}

function calculateRequiredScoreCategoryWeighted(
  course: Course,
  categoryId: string,
  newPointsPossible: number,
  targetGrade: number
): RequiredScoreResult {
  const category = course.categories.find((c) => c.id === categoryId);
  if (!category) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: 'Category not found.',
    };
  }
  
  // Current state of other categories
  const otherCategories = course.categories.filter((c) => c.id !== categoryId);
  const otherContribution = otherCategories.reduce((sum, cat) => {
    const pct = calculateCategoryPercentage(cat.assignments, cat.dropPolicy);
    return sum + calculateCategoryContribution(pct, cat.weight);
  }, 0);
  
  // Current state of target category
  const graded = getGradedAssignments(category.assignments);
  const currentEarned = graded.reduce((sum, a) => sum + (a.scoreEarned ?? 0), 0);
  const currentPossible = graded.reduce((sum, a) => sum + a.pointsPossible, 0);
  
  // After adding new assignment:
  // categoryPct = (currentEarned + x) / (currentPossible + newPointsPossible) * 100
  // contribution = categoryPct * weight / 100
  // totalGrade = otherContribution + contribution >= targetGrade
  
  // Solve for x:
  // (currentEarned + x) / (currentPossible + newPointsPossible) * weight >= (targetGrade - otherContribution)
  
  const neededFromCategory = targetGrade - otherContribution;
  const totalPossibleAfter = currentPossible + newPointsPossible;
  
  // neededFromCategory = ((currentEarned + x) / totalPossibleAfter) * weight
  // (currentEarned + x) = neededFromCategory * totalPossibleAfter / weight
  // x = neededFromCategory * totalPossibleAfter / weight - currentEarned
  
  if (category.weight === 0) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: 'Category has zero weight.',
    };
  }
  
  const requiredScore = (neededFromCategory * totalPossibleAfter) / category.weight - currentEarned;
  
  if (requiredScore <= 0) {
    return {
      requiredScore: 0,
      isAchievable: true,
      message: 'Target already secured. Any score will maintain or exceed it.',
    };
  }
  
  const isAchievable = course.allowExtraCredit 
    ? true 
    : requiredScore <= newPointsPossible;
  
  if (!isAchievable) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: `Impossible without extra credit. Would need ${requiredScore.toFixed(2)} out of ${newPointsPossible}.`,
    };
  }
  
  return {
    requiredScore: Math.max(0, requiredScore),
    isAchievable: true,
    message: `Score at least ${requiredScore.toFixed(2)} out of ${newPointsPossible} to reach ${targetGrade}%.`,
  };
}

/**
 * When the target category drops low scores, a new score may itself be dropped
 * or may push another score out, so there is no closed form. The grade is
 * non-decreasing in the new score, so binary search for the minimum.
 *
 * Uses the same measure as the closed-form paths: weighted points earned
 * (category-weighted) or pooled percentage (points-based).
 */
function calculateRequiredScoreWithDropPolicy(
  course: Course,
  category: Category,
  newPointsPossible: number,
  targetGrade: number
): RequiredScoreResult {
  if (course.gradingMode === 'categoryWeighted' && category.weight === 0) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: 'Category has zero weight.',
    };
  }

  const gradeWith = (score: number): number => {
    const categories = course.categories.map((c) =>
      c.id === category.id
        ? {
            ...c,
            assignments: [
              ...c.assignments,
              {
                id: '__required-score-probe__',
                name: 'Future assignment',
                scoreEarned: score,
                pointsPossible: newPointsPossible,
                status: 'graded' as const,
              },
            ],
          }
        : c
    );
    return course.gradingMode === 'pointsBased'
      ? calculatePointsBasedGrade(categories) ?? 0
      : calculateWeightedPointsEarned(categories);
  };

  const EPSILON = 1e-9;
  if (gradeWith(0) >= targetGrade - EPSILON) {
    return {
      requiredScore: 0,
      isAchievable: true,
      message: 'Target already secured. Any score will maintain or exceed it.',
    };
  }

  // Extra credit lets the score exceed points possible; cap the search at 10x.
  const upper = course.allowExtraCredit ? newPointsPossible * 10 : newPointsPossible;
  if (gradeWith(upper) < targetGrade - EPSILON) {
    return {
      requiredScore: null,
      isAchievable: false,
      message: course.allowExtraCredit
        ? `Not reachable with this assignment, even at ${upper} out of ${newPointsPossible}.`
        : `Impossible without extra credit. A perfect ${newPointsPossible} out of ${newPointsPossible} is not enough.`,
    };
  }

  let lo = 0;
  let hi = upper;
  for (let i = 0; i < 100 && hi - lo > 1e-9; i++) {
    const mid = (lo + hi) / 2;
    if (gradeWith(mid) >= targetGrade - EPSILON) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return {
    requiredScore: hi,
    isAchievable: true,
    message: `Score at least ${hi.toFixed(2)} out of ${newPointsPossible} to reach ${targetGrade}%.`,
  };
}

// ============================================================================
// SCENARIO CALCULATIONS
// ============================================================================

/**
 * Calculate projected grade for a scenario with hypothetical assignments.
 */
export function calculateScenarioResult(
  course: Course,
  expectedAverage: number,
  hypotheticals: HypotheticalAssignment[]
): ScenarioResult {
  // Deep clone categories and add hypotheticals
  const modifiedCategories: Category[] = course.categories.map((cat) => ({
    ...cat,
    assignments: [...cat.assignments],
  }));
  
  // Add hypothetical assignments to their categories
  for (const hypo of hypotheticals) {
    const cat = modifiedCategories.find((c) => c.id === hypo.categoryId);
    if (cat) {
      cat.assignments.push({
        id: hypo.id,
        name: hypo.name,
        scoreEarned: hypo.expectedScore,
        pointsPossible: hypo.pointsPossible,
        status: 'graded',
      });
    }
  }
  
  if (course.gradingMode === 'pointsBased') {
    const grade = calculatePointsBasedGrade(modifiedCategories);
    return {
      projectedGrade: grade ?? 0,
      projectedLetterGrade: grade !== null ? getLetterGrade(grade, course.letterGradeScale) : null,
      weightedPointsEarned: grade ?? 0,
      categoryBreakdown: modifiedCategories.map(calculateCategoryResult),
    };
  }
  
  // Category-weighted mode
  const categoryResults = modifiedCategories.map(calculateCategoryResult);
  const weightedEarned = categoryResults.reduce((sum, r) => sum + r.contribution, 0);
  const completedWeight = categoryResults.reduce(
    (sum, r) => sum + (r.gradedCount > 0 ? r.weight : 0),
    0
  );
  const remainingWeight = 100 - completedWeight;
  
  // Apply expected average to remaining weight
  const projectedGrade = calculateProjectedGrade(weightedEarned, remainingWeight, expectedAverage);
  
  return {
    projectedGrade,
    projectedLetterGrade: getLetterGrade(projectedGrade, course.letterGradeScale),
    weightedPointsEarned: weightedEarned,
    categoryBreakdown: categoryResults,
  };
}

// ============================================================================
// LETTER GRADE UTILITIES
// ============================================================================

/**
 * Get the letter grade for a percentage based on the grade scale.
 * Returns null if percentage is null or no matching boundary.
 */
export function getLetterGrade(
  percentage: number | null,
  scale: LetterGradeBoundary[]
): string | null {
  if (percentage === null) {
    return null;
  }
  
  // Sort by minPercentage descending to find highest matching grade
  const sorted = [...scale].sort((a, b) => b.minPercentage - a.minPercentage);
  
  for (const boundary of sorted) {
    if (percentage >= boundary.minPercentage && percentage <= boundary.maxPercentage) {
      return boundary.letter;
    }
  }
  
  // Handle edge cases
  if (percentage > 100) {
    // Return highest grade for extra credit
    return sorted[0]?.letter ?? null;
  }
  if (percentage < 0) {
    // Return lowest grade
    return sorted[sorted.length - 1]?.letter ?? null;
  }
  
  return null;
}

// ============================================================================
// WEIGHT VALIDATION
// ============================================================================

/**
 * Validate that category weights sum to 100%.
 */
export function validateCategoryWeights(categories: Category[]): WeightValidationResult {
  const totalWeight = categories.reduce((sum, cat) => sum + cat.weight, 0);
  const difference = 100 - totalWeight;
  
  // Allow small floating point tolerance
  const isValid = Math.abs(difference) < 0.01;
  
  let message: string;
  if (isValid) {
    message = 'Weights sum to 100%.';
  } else if (difference > 0) {
    message = `${difference.toFixed(2)}% unallocated.`;
  } else {
    message = `${Math.abs(difference).toFixed(2)}% over 100%.`;
  }
  
  return {
    isValid,
    totalWeight,
    difference,
    message,
  };
}

/**
 * Distribute weights evenly across categories.
 */
export function distributeWeightsEvenly(categories: Category[]): Category[] {
  if (categories.length === 0) return categories;
  
  const evenWeight = 100 / categories.length;
  return categories.map((cat) => ({ ...cat, weight: evenWeight }));
}

/**
 * Normalize weights to sum to 100% while preserving ratios.
 */
export function normalizeWeights(categories: Category[]): Category[] {
  const totalWeight = categories.reduce((sum, cat) => sum + cat.weight, 0);
  
  if (totalWeight === 0) {
    return distributeWeightsEvenly(categories);
  }
  
  const factor = 100 / totalWeight;
  return categories.map((cat) => ({
    ...cat,
    weight: cat.weight * factor,
  }));
}

// ============================================================================
// MAIN CALCULATION FUNCTION
// ============================================================================

/**
 * Calculate all grade metrics for a course.
 * This is the primary entry point for grade calculations.
 */
export function calculateCourseGrade(course: Course): CalculationResult {
  const weightValidation = validateCategoryWeights(course.categories);
  const categoryBreakdown = course.categories.map(calculateCategoryResult);
  
  if (course.gradingMode === 'pointsBased') {
    const currentGrade = calculatePointsBasedGrade(course.categories);
    const completedWeight = calculatePointsBasedCompletedWeight(course.categories);
    const remainingWeight = 100 - completedWeight;
    
    const { average, status } = calculateRequiredAverage(
      course.targetGrade,
      currentGrade ?? 0,
      remainingWeight
    );
    
    return {
      currentGrade,
      weightedPointsEarned: currentGrade ?? 0,
      completedWeight,
      remainingWeight,
      requiredAverage: average,
      requiredAverageStatus: currentGrade === null ? 'no-data' : status,
      bestCaseGrade: calculateBestCaseGrade(currentGrade ?? 0, remainingWeight),
      worstCaseGrade: calculateWorstCaseGrade(currentGrade ?? 0),
      letterGrade: getLetterGrade(currentGrade, course.letterGradeScale),
      categoryBreakdown,
      weightsValid: true, // Points-based doesn't use weights
      totalWeight: weightValidation.totalWeight,
    };
  }
  
  // Category-weighted mode
  const weightedPointsEarned = calculateWeightedPointsEarned(course.categories);
  const completedWeight = calculateCompletedWeight(course.categories);
  const remainingWeight = 100 - completedWeight;
  const currentGrade = calculateCurrentGrade(weightedPointsEarned, completedWeight);
  
  const { average, status } = calculateRequiredAverage(
    course.targetGrade,
    weightedPointsEarned,
    remainingWeight
  );
  
  return {
    currentGrade,
    weightedPointsEarned,
    completedWeight,
    remainingWeight,
    requiredAverage: average,
    requiredAverageStatus: currentGrade === null ? 'no-data' : status,
    bestCaseGrade: calculateBestCaseGrade(weightedPointsEarned, remainingWeight),
    worstCaseGrade: calculateWorstCaseGrade(weightedPointsEarned),
    letterGrade: getLetterGrade(currentGrade, course.letterGradeScale),
    categoryBreakdown,
    weightsValid: weightValidation.isValid,
    totalWeight: weightValidation.totalWeight,
  };
}

// ============================================================================
// DISPLAY FORMATTING (rounding for UI only)
// ============================================================================

/**
 * Round a number for display. Internal calculations use full precision.
 */
export function formatPercentage(value: number | null, decimals: number = 2): string {
  if (value === null) {
    return '—';
  }
  return `${value.toFixed(decimals)}%`;
}

/**
 * Format a score as earned/possible.
 */
export function formatScore(earned: number | null, possible: number): string {
  if (earned === null) {
    return `—/${possible}`;
  }
  return `${earned}/${possible}`;
}
