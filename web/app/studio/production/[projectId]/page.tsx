"use client";

import { useState, useEffect, useCallback, use } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

// ─── Types ───────────────────────────────────────────────────────────────────

interface CharacterSheet {
  name: string;
  physicalDescription?: string;
  typicalOutfit?: string;
  visualPromptSnippet?: string;
  posePrompts?: Record<string, string>;
}

interface Beat {
  kind?: string;
  startSec?: number;
  endSec?: number;
  description?: string;
  characters?: string[];
  location?: string;
}

interface BeatSheet {
  episodeIndex: number;
  episodeTitle?: string;
  beats: Beat[];
}

interface ScriptLine {
  speaker: string;
  text: string;
  emotionTag?: string;
  durationHint?: number;
}

interface BeatScript {
  beatKind?: string;
  startSec?: number;
  endSec?: number;
  lines?: ScriptLine[];
}

interface EpisodeScript {
  episodeIndex: number;
  episodeTitle?: string;
  totalDurationSec?: number;
  beatScripts?: BeatScript[];
}

interface ImageAsset { url: string; r2Key?: string; generatedAt?: string }
interface VideoAsset { url: string; generatedAt?: string }
interface AudioAsset { url: string; durationMs?: number; generatedAt?: string }

interface ProjectData {
  id: string;
  brief?: { episodes?: number; genre?: string };
  arc?: { characters?: { name: string }[]; title?: string };
  characterSheets?: CharacterSheet[];
  beatSheets?: BeatSheet[];
  scripts?: EpisodeScript[];
  imageAssets?: Record<number, Record<number, ImageAsset>>;
  characterRefs?: Record<string, string>;
  videoAssets?: Record<number, Record<number, VideoAsset>>;
  audioAssets?: Record<number, Record<number, AudioAsset>>;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildScenePrompt(beat: Beat): string {
  const parts: string[] = [];
  if (beat.description) parts.push(beat.description);
  if (beat.characters?.length) parts.push(`Characters: ${beat.characters.join(", ")}`);
  if (beat.location) parts.push(`Location: ${beat.location}`);
  parts.push("Style: cinematic, 9:16 vertical, dramatic lighting, photorealistic");
  return parts.join("\n");
}

function buildVideoPrompt(beat: Beat): string {
  const motionByKind: Record<string, string> = {
    HOOK: "dramatic zoom in, fast cut, high tension motion",
    SETUP: "slow dolly forward, contemplative, establishing",
    RISE: "gradual push in, building tension",
    TURN: "whip pan, sharp intercutting, reveal motion",
    PEAK: "rapid intercutting, climax energy, dynamic movement",
    CLIFF: "slow zoom out, freeze frame effect, cut to black",
  };
  const kind = beat.kind?.toUpperCase() ?? "SETUP";
  const motion = motionByKind[kind] ?? "smooth dolly, cinematic movement";
  const duration = beat.endSec && beat.startSec ? `${beat.endSec - beat.startSec}s clip` : "";
  const parts = [
    beat.description ?? "",
    beat.location ? `Location: ${beat.location}` : "",
    `Motion: ${motion}`,
    duration,
    "Style: 9:16 vertical video, cinematic, dramatic",
  ].filter(Boolean);
  return parts.join("\n");
}

function usePolling(jobId: string | null, onDone: () => void, onError: (msg: string) => void) {
  useEffect(() => {
    if (!jobId) return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/pipeline/status?jobId=${jobId}`);
      const s = await res.json();
      if (s.state === "completed") { clearInterval(interval); onDone(); }
      else if (s.state === "failed") { clearInterval(interval); onError(s.error ?? "Job failed."); }
    }, 5000);
    return () => clearInterval(interval);
  }, [jobId, onDone, onError]);
}

// ─── Tab: Characters ─────────────────────────────────────────────────────────

function CharactersTab({ project, projectId, onRefresh }: { project: ProjectData; projectId: string; onRefresh: () => void }) {
  const [charRefs, setCharRefs] = useState<Record<string, string>>(project.characterRefs ?? {});
  const [isSaving, setIsSaving] = useState(false);
  const [saveOk, setSaveOk] = useState(false);
  const [charSheetPrompt, setCharSheetPrompt] = useState<string | null>(null);
  const [charSheetJson, setCharSheetJson] = useState("");
  const [isSavingSheets, setIsSavingSheets] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  useEffect(() => { setCharRefs(project.characterRefs ?? {}); }, [project.characterRefs]);

  const characterSheets = project.characterSheets ?? [];
  const characters = project.arc?.characters ?? [];
  const charList = characterSheets.length > 0 ? characterSheets : characters.map(c => ({ name: c.name }));

  const fetchCharSheetPrompt = async () => {
    if (!project.arc || !project.brief) return;
    const res = await fetch("/api/pipeline/characters-prompt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: project.brief, arc: project.arc }),
    });
    if (!res.ok) return;
    const { prompt } = await res.json();
    setCharSheetPrompt(prompt);
  };

  const saveCharacterSheets = async () => {
    setIsSavingSheets(true);
    setSheetError(null);
    try {
      const parsed = JSON.parse(charSheetJson.trim());
      const res = await fetch(`/api/project/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterSheets: parsed }),
      });
      if (!res.ok) { setSheetError("Save failed."); return; }
      onRefresh();
      setCharSheetJson("");
      setCharSheetPrompt(null);
    } catch { setSheetError("JSON tidak valid."); }
    finally { setIsSavingSheets(false); }
  };

  const [saveError, setSaveError] = useState<string | null>(null);

  const saveRefs = async () => {
    setIsSaving(true);
    setSaveOk(false);
    setSaveError(null);

    const refsToUpload = Object.fromEntries(
      Object.entries(charRefs).filter(([, url]) => url.trim()),
    );

    const res = await fetch("/api/media/upload-character-ref", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, refs: refsToUpload }),
    });
    const json = await res.json();

    if (!res.ok) {
      setSaveError(json.error ?? "Upload failed.");
      setIsSaving(false);
      return;
    }
    if (json.errors && Object.keys(json.errors).length) {
      const failed = Object.entries(json.errors as Record<string, string>)
        .map(([name, msg]) => `${name}: ${msg}`)
        .join("; ");
      setSaveError(`Some uploads failed — ${failed}`);
    }

    setCharRefs(json.characterRefs);
    setIsSaving(false);
    setSaveOk(true);
    setTimeout(() => setSaveOk(false), 2000);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">
        Generate satu reference image per karakter menggunakan prompt di bawah. Paste URL hasil ke kolom masing-masing karakter.
      </p>

      {characterSheets.length > 0 ? (
        <div className="space-y-3">
          {characterSheets.map((sheet) => {
            const allPrompts = [
              sheet.visualPromptSnippet,
              ...Object.entries(sheet.posePrompts ?? {}).filter(([, v]) => v).map(([pose, p]) => `${pose}: ${p}`),
            ].filter(Boolean).join("\n\n");
            return (
              <div key={sheet.name} className="rounded border bg-muted/30 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{sheet.name}</span>
                  <button className="text-xs text-muted-foreground hover:text-foreground underline" onClick={() => navigator.clipboard.writeText(allPrompts)}>
                    Copy all prompts
                  </button>
                </div>
                {sheet.physicalDescription && <p className="text-xs text-muted-foreground">{sheet.physicalDescription}</p>}
                {sheet.typicalOutfit && <p className="text-xs text-muted-foreground italic">{sheet.typicalOutfit}</p>}
                {sheet.visualPromptSnippet && <p className="text-xs font-mono text-muted-foreground">{sheet.visualPromptSnippet}</p>}
                {sheet.posePrompts && (
                  <div className="space-y-1 pt-1 border-t">
                    <p className="text-xs font-medium text-muted-foreground">Pose prompts:</p>
                    {(Object.entries(sheet.posePrompts) as [string, string][]).filter(([, v]) => v).map(([pose, prompt]) => (
                      <div key={pose} className="flex items-start gap-2">
                        <span className="text-xs font-medium capitalize shrink-0 w-28">{pose.replace(/([A-Z])/g, " $1").trim()}:</span>
                        <p className="text-xs font-mono text-muted-foreground leading-relaxed">{prompt}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3 rounded border border-dashed p-4">
          <p className="text-xs font-medium">Belum ada character sheets.</p>
          {!charSheetPrompt ? (
            <Button size="sm" variant="outline" onClick={fetchCharSheetPrompt}>
              Dapatkan prompt ChatGPT
            </Button>
          ) : (
            <div className="space-y-2">
              <div className="relative rounded border bg-muted/30 p-2">
                <pre className="text-xs font-mono whitespace-pre-wrap text-muted-foreground max-h-40 overflow-y-auto">{charSheetPrompt}</pre>
                <button className="absolute top-2 right-2 text-xs underline text-muted-foreground" onClick={() => navigator.clipboard.writeText(charSheetPrompt)}>Copy</button>
              </div>
              <textarea
                className="w-full rounded border bg-muted/30 p-2 text-xs font-mono min-h-[100px] resize-y focus:outline-none"
                placeholder='[{"name":"...","visualPromptSnippet":"...","posePrompts":{...}}]'
                value={charSheetJson}
                onChange={(e) => setCharSheetJson(e.target.value)}
              />
              {sheetError && <p className="text-xs text-destructive">{sheetError}</p>}
              <Button size="sm" disabled={!charSheetJson.trim() || isSavingSheets} onClick={saveCharacterSheets}>
                {isSavingSheets ? "Menyimpan…" : "Simpan character sheets"}
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        <p className="text-xs font-semibold">Reference Image URLs</p>
        {charList.map((char) => (
          <div key={char.name} className="flex items-center gap-3">
            <Label className="w-32 shrink-0 text-sm">{char.name}</Label>
            <Input
              placeholder="https://..."
              value={charRefs[char.name] ?? ""}
              onChange={(e) => setCharRefs((prev) => ({ ...prev, [char.name]: e.target.value }))}
              className="text-xs font-mono"
            />
            {charRefs[char.name] && (
              <img src={charRefs[char.name]} className="h-10 w-10 rounded object-cover shrink-0" alt={char.name} />
            )}
          </div>
        ))}
        {charList.length > 0 && (
          <>
            <Button size="sm" variant="outline" disabled={isSaving} onClick={saveRefs}>
              {saveOk ? "Uploaded & Saved ✓" : isSaving ? "Uploading to MinIO…" : "Save Reference URLs"}
            </Button>
            {saveError && <p className="text-xs text-destructive">{saveError}</p>}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Tab: Scenes ─────────────────────────────────────────────────────────────

interface BeatModalData { imageUrl: string; beat: Beat; ep: number; beatIdx: number }

function BeatModal({ data, onClose }: { data: BeatModalData; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const prompt = buildScenePrompt(data.beat);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="flex gap-4 bg-background rounded-xl shadow-2xl overflow-hidden max-h-[90vh] max-w-3xl w-full"
        onClick={e => e.stopPropagation()}
      >
        {/* Image */}
        <div className="shrink-0 w-48 sm:w-64">
          <img src={data.imageUrl} alt="" className="h-full w-full object-cover" />
        </div>

        {/* Info panel */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">Ep {data.ep} · Beat {data.beatIdx}</p>
              {data.beat.kind && (
                <Badge variant="secondary" className="text-xs">{data.beat.kind}</Badge>
              )}
            </div>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors text-lg leading-none">✕</button>
          </div>

          {data.beat.location && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-0.5">Location</p>
              <p className="text-sm">{data.beat.location}</p>
            </div>
          )}

          {data.beat.characters?.length && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-0.5">Characters</p>
              <p className="text-sm">{data.beat.characters.join(", ")}</p>
            </div>
          )}

          {data.beat.startSec !== undefined && data.beat.endSec !== undefined && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-0.5">Timing</p>
              <p className="text-sm">{data.beat.startSec}s → {data.beat.endSec}s ({data.beat.endSec - data.beat.startSec}s)</p>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-muted-foreground">Image Prompt</p>
              <button
                className="text-xs text-muted-foreground hover:text-foreground underline"
                onClick={() => navigator.clipboard.writeText(prompt)}
              >
                Copy
              </button>
            </div>
            <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap bg-muted/30 rounded p-2 leading-relaxed">{prompt}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}

function ScenesTab({ project, projectId, onRefresh }: { project: ProjectData; projectId: string; onRefresh: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [beatUrls, setBeatUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<BeatModalData | null>(null);

  const beatSheets = project.beatSheets ?? [];
  const imageAssets = project.imageAssets ?? {};

  const toggle = (ep: number, beat: number) => {
    const key = `${ep}-${beat}`;
    setSelected(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  };

  const uploadBeat = async (ep: number, beat: number) => {
    const key = `${ep}-${beat}`;
    const sourceUrl = beatUrls[key]?.trim();
    if (!sourceUrl) return;
    setUploading(prev => ({ ...prev, [key]: true }));
    setUploadErrors(prev => { const n = { ...prev }; delete n[key]; return n; });
    try {
      const res = await fetch("/api/media/upload-scene-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, ep, beat, sourceUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed.");
      setBeatUrls(prev => { const n = { ...prev }; delete n[key]; return n; });
      onRefresh();
    } catch (err) {
      setUploadErrors(prev => ({ ...prev, [key]: err instanceof Error ? err.message : "Failed." }));
    } finally {
      setUploading(prev => ({ ...prev, [key]: false }));
    }
  };

  return (
    <div className="space-y-6">
      {modal && <BeatModal data={modal} onClose={() => setModal(null)} />}

      <p className="text-xs text-muted-foreground">
        Klik beat untuk memilih. Paste URL gambar hasil generate → Upload ke MinIO.
      </p>

      {beatSheets.map(bs => {
        const epAssets = imageAssets[bs.episodeIndex] ?? {};
        const selectedInEp = bs.beats.map((_, i) => `${bs.episodeIndex}-${i}`).filter(k => selected.has(k));

        return (
          <div key={bs.episodeIndex} className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Ep {bs.episodeIndex}{bs.episodeTitle ? ` — ${bs.episodeTitle}` : ""}
            </p>

            {/* Beat grid */}
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {bs.beats.map((beat, beatIdx) => {
                const key = `${bs.episodeIndex}-${beatIdx}`;
                const asset = epAssets[beatIdx];
                const isSelected = selected.has(key);
                return (
                  <div
                    key={beatIdx}
                    className={`group relative aspect-[9/16] overflow-hidden rounded-md bg-muted cursor-pointer transition-all ${isSelected ? "ring-2 ring-primary" : "hover:ring-1 hover:ring-muted-foreground/50"}`}
                    onClick={() => toggle(bs.episodeIndex, beatIdx)}
                  >
                    {asset ? (
                      <img src={asset.generatedAt ? `${asset.url}?t=${new Date(asset.generatedAt).getTime()}` : asset.url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="p-1 space-y-0.5">
                        <Badge variant="secondary" className="text-[8px] px-1 h-4">{beat.kind ?? "?"}</Badge>
                        <p className="text-[8px] text-muted-foreground leading-tight line-clamp-5">{beat.description}</p>
                      </div>
                    )}
                    <span className="absolute bottom-0.5 left-0.5 text-[8px] bg-black/50 text-white px-1 rounded">B{beatIdx}</span>
                    {isSelected && (
                      <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                        <span className="text-white font-bold">✓</span>
                      </div>
                    )}
                    <button
                      className="absolute top-1 right-1 bg-black/75 text-white text-xs px-2 py-1.5 rounded opacity-0 group-hover:opacity-100 transition-opacity leading-none cursor-pointer"
                      onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(buildScenePrompt(beat)); }}
                    >
                      Copy
                    </button>
                    {asset && (
                      <button
                        className="absolute bottom-1 right-1 bg-black/75 text-white text-xs px-2 py-1.5 rounded opacity-0 group-hover:opacity-100 transition-opacity leading-none cursor-pointer"
                        onClick={e => { e.stopPropagation(); setModal({ imageUrl: asset.generatedAt ? `${asset.url}?t=${new Date(asset.generatedAt).getTime()}` : asset.url, beat, ep: bs.episodeIndex, beatIdx }); }}
                      >
                        View
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Upload inputs for selected beats in this episode */}
            {selectedInEp.length > 0 && (
              <div className="space-y-2 pl-1">
                {selectedInEp.map(key => {
                  const [epStr, beatStr] = key.split("-");
                  const ep = Number(epStr);
                  const beatIdx = Number(beatStr);
                  const beat = bs.beats[beatIdx];
                  const asset = epAssets[beatIdx];
                  return (
                    <div key={key} className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground shrink-0 w-20">
                        {beat?.kind ?? "Beat"} {beatIdx}
                      </span>
                      <Input
                        placeholder="https://... (Freepik, etc)"
                        value={beatUrls[key] ?? ""}
                        onChange={e => setBeatUrls(prev => ({ ...prev, [key]: e.target.value }))}
                        className="text-xs font-mono h-8"
                      />
                      <Button
                        size="sm"
                        className="h-8 shrink-0"
                        disabled={!beatUrls[key]?.trim() || uploading[key]}
                        onClick={() => uploadBeat(ep, beatIdx)}
                      >
                        {uploading[key] ? "Uploading…" : "Upload"}
                      </Button>
                      {asset && (
                        <img src={asset.url} alt="" className="h-8 w-5 rounded object-cover shrink-0" />
                      )}
                      {uploadErrors[key] && (
                        <span className="text-xs text-destructive shrink-0">{uploadErrors[key]}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── Tab: Clips ──────────────────────────────────────────────────────────────

function ClipsTab({ project, projectId, onRefresh }: { project: ProjectData; projectId: string; onRefresh: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isGenerating, setIsGenerating] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const beatSheets = project.beatSheets ?? [];
  const imageAssets = project.imageAssets ?? {};
  const videoAssets = project.videoAssets ?? {};

  const toggle = (ep: number, beat: number) => {
    const key = `${ep}-${beat}`;
    setSelected(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  };

  const handleDone = useCallback(() => { setIsGenerating(false); setJobId(null); setSelected(new Set()); onRefresh(); }, [onRefresh]);
  const handleError = useCallback((msg: string) => { setIsGenerating(false); setError(msg); }, []);
  usePolling(jobId, handleDone, handleError);

  const generate = async () => {
    if (!selected.size) return;
    setIsGenerating(true); setError(null);
    const tasks = [...selected].map(k => { const [ep, beat] = k.split("-").map(Number); return { ep, beat }; });
    const res = await fetch("/api/media/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, tasks }) });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? "Failed."); setIsGenerating(false); return; }
    setJobId(json.jobId);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={isGenerating || selected.size === 0} onClick={generate}>
          {isGenerating ? `Generating… ${jobId ? `(${jobId.slice(0,6)})` : ""}` : `Generate ${selected.size || ""} Selected Clips`}
        </Button>
        {selected.size > 0 && <span className="text-xs text-muted-foreground">{selected.size} beats selected</span>}
        <Button size="sm" variant="ghost" onClick={onRefresh} disabled={isGenerating}>Refresh</Button>
      </div>

      {error && <div className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

      {beatSheets.map(bs => (
        <div key={bs.episodeIndex} className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Ep {bs.episodeIndex} {bs.episodeTitle ? `— ${bs.episodeTitle}` : ""}
          </p>
          <div className="space-y-2">
            {bs.beats.map((beat, beatIdx) => {
              const key = `${bs.episodeIndex}-${beatIdx}`;
              const sceneImg = imageAssets[bs.episodeIndex]?.[beatIdx];
              const videoAsset = videoAssets[bs.episodeIndex]?.[beatIdx];
              const isSelected = selected.has(key);
              const duration = beat.startSec !== undefined && beat.endSec !== undefined ? `${beat.endSec - beat.startSec}s` : null;
              const videoPrompt = buildVideoPrompt(beat);
              return (
                <div
                  key={beatIdx}
                  className={`rounded border p-3 cursor-pointer transition-all ${isSelected ? "border-primary bg-primary/5" : "hover:border-muted-foreground/40"}`}
                  onClick={() => toggle(bs.episodeIndex, beatIdx)}
                >
                  <div className="flex gap-3">
                    {/* Thumbnail */}
                    <div className="shrink-0 w-14 aspect-[9/16] rounded overflow-hidden bg-muted">
                      {sceneImg ? <img src={sceneImg.url} alt="" className="w-full h-full object-cover" /> : (
                        <div className="w-full h-full flex items-center justify-center text-[9px] text-muted-foreground text-center p-1">No scene image</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px] px-1">{beat.kind ?? "BEAT"}</Badge>
                        {duration && <span className="text-[10px] text-muted-foreground">{duration}</span>}
                        {beat.location && <span className="text-[10px] text-muted-foreground truncate">{beat.location}</span>}
                        {isSelected && <span className="ml-auto text-primary text-sm">✓</span>}
                      </div>
                      {beat.description && <p className="text-xs text-muted-foreground line-clamp-2">{beat.description}</p>}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          className="text-[10px] text-muted-foreground hover:text-foreground underline"
                          onClick={e => { e.stopPropagation(); navigator.clipboard.writeText(videoPrompt); }}
                        >
                          Copy video prompt
                        </button>
                        {!sceneImg && <span className="text-[10px] text-amber-600">⚠ Generate scene image first</span>}
                      </div>
                      {videoAsset && (
                        <video src={videoAsset.url} controls className="mt-2 w-full max-w-xs rounded" />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Tab: Audio ──────────────────────────────────────────────────────────────

function AudioTab({ project, projectId, onRefresh }: { project: ProjectData; projectId: string; onRefresh: () => void }) {
  const [isGenerating, setIsGenerating] = useState<Record<number, boolean>>({});
  const [jobIds, setJobIds] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  const scripts = project.scripts ?? [];
  const audioAssets = project.audioAssets ?? {};

  const generateEpisode = async (ep: number) => {
    setIsGenerating(prev => ({ ...prev, [ep]: true })); setError(null);
    const res = await fetch("/api/media/audio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, episodes: [ep] }) });
    const json = await res.json();
    if (!res.ok) { setError(json.error ?? "Failed."); setIsGenerating(prev => ({ ...prev, [ep]: false })); return; }
    setJobIds(prev => ({ ...prev, [ep]: json.jobId }));
  };

  // Poll per episode job
  useEffect(() => {
    const activeJobs = Object.entries(jobIds);
    if (!activeJobs.length) return;
    const intervals = activeJobs.map(([ep, jid]) => {
      return setInterval(async () => {
        const res = await fetch(`/api/pipeline/status?jobId=${jid}`);
        const s = await res.json();
        if (s.state === "completed") {
          setJobIds(prev => { const n = { ...prev }; delete n[Number(ep)]; return n; });
          setIsGenerating(prev => ({ ...prev, [ep]: false }));
          onRefresh();
        } else if (s.state === "failed") {
          setJobIds(prev => { const n = { ...prev }; delete n[Number(ep)]; return n; });
          setIsGenerating(prev => ({ ...prev, [ep]: false }));
          setError(s.error ?? `Episode ${ep} failed.`);
        }
      }, 5000);
    });
    return () => intervals.forEach(clearInterval);
  }, [jobIds, onRefresh]);

  const emotionColors: Record<string, string> = {
    tense: "bg-amber-100 text-amber-800",
    angry: "bg-red-100 text-red-800",
    heartbroken: "bg-purple-100 text-purple-800",
    shocked: "bg-blue-100 text-blue-800",
    warm: "bg-orange-100 text-orange-800",
    cold: "bg-slate-100 text-slate-700",
    desperate: "bg-rose-100 text-rose-800",
    smug: "bg-yellow-100 text-yellow-800",
    fearful: "bg-indigo-100 text-indigo-800",
    neutral: "bg-muted text-muted-foreground",
  };

  return (
    <div className="space-y-6">
      {error && <div className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

      {scripts.length === 0 && (
        <p className="text-sm text-muted-foreground">Belum ada dialogue scripts. Complete the story pipeline first.</p>
      )}

      {scripts.map(ep => {
        const epAudio = audioAssets[ep.episodeIndex] ?? {};
        const epGenerating = isGenerating[ep.episodeIndex];
        const lines: ScriptLine[] = ep.beatScripts?.flatMap(bs => bs.lines ?? []) ?? [];
        return (
          <div key={ep.episodeIndex} className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Ep {ep.episodeIndex} {ep.episodeTitle ? `— ${ep.episodeTitle}` : ""}
                {ep.totalDurationSec ? <span className="ml-2 font-normal">({ep.totalDurationSec}s)</span> : null}
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={epGenerating}
                onClick={() => generateEpisode(ep.episodeIndex)}
              >
                {epGenerating ? `Generating… ${jobIds[ep.episodeIndex] ? `(${jobIds[ep.episodeIndex].slice(0,6)})` : ""}` : "Generate Audio"}
              </Button>
            </div>

            <div className="space-y-1">
              {lines.map((line, lineIdx) => {
                const audioAsset = epAudio[lineIdx];
                return (
                  <div key={lineIdx} className="flex items-start gap-2 rounded p-2 hover:bg-muted/30 group">
                    <span className="text-[10px] font-semibold shrink-0 w-24 mt-0.5 text-muted-foreground">{line.speaker}</span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <p className="text-xs">{line.text}</p>
                      <div className="flex items-center gap-1.5">
                        {line.emotionTag && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium ${emotionColors[line.emotionTag] ?? emotionColors.neutral}`}>
                            {line.emotionTag}
                          </span>
                        )}
                        {line.durationHint && <span className="text-[9px] text-muted-foreground">{line.durationHint}s</span>}
                        <button
                          className="text-[9px] text-muted-foreground hover:text-foreground underline opacity-0 group-hover:opacity-100"
                          onClick={() => navigator.clipboard.writeText(line.text)}
                        >
                          Copy
                        </button>
                      </div>
                      {audioAsset && (
                        <audio src={audioAsset.url} controls className="mt-1 h-7 w-48" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProductionStudioPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  const [project, setProject] = useState<ProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProject = useCallback(async () => {
    const res = await fetch(`/api/project/${projectId}`);
    if (!res.ok) { setError("Project not found."); setLoading(false); return; }
    const data = await res.json();
    setProject(data);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { fetchProject(); }, [fetchProject]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading…</div>;
  if (error || !project) return <div className="min-h-screen flex items-center justify-center text-sm text-destructive">{error ?? "Error loading project."}</div>;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b px-6 py-3 flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <a href="/" className="hover:text-foreground transition-colors font-semibold text-foreground">SnapDrama</a>
          <span>▸</span>
          <span>Studio</span>
          <span>▸</span>
          <span className="text-foreground">Production</span>
          <span className="text-muted-foreground/50">▸</span>
          <span className="font-mono text-xs">{projectId.slice(0, 8)}…</span>
        </nav>
        <div className="text-xs text-muted-foreground">
          {project.arc?.title ?? "Untitled project"}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6">
          <h1 className="text-xl font-semibold">Production Studio</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Generate character references → scene images → video clips → audio.
          </p>
        </div>

        <Tabs defaultValue="characters">
          <TabsList className="mb-6">
            <TabsTrigger value="characters">1. Characters</TabsTrigger>
            <TabsTrigger value="scenes">2. Scenes</TabsTrigger>
            <TabsTrigger value="clips">3. Clips</TabsTrigger>
            <TabsTrigger value="audio">4. Audio</TabsTrigger>
          </TabsList>

          <TabsContent value="characters">
            <CharactersTab project={project} projectId={projectId} onRefresh={fetchProject} />
          </TabsContent>
          <TabsContent value="scenes">
            <ScenesTab project={project} projectId={projectId} onRefresh={fetchProject} />
          </TabsContent>
          <TabsContent value="clips">
            <ClipsTab project={project} projectId={projectId} onRefresh={fetchProject} />
          </TabsContent>
          <TabsContent value="audio">
            <AudioTab project={project} projectId={projectId} onRefresh={fetchProject} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
