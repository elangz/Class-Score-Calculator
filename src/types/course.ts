// Core domain types for the Class Score Calculator

export type AssignmentStatus = 'graded' | 'ungraded' | 'excused' | 'dropped';

export type GradingMode = 'categoryWeighted' | 'pointsBased';

export interface Assignment {
  id: string;
  name: string;
  /** null means blank/not entered, distinct from 0 */
  scoreEarned: number | null;
  /** Must be > 0 */
  pointsPossible: number;
  status: AssignmentStatus;
  dueDate?: string; // ISO date string
  notes?: string;
}

/**
 * Rule for counting only a category's best graded work.
 * - keepHighest: count the best `count` scores (e.g. best 9 of 10 quizzes)
 * - keepTopPercent: count the best `percent`% of graded attempts, rounded up
 */
export type DropPolicy =
  | { type: 'none' }
  | { type: 'keepHighest'; count: number }
  | { type: 'keepTopPercent'; percent: number };

export interface Category {
  id: string;
  name: string;
  /** Weight as percentage (0-100) of final course grade */
  weight: number;
  assignments: Assignment[];
  order: number;
  /** Optional; omitted means every graded assignment counts */
  dropPolicy?: DropPolicy;
}

export interface LetterGradeBoundary {
  letter: string;
  /** Inclusive lower bound */
  minPercentage: number;
  /** Inclusive upper bound */
  maxPercentage: number;
}

export interface Course {
  id: string;
  name: string;
  code?: string;
  instructor?: string;
  gradingMode: GradingMode;
  /** Target final grade (0-100) */
  targetGrade: number;
  allowExtraCredit: boolean;
  letterGradeScale: LetterGradeBoundary[];
  categories: Category[];
  schemaVersion: number;
  createdAt: string; // ISO datetime
  updatedAt: string; // ISO datetime
}

// Hypothetical assignments for scenario planning
export interface HypotheticalAssignment {
  id: string;
  categoryId: string;
  name: string;
  pointsPossible: number;
  expectedScore: number;
}

export interface Scenario {
  id: string;
  name: string;
  /** Expected average on remaining work (0-100) */
  expectedAverage: number;
  hypotheticalAssignments: HypotheticalAssignment[];
}
