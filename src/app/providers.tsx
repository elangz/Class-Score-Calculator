"use client";

import * as React from "react";
import { CourseProvider } from "@/hooks/use-course";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <CourseProvider>{children}</CourseProvider>
    </TooltipProvider>
  );
}
