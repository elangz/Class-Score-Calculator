"use client";

import * as React from "react";
import { Providers } from "./providers";
import { CourseHeader } from "@/components/calculator/course-header";
import { CourseSetupCard } from "@/components/calculator/course-setup-card";
import { CategoryEditor } from "@/components/calculator/category-editor";
import { ResultsSummary } from "@/components/calculator/results-summary";
import { ProgressDonut, CategoryBarChart } from "@/components/charts/grade-charts";
import { ScenarioPlanner } from "@/components/calculator/scenario-planner";
import { CourseSelector } from "@/components/calculator/course-selector";

function Calculator() {
  // Initialize theme from system preference (runs only on client)
  const [theme, setTheme] = React.useState<"light" | "dark" | null>(null);
  const [mounted, setMounted] = React.useState(false);

  // Set initial theme on mount
  React.useEffect(() => {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(prefersDark ? "dark" : "light");
    setMounted(true);
  }, []);

  // Apply theme to document when it changes
  React.useEffect(() => {
    if (theme === null) return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  // Don't render until mounted to avoid hydration mismatch
  if (!mounted || theme === null) {
    return null;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <CourseHeader theme={theme} setTheme={setTheme} />

      <main className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Settings and Categories */}
          <div className="lg:col-span-2 space-y-6">
            <CourseSelector />
            <CourseSetupCard />
            <CategoryEditor />
          </div>

          {/* Right Column - Results and Charts */}
          <div className="space-y-6">
            <ResultsSummary />
            <ScenarioPlanner />
            <ProgressDonut />
            <CategoryBarChart />
          </div>
        </div>
      </main>

      <footer className="border-t mt-12 py-6">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p>
            Class Score Calculator — Calculate and track your course grades.
          </p>
          <p className="mt-1">
            Data is stored locally in your browser. No account required.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default function Home() {
  return (
    <Providers>
      <Calculator />
    </Providers>
  );
}
