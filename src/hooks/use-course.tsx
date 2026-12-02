"use client";

import * as React from "react";
import type { Course, Category, Assignment, GradingMode } from "@/types/course";
import type { CalculationResult } from "@/types/calculations";
import { calculateCourseGrade } from "@/lib/calculations";
import { createDefaultCourse, SAMPLE_CATEGORIES } from "@/constants/defaults";
import { generateId } from "@/lib/utils";
import { defaultAssignmentName } from "@/lib/assignment-names";
import type { CourseIndex } from "@/lib/persistence";
import {
  createRemoteStore,
  fetchAccount,
  localStore,
  signOutAndReload,
  type Account,
  type CourseStore,
  type RemoteCourseStore,
  type SyncStatus,
} from "@/lib/course-store";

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
  | { type: "RESET_COURSE" };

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
      const category = state.categories.find((c) => c.id === action.categoryId);
      const newAssignment: Assignment = {
        id: generateId(),
        name:
          action.assignment?.name ||
          (category ? defaultAssignmentName(category) : "Assignment"),
        scoreEarned: action.assignment?.scoreEarned ?? null,
        pointsPossible: action.assignment?.pointsPossible ?? 100,
        status: action.assignment?.status ?? "graded",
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

    default:
      return state;
  }
}

// ============================================================================
// CONTEXT
// ============================================================================

export interface ImportResultSummary {
  imported: number;
  failed: number;
}

interface CourseContextValue {
  course: Course;
  courseList: CourseIndex[];
  dispatch: React.Dispatch<CourseAction>;
  calculations: CalculationResult;
  isHydrated: boolean;
  // Accounts
  /** The signed-in account, or null when signed out. */
  account: Account | null;
  /** "remote" when courses are saved to the account. */
  storageKind: "local" | "remote";
  syncStatus: SyncStatus;
  syncError: string | null;
  /** Courses in this browser that can be copied into the account. */
  pendingImport: CourseIndex[];
  importLocalCourses: () => Promise<ImportResultSummary>;
  dismissImport: () => void;
  signOut: () => Promise<void>;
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
// HELPERS
// ============================================================================

function newDefaultCourse(name = "New Course"): Course {
  const course = createDefaultCourse(generateId(), new Date().toISOString());
  course.name = name;
  return course;
}

/** The blank course the app makes on first visit. Not worth offering to import. */
function isUntouchedDefault(course: Course): boolean {
  return course.name === "New Course" && course.categories.length === 0;
}

function importDismissedKey(accountId: string): string {
  return `class-score-calculator-import-dismissed-${accountId}`;
}

function wasImportDismissed(accountId: string): boolean {
  try {
    return localStorage.getItem(importDismissedKey(accountId)) === "1";
  } catch {
    return false;
  }
}

function markImportDismissed(accountId: string): void {
  try {
    localStorage.setItem(importDismissedKey(accountId), "1");
  } catch {
    // Not critical: the prompt shows again next time.
  }
}

/** Local courses worth offering to copy into the account. */
function importableLocalCourses(): CourseIndex[] {
  return localStore.list().filter((entry) => {
    const local = localStore.load(entry.id);
    return local !== null && !isUntouchedDefault(local);
  });
}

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
  const [courseList, setCourseList] = React.useState<CourseIndex[]>([]);
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [account, setAccount] = React.useState<Account | null>(null);
  const [storageKind, setStorageKind] = React.useState<"local" | "remote">("local");
  const [syncStatus, setSyncStatus] = React.useState<SyncStatus>("local");
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [pendingImport, setPendingImport] = React.useState<CourseIndex[]>([]);

  const storeRef = React.useRef<CourseStore>(localStore);
  /** The latest edit that the 500 ms debounce hasn't saved yet. */
  const pendingSaveRef = React.useRef<Course | null>(null);

  // Pick a store (account or browser) and open a course.
  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      const signedIn = await fetchAccount();
      let store: CourseStore = localStore;
      let loadError: string | null = null;

      if (signedIn) {
        try {
          store = await createRemoteStore((status, message) => {
            if (cancelled) return;
            setSyncStatus(status);
            setSyncError(message);
          });
        } catch {
          loadError =
            "Couldn't load your account's courses, so this browser's courses are shown. Changes are saved to this browser only. Reload to try again.";
        }
      }
      if (cancelled) return;

      storeRef.current = store;
      setAccount(signedIn);
      setStorageKind(store.kind);
      setSyncStatus(loadError ? "error" : store.kind === "remote" ? "saved" : "local");
      setSyncError(loadError);

      const list = store.list();
      const activeId = store.getActiveId();
      let toOpen = activeId ? store.load(activeId) : null;
      if (!toOpen && list.length > 0) {
        toOpen = store.load(list[0].id);
        if (toOpen) store.setActiveId(toOpen.id);
      }
      if (!toOpen) {
        toOpen = newDefaultCourse();
        await store.save(toOpen);
        if (cancelled) return;
        store.setActiveId(toOpen.id);
      }

