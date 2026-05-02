"use client";

import { cn } from "@/lib/utils";

interface ThoughtStep {
  label: string;
  minProgress: number; // step starts animating at this progress %
  doneProgress: number; // step shows ✓ at this progress %
}

const THOUGHT_STEPS: ThoughtStep[] = [
  { label: "Querying memory for similar hooks…",    minProgress: 0,  doneProgress: 10 },
  { label: "Analyzing logline tropes…",             minProgress: 10, doneProgress: 20 },
  { label: "Mapping retention curve…",              minProgress: 20, doneProgress: 35 },
  { label: "Drafting Act I (setup)…",               minProgress: 35, doneProgress: 50 },
  { label: "Drafting Act II (conflict)…",           minProgress: 50, doneProgress: 65 },
  { label: "Drafting Act III (resolution)…",        minProgress: 65, doneProgress: 75 },
  { label: "Running continuity check…",             minProgress: 75, doneProgress: 85 },
  { label: "Critic scoring arc…",                   minProgress: 85, doneProgress: 95 },
  { label: "Persisting Story Bible…",               minProgress: 95, doneProgress: 100 },
];

type StepStatus = "done" | "active" | "pending";

function getStepStatus(step: ThoughtStep, progress: number): StepStatus {
  if (progress >= step.doneProgress) return "done";
  if (progress >= step.minProgress) return "active";
  return "pending";
}

interface AgentTraceProps {
  progress: number;
  isCompleted?: boolean;
}

export function AgentTrace({ progress, isCompleted }: AgentTraceProps) {
  const effectiveProgress = isCompleted ? 100 : progress;

  return (
    <div className="rounded-lg border bg-muted/40 p-4 space-y-1">
      <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">
        Agent thoughts
      </p>
      {THOUGHT_STEPS.map((step) => {
        const status = getStepStatus(step, effectiveProgress);
        return (
          <div key={step.label} className="flex items-center justify-between gap-3 py-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "text-muted-foreground shrink-0",
                  status === "done" && "text-primary",
                  status === "active" && "text-foreground",
                )}
              >
                ▸
              </span>
              <span
                className={cn(
                  "text-sm truncate",
                  status === "done" && "text-foreground",
                  status === "active" && "text-foreground font-medium",
                  status === "pending" && "text-muted-foreground",
                )}
              >
                {step.label}
              </span>
            </div>

            {/* Status indicator */}
            <div className="shrink-0 flex items-center gap-0.5">
              {status === "done" && (
                <span className="text-sm text-green-600 dark:text-green-400 font-medium">✓</span>
              )}
              {status === "active" && (
                <span className="flex gap-0.5">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse"
                      style={{ animationDelay: `${i * 150}ms` }}
                    />
                  ))}
                </span>
              )}
              {status === "pending" && (
                <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground/40" />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
