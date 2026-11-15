"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Settings } from "lucide-react";

export function CourseSetupCard() {
  const { course, updateCourse, setGradingMode, setTargetGrade, setAllowExtraCredit } = useCourse();

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-lg flex items-center gap-2">
          <Settings className="h-5 w-5" />
          Course Settings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Course Name */}
        <div className="space-y-2">
          <Label htmlFor="course-name">Course Name</Label>
          <Input
            id="course-name"
            value={course.name}
            onChange={(e) => updateCourse({ name: e.target.value })}
            placeholder="e.g., Introduction to Computer Science"
          />
        </div>

        {/* Course Code (optional) */}
        <div className="space-y-2">
          <Label htmlFor="course-code">Course Code (optional)</Label>
          <Input
            id="course-code"
            value={course.code || ""}
            onChange={(e) => updateCourse({ code: e.target.value || undefined })}
            placeholder="e.g., CS 101"
          />
        </div>

        {/* Grading Mode */}
        <div className="space-y-2">
          <Label htmlFor="grading-mode">Grading Mode</Label>
          <Select
            value={course.gradingMode}
            onValueChange={(value) => setGradingMode(value as "categoryWeighted" | "pointsBased")}
          >
            <SelectTrigger id="grading-mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="categoryWeighted">Category Weighted</SelectItem>
              <SelectItem value="pointsBased">Points Based</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {course.gradingMode === "categoryWeighted"
              ? "Each category has a weight (e.g., Homework 25%, Exams 50%)"
              : "Simple total points earned divided by total points possible"}
          </p>
        </div>

        {/* Target Grade */}
        <div className="space-y-2">
          <Label htmlFor="target-grade">Target Grade (%)</Label>
          <Input
            id="target-grade"
            type="number"
            min={0}
            max={100}
            value={course.targetGrade}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (!isNaN(val) && val >= 0 && val <= 100) {
                setTargetGrade(val);
              }
            }}
          />
        </div>

        {/* Allow Extra Credit */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="extra-credit">Allow Extra Credit</Label>
            <p className="text-xs text-muted-foreground">
              Allow scores to exceed points possible
            </p>
          </div>
          <Switch
            id="extra-credit"
            checked={course.allowExtraCredit}
            onCheckedChange={setAllowExtraCredit}
          />
        </div>
      </CardContent>
    </Card>
  );
}
