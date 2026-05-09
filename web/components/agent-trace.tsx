"use client";

import { cn } from "@/lib/utils";
import type { TraceEvent } from "@/lib/use-job-stream";

// ── Fallback hardcoded steps (used only when worker emits plain % progress) ──

interface ThoughtStep { label: string; minProgress: number; doneProgress: number; }

const FALLBACK_STEPS: ThoughtStep[] = [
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

function getFallbackStatus(step: ThoughtStep, progress: number) {
  if (progress >= step.doneProgress) return "done";
  if (progress >= step.minProgress) return "active";
  return "pending";
}

// ── Shared step row ───────────────────────────────────────────────────────────

function StepRow({
  label,
  status,
  isStalled,
}: {
  label: string;
  status: "done" | "active" | "pending" | "error";
  isStalled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn(
          "text-muted-foreground shrink-0",
          (status === "done" || status === "active") && "text-foreground",
        )}>▸</span>
        <span className={cn(
          "text-sm truncate",
          status === "done"    && "text-foreground",
          status === "active"  && "text-foreground font-medium",
          status === "pending" && "text-muted-foreground",
          status === "error"   && "text-destructive",
        )}>
          {label}
        </span>
      </div>

      <div className="shrink-0 flex items-center">
        {status === "done" && (
          <span className="text-sm text-green-600 dark:text-green-400 font-medium">✓</span>
        )}
        {status === "active" && !isStalled && (
          <span className="h-3.5 w-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin block" />
        )}
        {status === "active" && isStalled && (
          <span className="h-3.5 w-3.5 rounded-full border-2 border-amber-400 flex items-center justify-center">
            <span className="h-1 w-1 rounded-full bg-amber-400" />
          </span>
        )}
        {status === "pending" && (
          <span className="h-1.5 w-1.5 rounded-full border border-muted-foreground/40" />
        )}
        {status === "error" && (
          <span className="text-sm text-destructive">✗</span>
        )}
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface AgentTraceProps {
  progress: number;
  traces?: TraceEvent[];
  isCompleted?: boolean;
  isStalled?: boolean;
}

export function AgentTrace({ progress, traces, isCompleted, isStalled }: AgentTraceProps) {
  const effectiveProgress = isCompleted ? 100 : progress;
  const hasRealTraces = traces && traces.length > 0;

  return (
    <div className="rounded-lg border bg-muted/40 p-4 space-y-1">
      <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">
        Agent thoughts
      </p>

      {hasRealTraces
        ? traces.map((t, i) => (
            <StepRow
              key={i}
              label={t.label}
              status={isCompleted ? "done" : t.status}
              isStalled={isStalled}
            />
          ))
        : FALLBACK_STEPS.map((step) => {
            const status = getFallbackStatus(step, effectiveProgress);
            return (
              <StepRow
                key={step.label}
                label={step.label}
                status={status}
                isStalled={isStalled && status === "active"}
              />
            );
          })
      }
    </div>
  );
}
