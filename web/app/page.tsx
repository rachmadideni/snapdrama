"use client";

import { useState } from "react";
import { BriefForm } from "@/components/brief-form";
import { MediaPanel } from "@/components/media-panel";
import { PipelineTabs, PipelineStage } from "@/components/pipeline-tabs";

export default function NewProjectPage() {
  const [activeStage, setActiveStage] = useState<PipelineStage>("story");
  const [activeStep, setActiveStep] = useState("brief");
  const [unlockedStages, setUnlockedStages] = useState<PipelineStage[]>(["story"]);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);

  function handleNavigate(stage: PipelineStage, step: string) {
    setActiveStage(stage);
    setActiveStep(step);
    if (!unlockedStages.includes(stage)) {
      setUnlockedStages((prev) => [...prev, stage]);
    }
  }

  function handleProjectSaved(projectId: string) {
    setSavedProjectId(projectId);
    // Unlock media stage and navigate to it
    setUnlockedStages((prev) => (prev.includes("media") ? prev : [...prev, "media"]));
    setActiveStage("media");
    setActiveStep("images");
  }

  const lockedStages = (["story", "critic", "media"] as PipelineStage[]).filter(
    (s) => !unlockedStages.includes(s),
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b px-6 py-3 flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">SnapDrama</span>
          <span>▸</span>
          <span>Studio</span>
          <span>▸</span>
          <span className="text-foreground">New Project</span>
        </nav>
        <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-medium">
          U
        </div>
      </header>

      <PipelineTabs
        activeStage={activeStage}
        activeStep={activeStep}
        lockedStages={lockedStages}
        onStageChange={(stage) => setActiveStage(stage)}
        onStepChange={(stage, step) => { setActiveStage(stage); setActiveStep(step); }}
      />

      <main className="mx-auto max-w-2xl px-6 py-10 space-y-8">
        {activeStage === "story" && (
          <BriefForm
            onNavigate={handleNavigate}
            activeStep={activeStep}
            onProjectSaved={handleProjectSaved}
          />
        )}
        {activeStage === "media" && savedProjectId && (
          <>
            <a
              href={`/studio/production/${savedProjectId}`}
              className="flex items-center justify-between rounded-lg border bg-muted/30 px-4 py-3 hover:bg-muted/60 transition-colors group"
            >
              <div>
                <p className="text-sm font-medium">Production Studio</p>
                <p className="text-xs text-muted-foreground">Characters → Scenes → Clips → Audio</p>
              </div>
              <span className="text-muted-foreground group-hover:text-foreground transition-colors">→</span>
            </a>
            <MediaPanel projectId={savedProjectId} />
          </>
        )}
        {activeStage === "media" && !savedProjectId && (
          <p className="text-sm text-muted-foreground">
            Complete the story pipeline first to unlock media generation.
          </p>
        )}
      </main>
    </div>
  );
}
