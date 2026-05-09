"use client";

import { useState, useRef, useEffect } from "react";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Info } from "lucide-react";

interface ArcData {
  title?: string;
  theme?: string;
  hookPremise?: string;
  twist?: string;
  characters?: Array<{ name: string; role?: string }>;
}

interface ArcPreviewProps {
  data: ArcData | null;
  isVisible: boolean;
  projectId?: string;
  episodeLengthSec?: number;
  episodeCount?: number;
}


export function ArcPreview({ data, isVisible, projectId, episodeLengthSec, episodeCount }: ArcPreviewProps) {
  const [title, setTitle] = useState(data?.title ?? "");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const beforeEditRef = useRef(title);

  // Sync when data.title arrives from SSE (component mounts before data is available)
  useEffect(() => {
    if (data?.title && !editing && !saving) {
      setTitle(data.title);
    }
  }, [data?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isVisible) return null;

  const saveTitle = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === beforeEditRef.current || !projectId) {
      setTitle(beforeEditRef.current);
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await fetch(`/api/project/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      setTitle(trimmed);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  return (
    <div className="rounded-lg border bg-card p-4 space-y-2">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
        Draft preview
      </p>

      {/* Editable title row */}
      <div className="flex gap-3 text-sm items-center">
        <span className="w-12 shrink-0 text-muted-foreground">Title:</span>
        {editing ? (
          <input
            ref={inputRef}
            autoFocus
            className="flex-1 border-b border-primary bg-transparent text-foreground focus:outline-none px-0 py-0.5 text-sm"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => saveTitle(title)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveTitle(title);
              if (e.key === "Escape") { setTitle(beforeEditRef.current); setEditing(false); }
            }}
            disabled={saving}
          />
        ) : (
          <button
            onClick={() => { beforeEditRef.current = title; setEditing(true); }}
            className="text-foreground text-left hover:underline hover:underline-offset-2 cursor-text truncate max-w-xs"
            title="Click to edit title"
          >
            {saving ? "Saving…" : title ? `"${title}"` : <span className="h-4 w-48 rounded bg-muted animate-pulse block" />}
          </button>
        )}
      </div>

      <PreviewRow label="Theme" value={data?.theme} />
      <PreviewRow label="Hook"  value={data?.hookPremise} />
      <PreviewRow label="Twist" value={data?.twist} />

      {/* Runtime */}
      {episodeLengthSec != null && episodeLengthSec > 0 && (
        <div className="flex gap-3 text-sm items-center">
          <span className="w-12 shrink-0 text-muted-foreground">Length:</span>
          <span className="text-foreground">{episodeLengthSec}s / episode</span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help shrink-0" />
              </TooltipTrigger>
              <TooltipContent side="right" className="max-w-[240px] leading-snug flex-col gap-1 items-start">
                <p className="font-medium mb-1">What the AI will generate</p>
                <p>Each episode has 6 scenes — the AI will paint an image for every scene, then animate it into a video clip.</p>
                {episodeCount && episodeCount > 1 ? (
                  <p className="mt-1.5">That's <span className="font-semibold">{6 * episodeCount} images</span> + <span className="font-semibold">{6 * episodeCount} video clips</span> across all {episodeCount} episodes.</p>
                ) : (
                  <p className="mt-1.5">That's <span className="font-semibold">6 images</span> + <span className="font-semibold">6 video clips</span> for this episode.</p>
                )}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      )}

      {/* Characters */}
      <div className="flex gap-3 text-sm pt-1">
        <span className="w-12 shrink-0 text-muted-foreground">Cast:</span>
        {data?.characters?.length ? (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground mb-0.5">{data.characters.length} character{data.characters.length !== 1 ? "s" : ""}</span>
            {data.characters.map((c) => (
              <span key={c.name} className="text-foreground text-sm">
                {c.name}
                {c.role && <span className="text-muted-foreground text-xs ml-1.5">({c.role})</span>}
              </span>
            ))}
          </div>
        ) : (
          <span className="h-4 w-32 rounded bg-muted animate-pulse block" />
        )}
      </div>
    </div>
  );
}

function PreviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex gap-3 text-sm">
      <span className="w-12 shrink-0 text-muted-foreground">{label}:</span>
      {value ? (
        <span className="text-foreground">"{value}"</span>
      ) : (
        <span className="h-4 w-48 rounded bg-muted animate-pulse block" />
      )}
    </div>
  );
}
