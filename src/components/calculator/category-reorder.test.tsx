import * as React from "react";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { CourseProvider, useCourse } from "@/hooks/use-course";
import { CategoryEditor } from "./category-editor";
import type { Course } from "@/types/course";
import { DEFAULT_LETTER_GRADE_SCALE } from "@/constants/defaults";

const NAMES = ["Homework", "Quizzes", "Exam"];

const seeded: Course = {
  id: "reorder-test",
  name: "Reorder Test",
  gradingMode: "categoryWeighted",
  targetGrade: 90,
  allowExtraCredit: false,
  letterGradeScale: DEFAULT_LETTER_GRADE_SCALE,
  schemaVersion: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  categories: NAMES.map((name, order) => ({
    id: name.toLowerCase(),
    name,
    weight: 100 / 3,
    order,
    assignments: [],
  })),
};

type Ctx = ReturnType<typeof useCourse>;
const captured: { ctx: Ctx | null } = { ctx: null };

function Seed() {
  const ctx = useCourse();
  const { isHydrated, setCourse, course } = ctx;
  React.useEffect(() => {
    if (isHydrated && course.id !== seeded.id) setCourse(seeded);
  }, [isHydrated, course.id, setCourse]);
  React.useEffect(() => {
    captured.ctx = ctx;
  }, [ctx]);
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

/** Category names in the order the cards are shown. */
function shownOrder(): string[] {
  return screen
    .getAllByRole("button")
    .map((b) => b.textContent ?? "")
    .filter((text) => NAMES.includes(text));
}

async function ready() {
  await screen.findByRole("button", { name: "Reorder Exam" });
  await waitFor(() => expect(captured.ctx?.course.id).toBe(seeded.id));
}

describe("Category drag-and-drop reordering", () => {
  beforeEach(() => {
    localStorage.clear();
    captured.ctx = null;
  });

  it("gives every card a labelled drag handle", async () => {
    renderEditor();
    await ready();
    for (const name of NAMES) {
      const handle = screen.getByRole("button", { name: `Reorder ${name}` });
      expect(handle.getAttribute("aria-roledescription")).toBe("sortable");
    }
    // Keyboard instructions for screen readers.
    expect(screen.getByText(/press Space to pick up the category/)).toBeTruthy();
  });

  it("shows cards in the new order after a reorder", async () => {
    renderEditor();
    await ready();
    expect(shownOrder()).toEqual(["Homework", "Quizzes", "Exam"]);

    act(() => captured.ctx!.reorderCategories(["exam", "homework", "quizzes"]));
    await waitFor(() => expect(shownOrder()).toEqual(["Exam", "Homework", "Quizzes"]));

    // Charts and the scenario planner read the array directly, so it must match.
    const cats = captured.ctx!.course.categories;
    expect(cats.map((c) => c.name)).toEqual(["Exam", "Homework", "Quizzes"]);
    expect(cats.map((c) => c.order)).toEqual([0, 1, 2]);
  });

  it("never drops categories missing from the new order", async () => {
    renderEditor();
    await ready();

    act(() => captured.ctx!.reorderCategories(["quizzes", "does-not-exist"]));
    await waitFor(() => expect(shownOrder()).toEqual(["Quizzes", "Homework", "Exam"]));
    expect(captured.ctx!.course.categories.map((c) => c.order)).toEqual([0, 1, 2]);
  });
});
