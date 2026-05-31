"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, X, ZoomIn, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Clip } from "@/lib/db/schema";

type EnrichedClip = Clip & {
  beatDescription:    string | null;
  beatCharacters:     string[];
  beatLocation:       string | null;
  referenceImageUrls: string[];
};

const BEAT_COLOR: Record<string, string> = {
  HOOK:  "bg-red-500/10 text-red-500 border-red-500/20",
  SETUP: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  RISE:  "bg-amber-500/10 text-amber-600 border-amber-500/20",
  TURN:  "bg-violet-500/10 text-violet-500 border-violet-500/20",
  PEAK:  "bg-orange-500/10 text-orange-500 border-orange-500/20",
  CLIFF: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
};

export default function ScenesPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [lightbox, setLightbox]   = useState<EnrichedClip | null>(null);
  const [editPrompt, setEditPrompt] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["clips", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/project/${projectId}/clips`);
      if (!res.ok) throw new Error("Failed to fetch clips");
      return res.json() as Promise<{ clips: EnrichedClip[] }>;
    },
  });

  const clips: EnrichedClip[] = data?.clips ?? [];

  const openLightbox = (clip: EnrichedClip) => {
    setLightbox(clip);
    setEditPrompt(clip.scenePrompt ?? clip.beatDescription ?? "");
    setRegenError(null);
  };

  const handleRegenerate = async () => {
    if (!lightbox || !editPrompt.trim()) return;
    setRegenerating(true);
    setRegenError(null);
    try {
      const res = await fetch(`/api/project/${projectId}/clips/${lightbox.id}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: editPrompt,
          // Only pass primary character reference to avoid face blending distortion
          referenceImageUrls: lightbox.referenceImageUrls?.slice(0, 1) ?? [],
        }),
      });
      if (!res.ok) { const e = await res.json(); setRegenError(e.error ?? "Failed"); return; }
      const updated = await res.json() as EnrichedClip;
      // Update lightbox image immediately
      setLightbox((prev) => prev ? { ...prev, imageUrl: updated.imageUrl, scenePrompt: updated.scenePrompt } : null);
      // Refresh clips list
      queryClient.invalidateQueries({ queryKey: ["clips", projectId] });
    } catch { setRegenError("Network error"); }
    finally { setRegenerating(false); }
  };

  // Group by episode
  const episodes = clips.reduce<Record<number, Clip[]>>((acc, c) => {
    const ep = Number(c.episodeNum);
    (acc[ep] ??= []).push(c);
    return acc;
  }, {});

  const withImages = clips.filter((c) => c.imageUrl).length;
  const total      = clips.length;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold">Scene Images</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {isLoading ? "Loading…" : `${withImages} / ${total} clips generated`}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.push(`/studio/production/${projectId}/refs`)}>
          ← Character Refs
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground py-20 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading clips…</span>
        </div>
      ) : total === 0 ? (
        <div className="py-20 text-center text-muted-foreground text-sm">
          No clips yet. Run the media pipeline first.
        </div>
      ) : (
        Object.entries(episodes)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([ep, epClips]) => (
            <section key={ep} className="space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Episode {ep}
                </p>
                <span className="text-xs text-muted-foreground">
                  {epClips.filter((c) => c.imageUrl).length}/{epClips.length} generated
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2">
                {epClips.map((clip) => (
                  <div
                    key={clip.id}
                    className={cn(
                      "relative aspect-[9/16] rounded-lg overflow-hidden border bg-muted group",
                      clip.imageUrl && "cursor-zoom-in"
                    )}
                    onClick={() => clip.imageUrl && openLightbox(clip)}
                  >
                    {clip.imageUrl ? (
                      <>
                        <img
                          src={clip.imageUrl}
                          alt={clip.beatLabel ?? ""}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                          <ZoomIn className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                        </div>
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-1 text-center">
                        <span className="text-[9px] text-muted-foreground/50">No image</span>
                      </div>
                    )}

                    {/* Beat label */}
                    {clip.beatLabel && (
                      <div className="absolute top-1 left-1">
                        <span className={cn(
                          "text-[8px] font-bold px-1 py-0.5 rounded border",
                          BEAT_COLOR[clip.beatLabel] ?? "bg-muted text-muted-foreground border-border"
                        )}>
                          {clip.beatLabel}
                        </span>
                      </div>
                    )}

                    {/* Clip index */}
                    <div className="absolute bottom-1 right-1 text-[8px] bg-black/50 text-white px-1 rounded">
                      {Number(clip.clipIndex) + 1}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))
      )}

      {/* Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            className="absolute top-4 right-4 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
            onClick={() => setLightbox(null)}
          >
            <X className="h-4 w-4 text-white" />
          </button>

          <div
            className="flex gap-4 items-start max-h-[90vh] max-w-2xl w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightbox.imageUrl!}
              alt=""
              className="max-h-[90vh] max-w-[60%] object-contain rounded-lg shadow-2xl shrink-0"
            />
            <div className="text-white space-y-3 pt-2 min-w-0">
              <div className="flex items-center gap-2">
                {lightbox.beatLabel && (
                  <Badge className={cn("text-xs border", BEAT_COLOR[lightbox.beatLabel])}>
                    {lightbox.beatLabel}
                  </Badge>
                )}
                <span className="text-xs text-white/60">
                  Ep {lightbox.episodeNum} · Clip {Number(lightbox.clipIndex) + 1}
                </span>
              </div>

              {/* Beat context */}
              {lightbox.beatDescription && (
                <div>
                  <p className="text-[10px] text-white/40 uppercase tracking-wide mb-1">Beat Description</p>
                  <p className="text-xs text-white/60 leading-relaxed">{lightbox.beatDescription}</p>
                </div>
              )}

              {lightbox.beatCharacters?.length > 0 && (
                <div className="flex gap-4">
                  <div>
                    <p className="text-[10px] text-white/40 uppercase tracking-wide mb-1">Characters</p>
                    <p className="text-xs text-white/70">{lightbox.beatCharacters.join(", ")}</p>
                  </div>
                  {lightbox.beatLocation && (
                    <div>
                      <p className="text-[10px] text-white/40 uppercase tracking-wide mb-1">Location</p>
                      <p className="text-xs text-white/70">{lightbox.beatLocation}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Prompt editor + regenerate */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <p className="text-[10px] text-white/40 uppercase tracking-wide">
                  {lightbox.scenePrompt ? "Scene Prompt (editable)" : "Generate with Prompt"}
                </p>
                {!lightbox.scenePrompt && (
                  <p className="text-[10px] text-amber-400/70">
                    ⚠ Prompt not saved from pipeline — edit below and regenerate
                  </p>
                )}
                <textarea
                  value={editPrompt}
                  onChange={(e) => setEditPrompt(e.target.value)}
                  rows={4}
                  className="w-full rounded-md bg-white/10 border border-white/20 px-2 py-1.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/40 resize-none"
                  placeholder="Describe the scene…"
                />
                {regenError && <p className="text-xs text-red-400">{regenError}</p>}
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full gap-2 bg-white/10 border border-white/20 text-white hover:bg-white/20 hover:text-white"
                  disabled={regenerating || !editPrompt.trim()}
                  onClick={handleRegenerate}
                >
                  {regenerating
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <RefreshCw className="h-3.5 w-3.5" />}
                  {regenerating ? "Regenerating…" : "Regenerate Scene"}
                </Button>
              </div>

              {lightbox.startSec !== null && lightbox.endSec !== null && (
                <div>
                  <p className="text-[10px] text-white/40 uppercase tracking-wide mb-1">Timing</p>
                  <p className="text-xs text-white/80">
                    {lightbox.startSec}s → {lightbox.endSec}s ({Number(lightbox.endSec) - Number(lightbox.startSec)}s)
                  </p>
                </div>
              )}

              {lightbox.shotType && (
                <div>
                  <p className="text-[10px] text-white/40 uppercase tracking-wide mb-1">Shot Type</p>
                  <p className="text-xs text-white/80 capitalize">{lightbox.shotType}</p>
                </div>
              )}

              {lightbox.imageUrl && (
                <a
                  href={lightbox.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-400 hover:text-blue-300 underline block"
                >
                  Open full size ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
