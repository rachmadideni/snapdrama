"use client";

import { useEffect, useState } from "react";

interface Props {
  jobId: string;
  label?: string;
  onComplete: () => void;
  onError: (msg: string) => void;
}

export function PortraitProgressBar({ jobId, label = "Generating…", onComplete, onError }: Props) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/pipeline/status?jobId=${jobId}`);
        if (!res.ok) return;
        const data = await res.json();
        setProgress(data.progress ?? 0);
        if (data.state === "completed") {
          clearInterval(interval);
          setProgress(100);
          onComplete();
        } else if (data.state === "failed") {
          clearInterval(interval);
          onError(data.failedReason ?? "Portrait generation failed.");
        }
      } catch {
        // ignore transient fetch errors
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [jobId, onComplete, onError]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span>{progress}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
}
