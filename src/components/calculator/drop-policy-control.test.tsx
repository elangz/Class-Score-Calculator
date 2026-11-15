import * as React from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CourseProvider, useCourse } from "@/hooks/use-course";
import { CategoryEditor } from "./category-editor";
import type { Course } from "@/types/course";
import { DEFAULT_LETTER_GRADE_SCALE } from "@/constants/defaults";

const seeded: Course = {
  id: "ui-test",
  name: "UI Test",
  gradingMode: "categoryWeighted",
  targetGrade: 90,
  allowExtraCredit: false,
  letterGradeScale: DEFAULT_LETTER_GRADE_SCALE,
  schemaVersion: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  categories: [
    {
      id: "quizzes",
      name: "Quizzes",
      weight: 100,
      order: 0,
      dropPolicy: { type: "keepHighest", count: 2 },
      assignments: [
        { id: "q1", name: "Quiz 1", scoreEarned: 10, pointsPossible: 10, status: "graded" },
        { id: "q2", name: "Quiz 2", scoreEarned: 2, pointsPossible: 10, status: "graded" },
        { id: "q3", name: "Quiz 3", scoreEarned: 8, pointsPossible: 10, status: "graded" },
      ],
    },
  ],
};

function Seed() {
  const { isHydrated, setCourse, course } = useCourse();
  React.useEffect(() => {
    if (isHydrated && course.id !== seeded.id) setCourse(seeded);
  }, [isHydrated, course.id, setCourse]);
  return null;
}

function renderEditor() {
  return render(
    <CourseProvider>
      <Seed />
      <CategoryEditor />
    </CourseProvider>
  );
}

describe("Drop policy UI", () => {
  beforeEach(() => localStorage.clear());

  it("shows the rule and marks the dropped score", async () => {
    renderEditor();
    expect(await screen.findByText("· 1 lowest not counted")).toBeTruthy();
    expect(screen.getByText("of 3")).toBeTruthy();

    const notes = screen.getAllByText(/Not counted: lowest score/);
    expect(notes).toHaveLength(1);
    // The note sits under Quiz 2 (the 2/10 score).
    const row = notes[0].closest("div.grid");
    expect(row?.querySelector("input")?.value).toBe("Quiz 2");
    // Shown in both the desktop and mobile badges.
    expect(screen.getAllByText("90.0%").length).toBeGreaterThan(0);
  });

  it("updates when the keep count changes", async () => {
    renderEditor();
    const input = await screen.findByLabelText("Number of scores to keep");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.blur(input);

    await waitFor(() =>
      expect(screen.queryByText(/lowest not counted/)).toBeNull()
    );
    expect(screen.queryByText(/Not counted: lowest score/)).toBeNull();
    // Shown in both the desktop and mobile badges.
    expect(screen.getAllByText("66.7%").length).toBeGreaterThan(0);
  });

  it("rejects an invalid keep count and restores the old value", async () => {
    renderEditor();
    const input = (await screen.findByLabelText("Number of scores to keep")) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.blur(input);
    await waitFor(() => expect(input.value).toBe("2"));
    expect(screen.getByText("· 1 lowest not counted")).toBeTruthy();
  });
});
