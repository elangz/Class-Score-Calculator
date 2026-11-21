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
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Copy } from "lucide-react";
import type { Category, Assignment, AssignmentStatus } from "@/types/course";
import { cn } from "@/lib/utils";
import { defaultAssignmentName } from "@/lib/assignment-names";

interface AssignmentTableProps {
  category: Category;
}

export function AssignmentTable({ category }: AssignmentTableProps) {
  const { addAssignment, calculations } = useCourse();
  const policyDroppedIds = React.useMemo(
    () =>
      new Set(
        calculations.categoryBreakdown.find((c) => c.categoryId === category.id)
          ?.droppedAssignmentIds ?? []
      ),
    [calculations.categoryBreakdown, category.id]
  );

  const handleAddAssignment = () => {
    addAssignment(category.id, {
      name: defaultAssignmentName(category),
      pointsPossible: 100,
      status: "graded",
    });
  };

  const addLabel = `Add ${category.name.trim() || "Assignment"}`;

  if (category.assignments.length === 0) {
    return (
      <div className="text-center py-6 border border-dashed rounded-lg">
        <p className="text-sm text-muted-foreground mb-3">
          No assignments in this category yet.
        </p>
        <Button variant="outline" size="sm" onClick={handleAddAssignment}>
          <Plus className="h-4 w-4 mr-1" />
          {addLabel}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Desktop Table Header */}
      <div className="hidden md:grid md:grid-cols-[1fr,100px,100px,80px,120px,80px] gap-2 px-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
        <div>Assignment</div>
        <div className="text-right">Score</div>
        <div className="text-right">Out of</div>
        <div className="text-right">%</div>
        <div>Status</div>
        <div></div>
      </div>

      {/* Assignment Rows */}
      {category.assignments.map((assignment) => (
        <AssignmentRow
          key={assignment.id}
          assignment={assignment}
          categoryId={category.id}
          notCounted={policyDroppedIds.has(assignment.id)}
        />
      ))}

      {/* Add Button */}
      <Button
        variant="ghost"
        size="sm"
        onClick={handleAddAssignment}
        className="w-full mt-2"
      >
        <Plus className="h-4 w-4 mr-1" />
        {addLabel}
      </Button>
    </div>
  );
}

// ============================================================================
// ASSIGNMENT ROW
// ============================================================================

interface AssignmentRowProps {
  assignment: Assignment;
  categoryId: string;
  /** Graded, but left out by the category's drop rule */
  notCounted?: boolean;
}

