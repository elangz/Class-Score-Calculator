import { describe, it, expect } from 'vitest';
import { defaultAssignmentName } from './assignment-names';
import type { Assignment } from '@/types/course';

function named(...names: string[]): Assignment[] {
  return names.map((name, i) => ({
    id: `a${i}`,
    name,
    scoreEarned: null,
    pointsPossible: 100,
    status: 'ungraded',
  }));
}

describe('defaultAssignmentName', () => {
  it('uses the category name for the first assignment', () => {
    expect(defaultAssignmentName({ name: 'Final', assignments: [] })).toBe('Final');
    expect(defaultAssignmentName({ name: 'Midterm', assignments: [] })).toBe('Midterm');
  });

  it('numbers later assignments from 2', () => {
    expect(defaultAssignmentName({ name: 'Quizzes', assignments: named('Quizzes') })).toBe('Quizzes 2');
    expect(
      defaultAssignmentName({ name: 'Quizzes', assignments: named('Quizzes', 'Quizzes 2') })
    ).toBe('Quizzes 3');
  });

  it('fills the first free number', () => {
    expect(
      defaultAssignmentName({ name: 'Labs', assignments: named('Labs', 'Labs 3') })
    ).toBe('Labs 2');
  });

  it('uses the bare name again if it was renamed or deleted', () => {
    expect(defaultAssignmentName({ name: 'Labs', assignments: named('Labs 2', 'Lab report') })).toBe(
      'Labs'
    );
  });

  it('ignores case and surrounding spaces when checking names', () => {
    expect(defaultAssignmentName({ name: ' Final ', assignments: named('final') })).toBe('Final 2');
  });

  it('falls back to "Assignment" for a category with a blank name', () => {
    expect(defaultAssignmentName({ name: '   ', assignments: [] })).toBe('Assignment');
  });
});
