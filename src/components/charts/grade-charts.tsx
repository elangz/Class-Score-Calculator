"use client";

import * as React from "react";
import { useCourse } from "@/hooks/use-course";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { PieChart as PieChartIcon, BarChart3 } from "lucide-react";

const COLORS = [
  "hsl(221, 83%, 53%)", // blue
  "hsl(142, 71%, 45%)", // green
  "hsl(38, 92%, 50%)",  // amber
  "hsl(280, 65%, 60%)", // purple
  "hsl(0, 84%, 60%)",   // red
  "hsl(180, 70%, 45%)", // cyan
  "hsl(320, 70%, 55%)", // pink
  "hsl(45, 93%, 47%)",  // yellow
];

export function ProgressDonut() {
  const { calculations } = useCourse();
  const { completedWeight, remainingWeight } = calculations;

  const data = [
    { name: "Completed", value: completedWeight, color: "hsl(142, 71%, 45%)" },
    { name: "Remaining", value: remainingWeight, color: "hsl(var(--muted))" },
  ];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <PieChartIcon className="h-5 w-5" />
          Course Progress
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-48 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={70}
                paddingAngle={2}
                dataKey="value"
                startAngle={90}
                endAngle={-270}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${Number(value).toFixed(1)}%`, ""]}
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "6px",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          {/* Center text */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="text-center">
              <div className="text-2xl font-bold tabular-nums">
                {completedWeight.toFixed(0)}%
              </div>
              <div className="text-xs text-muted-foreground">Complete</div>
            </div>
          </div>
        </div>
        {/* Legend */}
        <div className="flex justify-center gap-6 mt-2 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-green-500" />
            <span>Completed ({completedWeight.toFixed(1)}%)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-muted" />
            <span>Remaining ({remainingWeight.toFixed(1)}%)</span>
          </div>
        </div>
        {/* Text summary for accessibility */}
        <p className="sr-only">
          {completedWeight.toFixed(1)}% of course completed, {remainingWeight.toFixed(1)}% remaining.
        </p>
      </CardContent>
    </Card>
  );
}

export function CategoryBarChart() {
  const { course, calculations } = useCourse();
  const { categoryBreakdown } = calculations;

  if (course.gradingMode !== "categoryWeighted" || categoryBreakdown.length === 0) {
    return null;
  }

  const data = categoryBreakdown.map((cat, index) => ({
    name: cat.categoryName.length > 12 
      ? cat.categoryName.substring(0, 12) + "…" 
      : cat.categoryName,
    fullName: cat.categoryName,
    contribution: cat.contribution,
    weight: cat.weight,
    percentage: cat.percentage,
    color: COLORS[index % COLORS.length],
  }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          Category Contributions
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <XAxis
                type="number"
                domain={[0, "auto"]}
                tickFormatter={(v) => `${v}%`}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={80}
                tick={{ fontSize: 12 }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.[0]) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="bg-card border rounded-lg p-2 shadow-lg text-sm">
                      <p className="font-medium">{d.fullName}</p>
                      <p className="text-muted-foreground">Weight: {d.weight}%</p>
                      {d.percentage !== null && (
                        <p className="text-muted-foreground">
                          Performance: {d.percentage.toFixed(1)}%
                        </p>
                      )}
                      <p className="font-medium text-primary">
                        Contribution: {d.contribution.toFixed(2)} pts
                      </p>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="contribution"
                name="Contribution"
                radius={[0, 4, 4, 0]}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* Text summary for accessibility */}
        <div className="sr-only">
          <p>Category contributions to final grade:</p>
          <ul>
            {categoryBreakdown.map((cat) => (
              <li key={cat.categoryId}>
                {cat.categoryName}: {cat.contribution.toFixed(2)} points
                {cat.percentage !== null && ` (${cat.percentage.toFixed(1)}% performance)`}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
