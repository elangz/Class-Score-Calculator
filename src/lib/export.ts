/**
 * Export course data to JSON or CSV format.
 */

import type { Course } from "@/types/course";

/**
 * Export course as JSON file.
 */
export function exportCourseJSON(course: Course): void {
  const data = JSON.stringify(course, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  downloadBlob(blob, `${sanitizeFilename(course.name)}.json`);
}

/**
 * Export assignments as CSV file.
 */
export function exportAssignmentsCSV(course: Course): void {
  const headers = [
    "Category",
    "Category Weight (%)",
    "Assignment",
    "Score Earned",
    "Points Possible",
    "Percentage",
    "Status",
    "Due Date",
    "Notes",
  ];

  const rows: string[][] = [headers];

  for (const category of course.categories) {
    for (const assignment of category.assignments) {
      const percentage =
        assignment.scoreEarned !== null && assignment.pointsPossible > 0
          ? ((assignment.scoreEarned / assignment.pointsPossible) * 100).toFixed(2)
          : "";

      rows.push([
        category.name,
        category.weight.toString(),
        assignment.name,
        assignment.scoreEarned !== null ? assignment.scoreEarned.toString() : "",
        assignment.pointsPossible.toString(),
        percentage,
        assignment.status,
        assignment.dueDate || "",
        assignment.notes || "",
      ]);
    }
  }

  const csv = rows.map((row) => row.map(escapeCSV).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, `${sanitizeFilename(course.name)}-assignments.csv`);
}

/**
 * Helper to trigger file download.
 */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Escape a value for CSV format.
 */
function escapeCSV(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Sanitize filename by removing invalid characters.
 */
function sanitizeFilename(name: string): string {
  return name.replace(/[^a-z0-9\-_\s]/gi, "").replace(/\s+/g, "-") || "course";
}
