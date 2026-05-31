"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ImageLightbox } from "./image-lightbox";
import type { CharacterRefPack } from "@/lib/db/schema";

interface LibraryCharacter {
  id: string;
  name: string;
  characterTrope: string | null;
  portraitUrl: string | null;
  referenceImageUrl: string | null;
  emotionalType: string | null;
}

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

interface LibraryPhoto { url: string; characterId: string; }

interface Props {
  pack: CharacterRefPack;
  projectId: string;
  isPortraitGenerating: boolean;
  isGridGenerating: boolean;
  onApprove: (packId: string) => Promise<void>;
  onRefImageChange?: (packId: string, url: string | null) => void;
  onPortraitReset?: (packId: string) => void;
}

export function CharacterRefCard({
  pack,
  projectId,
  isPortraitGenerating,
  isGridGenerating,
  onApprove,
  onRefImageChange,
  onPortraitReset,
}: Props) {
  const [approving, setApproving]       = useState(false);
  const [resetting, setResetting]       = useState(false);
  const [uploading, setUploading]       = useState(false);
  const [uploadError, setUploadError]   = useState<string | null>(null);
  const [localRefUrl, setLocalRefUrl]   = useState<string | null>(pack.referenceImageUrl ?? null);

  // Library picker state
  const [libraryOpen, setLibraryOpen]     = useState(false);
  const [libraryPhotos, setLibraryPhotos] = useState<LibraryPhoto[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  // Cast from character library state
  const [castOpen, setCastOpen]           = useState(false);
  const [castChars, setCastChars]         = useState<LibraryCharacter[]>([]);
  const [castLoading, setCastLoading]     = useState(false);
  const [casting, setCasting]             = useState(false);
  const [localPortraitUrl, setLocalPortraitUrl] = useState<string | null>(pack.portraitUrl ?? null);

  // Prompt reveal state
  const [promptOpen, setPromptOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lightbox state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const displayName = pack.characterId
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const frameUrls  = pack.referenceFrameUrls as Record<string, string> | null;
  const hasGrid    = frameUrls && Object.keys(frameUrls).length > 0;
  const hasRefSheet = !!pack.referenceGridUrl;

  const lightboxImages = [
    ...(pack.portraitUrl ? [{ url: pack.portraitUrl, label: "Portrait" }] : []),
    ...(pack.referenceGridUrl ? [{ url: pack.referenceGridUrl, label: "Reference Sheet" }] : []),
    ...GRID_ORDER
      .filter((key) => frameUrls?.[key])
      .map((key) => ({ url: frameUrls![key], label: GRID_LABELS[key] ?? key })),
  ];

  const openLightbox = (label: string) => {
    const idx = lightboxImages.findIndex((img) => img.label === label);
    setLightboxIndex(idx >= 0 ? idx : 0);
  };

  const openLibrary = async () => {
    setLibraryOpen(true);
    if (libraryPhotos.length > 0) return;
    setLibraryLoading(true);
    const res = await fetch("/api/ref-library");
    const json = await res.json() as { photos: LibraryPhoto[] };
    setLibraryPhotos(json.photos ?? []);
    setLibraryLoading(false);
  };

  const selectFromLibrary = async (url: string) => {
    setLibraryOpen(false);
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${pack.id}/set-ref-url`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ referenceImageUrl: url }) },
    );
    if (!res.ok) return;
    setLocalRefUrl(url);
    onRefImageChange?.(pack.id, url);
  };

  const openCastLibrary = async () => {
    setCastOpen(true);
    if (castChars.length > 0) return;
    setCastLoading(true);
    const res = await fetch("/api/characters");
    const json = await res.json() as { characters: LibraryCharacter[] };
    setCastChars(json.characters ?? []);
    setCastLoading(false);
  };

  const castFromLibrary = async (characterId: string) => {
    setCasting(true);
    setCastOpen(false);
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${pack.id}/cast-from-library`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ characterId }) },
    );
    setCasting(false);
    if (!res.ok) return;
    const updated = await res.json() as CharacterRefPack;
    setLocalPortraitUrl(updated.portraitUrl ?? null);
    setLocalRefUrl(updated.referenceImageUrl ?? null);
    onRefImageChange?.(pack.id, updated.referenceImageUrl ?? null);
  };

  const handleApprove = async () => {
    setApproving(true);
    await onApprove(pack.id);
    setApproving(false);
  };

  const handleResetPortrait = async () => {
    setResetting(true);
    const res = await fetch(
      `/api/project/${projectId}/character-refs/${pack.id}/portrait`,
      { method: "DELETE" },
    );
    setResetting(false);
    if (!res.ok) return;
    onPortraitReset?.(pack.id);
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
      {/* ── Prompt reveal modal ─────────────────────────────────── */}
      {promptOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setPromptOpen(false)}
        >
          <div
            className="bg-background rounded-xl border shadow-xl w-96 max-w-[90vw] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">{displayName} — Appearance Prompt</p>
              <button
                className="text-muted-foreground hover:text-foreground text-lg leading-none"
                onClick={() => setPromptOpen(false)}
              >
                ✕
              </button>
            </div>
            <p className="text-[13px] text-muted-foreground leading-relaxed whitespace-pre-wrap break-words">
              {pack.appearancePrompt}
            </p>
          </div>
        </div>,
        document.body,
      )}

      {/* ── Library modal ───────────────────────────────────────── */}
      {libraryOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setLibraryOpen(false)}
        >
          <div
            className="bg-background rounded-xl border shadow-xl w-80 max-w-[90vw] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Reference Photo Library</p>
              <button
                className="text-muted-foreground hover:text-foreground text-lg leading-none"
                onClick={() => setLibraryOpen(false)}
              >
                ✕
              </button>
            </div>
            {libraryLoading ? (
              <div className="text-sm text-muted-foreground text-center py-6">Loading…</div>
            ) : libraryPhotos.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-6">No photos yet</div>
            ) : (
              <div className="grid grid-cols-4 gap-2 max-h-64 overflow-y-auto">
                {libraryPhotos.map((p) => (
                  <button
                    key={p.url}
                    className="aspect-square rounded-lg overflow-hidden ring-1 ring-border hover:ring-2 hover:ring-primary transition-all"
                    title={p.characterId.replace(/-/g, " ")}
                    onClick={() => selectFromLibrary(p.url)}
                  >
                    <img src={p.url} alt={p.characterId} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {/* ── Cast from character library modal ──────────────────── */}
      {castOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setCastOpen(false)}
        >
          <div
            className="bg-background rounded-xl border shadow-xl w-[480px] max-w-[95vw] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">Cast from Character Library</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Select a character to assign as <span className="font-medium">{displayName}</span>
                </p>
              </div>
              <button
                className="text-muted-foreground hover:text-foreground text-lg leading-none"
                onClick={() => setCastOpen(false)}
              >
                ✕
              </button>
            </div>

            {castLoading ? (
              <div className="text-sm text-muted-foreground text-center py-8">Loading characters…</div>
            ) : castChars.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center py-8">
                No characters in library yet.
                <br />
                <span className="text-xs">Go to /characters to create some first.</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 max-h-72 overflow-y-auto pr-1">
                {castChars.map((c) => {
                  const thumb = c.portraitUrl ?? c.referenceImageUrl;
                  return (
                    <button
                      key={c.id}
                      onClick={() => castFromLibrary(c.id)}
                      className="rounded-lg border overflow-hidden text-left hover:border-primary hover:shadow-md transition-all group"
                    >
                      <div className="aspect-[3/4] bg-muted flex items-center justify-center overflow-hidden">
                        {thumb ? (
                          <img src={thumb} alt={c.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        ) : (
                          <span className="text-2xl text-muted-foreground/20">👤</span>
                        )}
                      </div>
                      <div className="p-1.5 space-y-0.5">
                        <p className="text-[11px] font-semibold truncate">{c.name}</p>
                        {c.characterTrope && (
                          <p className="text-[9px] text-muted-foreground capitalize">{c.characterTrope.replace(/-/g, " ")}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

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
                <div className="flex items-center gap-2">
                  <button
                    className="text-[10px] text-muted-foreground hover:text-primary transition-colors underline underline-offset-2"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploading ? "Uploading…" : "↑ Upload"}
                  </button>
                  <span className="text-[10px] text-muted-foreground/40">·</span>
                  <button
                    className="text-[10px] text-muted-foreground hover:text-primary transition-colors underline underline-offset-2"
                    onClick={openLibrary}
                  >
                    Library
                  </button>
                  <span className="text-[10px] text-muted-foreground/40">·</span>
                  <button
                    className="text-[10px] text-amber-600 hover:text-amber-700 transition-colors underline underline-offset-2 font-medium"
                    onClick={openCastLibrary}
                    disabled={casting}
                  >
                    {casting ? "Casting…" : "✦ Cast"}
                  </button>
                </div>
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
          className={`relative bg-muted overflow-hidden ${lightboxImages.length > 0 || localPortraitUrl ? "cursor-zoom-in" : ""}`}
          style={{ aspectRatio: "3/4", maxHeight: "160px" }}
          onClick={() => localPortraitUrl && openLightbox("Portrait")}
        >
          {localPortraitUrl ? (
            <img
              src={localPortraitUrl}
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

          {localPortraitUrl && (
            <div className="absolute bottom-2 right-2 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
              Click to expand
            </div>
          )}
        </div>

        {/* ── Composite reference sheet ────────────────────────── */}
        {(hasRefSheet || isGridGenerating) && (
          <div className="border-t">
            {hasRefSheet ? (
              <div
                className="relative cursor-zoom-in group"
                onClick={() => openLightbox("Reference Sheet")}
              >
                <img
                  src={pack.referenceGridUrl!}
                  alt="Reference Sheet"
                  className="w-full object-cover"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end justify-start p-1.5">
                  <span className="text-[9px] bg-black/60 text-white px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                    Reference Sheet · Click to expand
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
                <div className="h-3.5 w-3.5 rounded-full border border-primary border-t-transparent animate-spin" />
                Generating reference sheet…
              </div>
            )}
          </div>
        )}

        {/* ── Reference grid 3×3 (legacy) ──────────────────────── */}
        {(hasGrid || (!hasRefSheet && isGridGenerating)) && (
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
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                {pack.appearancePrompt}
              </p>
              <button
                className="text-[10px] text-muted-foreground/60 hover:text-primary underline underline-offset-2 transition-colors"
                onClick={() => setPromptOpen(true)}
              >
                Reveal prompt
              </button>
            </div>
          )}

          {localPortraitUrl && !pack.approved && (
            <div className="flex flex-col gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="w-full h-7 text-xs text-muted-foreground hover:text-foreground"
                disabled={resetting}
                onClick={handleResetPortrait}
              >
                {resetting ? "Resetting…" : "↺ Regenerate this"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-full h-7 text-xs"
                disabled={approving}
                onClick={handleApprove}
              >
                {approving ? "Saving…" : "Approve"}
              </Button>
            </div>
          )}

          {pack.approved && (
            <div className="text-[11px] text-emerald-600 font-medium">Approved ✓</div>
          )}
        </div>
      </div>
    </>
  );
}
