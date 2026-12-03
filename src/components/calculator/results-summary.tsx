"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle,
  Percent,
  Award,
  BarChart3
} from "lucide-react";
import { cn } from "@/lib/utils";

export function ResultsSummary() {
  const { calculations, course, overallAverage } = useCourse();

  const {
    currentGrade,
    weightedPointsEarned,
    completedWeight,
    remainingWeight,
    requiredAverage,
    requiredAverageStatus,
    bestCaseGrade,
    worstCaseGrade,
  } = calculations;

  // Determine status color and icon for required average
  const getStatusConfig = () => {
    switch (requiredAverageStatus) {
      case "secured":
        return {
          color: "text-green-600 dark:text-green-400",
          bgColor: "bg-green-500/10",
          borderColor: "border-green-500/30",
          icon: CheckCircle2,
          label: "Target Secured",
          description: "You've already achieved your target grade!",
        };
      case "achievable":
        return {
          color: "text-green-600 dark:text-green-400",
          bgColor: "bg-green-500/10",
          borderColor: "border-green-500/30",
          icon: TrendingUp,
          label: "Achievable",
          description: "Your target is within comfortable reach.",
        };
      case "difficult":
        return {
          color: "text-amber-600 dark:text-amber-400",
          bgColor: "bg-amber-500/10",
          borderColor: "border-amber-500/30",
          icon: AlertTriangle,
          label: "Challenging",
          description: "Possible, but requires strong performance.",
        };
      case "impossible":
        return {
          color: "text-red-600 dark:text-red-400",
          bgColor: "bg-red-500/10",
          borderColor: "border-red-500/30",
          icon: XCircle,
          label: "Not Possible",
          description: "Cannot reach without extra credit.",
        };
      case "final":
        return {
          color: "text-muted-foreground",
          bgColor: "bg-muted/50",
          borderColor: "border-border",
          icon: CheckCircle2,
          label: "Grade Final",
          description: "All coursework has been graded.",
        };
      default:
        return {
          color: "text-muted-foreground",
          bgColor: "bg-muted/50",
          borderColor: "border-border",
          icon: BarChart3,
          label: "No Data",
          description: "Add graded assignments to see projections.",
        };
    }
  };

  const statusConfig = getStatusConfig();
  const StatusIcon = statusConfig.icon;

  return (
    <div className="space-y-4" role="region" aria-label="Grade Summary">
      <Card>
        <CardContent className="pt-4 pb-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-muted-foreground">
              Average across courses
            </span>
            <span
              className="text-xl font-semibold tabular-nums"
              aria-label={`Average across courses: ${overallAverage !== null ? `${overallAverage.toFixed(2)} percent` : "Not available"}`}
            >
              {overallAverage !== null ? `${overallAverage.toFixed(2)}%` : "—"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Equal average of courses with grades
          </p>
        </CardContent>
      </Card>

      {/* Main Grade Display */}
      <Card className={cn("border-2", statusConfig.borderColor)}>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Award className="h-5 w-5" />
            Current Grade
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-baseline gap-3">
            <span 
              className="text-5xl font-bold tabular-nums"
              aria-label={`Current grade: ${currentGrade !== null ? `${currentGrade.toFixed(2)} percent` : 'Not available'}`}
            >
              {currentGrade !== null ? currentGrade.toFixed(2) : "—"}
            </span>
            <span className="text-2xl text-muted-foreground">%</span>
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            Based on {completedWeight.toFixed(1)}% of coursework completed
          </p>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* Weighted Points Earned */}
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Percent className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Points Earned</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {weightedPointsEarned.toFixed(1)}
              <span className="text-base text-muted-foreground"> / 100</span>
            </p>
          </CardContent>
        </Card>

        {/* Completed Weight */}
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <BarChart3 className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Completed</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {completedWeight.toFixed(1)}%
            </p>
          </CardContent>
        </Card>

        {/* Best Case */}
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-green-600 dark:text-green-400 mb-1">
              <TrendingUp className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Best Case</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {bestCaseGrade.toFixed(1)}%
            </p>
          </CardContent>
        </Card>

        {/* Worst Case */}
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400 mb-1">
              <TrendingDown className="h-4 w-4" />
              <span className="text-xs font-medium uppercase tracking-wide">Worst Case</span>
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {worstCaseGrade.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Target Status */}
      <Card className={cn(statusConfig.bgColor, "border", statusConfig.borderColor)}>
        <CardContent className="pt-4 pb-4">
          <div className="flex items-start gap-3">
            <StatusIcon className={cn("h-6 w-6 mt-0.5 shrink-0", statusConfig.color)} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={cn("font-semibold", statusConfig.color)}>
                  {statusConfig.label}
                </span>
                <Badge variant="outline" className="text-xs">
                  Target: {course.targetGrade}%
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {statusConfig.description}
              </p>
              {requiredAverage !== null && requiredAverageStatus !== "secured" && remainingWeight > 0 && (
                <p className="text-sm mt-2">
                  <span className="font-medium">Required average on remaining work: </span>
                  <span className={cn("font-semibold tabular-nums", statusConfig.color)}>
                    {requiredAverage.toFixed(2)}%
                  </span>
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Screen reader summary */}
      <div className="sr-only" aria-live="polite">
        {currentGrade !== null && (
          <p>
            Your current grade is {currentGrade.toFixed(2)} percent.
            You have completed {completedWeight.toFixed(1)} percent of the course.
            {requiredAverage !== null && requiredAverageStatus !== "secured" && (
              ` You need an average of ${requiredAverage.toFixed(2)} percent on remaining work to reach your target of ${course.targetGrade} percent.`
            )}
          </p>
        )}
      </div>
    </div>
  );
}
