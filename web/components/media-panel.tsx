"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

interface ImageAsset {
  url: string;
  r2Key: string;
  generatedAt: string;
}

interface Character {
  name: string;
  role?: string;
}

interface Beat {
  description: string;
  characters?: string[];
  location?: string;
}

interface BeatSheet {
  episodeIndex: number;
  beats: Beat[];
}

type ImageAssets = Record<number, Record<number, ImageAsset>>;
type CharacterRefs = Record<string, string>;

interface PosePrompts {
  frontNeutral?: string;
  signaturePose?: string;
  sideProfile?: string;
  backView?: string;
  bust?: string;
}

interface CharacterSheet {
  name: string;
  physicalDescription?: string;
  typicalOutfit?: string;
  visualPromptSnippet?: string;
  posePrompts?: PosePrompts;
}

interface ProjectData {
  id: string;
  brief?: Record<string, unknown>;
  arc?: { characters?: Character[]; title?: string; theme?: string };
  beatSheets?: BeatSheet[];
  characterSheets?: CharacterSheet[];
  imageAssets?: ImageAssets;
  characterRefs?: CharacterRefs;
}

function buildPrompt(beat: Beat): string {
  const parts: string[] = [beat.description];
  if (beat.characters?.length) parts.push(`Characters: ${beat.characters.join(", ")}`);
  if (beat.location) parts.push(`Location: ${beat.location}`);
  parts.push("Style: cinematic, 9:16 vertical, dramatic lighting, photorealistic");
  return parts.join("\n");
}

interface MediaPanelProps {
  projectId: string;
}

type BeatKey = `${number}-${number}`;

