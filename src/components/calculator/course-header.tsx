"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Calculator,
  Upload,
  RotateCcw,
  Sun,
  Moon,
  FileJson,
  FileSpreadsheet,
  BookOpen,
} from "lucide-react";
import { exportCourseJSON, exportAssignmentsCSV } from "@/lib/export";
import { importCourseFromFile, formatValidationErrors } from "@/lib/import";
import {
  AccountControls,
  ImportLocalCoursesBanner,
  SyncStatusLine,
} from "@/components/auth/account-controls";

interface CourseHeaderProps {
  theme: "light" | "dark";
  setTheme: (theme: "light" | "dark") => void;
}

export function CourseHeader({ theme, setTheme }: CourseHeaderProps) {
  const { course, setCourse, loadSampleCategories, resetCourse } = useCourse();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [importError, setImportError] = React.useState<string | null>(null);

  const handleExportJSON = () => {
    exportCourseJSON(course);
  };

  const handleExportCSV = () => {
    exportAssignmentsCSV(course);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const result = await importCourseFromFile(file);
    if (result.success) {
      setCourse(result.course);
      setImportError(null);
    } else {
      const details = result.details
        ? formatValidationErrors(result.details).join("; ")
        : "";
      setImportError(`${result.error}${details ? `: ${details}` : ""}`);
    }

    // Reset input
    e.target.value = "";
  };

  return (
    <header className="border-b bg-card">
      <div className="container mx-auto px-4 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {/* Logo and Title */}
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary text-primary-foreground">
              <Calculator className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Class Score Calculator</h1>
              <p className="text-sm text-muted-foreground">
                Track your grades and plan for success
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Sample Categories */}
            <Button variant="outline" size="sm" onClick={loadSampleCategories}>
              <BookOpen className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Sample Categories</span>
            </Button>

            {/* Import */}
            <Button variant="outline" size="sm" onClick={handleImportClick}>
              <Upload className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Import</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Import course file"
            />

            {/* Export JSON */}
            <Button variant="outline" size="sm" onClick={handleExportJSON}>
              <FileJson className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Export JSON</span>
            </Button>

            {/* Export CSV */}
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <FileSpreadsheet className="h-4 w-4 mr-1" />
              <span className="hidden sm:inline">Export CSV</span>
            </Button>

            {/* Reset */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <RotateCcw className="h-4 w-4 mr-1" />
                  <span className="hidden sm:inline">Reset</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reset Course</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to reset? This will clear all categories,
                    assignments, and settings. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={resetCourse}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Reset
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Theme Toggle */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>

            <AccountControls />
          </div>
        </div>

        <div className="mt-3 space-y-3">
          <SyncStatusLine />
          <ImportLocalCoursesBanner />
        </div>

        {/* Import Error */}
        {importError && (
          <div className="mt-3 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
            <strong>Import failed:</strong> {importError}
            <Button
              variant="ghost"
              size="sm"
              className="ml-2 h-6 px-2"
              onClick={() => setImportError(null)}
            >
              Dismiss
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
