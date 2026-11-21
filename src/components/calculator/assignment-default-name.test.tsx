import * as React from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CourseProvider, useCourse } from "@/hooks/use-course";
import { CategoryEditor } from "./category-editor";
import type { Course } from "@/types/course";

const seeded: Course = {
  id: "naming-test",
  name: "Naming Test",
  gradingMode: "categoryWeighted",
  targetGrade: 80,
  allowExtraCredit: false,
  schemaVersion: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  categories: [
    { id: "final", name: "Final", weight: 60, order: 0, assignments: [] },
    { id: "midterm", name: "Midterm", weight: 40, order: 1, assignments: [] },
  ],
};

function Seed() {
  const { isHydrated, setCourse, course } = useCourse();
  React.useEffect(() => {
    if (isHydrated && course.id !== seeded.id) setCourse(seeded);
  }, [isHydrated, course.id, setCourse]);
  return null;
}

/** Names of the assignments shown, in order. */
function assignmentNames(): string[] {
  return screen
    .queryAllByPlaceholderText("Assignment name")
    .map((input) => (input as HTMLInputElement).value);
}

/** The add button for a category, labelled with its name, e.g. "Add Final". */
function addButtonFor(categoryName: string): HTMLElement {
  return screen.getByRole("button", { name: `Add ${categoryName}` });
}

/** Status shown for each assignment, in order. */
function assignmentStatuses(): string[] {
  return screen
    .queryAllByRole("combobox")
    .filter((el) => el.id.startsWith("status-"))
    .map((el) => el.textContent?.trim() ?? "");
}

describe("Default assignment names", () => {
  beforeEach(() => localStorage.clear());

  it("names new assignments after their category", async () => {
    render(
      <CourseProvider>
        <Seed />
        <CategoryEditor />
      </CourseProvider>
    );
    await screen.findByRole("button", { name: "Final" });

    fireEvent.click(addButtonFor("Final"));
    await waitFor(() => expect(assignmentNames()).toEqual(["Final"]));

    fireEvent.click(addButtonFor("Final"));
    await waitFor(() => expect(assignmentNames()).toEqual(["Final", "Final 2"]));

    fireEvent.click(addButtonFor("Midterm"));
    await waitFor(() => expect(assignmentNames()).toEqual(["Final", "Final 2", "Midterm"]));
  });

  it("starts new assignments as Graded with a blank score", async () => {
    render(
      <CourseProvider>
        <Seed />
        <CategoryEditor />
      </CourseProvider>
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add Final" }));
    await waitFor(() => expect(assignmentStatuses()).toEqual(["Graded"]));
    const score = screen.getByLabelText("Score") as HTMLInputElement;
    expect(score.value).toBe("");
    expect(score.disabled).toBe(false);
  });
});
