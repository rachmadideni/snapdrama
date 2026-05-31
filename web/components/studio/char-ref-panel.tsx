"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CharacterRefCard } from "./character-ref-card";
import { PortraitProgressBar } from "./portrait-progress-bar";
import type { CharacterRefPack } from "@/lib/db/schema";

interface Props {
  packs: CharacterRefPack[];
  projectId: string;
}

export function CharRefPanel({ packs: initialPacks, projectId }: Props) {
  const router = useRouter();
  const [packs, setPacks] = useState(initialPacks);

  // Sync when server component re-renders after router.refresh()
  useEffect(() => { setPacks(initialPacks); }, [initialPacks]);

  // Portrait gen state
  const [portraitJobId, setPortraitJobId]       = useState<string | null>(null);
  const [isPortraitGenerating, setIsPortraitGenerating] = useState(false);

  // Grid gen state
  const [gridJobId, setGridJobId]         = useState<string | null>(null);
  const [isGridGenerating, setIsGridGenerating] = useState(false);

  const [error, setError]           = useState<string | null>(null);
  const [initializing, setInitializing] = useState(false);

  const pendingPortraits     = packs.filter((p) => !p.portraitUrl);
  const pendingPortraitCount = pendingPortraits.length;
  const i2iCount             = pendingPortraits.filter((p) => Boolean(p.referenceImageUrl)).length;
  const t2iCount             = pendingPortraitCount - i2iCount;
  const pendingGridCount     = packs.filter((p) => p.portraitUrl && !p.referenceGridUrl).length;
  const approvedCount        = packs.filter((p) => p.approved).length;
  const allHavePortraits     = packs.length > 0 && pendingPortraitCount === 0;
  const allApproved          = packs.length > 0 && approvedCount === packs.length;

  const generatePortraits = async () => {
    setError(null);
    setIsPortraitGenerating(true);
    const res = await fetch(`/api/project/${projectId}/portrait-gen`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Failed to start portrait generation.");
      setIsPortraitGenerating(false);
      return;
    }
    setPortraitJobId(json.jobId);
  };

  const generateGrids = async () => {
    setError(null);
    setIsGridGenerating(true);
    const res = await fetch(`/api/project/${projectId}/grid-gen`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Failed to start grid generation.");
      setIsGridGenerating(false);
      return;
    }
    setGridJobId(json.jobId);
  };

  const [isApprovingAll, setIsApprovingAll] = useState(false);
  const [isStartingMedia, setIsStartingMedia] = useState(false);

  const approveAll = async () => {
    setError(null);
    setIsApprovingAll(true);
    const res = await fetch(`/api/project/${projectId}/approve-all-refs`, { method: "POST" });
    const json = await res.json();
    setIsApprovingAll(false);
    if (!res.ok) { setError(json.error ?? "Approve failed."); return; }
    setPacks((prev) => prev.map((p) => p.portraitUrl ? { ...p, approved: true } : p));
  };

  const startMedia = async () => {
    setError(null);
    setIsStartingMedia(true);
    const res = await fetch(`/api/project/${projectId}/start-media`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      const msg =
        res.status === 409
          ? json.message ?? `Characters not ready: ${(json.characters as string[] | undefined)?.join(", ")}`
          : (json.error ?? "Failed to start media pipeline.");
      setError(msg);
      setIsStartingMedia(false);
      return;
    }
    router.push(`/studio/generating?jobId=${json.jobId}&projectId=${projectId}`);
  };

  const onPortraitComplete = useCallback(() => {
    setIsPortraitGenerating(false);
    setPortraitJobId(null);
    router.refresh();
  }, [router]);

  const onGridComplete = useCallback(() => {
    setIsGridGenerating(false);
    setGridJobId(null);
    router.refresh();
  }, [router]);

  const onPortraitError = useCallback((msg: string) => {
    setIsPortraitGenerating(false);
    setPortraitJobId(null);
    setError(msg);
  }, []);

  const onGridError = useCallback((msg: string) => {
    setIsGridGenerating(false);
    setGridJobId(null);
    setError(msg);
  }, []);

  const handleRefImageChange = useCallback((packId: string, url: string | null) => {
    setPacks((prev) =>
      prev.map((p) => (p.id === packId ? { ...p, referenceImageUrl: url } : p)),
    );
  }, []);

  const handlePortraitReset = (packId: string) => {
    setPacks((prev) =>
      prev.map((p) => (p.id === packId ? { ...p, portraitUrl: null, portraitHash: null, approved: false } : p)),
    );
    if (!isPortraitGenerating) generatePortraits();
  };

  const handleApprove = async (packId: string) => {
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${packId}/approve`,
      { method: "PATCH" },
    );
    if (!res.ok) return;
    setPacks((prev) => prev.map((p) => (p.id === packId ? { ...p, approved: true } : p)));
  };

  const initCharRefs = async () => {
    setInitializing(true);
    setError(null);
    const res = await fetch(`/api/project/${projectId}/init-char-refs`, { method: "POST" });
    const data = await res.json();
    setInitializing(false);
    if (!res.ok) { setError(data.error ?? "Failed to initialize"); return; }
    if (data.created === 0 && data.total === 0) { setError("No characters found in arc. Run story pipeline first."); return; }
    router.refresh();
  };

  if (packs.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center space-y-3">
        <p className="text-sm font-medium">No character ref packs yet</p>
        <p className="text-xs text-muted-foreground">
          Initialize character slots from the story arc, then cast library characters or generate portraits.
        </p>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <Button size="sm" variant="outline" onClick={initCharRefs} disabled={initializing}>
          {initializing ? "Initializing…" : "Initialize from Arc"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + action buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">
          {packs.length} characters · {approvedCount}/{packs.length} approved
          {allApproved && <span className="ml-1.5 text-emerald-600 font-medium">✓ All approved</span>}
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {/* Generate Grids — always visible when portraits exist (even if all approved) */}
          <Button
            size="sm"
            variant="outline"
            disabled={isPortraitGenerating || isGridGenerating || pendingGridCount === 0}
            onClick={generateGrids}
          >
            {isGridGenerating
              ? "Generating grids…"
              : `Generate Grids${pendingGridCount > 0 ? ` (${pendingGridCount})` : ""}`}
          </Button>

          {/* Portrait + Approve buttons — hidden once all approved */}
          {!allApproved && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={isPortraitGenerating || isGridGenerating || pendingPortraitCount === 0}
                onClick={generatePortraits}
              >
                {isPortraitGenerating
                  ? "Generating portraits…"
                  : pendingPortraitCount === 0
                  ? "Generate Portraits"
                  : i2iCount > 0 && t2iCount > 0
                  ? `Generate Portraits (${i2iCount} i2i + ${t2iCount} t2i)`
                  : i2iCount > 0
                  ? `Generate Portraits (${i2iCount} × i2i)`
                  : `Generate Portraits (${t2iCount})`}
              </Button>

              {allHavePortraits && !allApproved && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isApprovingAll}
                  onClick={approveAll}
                >
                  {isApprovingAll ? "Approving…" : `Approve All (${packs.length - approvedCount})`}
                </Button>
              )}
            </>
          )}

          {/* Start Media — shown when all approved */}
          {allApproved && (
            <Button
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isStartingMedia}
              onClick={startMedia}
            >
              {isStartingMedia ? "Starting…" : "Start Media Pipeline →"}
            </Button>
          )}
        </div>
      </div>

      {/* Progress bars */}
      {portraitJobId && (
        <PortraitProgressBar
          jobId={portraitJobId}
          label="Generating portraits…"
          onComplete={onPortraitComplete}
          onError={onPortraitError}
        />
      )}
      {gridJobId && (
        <PortraitProgressBar
          jobId={gridJobId}
          label={`Generating reference grids — 9 angles × ${packs.filter((p) => p.portraitUrl && !p.referenceGridUrl).length} characters…`}
          onComplete={onGridComplete}
          onError={onGridError}
        />
      )}

      {/* Error */}
      {error && (
        <div className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {packs.map((pack) => (
          <CharacterRefCard
            key={pack.id}
            pack={pack}
            projectId={projectId}
            isPortraitGenerating={isPortraitGenerating}
            isGridGenerating={isGridGenerating}
            onApprove={handleApprove}
            onRefImageChange={handleRefImageChange}
            onPortraitReset={handlePortraitReset}
          />
        ))}
      </div>
    </div>
  );
}
