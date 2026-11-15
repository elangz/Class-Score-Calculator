"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AlertTriangle, CheckCircle2, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

export function WeightStatusBar() {
  const { calculations, distributeWeightsEvenly, normalizeWeights } = useCourse();
  const { totalWeight, weightsValid } = calculations;

  const difference = 100 - totalWeight;
  const isUnder = difference > 0.01;
  const isOver = difference < -0.01;

  return (
    <div
      className={cn(
        "p-3 rounded-lg border",
        weightsValid && "bg-green-500/10 border-green-500/30",
        isUnder && "bg-amber-500/10 border-amber-500/30",
        isOver && "bg-red-500/10 border-red-500/30"
      )}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-4 mb-2">
        <div className="flex items-center gap-2">
          {weightsValid ? (
            <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
          ) : isOver ? (
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
          ) : (
            <Scale className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          )}
          <span className="text-sm font-medium">
            Category Weights: {totalWeight.toFixed(1)}%
          </span>
        </div>

        {!weightsValid && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={distributeWeightsEvenly}
              className="h-7 text-xs"
            >
              Distribute Evenly
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={normalizeWeights}
              className="h-7 text-xs"
            >
              Normalize to 100%
            </Button>
          </div>
        )}
      </div>

      <Progress
        value={Math.min(totalWeight, 100)}
        className={cn(
          "h-2",
          weightsValid && "[&>div]:bg-green-500",
          isUnder && "[&>div]:bg-amber-500",
          isOver && "[&>div]:bg-red-500"
        )}
      />

      {!weightsValid && (
        <p className="text-xs mt-2 text-muted-foreground">
          {isUnder
            ? `${difference.toFixed(1)}% unallocated. Add more weight or normalize.`
            : `${Math.abs(difference).toFixed(1)}% over 100%. Reduce weights or normalize.`}
        </p>
      )}
    </div>
  );
}
