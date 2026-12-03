"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Layers,
  GripVertical,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AssignmentTable } from "./assignment-table";
import { WeightStatusBar } from "./weight-status-bar";
import { DropPolicyControl } from "./drop-policy-control";
import { restrictToVerticalAxis, restrictToParentVertically } from "./dnd-modifiers";
import type { Category } from "@/types/course";
import { cn } from "@/lib/utils";

export function CategoryEditor() {
  const { course, addCategory, reorderCategories } = useCourse();

  const sortedCategories = React.useMemo(
    () => [...course.categories].sort((a, b) => a.order - b.order),
    [course.categories]
  );
  const sortedIds = React.useMemo(() => sortedCategories.map((c) => c.id), [sortedCategories]);

  const sensors = useSensors(
    // Small distance so a click on the handle doesn't start a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = sortedIds.indexOf(String(active.id));
    const to = sortedIds.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    reorderCategories(arrayMove(sortedIds, from, to));
  };

  // Screen reader messages use category names instead of internal ids.
  const nameOf = (id: string | number) =>
    sortedCategories.find((c) => c.id === id)?.name ?? "category";
  const positionOf = (id: string | number) => sortedIds.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${nameOf(active.id)}, position ${positionOf(active.id)} of ${sortedIds.length}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} is over position ${positionOf(over.id)} of ${sortedIds.length}.`
        : `${nameOf(active.id)} is not over a position.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `Dropped ${nameOf(active.id)} at position ${positionOf(over.id)} of ${sortedIds.length}.`
        : `Dropped ${nameOf(active.id)}.`,
    onDragCancel: ({ active }) => `Cancelled. ${nameOf(active.id)} was not moved.`,
  };
  const [newCategoryName, setNewCategoryName] = React.useState("");
  const [newCategoryWeight, setNewCategoryWeight] = React.useState("20");

  const handleAddCategory = () => {
    if (!newCategoryName.trim()) return;
    const weight = parseFloat(newCategoryWeight) || 0;
    addCategory(newCategoryName.trim(), weight);
    setNewCategoryName("");
    setNewCategoryWeight("20");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && newCategoryName.trim()) {
      handleAddCategory();
    }
  };

  return (
    <div className="space-y-4">
      {/* Weight Status */}
      {course.gradingMode === "categoryWeighted" && <WeightStatusBar />}

      {/* Category List */}
      <div className="space-y-3">
        {course.categories.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center">
              <Layers className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
              <h3 className="font-medium mb-1">No categories yet</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Add categories like Homework, Quizzes, or Exams to organize your assignments.
              </p>
            </CardContent>
          </Card>
        ) : (
          <DndContext
            id="category-reorder"
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis, restrictToParentVertically]}
            onDragEnd={handleDragEnd}
            accessibility={{
              announcements,
              screenReaderInstructions: {
                draggable:
                  "To reorder, press Space to pick up the category, use the arrow keys to move it, then press Space again to drop it. Press Escape to cancel.",
              },
            }}
          >
            <SortableContext items={sortedIds} strategy={verticalListSortingStrategy}>
              {sortedCategories.map((category) => (
                <CategoryCard key={category.id} category={category} />
              ))}
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Add Category Form */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Add Category</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 space-y-1">
              <Label htmlFor="new-category-name" className="sr-only">
                Category Name
              </Label>
              <Input
                id="new-category-name"
                placeholder="Category name (e.g., Homework)"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={handleKeyDown}
              />
            </div>
            {course.gradingMode === "categoryWeighted" && (
              <div className="w-16 space-y-1">
                <Label htmlFor="new-category-weight" className="sr-only">
                  Weight (%)
                </Label>
                <Input
                  id="new-category-weight"
                  type="number"
                  min={0}
                  max={100}
                  placeholder="%"
                  value={newCategoryWeight}
                  onChange={(e) => setNewCategoryWeight(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
              </div>
            )}
            <Button onClick={handleAddCategory} disabled={!newCategoryName.trim()}>
              <Plus className="h-4 w-4 mr-1" />
              Add
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ============================================================================
// CATEGORY CARD
// ============================================================================

function CategoryCard({ category }: { category: Category }) {
  const { course, updateCategory, deleteCategory, calculations } = useCourse();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: category.id });

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };
  const [isOpen, setIsOpen] = React.useState(true);
  const [editingName, setEditingName] = React.useState(false);
  const [nameValue, setNameValue] = React.useState(category.name);
  const [weightValue, setWeightValue] = React.useState(category.weight.toString());

  const categoryResult = calculations.categoryBreakdown.find(
    (c) => c.categoryId === category.id
  );

  const handleNameBlur = () => {
    setEditingName(false);
    if (nameValue.trim() && nameValue !== category.name) {
      updateCategory(category.id, { name: nameValue.trim() });
    } else {
      setNameValue(category.name);
    }
  };

  const handleWeightBlur = () => {
    const weight = parseFloat(weightValue);
    if (!isNaN(weight) && weight >= 0 && weight !== category.weight) {
      updateCategory(category.id, { weight });
    } else {
      setWeightValue(category.weight.toString());
    }
  };

  return (
    <Card
      ref={setNodeRef}
      style={sortableStyle}
      className={cn(isDragging && "relative z-10 shadow-lg ring-2 ring-primary/40")}
    >
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            {/* Drag Handle */}
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              className="h-8 w-6 -ml-2 shrink-0 flex items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Reorder ${category.name}`}
              title="Drag to reorder"
            >
              <GripVertical className="h-4 w-4" />
            </button>

            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                {isOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <span className="sr-only">Toggle {category.name}</span>
              </Button>
            </CollapsibleTrigger>

            {/* Category name and weight */}
            <div className="flex flex-1 min-w-0 items-center gap-2">
              <div className="flex-1 min-w-0">
                {editingName ? (
                  <Input
                    value={nameValue}
                    onChange={(e) => setNameValue(e.target.value)}
                    onBlur={handleNameBlur}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleNameBlur();
                      if (e.key === "Escape") {
                        setNameValue(category.name);
                        setEditingName(false);
                      }
                    }}
                    autoFocus
                    className="h-8 text-base font-semibold"
                  />
                ) : (
                  <button
                    onClick={() => setEditingName(true)}
                    className="text-left font-semibold hover:underline focus:outline-none focus:underline truncate block w-full"
                  >
                    {category.name}
                  </button>
                )}
              </div>

              {course.gradingMode === "categoryWeighted" && (
                <div className="flex items-center gap-1 shrink-0">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={weightValue}
                    onChange={(e) => setWeightValue(e.target.value)}
                    onBlur={handleWeightBlur}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    }}
                    className="w-14 h-8 px-2 text-right"
                    aria-label={`${category.name} weight`}
                  />
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              )}
            </div>

            {/* Stats Badges */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              {categoryResult && categoryResult.percentage !== null && (
                <Badge variant="secondary" className="tabular-nums">
                  {categoryResult.percentage.toFixed(1)}%
                </Badge>
              )}
              <Badge variant="outline" className="tabular-nums">
                {categoryResult?.gradedCount || 0} / {category.assignments.length}
              </Badge>
            </div>

            {/* Delete Button */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0">
                  <Trash2 className="h-4 w-4" />
                  <span className="sr-only">Delete {category.name}</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Category</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete &quot;{category.name}&quot;? This will also delete
                    all {category.assignments.length} assignment(s) in this category.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => deleteCategory(category.id)}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          {/* Mobile Stats */}
          <div className="flex sm:hidden items-center gap-2 ml-10">
            {categoryResult && categoryResult.percentage !== null && (
              <Badge variant="secondary" className="tabular-nums text-xs">
                {categoryResult.percentage.toFixed(1)}%
              </Badge>
            )}
            <Badge variant="outline" className="tabular-nums text-xs">
              {categoryResult?.gradedCount || 0} / {category.assignments.length} graded
            </Badge>
            {course.gradingMode === "categoryWeighted" && categoryResult && (
              <Badge variant="outline" className="tabular-nums text-xs">
                +{categoryResult.contribution.toFixed(1)} pts
              </Badge>
            )}
          </div>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="pt-0">
            <DropPolicyControl
              category={category}
              droppedCount={categoryResult?.droppedCount ?? 0}
            />
            <AssignmentTable category={category} />
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
