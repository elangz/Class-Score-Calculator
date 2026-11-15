"use client";

import * as React from "react";
import type { Course, Category, Assignment, GradingMode, LetterGradeBoundary } from "@/types/course";
import type { CalculationResult } from "@/types/calculations";
import { calculateCourseGrade } from "@/lib/calculations";
import { createDefaultCourse, SAMPLE_CATEGORIES } from "@/constants/defaults";
import { generateId } from "@/lib/utils";
import { 
  loadCourse, 
  saveCourse, 
  deleteCourse as deleteCourseFromStorage,
  getCourseList,
  getActiveCourseId,
  setActiveCourseId,
  type CourseIndex,
} from "@/lib/persistence";

// ============================================================================
// ACTIONS
// ============================================================================

type CourseAction =
  | { type: "SET_COURSE"; course: Course }
  | { type: "UPDATE_COURSE"; updates: Partial<Course> }
  | { type: "ADD_CATEGORY"; name: string; weight: number }
  | { type: "UPDATE_CATEGORY"; categoryId: string; updates: Partial<Category> }
  | { type: "DELETE_CATEGORY"; categoryId: string }
  | { type: "REORDER_CATEGORIES"; categoryIds: string[] }
  | { type: "ADD_ASSIGNMENT"; categoryId: string; assignment?: Partial<Assignment> }
  | { type: "UPDATE_ASSIGNMENT"; categoryId: string; assignmentId: string; updates: Partial<Assignment> }
  | { type: "DELETE_ASSIGNMENT"; categoryId: string; assignmentId: string }
  | { type: "DUPLICATE_ASSIGNMENT"; categoryId: string; assignmentId: string }
  | { type: "DISTRIBUTE_WEIGHTS_EVENLY" }
  | { type: "NORMALIZE_WEIGHTS" }
  | { type: "LOAD_SAMPLE_CATEGORIES" }
  | { type: "RESET_COURSE" }
  | { type: "UPDATE_LETTER_GRADE_SCALE"; scale: LetterGradeBoundary[] };

// ============================================================================
// REDUCER
// ============================================================================

