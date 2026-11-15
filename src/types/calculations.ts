// Types for calculation results

export type RequiredAverageStatus = 
  | 'secured'      // Target already achieved, no more work needed
  | 'achievable'   // Can reach target with reasonable effort (≤85%)
  | 'difficult'    // Possible but challenging (85-100%)
  | 'impossible'   // Cannot reach without extra credit (>100%)
  | 'final'        // No remaining weight, grade is locked
  | 'no-data';     // Insufficient graded work to calculate

export interface CategoryResult {
  categoryId: string;
  categoryName: string;
  weight: number;
  /** Category percentage (0-100), null if no graded work */
  percentage: number | null;
  /** Weighted contribution to final grade */
  contribution: number;
  /** Number of graded assignments */
  gradedCount: number;
  /** Total number of assignments */
  totalCount: number;
  /** Total points earned in category (counted assignments only) */
  pointsEarned: number;
  /** Total points possible in category (counted graded assignments only) */
  pointsPossible: number;
  /** Graded assignments excluded by the category's drop policy */
  droppedCount: number;
  /** Ids of graded assignments excluded by the drop policy */
  droppedAssignmentIds: string[];
}

export interface CalculationResult {
  /** Current grade based only on completed work (0-100), null if no data */
  currentGrade: number | null;
  /** Weighted points earned toward final grade */
  weightedPointsEarned: number;
  /** Percentage of course weight completed (0-100) */
  completedWeight: number;
  /** Remaining course weight (0-100) */
  remainingWeight: number;
  /** Required average on remaining work to hit target */
  requiredAverage: number | null;
  /** Status of the required average */
  requiredAverageStatus: RequiredAverageStatus;
  /** Best case grade assuming 100% on remaining work */
  bestCaseGrade: number;
  /** Worst case grade assuming 0% on remaining work */
  worstCaseGrade: number;
  /** Letter grade for current performance, null if no data */
  letterGrade: string | null;
  /** Breakdown by category */
  categoryBreakdown: CategoryResult[];
  /** Whether category weights sum to exactly 100 */
  weightsValid: boolean;
  /** Total of all category weights */
  totalWeight: number;
}

export interface WeightValidationResult {
  isValid: boolean;
  totalWeight: number;
  /** Positive if under 100, negative if over */
  difference: number;
  message: string;
}

export interface RequiredScoreResult {
  /** Minimum score needed, null if impossible */
  requiredScore: number | null;
  /** Whether the target is achievable */
  isAchievable: boolean;
  /** Explanation message */
  message: string;
}

export interface ScenarioResult {
  projectedGrade: number;
  projectedLetterGrade: string | null;
  weightedPointsEarned: number;
  categoryBreakdown: CategoryResult[];
}