      dispatch({ type: "SET_COURSE", course: toOpen });
      setCourseList(store.list());

      if (signedIn && store.kind === "remote" && !wasImportDismissed(signedIn.id)) {
        setPendingImport(importableLocalCourses());
      }
      setIsHydrated(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const refreshList = React.useCallback(() => {
    setCourseList(storeRef.current.list());
  }, []);

  /** Save the pending edit now, e.g. before switching course or leaving. */
  const flushPending = React.useCallback(
    async (options?: { keepalive?: boolean }) => {
      const pending = pendingSaveRef.current;
      if (!pending) return;
      pendingSaveRef.current = null;
      await storeRef.current.save(pending, options);
      refreshList();
    },
    [refreshList]
  );

  // Save changes after 500 ms without edits.
  React.useEffect(() => {
    if (!isHydrated) return;
    pendingSaveRef.current = course;
    const timeoutId = setTimeout(() => {
      void flushPending();
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [course, isHydrated, flushPending]);

  // Don't lose the last edit if the tab closes inside the 500 ms window.
  React.useEffect(() => {
    const onPageHide = () => {
      void flushPending({ keepalive: true });
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [flushPending]);

  // Calculate grades
  const calculations = React.useMemo(() => calculateCourseGrade(course), [course]);

  // Course management functions
  const createCourse = React.useCallback(
    (name: string, code?: string) => {
      void flushPending();
      const newCourse = newDefaultCourse(name);
      if (code) newCourse.code = code;
      const store = storeRef.current;
      void store.save(newCourse);
      store.setActiveId(newCourse.id);
      dispatch({ type: "SET_COURSE", course: newCourse });
      refreshList();
    },
    [flushPending, refreshList]
  );

  const switchCourse = React.useCallback(
    (id: string) => {
      void flushPending();
      const store = storeRef.current;
      const courseToLoad = store.load(id);
      if (courseToLoad) {
        store.setActiveId(id);
        dispatch({ type: "SET_COURSE", course: courseToLoad });
      }
    },
    [flushPending]
  );

  const deleteCourseHandler = React.useCallback(
    (id: string) => {
      if (pendingSaveRef.current?.id === id) pendingSaveRef.current = null;
      void flushPending();
      const store = storeRef.current;
      void store.remove(id);
      const newList = store.list();
      setCourseList(newList);

      // If we deleted the active course, switch to another or create new
      if (course.id === id) {
        const nextCourse = newList.length > 0 ? store.load(newList[0].id) : null;
        if (nextCourse) {
          store.setActiveId(nextCourse.id);
          dispatch({ type: "SET_COURSE", course: nextCourse });
        } else {
          const newCourse = newDefaultCourse();
          void store.save(newCourse);
          store.setActiveId(newCourse.id);
          dispatch({ type: "SET_COURSE", course: newCourse });
          refreshList();
        }
      }
    },
    [course.id, flushPending, refreshList]
  );

  const importLocalCourses = React.useCallback(async (): Promise<ImportResultSummary> => {
    const store = storeRef.current;
    if (store.kind !== "remote" || !account) return { imported: 0, failed: 0 };

    const local = pendingImport
      .map((entry) => localStore.load(entry.id))
      .filter((c): c is Course => c !== null);
    const result = await (store as RemoteCourseStore).importCourses(local);

    // Moved, not copied: the browser may be a shared computer.
    for (const id of result.importedOriginalIds) localStore.remove(id);
    refreshList();

    const remaining = importableLocalCourses();
    setPendingImport(remaining);
    if (remaining.length === 0) markImportDismissed(account.id);
    return { imported: result.imported.length, failed: result.failed };
  }, [account, pendingImport, refreshList]);

  const dismissImport = React.useCallback(() => {
    if (account) markImportDismissed(account.id);
    setPendingImport([]);
  }, [account]);

  const signOut = React.useCallback(async () => {
    // Finish saving before the session ends, or the save would be refused.
    await flushPending();
    await signOutAndReload();
  }, [flushPending]);

  // Convenience methods
  const value: CourseContextValue = React.useMemo(
    () => ({
      course,
      courseList,
      dispatch,
      calculations,
      isHydrated,
      account,
      storageKind,
      syncStatus,
      syncError,
      pendingImport,
      importLocalCourses,
      dismissImport,
      signOut,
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
    [
      course,
      courseList,
      calculations,
      isHydrated,
      account,
      storageKind,
      syncStatus,
      syncError,
      pendingImport,
      importLocalCourses,
      dismissImport,
      signOut,
      createCourse,
      switchCourse,
      deleteCourseHandler,
    ]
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