export function MediaPanel({ projectId }: MediaPanelProps) {
  const [project, setProject] = useState<ProjectData | null>(null);
  const [selected, setSelected] = useState<Set<BeatKey>>(new Set());
  const [charRefs, setCharRefs] = useState<CharacterRefs>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [episodeFilter, setEpisodeFilter] = useState<number[]>([1]);
  const [error, setError] = useState<string | null>(null);
  const [charSheetPrompt, setCharSheetPrompt] = useState<string | null>(null);
  const [charSheetJson, setCharSheetJson] = useState("");
  const [isSavingSheets, setIsSavingSheets] = useState(false);
  const [sheetSaveError, setSheetSaveError] = useState<string | null>(null);

  const fetchProject = useCallback(async () => {
    const res = await fetch(`/api/project/${projectId}`);
    if (!res.ok) return;
    const data: ProjectData = await res.json();
    setProject(data);
    if (data.characterRefs) setCharRefs(data.characterRefs);
  }, [projectId]);

  useEffect(() => { fetchProject(); }, [fetchProject]);

  const fetchCharSheetPrompt = async () => {
    if (!project?.arc || !project.brief) return;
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
    setSheetSaveError(null);
    try {
      const parsed = JSON.parse(charSheetJson.trim());
      const res = await fetch(`/api/project/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterSheets: parsed }),
      });
      if (!res.ok) { setSheetSaveError("Save failed."); return; }
      await fetchProject();
      setCharSheetJson("");
      setCharSheetPrompt(null);
    } catch {
      setSheetSaveError("JSON tidak valid.");
    } finally {
      setIsSavingSheets(false);
    }
  };

  const toggleBeat = (ep: number, beat: number) => {
    const key: BeatKey = `${ep}-${beat}`;
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const handleGenerate = async (mode: "selected" | "episodes") => {
    setIsGenerating(true);
    setError(null);

    const body =
      mode === "selected"
        ? {
            projectId,
            tasks: [...selected].map((k) => {
              const [ep, beat] = k.split("-").map(Number);
              return { ep, beat };
            }),
            characterRefs: charRefs,
          }
        : { projectId, episodes: episodeFilter, characterRefs: charRefs };

    try {
      const res = await fetch("/api/media/browser-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) { setError(json.error ?? "Failed."); setIsGenerating(false); return; }
      setJobId(json.jobId);

      const poll = setInterval(async () => {
        const sr = await fetch(`/api/pipeline/status?jobId=${json.jobId}`);
        const s = await sr.json();
        if (s.state === "completed") {
          clearInterval(poll);
          setIsGenerating(false);
          setJobId(null);
          setSelected(new Set());
          fetchProject();
        } else if (s.state === "failed") {
          clearInterval(poll);
          setIsGenerating(false);
          setError(s.error ?? "Generation failed.");
        }
      }, 5000);
    } catch {
      setError("Cannot connect.");
      setIsGenerating(false);
    }
  };

  const imageAssets = project?.imageAssets ?? {};
  const characters = project?.arc?.characters ?? [];
  const characterSheets = project?.characterSheets ?? [];
  const beatSheets = project?.beatSheets ?? [];
  const episodeKeys = Object.keys(imageAssets).map(Number).sort((a, b) => a - b);

  const getBeat = (ep: number, beat: number): Beat | undefined =>
    beatSheets.find((b) => b.episodeIndex === ep)?.beats[beat];

  return (
    <div className="space-y-8 py-6">

      {/* Character reference images */}
      {project && (
        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Character References
          </p>

          {/* Visual prompt snippets from character sheets */}
          {characterSheets.length > 0 ? (
            <div className="space-y-3">
              {characterSheets.map((sheet) => {
                const allPrompts = [
                  sheet.visualPromptSnippet,
                  ...Object.entries(sheet.posePrompts ?? {})
                    .filter(([, v]) => v)
                    .map(([pose, prompt]) => `${pose.replace(/([A-Z])/g, " $1").trim()}: ${prompt}`),
                ].filter(Boolean).join("\n\n");

                return (
                  <div key={sheet.name} className="rounded border bg-muted/30 p-3 space-y-2">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{sheet.name}</span>
                      <button
                        className="text-xs text-muted-foreground hover:text-foreground underline"
                        onClick={() => navigator.clipboard.writeText(allPrompts)}
                      >
                        Copy prompt
                      </button>
                    </div>

                    {sheet.physicalDescription && (
                      <p className="text-xs text-muted-foreground/70">{sheet.physicalDescription}</p>
                    )}
                    {sheet.typicalOutfit && (
                      <p className="text-xs text-muted-foreground/70 italic">{sheet.typicalOutfit}</p>
                    )}
                    {sheet.visualPromptSnippet && (
                      <p className="text-xs font-mono text-muted-foreground">{sheet.visualPromptSnippet}</p>
                    )}

                    {/* Pose prompts */}
                    {sheet.posePrompts && (
                      <div className="space-y-1 pt-1 border-t">
                        <p className="text-xs font-medium text-muted-foreground">Reference poses:</p>
                        {(Object.entries(sheet.posePrompts) as [string, string][])
                          .filter(([, v]) => v)
                          .map(([pose, prompt]) => (
                            <div key={pose}>
                              <span className="text-xs font-medium capitalize">
                                {pose.replace(/([A-Z])/g, " $1").trim()}:
                              </span>
                              <p className="text-xs font-mono text-muted-foreground truncate">{prompt}</p>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Belum ada visual prompts. Generate via ChatGPT lalu paste hasilnya di sini.
              </p>

              {/* Step 1: get prompt */}
              {!charSheetPrompt ? (
                <Button size="sm" variant="outline" onClick={fetchCharSheetPrompt}>
                  1. Dapatkan prompt untuk ChatGPT
                </Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-medium">Prompt — copy ke ChatGPT:</p>
                  <div className="relative rounded border bg-muted/30 p-2">
                    <pre className="text-xs font-mono whitespace-pre-wrap text-muted-foreground max-h-40 overflow-y-auto">
                      {charSheetPrompt}
                    </pre>
                    <button
                      className="absolute top-2 right-2 text-xs underline text-muted-foreground hover:text-foreground"
                      onClick={() => navigator.clipboard.writeText(charSheetPrompt)}
                    >
                      Copy
                    </button>
                  </div>

                  {/* Step 2: paste result */}
                  <p className="text-xs font-medium">2. Paste hasil JSON dari ChatGPT:</p>
                  <textarea
                    className="w-full rounded border bg-muted/30 p-2 text-xs font-mono min-h-[100px] resize-y focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder='[{"name":"Elena Cruz","physicalDescription":"...","visualPromptSnippet":"..."}]'
                    value={charSheetJson}
                    onChange={(e) => setCharSheetJson(e.target.value)}
                  />
                  {sheetSaveError && (
                    <p className="text-xs text-destructive">{sheetSaveError}</p>
                  )}
                  <Button
                    size="sm"
                    disabled={!charSheetJson.trim() || isSavingSheets}
                    onClick={saveCharacterSheets}
                  >
                    {isSavingSheets ? "Menyimpan…" : "Simpan character sheets"}
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* URL inputs for reference images */}
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Paste reference image URL (from ndstudiopro) per character:</p>
            {(characterSheets.length > 0 ? characterSheets : characters).map((char) => (
              <div key={char.name} className="flex items-center gap-3">
                <Label className="w-32 shrink-0 text-sm">{char.name}</Label>
                <Input
                  placeholder="https://..."
                  value={charRefs[char.name] ?? ""}
                  onChange={(e) =>
                    setCharRefs((prev) => ({ ...prev, [char.name]: e.target.value }))
                  }
                  className="text-xs font-mono"
                />
                {charRefs[char.name] && (
                  <img
                    src={charRefs[char.name]}
                    className="h-10 w-10 rounded object-cover shrink-0"
                    alt={char.name}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <Separator />

      {/* Generate controls */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          Episode:
          {[1, 2, 3, 4, 5].map((ep) => (
            <label key={ep} className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={episodeFilter.includes(ep)}
                onChange={(e) =>
                  setEpisodeFilter((prev) =>
                    e.target.checked ? [...prev, ep] : prev.filter((x) => x !== ep),
                  )
                }
              />
              <span>{ep}</span>
            </label>
          ))}
        </div>

        <Button
          size="sm"
          disabled={isGenerating || episodeFilter.length === 0}
          onClick={() => handleGenerate("episodes")}
        >
          {isGenerating && !selected.size ? `Generating… (job ${jobId})` : "Generate Episodes"}
        </Button>

        {selected.size > 0 && (
          <Button
            size="sm"
            variant="outline"
            disabled={isGenerating}
            onClick={() => handleGenerate("selected")}
          >
            {isGenerating && selected.size ? `Generating…` : `Regenerate ${selected.size} Selected`}
          </Button>
        )}

        <Button size="sm" variant="ghost" onClick={fetchProject} disabled={isGenerating}>
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Image grid per episode */}
      {episodeKeys.length === 0 && !isGenerating && (
        <p className="text-sm text-muted-foreground">No images yet. Select episodes and click Generate.</p>
      )}

      {episodeKeys.map((epIdx) => (
        <div key={epIdx} className="space-y-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Episode {epIdx}
            </p>
            <button
              className="text-xs text-muted-foreground hover:text-foreground underline"
              onClick={() => {
                const epBeats = Object.keys(imageAssets[epIdx]).map(Number);
                const allSelected = epBeats.every((b) => selected.has(`${epIdx}-${b}`));
                setSelected((prev) => {
                  const next = new Set(prev);
                  epBeats.forEach((b) => allSelected ? next.delete(`${epIdx}-${b}`) : next.add(`${epIdx}-${b}`));
                  return next;
                });
              }}
            >
              {Object.keys(imageAssets[epIdx]).every((b) => selected.has(`${epIdx}-${Number(b)}`))
                ? "Deselect all"
                : "Select all"}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Object.entries(imageAssets[epIdx])
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([beatIdx, asset]) => {
                const key: BeatKey = `${epIdx}-${Number(beatIdx)}`;
                const isSelected = selected.has(key);
                return (
                  <div
                    key={beatIdx}
                    className={`group relative aspect-[9/16] overflow-hidden rounded-md bg-muted cursor-pointer transition-all ${
                      isSelected ? "ring-2 ring-primary" : "hover:ring-1 hover:ring-muted-foreground"
                    }`}
                    onClick={() => toggleBeat(epIdx, Number(beatIdx))}
                  >
                    <img
                      src={asset.url}
                      alt={`ep${epIdx} beat${beatIdx}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 text-[10px] bg-black/50 text-white px-1 rounded">
                      Beat {beatIdx}
                    </span>
                    {isSelected && (
                      <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                        <span className="text-white text-xl">✓</span>
                      </div>
                    )}
                    {/* Copy prompt button */}
                    {(() => {
                      const beat = getBeat(epIdx, Number(beatIdx));
                      if (!beat) return null;
                      const prompt = buildPrompt(beat);
                      return (
                        <button
                          className="absolute top-1 right-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded opacity-0 hover:opacity-100 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(prompt);
                          }}
                          title={prompt}
                        >
                          Copy prompt
                        </button>
                      );
                    })()}
                  </div>
                );
              })}
          </div>

          {/* Beat prompts list */}
          <details className="mt-1">
            <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
              View prompts (ep {epIdx})
            </summary>
            <div className="mt-2 space-y-2">
              {Object.keys(imageAssets[epIdx]).sort((a, b) => Number(a) - Number(b)).map((beatIdx) => {
                const beat = getBeat(epIdx, Number(beatIdx));
                if (!beat) return null;
                const prompt = buildPrompt(beat);
                return (
                  <div key={beatIdx} className="rounded border bg-muted/30 p-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium">Beat {beatIdx}</span>
                      <button
                        className="text-xs text-muted-foreground hover:text-foreground underline"
                        onClick={() => navigator.clipboard.writeText(prompt)}
                      >
                        Copy
                      </button>
                    </div>
                    <p className="text-xs font-mono text-muted-foreground whitespace-pre-wrap">{prompt}</p>
                  </div>
                );
              })}
            </div>
          </details>
        </div>
      ))}
    </div>
  );
}
