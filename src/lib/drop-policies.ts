/**
 * Drop policies: rules that count only a category's best graded work,
 * e.g. "best 9 of 10 quizzes" or "top 75% of attempts".
 * Pure functions, no React dependencies.
 */

import type { Assignment, DropPolicy } from '@/types/course';

/** Percentage score of a single graded assignment (0-100+). */
function assignmentPercentage(a: Assignment): number {
  return ((a.scoreEarned ?? 0) / a.pointsPossible) * 100;
}

/**
 * How many of `gradedCount` graded assignments the policy keeps.
 *
 * - keepHighest: keeps up to `count`. With fewer graded than `count`, all are kept.
 * - keepTopPercent: keeps ceil(gradedCount * percent / 100), at least 1.
 *   Rounding up never overstates the grade (10 attempts at 75% keeps 8, not 7).
 */
export function getKeepCount(policy: DropPolicy | undefined, gradedCount: number): number {
  if (gradedCount === 0 || !policy || policy.type === 'none') {
    return gradedCount;
  }

  if (policy.type === 'keepHighest') {
    const count = Math.max(1, Math.floor(policy.count));
    return Math.min(gradedCount, count);
  }

  const percent = Math.min(100, Math.max(0, policy.percent));
  const keep = Math.ceil((gradedCount * percent) / 100 - 1e-9);
  return Math.min(gradedCount, Math.max(1, keep));
}

/**
 * Split graded assignments into the ones that count and the ones the policy drops.
 * Ranks by percentage score; ties keep the assignment worth more points,
 * then preserve the original order.
 *
 * Input should already be filtered to graded assignments.
 */
export function applyDropPolicy(
  graded: Assignment[],
  policy: DropPolicy | undefined
): { counted: Assignment[]; dropped: Assignment[] } {
  const keepCount = getKeepCount(policy, graded.length);
  if (keepCount >= graded.length) {
    return { counted: graded, dropped: [] };
  }

  const ranked = graded
    .map((a, index) => ({ a, index, pct: assignmentPercentage(a) }))
    .sort(
      (x, y) =>
        y.pct - x.pct ||
        y.a.pointsPossible - x.a.pointsPossible ||
        x.index - y.index
    );

  const keptIndexes = new Set(ranked.slice(0, keepCount).map((r) => r.index));

  const counted: Assignment[] = [];
  const dropped: Assignment[] = [];
  graded.forEach((a, index) => {
    (keptIndexes.has(index) ? counted : dropped).push(a);
  });
  return { counted, dropped };
}

/** True if the policy can drop anything. */
export function hasActiveDropPolicy(policy: DropPolicy | undefined): boolean {
  if (!policy || policy.type === 'none') return false;
  if (policy.type === 'keepTopPercent') return policy.percent < 100;
  return true;
}

/** Short label for UI, e.g. "Best 9" or "Top 75%". */
export function describeDropPolicy(policy: DropPolicy | undefined): string | null {
  if (!policy || policy.type === 'none') return null;
  if (policy.type === 'keepHighest') return `Best ${policy.count}`;
  return `Top ${policy.percent}%`;
}
