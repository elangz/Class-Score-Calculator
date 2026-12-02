/**
 * LocalStorage persistence for multiple courses.
 */

import type { Course } from "@/types/course";
import { CURRENT_SCHEMA_VERSION } from "@/constants/defaults";

export const STORAGE_KEY = "class-score-calculator-course"; // Legacy single course
export const COURSES_KEY = "class-score-calculator-courses";
export const ACTIVE_COURSE_KEY = "class-score-calculator-active";

export interface CourseIndex {
  id: string;
  name: string;
  updatedAt: string;
}

export function ensureCourseName(course: Course): Course {
  return typeof course.name === "string" && course.name.trim()
    ? course
    : { ...course, name: "New Course" };
}

/**
 * Get list of all saved courses (metadata only).
 */
export function getCourseList(): CourseIndex[] {
  try {
    const data = localStorage.getItem(COURSES_KEY);
    if (!data) {
      // Check for legacy single course and migrate
      const legacyCourse = loadLegacyCourse();
      if (legacyCourse) {
        saveCourse(legacyCourse);
        localStorage.removeItem(STORAGE_KEY);
        return [{ 
          id: legacyCourse.id, 
          name: legacyCourse.name, 
          updatedAt: legacyCourse.updatedAt 
        }];
      }
      return [];
    }
    const entries = JSON.parse(data) as Array<CourseIndex & { code?: string }>;
    return entries.map(({ id, name, updatedAt }) => ({
      id,
      name: typeof name === "string" && name.trim() ? name : "New Course",
      updatedAt,
    }));
  } catch (error) {
    console.error("Failed to load course list:", error);
    return [];
  }
}

/**
 * Save course list index.
 */
function saveCourseList(list: CourseIndex[]): void {
  try {
    localStorage.setItem(COURSES_KEY, JSON.stringify(list));
  } catch (error) {
    console.error("Failed to save course list:", error);
  }
}

/**
 * Get the active course ID.
 */
export function getActiveCourseId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_COURSE_KEY);
  } catch {
    return null;
  }
}

/**
 * Set the active course ID.
 */
export function setActiveCourseId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_COURSE_KEY, id);
  } catch (error) {
    console.error("Failed to save active course ID:", error);
  }
}

/**
 * Save a course to localStorage.
 */
export function saveCourse(course: Course): void {
  try {
    // Save the course data
    const courseKey = `${COURSES_KEY}-${course.id}`;
    const storedCourse = { ...course } as Course & { code?: string };
    delete storedCourse.code;
    localStorage.setItem(courseKey, JSON.stringify(storedCourse));

    // Update the course list index
    const list = getCourseList();
    const existingIndex = list.findIndex((c) => c.id === course.id);
    const indexEntry: CourseIndex = {
      id: course.id,
      name: course.name,
      updatedAt: course.updatedAt,
    };

    if (existingIndex >= 0) {
      list[existingIndex] = indexEntry;
    } else {
      list.push(indexEntry);
    }

    saveCourseList(list);
  } catch (error) {
    console.error("Failed to save course:", error);
  }
}

/**
 * Load a specific course by ID.
 */
export function loadCourse(id?: string): Course | null {
  try {
    // If no ID provided, try to load active course
    const courseId = id || getActiveCourseId();
    if (!courseId) return null;

    const courseKey = `${COURSES_KEY}-${courseId}`;
    const data = localStorage.getItem(courseKey);
    if (!data) return null;

    const course = JSON.parse(data) as Course & { code?: string };
    delete course.code;
    course.name = typeof course.name === "string" && course.name.trim() ? course.name : "New Course";

    // Basic validation
    if (!course.id || !course.categories) {
      console.warn("Invalid course data in localStorage");
      return null;
    }

    // Handle schema migrations if needed
    if (course.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      return migrateCourse(course);
    }

    return course;
  } catch (error) {
    console.error("Failed to load course:", error);
    return null;
  }
}

/**
 * Delete a course from localStorage.
 */
export function deleteCourse(id: string): void {
  try {
    // Remove course data
    const courseKey = `${COURSES_KEY}-${id}`;
    localStorage.removeItem(courseKey);

    // Update course list
    const list = getCourseList().filter((c) => c.id !== id);
    saveCourseList(list);

    // If this was the active course, clear active
    if (getActiveCourseId() === id) {
      localStorage.removeItem(ACTIVE_COURSE_KEY);
    }
  } catch (error) {
    console.error("Failed to delete course:", error);
  }
}

/**
 * Load legacy single-course data (for migration).
 */
function loadLegacyCourse(): Course | null {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return null;

    const course = JSON.parse(data) as Course & { code?: string };
    delete course.code;
    course.name = typeof course.name === "string" && course.name.trim() ? course.name : "New Course";
    if (!course.id || !course.categories) return null;

    if (course.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      return migrateCourse(course);
    }

    return course;
  } catch {
    return null;
  }
}

/**
 * Migrate course data from older schema versions.
 */
export function migrateCourse(course: Course): Course {
  let migrated = { ...course };

  // Migration from version 0 (or undefined) to 1
  if (!migrated.schemaVersion || migrated.schemaVersion < 1) {
    migrated = {
      ...migrated,
      schemaVersion: 1,
      allowExtraCredit: migrated.allowExtraCredit ?? false,
      gradingMode: migrated.gradingMode ?? "categoryWeighted",
      targetGrade: migrated.targetGrade ?? 80,
      createdAt: migrated.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    migrated.categories = migrated.categories.map((cat, idx) => ({
      ...cat,
      order: cat.order ?? idx,
    }));
  }

  // Version 2 removed letter grades. `migrated` is a copy, so this doesn't
  // change the caller's object.
  if (migrated.schemaVersion < 2) {
    delete (migrated as Course & { letterGradeScale?: unknown }).letterGradeScale;
  }

  migrated.schemaVersion = CURRENT_SCHEMA_VERSION;
  return migrated;
}

/**
 * Check if localStorage is available.
 */
export function isStorageAvailable(): boolean {
  try {
    const test = "__storage_test__";
    localStorage.setItem(test, test);
    localStorage.removeItem(test);
    return true;
  } catch {
    return false;
  }
}
