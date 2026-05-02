import { cn } from "@/lib/utils";

export type PipelineStage = "story" | "script" | "critic" | "media";
export type StageStatus = "active" | "completed" | "pending";

const STAGES: { id: PipelineStage; label: string }[] = [
  { id: "story", label: "Story" },
  { id: "script", label: "Script" },
  { id: "critic", label: "Critic" },
  { id: "media", label: "Media" },
];

interface AgentPipelineStepperProps {
  activeStage: PipelineStage;
  completedStages?: PipelineStage[];
}

export function AgentPipelineStepper({
  activeStage,
  completedStages = [],
}: AgentPipelineStepperProps) {
  return (
    <div className="flex items-center gap-2">
      {STAGES.map((stage, idx) => {
        const isCompleted = completedStages.includes(stage.id);
        const isActive = stage.id === activeStage;
        const isPending = !isCompleted && !isActive;

        return (
          <div key={stage.id} className="flex items-center gap-2">
            {/* Node */}
            <div className="flex items-center gap-1.5">
              <div
                className={cn(
                  "h-2.5 w-2.5 rounded-full transition-colors",
                  isCompleted && "bg-primary",
                  isActive && "bg-primary ring-2 ring-primary/30",
                  isPending && "border border-muted-foreground/40 bg-transparent",
                )}
              />
              <span
                className={cn(
                  "text-sm font-medium",
                  isActive && "text-foreground",
                  isCompleted && "text-foreground",
                  isPending && "text-muted-foreground",
                )}
              >
                {stage.label}
              </span>
            </div>

            {/* Connector */}
            {idx < STAGES.length - 1 && (
              <div
                className={cn(
                  "h-px w-8",
                  isCompleted ? "bg-primary" : "bg-muted-foreground/25",
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
