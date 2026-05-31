"use client";

import { useRouter } from "next/navigation";
import { AgentTrace } from "@/components/agent-trace";
import { ArcPreview } from "@/components/arc-preview";
import { Button } from "@/components/ui/button";
import { useJobStream, STALL_WARN_SEC } from "@/lib/use-job-stream";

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
  const { state, progress, traces, result, brief, error, elapsedSec, stalledSec, projectId: streamProjectId } = useJobStream(jobId);

  const isCompleted = state === "completed";
  const isFailed = state === "failed";
  const isActive = state === "active" || state === "waiting";
  const isStalled = isActive && stalledSec >= STALL_WARN_SEC;

  const resultAny = result as { type?: string; projectId?: string } | null;
  const jobType = resultAny?.type ?? "story";
  const isMediaJob = jobType === "media" || jobType === "full";
  // streamProjectId: populated by fallback poll even before completion
  const resolvedProjectId = projectId ?? resultAny?.projectId ?? streamProjectId;

  // Extract arc data from result for live preview (show when > 80% complete)
  const arcData = isCompleted && result
    ? (result as { bible?: { arc?: { title?: string; theme?: string; hookPremise?: string; twist?: string; characters?: Array<{ name: string; role?: string }> } } })?.bible?.arc ?? null
    : null;
  const showPreview = !isMediaJob && (progress >= 80 || isCompleted);
  const episodeLengthSec = (brief as { episodeLengthSec?: number } | null)?.episodeLengthSec ?? 0;
  const episodeCount     = (brief as { episodes?: number } | null)?.episodes ?? 0;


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
          {isActive && !isStalled && (
            <span className="h-2.5 w-2.5 rounded-full bg-primary animate-pulse" />
          )}
          {isActive && isStalled && (
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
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
              : isStalled
              ? "No progress — worker may be offline"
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

        {/* Stall warning */}
        {isStalled && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-start gap-2">
            <span className="shrink-0 mt-0.5">⚠</span>
            <div>
              <p className="font-medium">No progress for {Math.floor(stalledSec / 60)}m {stalledSec % 60}s</p>
              <p className="text-amber-700 text-xs mt-0.5">Worker may have crashed. Checking status automatically — or check worker logs.</p>
            </div>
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
          <AgentTrace progress={progress} traces={traces} isCompleted={isCompleted} isStalled={isStalled} />
        )}

        {/* Live arc preview */}
        <ArcPreview data={arcData} isVisible={showPreview} projectId={resolvedProjectId} episodeLengthSec={episodeLengthSec} episodeCount={episodeCount} />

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
            <Button onClick={() => router.push(`/studio/production/${resolvedProjectId}/scenes`)}>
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
