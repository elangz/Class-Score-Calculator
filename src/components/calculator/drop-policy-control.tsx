"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Category, DropPolicy } from "@/types/course";

type PolicyType = DropPolicy["type"];

function defaultValueFor(type: PolicyType, category: Category): number {
  if (type === "keepHighest") {
    // Sensible start: drop one if there are at least two assignments.
    return Math.max(1, category.assignments.length - 1);
  }
  return 75;
}

function currentValue(policy: DropPolicy | undefined): string {
  if (!policy || policy.type === "none") return "";
  return String(policy.type === "keepHighest" ? policy.count : policy.percent);
}

export function DropPolicyControl({
  category,
  droppedCount,
}: {
  category: Category;
  droppedCount: number;
}) {
  const { updateCategory } = useCourse();
  const policy = category.dropPolicy;
  const type: PolicyType = policy?.type ?? "none";
  const [value, setValue] = React.useState(currentValue(policy));

  // Keep the input in sync if the policy changes elsewhere (import, undo).
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(currentValue(policy));
  }, [policy]);

  const handleTypeChange = (next: PolicyType) => {
    if (next === "none") {
      updateCategory(category.id, { dropPolicy: undefined });
      return;
    }
    const n = defaultValueFor(next, category);
    updateCategory(category.id, {
      dropPolicy:
        next === "keepHighest"
          ? { type: "keepHighest", count: n }
          : { type: "keepTopPercent", percent: n },
    });
  };

  const commitValue = () => {
    const n = parseFloat(value);
    if (type === "keepHighest" && Number.isInteger(n) && n >= 1) {
      updateCategory(category.id, { dropPolicy: { type: "keepHighest", count: n } });
    } else if (type === "keepTopPercent" && n > 0 && n <= 100) {
      updateCategory(category.id, { dropPolicy: { type: "keepTopPercent", percent: n } });
    } else {
      setValue(currentValue(policy));
    }
  };

  const selectId = `drop-policy-${category.id}`;
  const valueId = `drop-policy-value-${category.id}`;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
      <Label htmlFor={selectId} className="text-muted-foreground">
        Counting
      </Label>
      <Select value={type} onValueChange={(v) => handleTypeChange(v as PolicyType)}>
        <SelectTrigger id={selectId} className="h-8 w-[170px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">All graded scores</SelectItem>
          <SelectItem value="keepHighest">Best N scores</SelectItem>
          <SelectItem value="keepTopPercent">Top % of scores</SelectItem>
        </SelectContent>
      </Select>

      {type !== "none" && (
        <>
          <Label htmlFor={valueId} className="sr-only">
            {type === "keepHighest" ? "Number of scores to keep" : "Percent of scores to keep"}
          </Label>
          <Input
            id={valueId}
            type="number"
            min={1}
            max={type === "keepTopPercent" ? 100 : undefined}
            step={type === "keepHighest" ? 1 : "any"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={commitValue}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="h-8 w-20 text-right tabular-nums"
          />
          <span className="text-muted-foreground">
            {type === "keepHighest" ? `of ${category.assignments.length}` : "%, rounded up"}
          </span>
          {droppedCount > 0 && (
            <span className="text-muted-foreground">
              · {droppedCount} lowest not counted
            </span>
          )}
        </>
      )}
    </div>
  );
}
