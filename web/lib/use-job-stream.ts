"use client";

import { useEffect, useRef, useState, useCallback } from "react";

export type JobState = "waiting" | "active" | "completed" | "failed" | "idle";

export interface TraceEvent { label: string; status: "active" | "done" | "error"; }

export interface JobStreamEvent {
  type: "progress" | "completed" | "failed" | "error";
  jobId?: string;
  state?: JobState;
  progress?: number;
  traces?: TraceEvent[];
  result?: unknown;
  brief?: Record<string, unknown>;
  projectId?: string;
  reason?: string;
  message?: string;
}

export interface UseJobStreamResult {
  state: JobState;
  progress: number;
  traces: TraceEvent[];
  result: unknown;
  brief: Record<string, unknown> | null;
  projectId: string | null;
  error: string | null;
  elapsedSec: number;
  stalledSec: number;
}

// How long with no progress before showing "stalled" warning
const STALL_WARN_SEC = 90;
// How long before forcing a direct status poll to catch silent worker failures
const STALL_POLL_SEC = 60;

export function useJobStream(jobId: string | null): UseJobStreamResult {
  const [state, setState] = useState<JobState>("idle");
  const [progress, setProgress] = useState(0);
  const [traces, setTraces] = useState<TraceEvent[]>([]);
  const [result, setResult] = useState<unknown>(null);
  const [brief, setBrief] = useState<Record<string, unknown> | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stalledSec, setStalledSec] = useState(0);

  const startRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastProgressRef = useRef<number>(0);
  const lastProgressAtRef = useRef<number>(Date.now());
  const stateRef = useRef<JobState>("idle");
  const stalledPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Direct fallback poll — catches silent worker failures (locked active jobs)
  const pollStatus = useCallback(async () => {
    if (!jobId || stateRef.current === "completed" || stateRef.current === "failed") return;
    try {
      const res = await fetch(`/api/pipeline/status?jobId=${jobId}`);
      if (!res.ok) return;
      const data = await res.json() as {
        state: string;
        projectId?: string;
        dbCompleted?: boolean;
        dbStatus?: string;
        failedReason?: string;
      };

      // Worker wrote to DB then died before reporting to BullMQ — treat as completed
      if (data.dbCompleted && data.projectId) {
        setState("completed");
        stateRef.current = "completed";
        setProgress(100);
        setStalledSec(0);
        setProjectId(data.projectId);
        // Synthesise a minimal result so the view can navigate
        setResult({ type: data.dbStatus?.replace("_done", "") ?? "script", projectId: data.projectId });
        if (timerRef.current) clearInterval(timerRef.current);
        if (stalledPollRef.current) clearInterval(stalledPollRef.current);
        return;
      }

      if (data.state === "failed") {
        setState("failed");
        stateRef.current = "failed";
        setError(data.failedReason ?? "Worker failed silently");
        if (timerRef.current) clearInterval(timerRef.current);
        if (stalledPollRef.current) clearInterval(stalledPollRef.current);
      }

      // Capture projectId even during active polling so stall banner can link to project
      if (data.projectId) setProjectId(data.projectId);
    } catch { /* network error — ignore, SSE onerror will handle */ }
  }, [jobId]);

  useEffect(() => {
    if (!jobId) return;

    startRef.current = Date.now();
    lastProgressAtRef.current = Date.now();

    // Elapsed + stall timer
    timerRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - (startRef.current ?? Date.now())) / 1000));
      if (stateRef.current === "active" || stateRef.current === "waiting") {
        setStalledSec(Math.floor((Date.now() - lastProgressAtRef.current) / 1000));
      }
    }, 1000);

    // Fallback poll every STALL_POLL_SEC to detect silent failures
    stalledPollRef.current = setInterval(pollStatus, STALL_POLL_SEC * 1000);

    const es = new EventSource(`/api/stream?jobId=${jobId}`);

    es.onmessage = (e: MessageEvent) => {
      const data = JSON.parse(e.data) as JobStreamEvent;

      if (data.type === "progress") {
        const newProgress = data.progress ?? 0;
        setState((data.state as JobState) ?? "active");
        stateRef.current = (data.state as JobState) ?? "active";
        setProgress(newProgress);
        if (data.traces?.length) setTraces(data.traces);
        // Reset stall clock only when progress value actually advances
        if (newProgress !== lastProgressRef.current) {
          lastProgressRef.current = newProgress;
          lastProgressAtRef.current = Date.now();
          setStalledSec(0);
        }
      } else if (data.type === "completed") {
        setState("completed");
        stateRef.current = "completed";
        setProgress(100);
        setStalledSec(0);
        setResult(data.result);
        if (data.brief) setBrief(data.brief as Record<string, unknown>);
        if (data.projectId) setProjectId(data.projectId as string);
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
        if (stalledPollRef.current) clearInterval(stalledPollRef.current);
      } else if (data.type === "failed") {
        setState("failed");
        stateRef.current = "failed";
        setError(data.reason ?? "Unknown error");
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
        if (stalledPollRef.current) clearInterval(stalledPollRef.current);
      } else if (data.type === "error") {
        setState("failed");
        stateRef.current = "failed";
        setError(data.message ?? "Stream error");
        es.close();
        if (timerRef.current) clearInterval(timerRef.current);
        if (stalledPollRef.current) clearInterval(stalledPollRef.current);
      }
    };

    es.onerror = () => {
      setState("failed");
      stateRef.current = "failed";
      setError("Connection lost — check that the worker is running");
      es.close();
      if (timerRef.current) clearInterval(timerRef.current);
      if (stalledPollRef.current) clearInterval(stalledPollRef.current);
    };

    return () => {
      es.close();
      if (timerRef.current) clearInterval(timerRef.current);
      if (stalledPollRef.current) clearInterval(stalledPollRef.current);
    };
  }, [jobId, pollStatus]);

  return { state, progress, traces, result, brief, projectId, error, elapsedSec, stalledSec };
}

export { STALL_WARN_SEC };
