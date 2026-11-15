"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Plus, Trash2, FlaskConical, TrendingUp } from "lucide-react";
import { calculateProjectedGrade, calculateScenarioResult } from "@/lib/calculations";
import type { HypotheticalAssignment } from "@/types/course";
import { generateId } from "@/lib/utils";
import { cn } from "@/lib/utils";

interface ScenarioConfig {
  name: string;
  expectedAverage: number;
  hypotheticals: HypotheticalAssignment[];
}

const DEFAULT_SCENARIOS: ScenarioConfig[] = [
  { name: "Conservative", expectedAverage: 70, hypotheticals: [] },
  { name: "Expected", expectedAverage: 80, hypotheticals: [] },
  { name: "Optimistic", expectedAverage: 90, hypotheticals: [] },
];

export function ScenarioPlanner() {
  const { course, calculations } = useCourse();
  const [scenarios, setScenarios] = React.useState<ScenarioConfig[]>(DEFAULT_SCENARIOS);
  const [activeScenario, setActiveScenario] = React.useState(1); // Expected

  const { weightedPointsEarned, remainingWeight } = calculations;

  const updateScenario = (index: number, updates: Partial<ScenarioConfig>) => {
    setScenarios((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...updates } : s))
    );
  };

  const addHypothetical = (scenarioIndex: number) => {
    const firstCategory = course.categories[0];
    if (!firstCategory) return;

    const newHypo: HypotheticalAssignment = {
      id: generateId(),
      categoryId: firstCategory.id,
      name: "Future Assignment",
      pointsPossible: 100,
      expectedScore: scenarios[scenarioIndex].expectedAverage,
    };

    updateScenario(scenarioIndex, {
      hypotheticals: [...scenarios[scenarioIndex].hypotheticals, newHypo],
    });
  };

  const updateHypothetical = (
    scenarioIndex: number,
    hypoId: string,
    updates: Partial<HypotheticalAssignment>
  ) => {
    const scenario = scenarios[scenarioIndex];
    updateScenario(scenarioIndex, {
      hypotheticals: scenario.hypotheticals.map((h) =>
        h.id === hypoId ? { ...h, ...updates } : h
      ),
    });
  };

  const removeHypothetical = (scenarioIndex: number, hypoId: string) => {
    const scenario = scenarios[scenarioIndex];
    updateScenario(scenarioIndex, {
      hypotheticals: scenario.hypotheticals.filter((h) => h.id !== hypoId),
    });
  };

  // Calculate projected grades for each scenario
  const projections = scenarios.map((scenario) => {
    if (scenario.hypotheticals.length > 0) {
      const result = calculateScenarioResult(course, scenario.expectedAverage, scenario.hypotheticals);
      return { grade: result.projectedGrade };
    }
    return {
      grade: calculateProjectedGrade(weightedPointsEarned, remainingWeight, scenario.expectedAverage),
    };
  });

  if (remainingWeight <= 0) {
    return null; // No need for scenario planner if course is complete
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <FlaskConical className="h-5 w-5" />
          Scenario Planner
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Compare potential outcomes based on different performance levels on remaining work.
        </p>

        {/* Quick Comparison */}
        <div className="grid grid-cols-3 gap-2">
          {scenarios.map((scenario, index) => {
            const projection = projections[index];
            return (
              <button
                key={scenario.name}
                onClick={() => setActiveScenario(index)}
                className={cn(
                  "p-3 rounded-lg border text-center transition-colors",
                  activeScenario === index
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50"
                )}
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {scenario.name}
                </p>
                <p className="text-lg font-bold tabular-nums">
                  {projection.grade.toFixed(1)}%
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Scenario Details */}
        <div className="space-y-3 pt-2 border-t">
          <div className="flex items-center justify-between">
            <h4 className="font-medium">{scenarios[activeScenario].name} Scenario</h4>
          </div>

          {/* Expected Average Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor={`avg-${activeScenario}`} className="text-sm">
                Expected Average on Remaining Work
              </Label>
              <span className="text-sm font-medium tabular-nums">
                {scenarios[activeScenario].expectedAverage}%
              </span>
            </div>
            <Input
              id={`avg-${activeScenario}`}
              type="range"
              min={0}
              max={100}
              value={scenarios[activeScenario].expectedAverage}
              onChange={(e) =>
                updateScenario(activeScenario, {
                  expectedAverage: parseInt(e.target.value),
                })
              }
              className="h-2"
            />
          </div>

          {/* Hypothetical Assignments */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Hypothetical Assignments</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => addHypothetical(activeScenario)}
                disabled={course.categories.length === 0}
                className="h-7"
              >
                <Plus className="h-3 w-3 mr-1" />
                Add
              </Button>
            </div>

            {scenarios[activeScenario].hypotheticals.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                Add hypothetical assignments to see how specific future work affects your grade.
              </p>
            ) : (
              <div className="space-y-2">
                {scenarios[activeScenario].hypotheticals.map((hypo) => (
                  <div
                    key={hypo.id}
                    className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg"
                  >
                    <Select
                      value={hypo.categoryId}
                      onValueChange={(v) =>
                        updateHypothetical(activeScenario, hypo.id, { categoryId: v })
                      }
                    >
                      <SelectTrigger className="h-8 w-28 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {course.categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Input
                      type="number"
                      value={hypo.expectedScore}
                      onChange={(e) =>
                        updateHypothetical(activeScenario, hypo.id, {
                          expectedScore: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="h-8 w-16 text-xs text-right"
                      placeholder="Score"
                    />
                    <span className="text-xs text-muted-foreground">/</span>
                    <Input
                      type="number"
                      value={hypo.pointsPossible}
                      onChange={(e) =>
                        updateHypothetical(activeScenario, hypo.id, {
                          pointsPossible: parseFloat(e.target.value) || 100,
                        })
                      }
                      className="h-8 w-16 text-xs text-right"
                      placeholder="Max"
                    />

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => removeHypothetical(activeScenario, hypo.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Projection Result */}
          <div className="flex items-center gap-3 p-3 bg-primary/5 rounded-lg">
            <TrendingUp className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm text-muted-foreground">Projected Final Grade</p>
              <p className="text-xl font-bold tabular-nums">
                {projections[activeScenario].grade.toFixed(2)}%
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
