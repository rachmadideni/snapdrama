"use client";

import { useState } from "react";
import { PipelineTabs, PipelineStage } from "@/components/pipeline-tabs";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeStage, setActiveStage] = useState<PipelineStage>("story");
  const [activeStep, setActiveStep] = useState<string>("brief");

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b px-6 py-3 flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">SnapDrama</span>
          <span>▸</span>
          <span className="text-foreground">Studio</span>
        </nav>
      </header>

      {/* Pipeline tabs (main + sub) */}
      <PipelineTabs
        activeStage={activeStage}
        activeStep={activeStep}
        onStageChange={(stage) => {
          setActiveStage(stage);
          setActiveStep("");
        }}
        onStepChange={(_, step) => setActiveStep(step)}
      />

      {/* Page content */}
      <main>{children}</main>
    </div>
  );
}
