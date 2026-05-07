"use client";

import { useEffect, useRef, useState } from "react";

export type JobState = "waiting" | "active" | "completed" | "failed" | "idle";

export interface JobStreamEvent {
  type: "progress" | "completed" | "failed" | "error";
  jobId?: string;
  state?: JobState;
  progress?: number;
  result?: unknown;
  brief?: Record<string, unknown>;
  projectId?: string;
  reason?: string;
  message?: string;
}

export interface UseJobStreamResult {
  state: JobState;
  progress: number;
  result: unknown;
  brief: Record<string, unknown> | null;
  projectId: string | null;
  error: string | null;
  elapsedSec: number;
}

export function useJobStream(jobId: string | null): UseJobStreamResult {
  const [state, setState] = useState<JobState>("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<unknown>(null);
  const [brief, setBrief] = useState<Record<string, unknown> | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!jobId) return;

    startRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - (startRef.current ?? Date.now())) / 1000));
    }, 1000);

    const es = new EventSource(`/api/stream?jobId=${jobId}`);

    es.onmessage = (e: MessageEvent) => {
      const data = JSON.parse(e.data) as JobStreamEvent;

      if (data.type === "progress") {
        setState((data.state as JobState) ?? "active");
        setProgress(data.progress ?? 0);
      } else if (data.type === "completed") {
        setState("completed");
        setProgress(100);
        setResult(data.result);
        if (data.brief) setBrief(data.brief as Record<string, unknown>);
        if (data.projectId) setProjectId(data.projectId as string);
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
      } else if (data.type === "failed") {
        setState("failed");
        setError(data.reason ?? "Unknown error");
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
      } else if (data.type === "error") {
        setState("failed");
        setError(data.message ?? "Stream error");
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
      }
    };

    es.onerror = () => {
      setState("failed");
      setError("Connection lost");
      es.close();
      if (timerRef.current) clearInterval(timerRef.current);
    };

    return () => {
      es.close();
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [jobId]);

  return { state, progress, result, brief, projectId, error, elapsedSec };
}