function courseReducer(state: Course, action: CourseAction): Course {
  const now = new Date().toISOString();

  switch (action.type) {
    case "SET_COURSE":
      return action.course;

    case "UPDATE_COURSE":
      return { ...state, ...action.updates, updatedAt: now };

    case "ADD_CATEGORY": {
      const newCategory: Category = {
        id: generateId(),
        name: action.name,
        weight: action.weight,
        assignments: [],
        order: state.categories.length,
      };
      return {
        ...state,
        categories: [...state.categories, newCategory],
        updatedAt: now,
      };
    }

    case "UPDATE_CATEGORY":
      return {
        ...state,
        categories: state.categories.map((cat) =>
          cat.id === action.categoryId ? { ...cat, ...action.updates } : cat
        ),
        updatedAt: now,
      };

    case "DELETE_CATEGORY":
      return {
        ...state,
        categories: state.categories
          .filter((cat) => cat.id !== action.categoryId)
          .map((cat, idx) => ({ ...cat, order: idx })),
        updatedAt: now,
      };

    case "REORDER_CATEGORIES": {
      const categoryMap = new Map(state.categories.map((c) => [c.id, c]));
      const listed = action.categoryIds
        .map((id) => categoryMap.get(id))
        .filter((c): c is Category => c !== undefined);
      // Categories missing from the list (stale or partial input) keep their
      // relative order at the end instead of being deleted.
      const listedIds = new Set(listed.map((c) => c.id));
      const unlisted = [...state.categories]
        .sort((a, b) => a.order - b.order)
        .filter((c) => !listedIds.has(c.id));
      const reordered = [...listed, ...unlisted].map((cat, idx) => ({ ...cat, order: idx }));
      return { ...state, categories: reordered, updatedAt: now };
    }

    case "ADD_ASSIGNMENT": {
      const newAssignment: Assignment = {
        id: generateId(),
        name: action.assignment?.name || `Assignment ${state.categories.find(c => c.id === action.categoryId)?.assignments.length ?? 0 + 1}`,
        scoreEarned: action.assignment?.scoreEarned ?? null,
        pointsPossible: action.assignment?.pointsPossible ?? 100,
        status: action.assignment?.status ?? "ungraded",
        ...action.assignment,
      };
      return {
        ...state,
        categories: state.categories.map((cat) =>
          cat.id === action.categoryId
            ? { ...cat, assignments: [...cat.assignments, newAssignment] }
            : cat
        ),
        updatedAt: now,
      };
    }

    case "UPDATE_ASSIGNMENT":
      return {
        ...state,
        categories: state.categories.map((cat) =>
          cat.id === action.categoryId
            ? {
                ...cat,
                assignments: cat.assignments.map((a) =>
                  a.id === action.assignmentId ? { ...a, ...action.updates } : a
                ),
              }
            : cat
        ),
        updatedAt: now,
      };

    case "DELETE_ASSIGNMENT":
      return {
        ...state,
        categories: state.categories.map((cat) =>
          cat.id === action.categoryId
            ? { ...cat, assignments: cat.assignments.filter((a) => a.id !== action.assignmentId) }
            : cat
        ),
        updatedAt: now,
      };

    case "DUPLICATE_ASSIGNMENT": {
      return {
        ...state,
        categories: state.categories.map((cat) => {
          if (cat.id !== action.categoryId) return cat;
          const original = cat.assignments.find((a) => a.id === action.assignmentId);
          if (!original) return cat;
          const duplicate: Assignment = {
            ...original,
            id: generateId(),
            name: `${original.name} (copy)`,
          };
          return { ...cat, assignments: [...cat.assignments, duplicate] };
        }),
        updatedAt: now,
      };
    }

    case "DISTRIBUTE_WEIGHTS_EVENLY": {
      if (state.categories.length === 0) return state;
      const evenWeight = 100 / state.categories.length;
      return {
        ...state,
        categories: state.categories.map((cat) => ({ ...cat, weight: evenWeight })),
        updatedAt: now,
      };
    }

    case "NORMALIZE_WEIGHTS": {
      const totalWeight = state.categories.reduce((sum, cat) => sum + cat.weight, 0);
      if (totalWeight === 0) {
        return courseReducer(state, { type: "DISTRIBUTE_WEIGHTS_EVENLY" });
      }
      const factor = 100 / totalWeight;
      return {
        ...state,
        categories: state.categories.map((cat) => ({
          ...cat,
          weight: cat.weight * factor,
        })),
        updatedAt: now,
      };
    }

    case "LOAD_SAMPLE_CATEGORIES": {
      const categories: Category[] = SAMPLE_CATEGORIES.map((cat, idx) => ({
        ...cat,
        id: generateId(),
        order: idx,
        assignments: [] as Assignment[],
      }));
      // Add some sample assignments
      if (categories[0]) {
        categories[0].assignments = [
          { id: generateId(), name: "Homework 1", scoreEarned: 85, pointsPossible: 100, status: "graded" as const },
          { id: generateId(), name: "Homework 2", scoreEarned: 92, pointsPossible: 100, status: "graded" as const },
          { id: generateId(), name: "Homework 3", scoreEarned: null, pointsPossible: 100, status: "ungraded" as const },
        ];
      }
      if (categories[1]) {
        categories[1].assignments = [
          { id: generateId(), name: "Quiz 1", scoreEarned: 18, pointsPossible: 20, status: "graded" as const },
          { id: generateId(), name: "Quiz 2", scoreEarned: 16, pointsPossible: 20, status: "graded" as const },
        ];
      }
      return {
        ...state,
        categories,
        updatedAt: now,
      };
    }

    case "RESET_COURSE":
      return {
        ...state,
        categories: [],
        updatedAt: now,
      };

    case "UPDATE_LETTER_GRADE_SCALE":
      return { ...state, letterGradeScale: action.scale, updatedAt: now };

    default:
      return state;
  }
}

