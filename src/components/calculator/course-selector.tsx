"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Trash2, Settings, X } from "lucide-react";
import { CourseSetupCard } from "@/components/calculator/course-setup-card";

export function CourseSelector() {
  const { course, courseList, createCourse, switchCourse, deleteCourse } = useCourse();
  const [isCreating, setIsCreating] = React.useState(false);
  const [newCourseName, setNewCourseName] = React.useState("New Course");
  const [settingsMounted, setSettingsMounted] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  const openSettings = () => {
    setSettingsMounted(true);
    requestAnimationFrame(() => setSettingsOpen(true));
  };

  const closeSettings = () => setSettingsOpen(false);

  React.useEffect(() => {
    if (!settingsMounted) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [settingsMounted]);

  React.useEffect(() => {
    if (!settingsOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [settingsOpen]);

  const handleCreateCourse = () => {
    if (!newCourseName.trim()) return;
    createCourse(newCourseName.trim());
    setNewCourseName("New Course");
    setIsCreating(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && newCourseName.trim()) {
      handleCreateCourse();
    }
    if (e.key === "Escape") {
      setIsCreating(false);
      setNewCourseName("New Course");
    }
  };

  return (
    <Card>
      <CardContent className="pt-4 pb-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={openSettings}
            aria-label="Open course settings"
            title="Course settings"
          >
            <Settings className="h-4 w-4" />
          </Button>
          
          {/* Course Selector */}
          <div className="flex-1 min-w-0">
            <Label htmlFor="course-select" className="sr-only">
              Select Course
            </Label>
            <Select value={course.id} onValueChange={switchCourse}>
              <SelectTrigger id="course-select" className="w-full">
                <SelectValue placeholder="Select a course">
                  <span className="truncate">
                    {course.name}
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {courseList.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="truncate">
                      {c.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Add Course Button */}
          <Button
            variant="outline"
            size="icon"
            onClick={() => setIsCreating(true)}
            title="Add new course"
          >
            <Plus className="h-4 w-4" />
            <span className="sr-only">Add new course</span>
          </Button>

          {/* Delete Course Button */}
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
                title="Delete current course"
                disabled={courseList.length <= 1}
              >
                <Trash2 className="h-4 w-4" />
                <span className="sr-only">Delete current course</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete Course</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to delete &quot;{course.name}&quot;?
                  This will permanently delete all categories and assignments in this course.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => deleteCourse(course.id)}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        {/* Create Course Form */}
        {isCreating && (
          <div className="mt-4 p-3 border rounded-lg bg-muted/50 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="new-course-name" className="text-xs">
                Course Name
              </Label>
              <Input
                id="new-course-name"
                placeholder="e.g., Algebra for Honours Mathematics"
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                onKeyDown={handleKeyDown}
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsCreating(false);
                  setNewCourseName("New Course");
                }}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleCreateCourse}
                disabled={!newCourseName.trim()}
              >
                Create Course
              </Button>
            </div>
          </div>
        )}

        {/* Course Count */}
        <p className="text-xs text-muted-foreground mt-2">
          {courseList.length} course{courseList.length !== 1 ? "s" : ""} saved
        </p>

        {settingsMounted && (
          <div
            className={"course-settings-overlay fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm " + (settingsOpen ? "bg-foreground/20 opacity-100" : "bg-foreground/0 opacity-0")}
            onClick={(event) => {
              if (event.target === event.currentTarget) closeSettings();
            }}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && !settingsOpen) setSettingsMounted(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="course-settings-title"
              className={"course-settings-panel relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border/70 bg-card/95 shadow-2xl ring-1 ring-foreground/5 transition-all duration-200 ease-out " + (settingsOpen ? "translate-y-0 scale-100 opacity-100" : "translate-y-2 scale-[0.98] opacity-0")}
            >
              <Button
                variant="ghost"
                size="icon"
                className="absolute right-3 top-3 z-10"
                onClick={closeSettings}
                aria-label="Close course settings"
              >
                <X className="h-4 w-4" />
              </Button>
              <div id="course-settings-title" className="sr-only">Course Settings</div>
              <CourseSetupCard />
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
