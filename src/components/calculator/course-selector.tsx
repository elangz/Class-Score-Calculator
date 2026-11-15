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
import { Plus, Trash2, BookOpen } from "lucide-react";

export function CourseSelector() {
  const { course, courseList, createCourse, switchCourse, deleteCourse } = useCourse();
  const [isCreating, setIsCreating] = React.useState(false);
  const [newCourseName, setNewCourseName] = React.useState("");
  const [newCourseCode, setNewCourseCode] = React.useState("");

  const handleCreateCourse = () => {
    if (!newCourseName.trim()) return;
    createCourse(newCourseName.trim(), newCourseCode.trim() || undefined);
    setNewCourseName("");
    setNewCourseCode("");
    setIsCreating(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && newCourseName.trim()) {
      handleCreateCourse();
    }
    if (e.key === "Escape") {
      setIsCreating(false);
      setNewCourseName("");
      setNewCourseCode("");
    }
  };

  return (
    <Card>
      <CardContent className="pt-4 pb-4">
        <div className="flex items-center gap-3">
          <BookOpen className="h-5 w-5 text-muted-foreground shrink-0" />
          
          {/* Course Selector */}
          <div className="flex-1 min-w-0">
            <Label htmlFor="course-select" className="sr-only">
              Select Course
            </Label>
            <Select value={course.id} onValueChange={switchCourse}>
              <SelectTrigger id="course-select" className="w-full">
                <SelectValue placeholder="Select a course">
                  <span className="truncate">
                    {course.code ? `${course.code}: ` : ""}{course.name}
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {courseList.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="truncate">
                      {c.code ? `${c.code}: ` : ""}{c.name}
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
                  Are you sure you want to delete &quot;{course.code ? `${course.code}: ` : ""}{course.name}&quot;?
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="new-course-code" className="text-xs">
                  Course Code (optional)
                </Label>
                <Input
                  id="new-course-code"
                  placeholder="e.g., MATH 135"
                  value={newCourseCode}
                  onChange={(e) => setNewCourseCode(e.target.value)}
                  onKeyDown={handleKeyDown}
                  autoFocus
                />
              </div>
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
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsCreating(false);
                  setNewCourseName("");
                  setNewCourseCode("");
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
      </CardContent>
    </Card>
  );
}