function AssignmentRow({ assignment, categoryId, notCounted = false }: AssignmentRowProps) {
  const { course, updateAssignment, deleteAssignment, duplicateAssignment } = useCourse();

  const [nameValue, setNameValue] = React.useState(assignment.name);
  const [scoreValue, setScoreValue] = React.useState(
    assignment.scoreEarned !== null ? assignment.scoreEarned.toString() : ""
  );
  const [possibleValue, setPossibleValue] = React.useState(
    assignment.pointsPossible.toString()
  );

  // Sync local state with prop changes (controlled input pattern)
  React.useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setNameValue(assignment.name);
    setScoreValue(assignment.scoreEarned !== null ? assignment.scoreEarned.toString() : "");
    setPossibleValue(assignment.pointsPossible.toString());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [assignment.name, assignment.scoreEarned, assignment.pointsPossible]);

  // Calculate percentage
  const percentage =
    assignment.scoreEarned !== null && assignment.pointsPossible > 0
      ? (assignment.scoreEarned / assignment.pointsPossible) * 100
      : null;

  // Determine if score is valid
  const isOverMax = 
    !course.allowExtraCredit && 
    assignment.scoreEarned !== null && 
    assignment.scoreEarned > assignment.pointsPossible;

  const handleNameBlur = () => {
    if (nameValue.trim() !== assignment.name) {
      updateAssignment(categoryId, assignment.id, { name: nameValue.trim() || assignment.name });
    }
  };

  const handleScoreBlur = () => {
    if (scoreValue === "") {
      updateAssignment(categoryId, assignment.id, { scoreEarned: null });
    } else {
      const score = parseFloat(scoreValue);
      if (!isNaN(score) && score >= 0) {
        updateAssignment(categoryId, assignment.id, { scoreEarned: score });
      } else {
        setScoreValue(assignment.scoreEarned !== null ? assignment.scoreEarned.toString() : "");
      }
    }
  };

  const handlePossibleBlur = () => {
    const possible = parseFloat(possibleValue);
    if (!isNaN(possible) && possible > 0) {
      updateAssignment(categoryId, assignment.id, { pointsPossible: possible });
    } else {
      setPossibleValue(assignment.pointsPossible.toString());
    }
  };

  const handleStatusChange = (status: AssignmentStatus) => {
    updateAssignment(categoryId, assignment.id, { status });
  };

  return (
    <div
      className={cn(
        "grid gap-2 p-2 rounded-lg border bg-card",
        "grid-cols-1 md:grid-cols-[1fr,100px,100px,80px,120px,80px]",
        (assignment.status === "dropped" || notCounted) && "opacity-60",
        notCounted && "border-dashed",
        assignment.status === "excused" && "opacity-75"
      )}
    >
      {/* Assignment Name */}
      <div className="space-y-1">
        <Label htmlFor={`name-${assignment.id}`} className="md:sr-only text-xs text-muted-foreground">
          Name
        </Label>
        <Input
          id={`name-${assignment.id}`}
          value={nameValue}
          onChange={(e) => setNameValue(e.target.value)}
          onBlur={handleNameBlur}
          className="h-9"
          placeholder="Assignment name"
        />
        {notCounted && (
          <p className="text-xs text-muted-foreground px-1">
            Not counted: lowest score under this category&apos;s rule
          </p>
        )}
      </div>

      {/* Score Earned */}
      <div className="space-y-1">
        <Label htmlFor={`score-${assignment.id}`} className="md:sr-only text-xs text-muted-foreground">
          Score
        </Label>
        <Input
          id={`score-${assignment.id}`}
          type="number"
          min={0}
          step="any"
          value={scoreValue}
          onChange={(e) => setScoreValue(e.target.value)}
          onBlur={handleScoreBlur}
          className={cn(
            "h-9 text-right tabular-nums",
            isOverMax && "border-amber-500 focus-visible:ring-amber-500"
          )}
          placeholder="—"
          disabled={assignment.status === "excused" || assignment.status === "dropped"}
        />
      </div>

      {/* Points Possible */}
      <div className="space-y-1">
        <Label htmlFor={`possible-${assignment.id}`} className="md:sr-only text-xs text-muted-foreground">
          Out of
        </Label>
        <Input
          id={`possible-${assignment.id}`}
          type="number"
          min={0.01}
          step="any"
          value={possibleValue}
          onChange={(e) => setPossibleValue(e.target.value)}
          onBlur={handlePossibleBlur}
          className="h-9 text-right tabular-nums"
          placeholder="100"
        />
      </div>

      {/* Percentage */}
      <div className="flex items-center justify-end md:justify-end">
        <span className="md:hidden text-xs text-muted-foreground mr-2">%:</span>
        {percentage !== null ? (
          <Badge
            variant={
              percentage >= 90
                ? "success"
                : percentage >= 70
                ? "secondary"
                : percentage >= 50
                ? "warning"
                : "destructive"
            }
            className="tabular-nums"
          >
            {percentage.toFixed(1)}%
          </Badge>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        )}
      </div>

      {/* Status */}
      <div className="space-y-1">
        <Label htmlFor={`status-${assignment.id}`} className="md:sr-only text-xs text-muted-foreground">
          Status
        </Label>
        <Select
          value={assignment.status}
          onValueChange={(v) => handleStatusChange(v as AssignmentStatus)}
        >
          <SelectTrigger id={`status-${assignment.id}`} className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="graded">Graded</SelectItem>
            <SelectItem value="ungraded">Ungraded</SelectItem>
            <SelectItem value="excused">Excused</SelectItem>
            <SelectItem value="dropped">Dropped</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => duplicateAssignment(categoryId, assignment.id)}
          title="Duplicate assignment"
        >
          <Copy className="h-4 w-4" />
          <span className="sr-only">Duplicate {assignment.name}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          onClick={() => deleteAssignment(categoryId, assignment.id)}
          title="Delete assignment"
        >
          <Trash2 className="h-4 w-4" />
          <span className="sr-only">Delete {assignment.name}</span>
        </Button>
      </div>
    </div>
  );
}
