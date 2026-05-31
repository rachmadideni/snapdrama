"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { useJobStream } from "@/lib/use-job-stream";

interface ArcData {
  title?: string;
  theme?: string;
  hookPremise?: string;
  twist?: string;
  premise?: string;
  themes?: string[];
}

function ReviewContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const jobId = searchParams.get("jobId");

  const { state, result, brief, projectId } = useJobStream(jobId);

  const arcData = (result as { bible?: { arc?: ArcData } } | null)?.bible?.arc ?? null;
  const isReady = state === "completed";
  const isLoading = state === "idle" || state === "waiting" || state === "active";

  async function continueToStage(stageType: "critic" | "media") {
    if (!brief) return;
    const body: Record<string, unknown> = { type: stageType, brief };
    if (projectId) body.projectId = projectId;

    const res = await fetch("/api/pipeline/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const { jobId: newJobId } = await res.json();
    router.push(`/studio/generating?jobId=${newJobId}`);
  }

  if (!jobId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-sm text-destructive">No jobId provided.</p>
        <Button variant="outline" onClick={() => router.push("/")}>← Back</Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground text-sm animate-pulse">Loading result…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10 space-y-8">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
        <span className="text-sm font-medium">Story Bible approved</span>
      </div>

      {/* Arc preview */}
      {arcData ? (
        <div className="rounded-lg border border-border p-6 space-y-4">
          {arcData.title && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Title</p>
              <p className="font-semibold text-lg">{arcData.title}</p>
            </div>
          )}
          {(arcData.theme ?? arcData.themes?.[0]) && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Theme</p>
              <p className="text-sm">{arcData.theme ?? arcData.themes?.[0]}</p>
            </div>
          )}
          {arcData.hookPremise && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Hook</p>
              <p className="text-sm">{arcData.hookPremise}</p>
            </div>
          )}
          {arcData.twist && (
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Twist</p>
              <p className="text-sm">{arcData.twist}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-muted-foreground/30 p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Arc data not available in job result.
            <br />
            Data is saved to DB — proceed to Critic stage.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <Button variant="outline" onClick={() => router.push("/")}>
          ← New Project
        </Button>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => continueToStage("critic")}
            disabled={!isReady || !brief}
          >
            Run Critic only
          </Button>
          <Button
            onClick={() => {
              if (projectId) {
                router.push(`/studio/production/${projectId}/refs`);
              } else {
                continueToStage("media");
              }
            }}
            disabled={!isReady || !brief}
          >
            Assign Characters →
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground text-sm">Loading…</p>
      </div>
    }>
      <ReviewContent />
    </Suspense>
  );
}