// ============================================================================
// CONTEXT
// ============================================================================

interface CourseContextValue {
  course: Course;
  courseList: CourseIndex[];
  dispatch: React.Dispatch<CourseAction>;
  calculations: CalculationResult;
  isHydrated: boolean;
  // Course management
  createCourse: (name: string, code?: string) => void;
  switchCourse: (id: string) => void;
  deleteCourse: (id: string) => void;
  // Convenience methods
  setCourse: (course: Course) => void;
  updateCourse: (updates: Partial<Course>) => void;
  addCategory: (name: string, weight: number) => void;
  updateCategory: (categoryId: string, updates: Partial<Category>) => void;
  deleteCategory: (categoryId: string) => void;
  /** Set display order; ids not listed keep their order at the end */
  reorderCategories: (categoryIds: string[]) => void;
  addAssignment: (categoryId: string, assignment?: Partial<Assignment>) => void;
  updateAssignment: (categoryId: string, assignmentId: string, updates: Partial<Assignment>) => void;
  deleteAssignment: (categoryId: string, assignmentId: string) => void;
  duplicateAssignment: (categoryId: string, assignmentId: string) => void;
  distributeWeightsEvenly: () => void;
  normalizeWeights: () => void;
  loadSampleCategories: () => void;
  resetCourse: () => void;
  setGradingMode: (mode: GradingMode) => void;
  setTargetGrade: (target: number) => void;
  setAllowExtraCredit: (allow: boolean) => void;
}

const CourseContext = React.createContext<CourseContextValue | null>(null);

// ============================================================================
// PROVIDER
// ============================================================================

