"use client";

import { cn } from "@/lib/utils";

export type PipelineStage = "story" | "critic" | "media";

export interface PipelineStep {
  id: string;
  label: string;
}

const STAGES: { id: PipelineStage; label: string; steps: PipelineStep[] }[] = [
  {
    id: "story",
    label: "Story & Script",
    steps: [
      { id: "brief", label: "Brief" },
      { id: "arc", label: "Arc" },
      { id: "characters", label: "Characters" },
      { id: "beat-sheets", label: "Beat Sheets" },
      { id: "voice-profiles", label: "Voice Profiles" },
      { id: "dialogue", label: "Dialogue" },
    ],
  },
  {
    id: "critic",
    label: "Critic",
    steps: [
      { id: "quality", label: "Quality Score" },
      { id: "retention", label: "Retention" },
      { id: "dataset", label: "Dataset Signals" },
    ],
  },
  {
    id: "media",
    label: "Media",
    steps: [
      { id: "scene-design", label: "Scene Design" },
      { id: "images", label: "Images" },
      { id: "voice", label: "Voice" },
      { id: "video", label: "Video" },
      { id: "manifest", label: "Manifest" },
    ],
  },
];

export type StageStatus = "active" | "completed" | "pending" | "locked";

interface PipelineTabsProps {
  activeStage: PipelineStage;
  activeStep?: string;
  completedStages?: PipelineStage[];
  completedSteps?: Partial<Record<PipelineStage, string[]>>;
  onStageChange?: (stage: PipelineStage) => void;
  onStepChange?: (stage: PipelineStage, step: string) => void;
  lockedStages?: PipelineStage[];
}

export function PipelineTabs({
  activeStage,
  activeStep,
  completedStages = [],
  completedSteps = {},
  onStageChange,
  onStepChange,
  lockedStages = [],
}: PipelineTabsProps) {
  const currentStageData = STAGES.find((s) => s.id === activeStage)!;
  const resolvedStep = activeStep ?? currentStageData.steps[0].id;

  function getStageStatus(stageId: PipelineStage): StageStatus {
    if (completedStages.includes(stageId)) return "completed";
    if (stageId === activeStage) return "active";
    if (lockedStages.includes(stageId)) return "locked";
    return "pending";
  }

  return (
    <div>
      {/* Main stage timeline */}
      <div className="border-b px-6 py-3">
        <div className="flex items-center justify-center gap-0">
          {STAGES.map((stage, idx) => {
            const status = getStageStatus(stage.id);
            const isLocked = status === "locked";
            const isActive = stage.id === activeStage;
            const isCompleted = status === "completed";
            const isPending = !isActive && !isCompleted;

            return (
              <div key={stage.id} className="flex items-center">
                {/* Node + label */}
                <button
                  disabled={isLocked}
                  onClick={() => !isLocked && onStageChange?.(stage.id)}
                  className={cn(
                    "flex items-center gap-1.5 transition-colors",
                    "focus-visible:outline-none disabled:cursor-not-allowed",
                    isActive || isCompleted ? "cursor-pointer" : "cursor-default",
                  )}
                >
                  <div
                    className={cn(
                      "h-2.5 w-2.5 rounded-full shrink-0 transition-colors",
                      isCompleted && "bg-primary",
                      isActive && "bg-primary ring-2 ring-primary/30",
                      isPending && !isLocked && "border border-muted-foreground/40 bg-transparent",
                      isLocked && "border border-muted-foreground/20 bg-transparent",
                    )}
                  />
                  <span
                    className={cn(
                      "text-sm font-medium transition-colors",
                      isActive && "text-foreground",
                      isCompleted && "text-foreground",
                      isPending && !isLocked && "text-muted-foreground",
                      isLocked && "text-muted-foreground/40",
                    )}
                  >
                    {stage.label}
                  </span>
                </button>

                {/* Connector line */}
                {idx < STAGES.length - 1 && (
                  <div
                    className={cn(
                      "h-px w-10 mx-2 shrink-0",
                      isCompleted ? "bg-primary" : "bg-muted-foreground/25",
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-tabs for current stage */}
      <div className="border-b bg-muted/30 mt-2">
        <div className="flex gap-0 px-1 justify-center">
          {currentStageData.steps.map((step) => {
            const isStepActive = step.id === resolvedStep;
            const isStepDone = completedSteps[activeStage]?.includes(step.id);

            return (
              <button
                key={step.id}
                onClick={() => onStepChange?.(activeStage, step.id)}
                className={cn(
                  "relative px-3 py-1.5 text-xs font-medium transition-colors",
                  "focus-visible:outline-none",
                  isStepActive
                    ? "text-foreground after:absolute after:bottom-0 after:left-0 after:right-0 after:h-px after:bg-primary"
                    : isStepDone
                    ? "text-muted-foreground hover:text-foreground"
                    : "text-muted-foreground/50 hover:text-muted-foreground",
                )}
              >
                <span className="flex items-center gap-1">
                  {isStepDone && (
                    <span className="h-1 w-1 rounded-full bg-green-500" />
                  )}
                  {step.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
