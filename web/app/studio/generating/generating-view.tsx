"use client";

import { useRouter } from "next/navigation";
import { AgentTrace } from "@/components/agent-trace";
import { ArcPreview } from "@/components/arc-preview";
import { Button } from "@/components/ui/button";
import { useJobStream } from "@/lib/use-job-stream";

function formatTime(sec: number) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = (sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

interface GeneratingViewProps {
  jobId: string;
  projectId?: string;
}

export function GeneratingView({ jobId, projectId }: GeneratingViewProps) {
  const router = useRouter();
  const { state, progress, result, error, elapsedSec } = useJobStream(jobId);

  const isCompleted = state === "completed";
  const isFailed = state === "failed";
  const isActive = state === "active" || state === "waiting";

  const resultAny = result as { type?: string; projectId?: string } | null;
  const jobType = resultAny?.type ?? "story";
  const isMediaJob = jobType === "media" || jobType === "full";
  const resolvedProjectId = projectId ?? resultAny?.projectId;

  // Extract arc data from result for live preview (show when > 80% complete)
  const arcData = isCompleted && result
    ? (result as { bible?: { arc?: { title?: string; theme?: string; hookPremise?: string; twist?: string } } })?.bible?.arc ?? null
    : null;
  const showPreview = !isMediaJob && (progress >= 80 || isCompleted);

  return (
    <div className="mx-auto max-w-2xl px-6 py-10 space-y-8">
      {/* Timer */}
      <div className="flex items-center justify-end">
        <span className="text-sm tabular-nums text-muted-foreground font-mono">
          ⏱ {formatTime(elapsedSec)}
        </span>
      </div>

        {/* Status heading */}
        <div className="flex items-center gap-2">
          {isActive && (
            <span className="h-2.5 w-2.5 rounded-full bg-primary animate-pulse" />
          )}
          {isCompleted && (
            <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
          )}
          {isFailed && (
            <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
          )}
          <span className="text-sm font-medium">
            {isFailed
              ? "Generation failed"
              : isCompleted
              ? isMediaJob ? "Media generation complete" : "Story Bible generated"
              : isMediaJob ? "Generating images & audio…" : "Generating narrative arc…"}
          </span>
          {isActive && (
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {progress}%
            </span>
          )}
        </div>

        {/* Progress bar */}
        {!isFailed && (
          <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-700 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* Error state */}
        {isFailed && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {error ?? "An unknown error occurred."}
          </div>
        )}

        {/* Agent thoughts */}
        {!isFailed && (
          <AgentTrace progress={progress} isCompleted={isCompleted} />
        )}

        {/* Live arc preview */}
        <ArcPreview data={arcData} isVisible={showPreview} />

        {/* Actions */}
        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={!isActive}>
              ⏸ Pause
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/")}
            >
              ⟳ Regenerate
            </Button>
          </div>
          {isCompleted && !isMediaJob && (
            <Button onClick={() => router.push(`/studio/review?jobId=${jobId}`)}>
              Approve Arc →
            </Button>
          )}
          {isCompleted && isMediaJob && resolvedProjectId && (
            <Button onClick={() => router.push(`/studio/production/${resolvedProjectId}/refs`)}>
              View Results →
            </Button>
          )}
          {isFailed && resolvedProjectId && (
            <Button
              variant="outline"
              onClick={async () => {
                const res = await fetch(`/api/project/${resolvedProjectId}/start-media`, { method: "POST" });
                const json = await res.json();
                if (res.ok) router.push(`/studio/generating?jobId=${json.jobId}&projectId=${resolvedProjectId}`);
              }}
            >
              ↺ Retry Media
            </Button>
          )}
          {isFailed && !resolvedProjectId && (
            <Button variant="outline" onClick={() => router.push("/")}>
              ← Back
            </Button>
          )}
        </div>
    </div>
  );
}