export function CourseProvider({ children }: { children: React.ReactNode }) {
  // Use a stable placeholder ID for SSR, will be replaced on client
  const [course, dispatch] = React.useReducer(
    courseReducer,
    null,
    () => createDefaultCourse("temp-id")
  );
  // Lazy initialize course list from localStorage (empty array for SSR)
  const [courseList, setCourseList] = React.useState<CourseIndex[]>(() => {
    if (typeof window === "undefined") return [];
    return getCourseList();
  });
  const [isHydrated, setIsHydrated] = React.useState(false);

  // Load active course from localStorage on mount
  React.useEffect(() => {
    const list = getCourseList();
    // Only update if different (avoid unnecessary setState)
    if (JSON.stringify(list) !== JSON.stringify(courseList)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCourseList(list);
    }

    const activeId = getActiveCourseId();
    let courseToLoad: Course | null = null;

    if (activeId) {
      courseToLoad = loadCourse(activeId);
    }

    // If no active course but we have courses, load the first one
    if (!courseToLoad && list.length > 0) {
      courseToLoad = loadCourse(list[0].id);
      if (courseToLoad) {
        setActiveCourseId(courseToLoad.id);
      }
    }

    if (courseToLoad) {
      dispatch({ type: "SET_COURSE", course: courseToLoad });
    } else {
      // Create a new default course
      const newCourse = createDefaultCourse(generateId(), new Date().toISOString());
      newCourse.name = "New Course";
      dispatch({ type: "SET_COURSE", course: newCourse });
      saveCourse(newCourse);
      setActiveCourseId(newCourse.id);
      setCourseList([{ id: newCourse.id, name: newCourse.name, updatedAt: newCourse.updatedAt }]);
    }

    setIsHydrated(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save to localStorage on changes (debounced)
  React.useEffect(() => {
    if (!isHydrated) return;
    const timeoutId = setTimeout(() => {
      saveCourse(course);
      // Update course list
      setCourseList(getCourseList());
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [course, isHydrated]);

  // Calculate grades
  const calculations = React.useMemo(() => calculateCourseGrade(course), [course]);

  // Course management functions
  const createCourse = React.useCallback((name: string, code?: string) => {
    const newCourse = createDefaultCourse(generateId(), new Date().toISOString());
    newCourse.name = name;
    if (code) newCourse.code = code;
    
    saveCourse(newCourse);
    setActiveCourseId(newCourse.id);
    dispatch({ type: "SET_COURSE", course: newCourse });
    setCourseList(getCourseList());
  }, []);

  const switchCourse = React.useCallback((id: string) => {
    const courseToLoad = loadCourse(id);
    if (courseToLoad) {
      setActiveCourseId(id);
      dispatch({ type: "SET_COURSE", course: courseToLoad });
    }
  }, []);

  const deleteCourseHandler = React.useCallback((id: string) => {
    deleteCourseFromStorage(id);
    const newList = getCourseList();
    setCourseList(newList);

    // If we deleted the active course, switch to another or create new
    if (course.id === id) {
      if (newList.length > 0) {
        const nextCourse = loadCourse(newList[0].id);
        if (nextCourse) {
          setActiveCourseId(nextCourse.id);
          dispatch({ type: "SET_COURSE", course: nextCourse });
        }
      } else {
        // Create a new course
        const newCourse = createDefaultCourse(generateId(), new Date().toISOString());
        newCourse.name = "New Course";
        saveCourse(newCourse);
        setActiveCourseId(newCourse.id);
        dispatch({ type: "SET_COURSE", course: newCourse });
        setCourseList(getCourseList());
      }
    }
  }, [course.id]);

  // Convenience methods
  const value: CourseContextValue = React.useMemo(
    () => ({
      course,
      courseList,
      dispatch,
      calculations,
      isHydrated,
      createCourse,
      switchCourse,
      deleteCourse: deleteCourseHandler,
      setCourse: (c) => dispatch({ type: "SET_COURSE", course: c }),
      updateCourse: (updates) => dispatch({ type: "UPDATE_COURSE", updates }),
      addCategory: (name, weight) => dispatch({ type: "ADD_CATEGORY", name, weight }),
      updateCategory: (categoryId, updates) =>
        dispatch({ type: "UPDATE_CATEGORY", categoryId, updates }),
      deleteCategory: (categoryId) => dispatch({ type: "DELETE_CATEGORY", categoryId }),
      reorderCategories: (categoryIds) => dispatch({ type: "REORDER_CATEGORIES", categoryIds }),
      addAssignment: (categoryId, assignment) =>
        dispatch({ type: "ADD_ASSIGNMENT", categoryId, assignment }),
      updateAssignment: (categoryId, assignmentId, updates) =>
        dispatch({ type: "UPDATE_ASSIGNMENT", categoryId, assignmentId, updates }),
      deleteAssignment: (categoryId, assignmentId) =>
        dispatch({ type: "DELETE_ASSIGNMENT", categoryId, assignmentId }),
      duplicateAssignment: (categoryId, assignmentId) =>
        dispatch({ type: "DUPLICATE_ASSIGNMENT", categoryId, assignmentId }),
      distributeWeightsEvenly: () => dispatch({ type: "DISTRIBUTE_WEIGHTS_EVENLY" }),
      normalizeWeights: () => dispatch({ type: "NORMALIZE_WEIGHTS" }),
      loadSampleCategories: () => dispatch({ type: "LOAD_SAMPLE_CATEGORIES" }),
      resetCourse: () => dispatch({ type: "RESET_COURSE" }),
      setGradingMode: (mode) => dispatch({ type: "UPDATE_COURSE", updates: { gradingMode: mode } }),
      setTargetGrade: (target) =>
        dispatch({ type: "UPDATE_COURSE", updates: { targetGrade: target } }),
      setAllowExtraCredit: (allow) =>
        dispatch({ type: "UPDATE_COURSE", updates: { allowExtraCredit: allow } }),
    }),
    [course, courseList, calculations, isHydrated, createCourse, switchCourse, deleteCourseHandler]
  );

  return <CourseContext.Provider value={value}>{children}</CourseContext.Provider>;
}

// ============================================================================
// HOOK
// ============================================================================

export function useCourse() {
  const context = React.useContext(CourseContext);
  if (!context) {
    throw new Error("useCourse must be used within a CourseProvider");
  }
  return context;
}
