"use client";

import { useState } from "react";
import { BriefForm } from "@/components/brief-form";
import { MediaPanel } from "@/components/media-panel";
import { PipelineTabs, PipelineStage } from "@/components/pipeline-tabs";

export default function StudioHomePage() {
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
    setUnlockedStages((prev) => (prev.includes("media") ? prev : [...prev, "media"]));
    setActiveStage("media");
    setActiveStep("images");
  }

  const lockedStages = (["story", "critic", "media"] as PipelineStage[]).filter(
    (s) => !unlockedStages.includes(s),
  );

  return (
    <div className="flex flex-col flex-1">
      <div className="px-8 pt-8 pb-2">
        <h1 className="text-2xl font-semibold tracking-tight">New Project</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Create a new microdrama series from a logline</p>
      </div>

      <PipelineTabs
        activeStage={activeStage}
        activeStep={activeStep}
        lockedStages={lockedStages}
        onStageChange={(stage) => setActiveStage(stage)}
        onStepChange={(stage, step) => { setActiveStage(stage); setActiveStep(step); }}
      />

      <main className="mx-auto w-full max-w-2xl px-6 py-10 space-y-8">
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
