"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ImageLightbox } from "./image-lightbox";
import type { CharacterRefPack } from "@/lib/db/schema";

const GRID_ORDER = [
  "front_full", "front_upper", "face_close",
  "quarter_left", "profile_left", "quarter_right",
  "profile_right", "back_full", "back_upper",
] as const;

const GRID_LABELS: Record<string, string> = {
  front_full:    "Front",
  front_upper:   "Front ½",
  face_close:    "Face",
  quarter_left:  "¾ L",
  profile_left:  "Side L",
  quarter_right: "¾ R",
  profile_right: "Side R",
  back_full:     "Back",
  back_upper:    "Back ½",
};

interface Props {
  pack: CharacterRefPack;
  projectId: string;
  isPortraitGenerating: boolean;
  isGridGenerating: boolean;
  onApprove: (packId: string) => Promise<void>;
  onRefImageChange?: (packId: string, url: string | null) => void;
}

export function CharacterRefCard({
  pack,
  projectId,
  isPortraitGenerating,
  isGridGenerating,
  onApprove,
  onRefImageChange,
}: Props) {
  const [approving, setApproving]     = useState(false);
  const [uploading, setUploading]     = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localRefUrl, setLocalRefUrl] = useState<string | null>(pack.referenceImageUrl ?? null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lightbox state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const displayName = pack.characterId
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const frameUrls = pack.referenceFrameUrls as Record<string, string> | null;
  const hasGrid   = frameUrls && Object.keys(frameUrls).length > 0;

  // All images for lightbox: portrait first, then 9 grid frames
  const lightboxImages = [
    ...(pack.portraitUrl ? [{ url: pack.portraitUrl, label: "Portrait" }] : []),
    ...GRID_ORDER
      .filter((key) => frameUrls?.[key])
      .map((key) => ({ url: frameUrls![key], label: GRID_LABELS[key] ?? key })),
  ];

  const openLightbox = (label: string) => {
    const idx = lightboxImages.findIndex((img) => img.label === label);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };

  const handleApprove = async () => {
    setApproving(true);
    await onApprove(pack.id);
    setApproving(false);
  };

  const uploadRefFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${pack.id}/upload-ref`,
      { method: "POST", body: form },
    );
    const json = await res.json();
    setUploading(false);
    if (!res.ok) { setUploadError(json.error ?? "Upload failed."); return; }
    setLocalRefUrl(json.referenceImageUrl);
    onRefImageChange?.(pack.id, json.referenceImageUrl);
  };

  const clearRefPhoto = async () => {
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${pack.id}/upload-ref`,
      { method: "DELETE" },
    );
    if (!res.ok) return;
    setLocalRefUrl(null);
    onRefImageChange?.(pack.id, null);
  };

  return (
    <>
      {lightboxIndex !== null && lightboxImages.length > 0 && (
        <ImageLightbox
          images={lightboxImages}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNav={setLightboxIndex}
        />
      )}

      <div className="rounded-xl border bg-card overflow-hidden flex flex-col shadow-sm hover:shadow-md transition-shadow">

        {/* ── Ref photo strip ─────────────────────────────────── */}
        <div className="border-b px-3 py-2 bg-muted/20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              Ref Photo
            </span>
            {localRefUrl && (
              <span className="text-[10px] font-bold text-amber-600">● i2i</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {localRefUrl ? (
              <>
                <img
                  src={localRefUrl}
                  alt="ref"
                  className="h-8 w-8 rounded object-cover cursor-pointer ring-1 ring-border"
                  onClick={() => {/* ref photo not in lightbox */}}
                />
                <button
                  onClick={clearRefPhoto}
                  className="text-[10px] text-muted-foreground hover:text-destructive transition-colors"
                >
                  ✕ clear
                </button>
              </>
            ) : (
              <>
                <button
                  className="text-[10px] text-muted-foreground hover:text-primary transition-colors underline underline-offset-2"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? "Uploading…" : "↑ Upload foto"}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadRefFile(f);
                    e.target.value = "";
                  }}
                />
              </>
            )}
          </div>
        </div>
        {uploadError && (
          <p className="text-[10px] text-destructive px-3 py-1 bg-destructive/5">{uploadError}</p>
        )}

        {/* ── Portrait ─────────────────────────────────────────── */}
        <div
          className={`relative bg-muted overflow-hidden ${lightboxImages.length > 0 ? "cursor-zoom-in" : ""}`}
          style={{ aspectRatio: "3/4" }}
          onClick={() => pack.portraitUrl && openLightbox("Portrait")}
        >
          {pack.portraitUrl ? (
            <img
              src={pack.portraitUrl}
              alt={displayName}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4">
              {isPortraitGenerating ? (
                <>
                  <div className="h-6 w-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                  <span className="text-xs text-muted-foreground">Generating portrait…</span>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">No portrait</span>
              )}
            </div>
          )}

          {pack.approved && (
            <div className="absolute top-2 right-2">
              <Badge className="text-[10px] px-1.5 py-0.5 bg-emerald-500 text-white border-0">
                ✓ Approved
              </Badge>
            </div>
          )}

          {pack.portraitUrl && (
            <div className="absolute bottom-2 right-2 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
              Click to expand
            </div>
          )}
        </div>

        {/* ── Reference grid 3×3 ───────────────────────────────── */}
        {(hasGrid || isGridGenerating) && (
          <div className="border-t">
            {hasGrid ? (
              <div className="grid grid-cols-3 gap-px bg-border">
                {GRID_ORDER.map((key, i) => {
                  const url = frameUrls?.[key];
                  const label = GRID_LABELS[key] ?? key;
                  const imgIndex = (pack.portraitUrl ? 1 : 0) + i;
                  return (
                    <div
                      key={key}
                      className="relative aspect-square bg-muted overflow-hidden group cursor-zoom-in"
                      onClick={() => url && setLightboxIndex(imgIndex)}
                      title={label}
                    >
                      {url ? (
                        <img src={url} alt={label} className="w-full h-full object-cover object-top" />
                      ) : (
                        <div className="w-full h-full bg-muted/60" />
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                      <span className="absolute bottom-0 left-0 right-0 text-[8px] text-center bg-black/60 text-white py-px opacity-0 group-hover:opacity-100 transition-opacity">
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
                <div className="h-3.5 w-3.5 rounded-full border border-primary border-t-transparent animate-spin" />
                Generating grid…
              </div>
            )}
          </div>
        )}

        {/* ── Info + actions ───────────────────────────────────── */}
        <div className="p-3 space-y-2 flex-1">
          <p className="text-sm font-semibold leading-tight">{displayName}</p>

          {pack.appearancePrompt && (
            <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
              {pack.appearancePrompt}
            </p>
          )}

          {pack.portraitUrl && !pack.approved && (
            <Button
              size="sm"
              variant="outline"
              className="w-full h-7 text-xs"
              disabled={approving}
              onClick={handleApprove}
            >
              {approving ? "Saving…" : "Approve"}
            </Button>
          )}

          {pack.approved && (
            <div className="text-[11px] text-emerald-600 font-medium">Approved ✓</div>
          )}
        </div>
      </div>
    </>
  );
}
