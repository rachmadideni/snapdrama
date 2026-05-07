"use client";

import { useForm } from "react-hook-form";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Brief } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { LabelWithTooltip } from "@/components/label-with-tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { JsonEditor } from "@/components/json-editor";

const HOOKS = [
  { id: "cliffhanger", label: "Cliffhanger" },
  { id: "plot_twist", label: "Plot twist" },
  { id: "mystery", label: "Mystery" },
  { id: "romance_tension", label: "Romance tension" },
] as const;

import type { PipelineStage } from "@/components/pipeline-tabs";

interface BriefFormProps {
  onCancel?: () => void;
  onNavigate?: (stage: PipelineStage, step: string) => void;
  activeStep?: string;
  onProjectSaved?: (projectId: string) => void;
}

export function BriefForm({ onCancel, onNavigate, activeStep = "brief", onProjectSaved }: BriefFormProps) {
  const router = useRouter();
  const [refInput, setRefInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Manual mode state
  const [promptText, setPromptText] = useState<string | null>(null);
  const [isFetchingPrompt, setIsFetchingPrompt] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [arcJson, setArcJson] = useState("");
  const [arcJsonError, setArcJsonError] = useState<string | null>(null);
  const [isAdvancingToCharacters, setIsAdvancingToCharacters] = useState(false);

  // Stage 1.5 — character sheets
  const [parsedArc, setParsedArc] = useState<unknown>(null);
  const [charactersPromptText, setCharactersPromptText] = useState<string | null>(null);
  const [charactersPromptCopied, setCharactersPromptCopied] = useState(false);
  const [charactersJson, setCharactersJson] = useState("");
  const [charactersJsonError, setCharactersJsonError] = useState<string | null>(null);
  const [isAdvancingToBeats, setIsAdvancingToBeats] = useState(false);
  const [parsedCharacterSheets, setParsedCharacterSheets] = useState<unknown>(null);

  // Stage 2 — beat sheets
  const [beatsPromptText, setBeatsPromptText] = useState<string | null>(null);
  const [beatsPromptCopied, setBeatsPromptCopied] = useState(false);
  const [beatsJson, setBeatsJson] = useState("");
  const [beatsJsonError, setBeatsJsonError] = useState<string | null>(null);
  const [isAdvancingToVoices, setIsAdvancingToVoices] = useState(false);

  // Stage 3 — voice profiles
  const [parsedBeatSheets, setParsedBeatSheets] = useState<unknown>(null);
  const [voicesPromptText, setVoicesPromptText] = useState<string | null>(null);
  const [voicesPromptCopied, setVoicesPromptCopied] = useState(false);
  const [voicesJson, setVoicesJson] = useState("");
  const [voicesJsonError, setVoicesJsonError] = useState<string | null>(null);
  const [isAdvancingToScripts, setIsAdvancingToScripts] = useState(false);

  // Stage 4 — scripts / dialogue
  const [parsedVoiceProfiles, setParsedVoiceProfiles] = useState<unknown>(null);
  const [scriptsPromptText, setScriptsPromptText] = useState<string | null>(null);
  const [scriptsPromptCopied, setScriptsPromptCopied] = useState(false);
  const [scriptsJson, setScriptsJson] = useState("");
  const [scriptsJsonError, setScriptsJsonError] = useState<string | null>(null);
  const [isInjectingScripts, setIsInjectingScripts] = useState(false);
  const [savedProjectId, setSavedProjectId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<Brief>({
    defaultValues: {
      logline: "Billionaire CEO secretly marries the maid he humiliated 5 years ago for revenge",
      genre: "romance",
      tone: "dramatic",
      audience: "Female 25-45",
      language: "en",
      episodes: 10,
      episodeLengthSec: 90,
      format: "9:16",
      hooksNeeded: ["cliffhanger", "plot_twist"],
      references: [],
    },
  });

  const hooksNeeded = watch("hooksNeeded");
  const references = watch("references");

  const toggleHook = (hook: Brief["hooksNeeded"][number]) => {
    const current = hooksNeeded ?? [];
    setValue(
      "hooksNeeded",
      current.includes(hook) ? current.filter((h) => h !== hook) : [...current, hook],
      { shouldValidate: true },
    );
  };

  const addRef = () => {
    const val = refInput.trim();
    if (!val) return;
    setValue("references", [...(references ?? []), val]);
    setRefInput("");
  };

  const removeRef = (idx: number) => {
    setValue("references", (references ?? []).filter((_, i) => i !== idx));
  };

  const handleCopyPrompt = async () => {
    setIsFetchingPrompt(true);
    setSubmitError(null);
    setPromptText(null);
    try {
      const res = await fetch("/api/pipeline/prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues() }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setSubmitError(detail ?? json.error ?? "Failed to build prompt.");
        return;
      }
      setPromptText(json.prompt);

      const saveRes = await fetch("/api/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues() }),
      });
      const saveJson = await saveRes.json();
      if (saveRes.ok && saveJson.projectId) {
        setSavedProjectId(saveJson.projectId);
        onProjectSaved?.(saveJson.projectId);
      }

      onNavigate?.("story", "arc");
    } catch {
      setSubmitError("Cannot connect to server.");
    } finally {
      setIsFetchingPrompt(false);
    }
  };

  const copyToClipboard = async () => {
    if (!promptText) return;
    await navigator.clipboard.writeText(promptText);
    setPromptCopied(true);
    setTimeout(() => setPromptCopied(false), 2000);
  };

  // After arc pasted → get character sheets prompt
  const handleAdvanceToCharacters = async () => {
    setArcJsonError(null);
    let arc: unknown;
    try {
      arc = JSON.parse(arcJson);
    } catch {
      setArcJsonError("Invalid JSON — check format.");
      return;
    }
    setIsAdvancingToCharacters(true);
    try {
      const res = await fetch("/api/pipeline/characters-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues(), arc }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setArcJsonError(detail ?? json.error ?? "Failed to build characters prompt.");
        return;
      }
      setParsedArc(arc);
      setCharactersPromptText(json.prompt);
      setArcJsonError(null);
      onNavigate?.("story", "characters");
    } catch {
      setArcJsonError("Cannot connect to server.");
    } finally {
      setIsAdvancingToCharacters(false);
    }
  };

  // After characters pasted → get beats prompt
  const handleAdvanceToBeats = async () => {
    setCharactersJsonError(null);
    let characterSheets: unknown;
    try {
      characterSheets = JSON.parse(charactersJson);
    } catch {
      setCharactersJsonError("Invalid JSON — check format.");
      return;
    }
    setIsAdvancingToBeats(true);
    try {
      const res = await fetch("/api/pipeline/beats-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues(), arc: parsedArc }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setCharactersJsonError(detail ?? json.error ?? "Failed to build beats prompt.");
        return;
      }
      setParsedCharacterSheets(characterSheets);
      setBeatsPromptText(json.prompt);
      setCharactersJsonError(null);
      onNavigate?.("story", "beat-sheets");
    } catch {
      setCharactersJsonError("Cannot connect to server.");
    } finally {
      setIsAdvancingToBeats(false);
    }
  };

  const handleAdvanceToVoices = async () => {
    setBeatsJsonError(null);
    let beatSheets: unknown;
    try {
      beatSheets = JSON.parse(beatsJson);
    } catch {
      setBeatsJsonError("Invalid JSON — check format.");
      return;
    }
    setIsAdvancingToVoices(true);
    try {
      const res = await fetch("/api/pipeline/voices-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues(), arc: parsedArc }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setBeatsJsonError(detail ?? json.error ?? "Failed to build voices prompt.");
        return;
      }
      setParsedBeatSheets(beatSheets);
      setVoicesPromptText(json.prompt);
      setBeatsJsonError(null);
      onNavigate?.("story", "voice-profiles");
    } catch {
      setBeatsJsonError("Cannot connect to server.");
    } finally {
      setIsAdvancingToVoices(false);
    }
  };

  const handleAdvanceToScripts = async () => {
    setVoicesJsonError(null);
    let voiceProfiles: unknown;
    try {
      voiceProfiles = JSON.parse(voicesJson);
    } catch {
      setVoicesJsonError("Invalid JSON — check format.");
      return;
    }
    setIsAdvancingToScripts(true);
    try {
      const res = await fetch("/api/pipeline/scripts-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: getValues(), arc: parsedArc, beatSheets: parsedBeatSheets, voiceProfiles }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setVoicesJsonError(detail ?? json.error ?? "Failed to build scripts prompt.");
        return;
      }
      setParsedVoiceProfiles(voiceProfiles);
      setScriptsPromptText(json.prompt);
      setVoicesJsonError(null);
      onNavigate?.("story", "dialogue");
    } catch {
      setVoicesJsonError("Cannot connect to server.");
    } finally {
      setIsAdvancingToScripts(false);
    }
  };

  const handleInjectScripts = async () => {
    setScriptsJsonError(null);
    let scripts: unknown;
    try {
      scripts = JSON.parse(scriptsJson);
    } catch {
      setScriptsJsonError("Invalid JSON — check format.");
      return;
    }
    setIsInjectingScripts(true);
    try {
      const res = await fetch("/api/pipeline/inject-scripts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: getValues(),
          prompts: {
            arc: promptText ?? undefined,
            beats: beatsPromptText ?? undefined,
            voices: voicesPromptText ?? undefined,
            scripts: scriptsPromptText ?? undefined,
          },
          arc: parsedArc,
          beatSheets: parsedBeatSheets,
          voiceProfiles: parsedVoiceProfiles,
          scripts,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.projectId) {
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setScriptsJsonError(detail ?? json.error ?? "Failed to save pipeline.");
        return;
      }
      setSavedProjectId(json.projectId);
      onProjectSaved?.(json.projectId);
    } catch {
      setScriptsJsonError("Cannot connect to server.");
    } finally {
      setIsInjectingScripts(false);
    }
  };

  const onSubmit = async (data: Record<string, unknown>) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      console.log("Submitting brief:", data);
      const res = await fetch("/api/pipeline/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "script", brief: data }),
      });
      const json = await res.json();
      if (!res.ok || !json.jobId) {
        // Show detail issues for debugging
        const detail = json.issues
          ? json.issues.map((i: { path: string[]; message: string }) => `${i.path.join(".")}: ${i.message}`).join(" | ")
          : null;
        setSubmitError(detail ?? json.error ?? "Gagal memulai pipeline.");
        console.error("API 400 detail:", json);
        setIsSubmitting(false);
        return;
      }
      router.push(`/studio/generating?jobId=${json.jobId}`);
    } catch (e) {
      console.error(e);
      setSubmitError("Tidak dapat terhubung ke server.");
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {activeStep === "brief" && (<>
      {/* Logline */}
      <div className="space-y-1.5">
        <LabelWithTooltip
          htmlFor="logline"
          label="Logline"
          tip="Ringkasan cerita 1–2 kalimat: siapa tokohnya, apa konfliknya, apa taruhannya. Contoh: 'CEO milyarder menikahi pembantu yang pernah ia hina, demi balas dendam — tapi si pembantu punya rencananya sendiri.'"
        />
        <Textarea
          id="logline"
          rows={3}
          placeholder="Billionaire CEO secretly marries the maid he humiliated 5 years ago for revenge…"
          className="resize-none"
          {...register("logline")}
        />
        {errors.logline && (
          <p className="text-sm text-destructive">{errors.logline.message}</p>
        )}
      </div>

      {/* Genre + Tone */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Genre</Label>
          <Select
            defaultValue="romance"
            onValueChange={(v) => setValue("genre", v as Brief["genre"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"].map((g) => (
                <SelectItem key={g} value={g} className="capitalize">
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Tone</Label>
          <Select
            defaultValue="dramatic"
            onValueChange={(v) => setValue("tone", v as Brief["tone"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["dramatic", "campy", "dark", "uplifting", "tragic"].map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Audience + Language */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label>Audience</Label>
          <Select
            defaultValue="Female 25-45"
            onValueChange={(v) => setValue("audience", v ?? "")}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["Female 25-45", "Female 18-30", "Male 18-30", "Male 25-45", "General 18+"].map((a) => (
                <SelectItem key={a} value={a}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Language</Label>
          <Select
            defaultValue="en"
            onValueChange={(v) => setValue("language", v as Brief["language"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="en">EN — English</SelectItem>
              <SelectItem value="id">ID — Bahasa Indonesia</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Episodes + Length + Format */}
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="episodes">Episodes</Label>
          <Input
            id="episodes"
            type="number"
            {...register("episodes")}
          />
          {errors.episodes && (
            <p className="text-sm text-destructive">{errors.episodes.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="episodeLengthSec">Length (seconds)</Label>
          <Input
            id="episodeLengthSec"
            type="number"
            {...register("episodeLengthSec")}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Format</Label>
          <Select
            defaultValue="9:16"
            onValueChange={(v) => setValue("format", v as Brief["format"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="9:16">9:16 — Vertical</SelectItem>
              <SelectItem value="16:9">16:9 — Horizontal</SelectItem>
              <SelectItem value="1:1">1:1 — Square</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Hooks needed */}
      <div className="space-y-2">
        <LabelWithTooltip
          label="Hooks needed"
          tip="Jenis momen ketegangan yang harus ada di setiap episode. Cliffhanger = akhir episode menggantung. Plot twist = pengungkapan tak terduga. Pilih minimal 1."
        />
        <div className="flex flex-wrap gap-4">
          {HOOKS.map((hook) => (
            <div key={hook.id} className="flex items-center gap-2">
              <Checkbox
                id={hook.id}
                checked={hooksNeeded?.includes(hook.id) ?? false}
                onCheckedChange={() => toggleHook(hook.id)}
              />
              <label htmlFor={hook.id} className="text-sm cursor-pointer select-none">
                {hook.label}
              </label>
            </div>
          ))}
        </div>
        {errors.hooksNeeded && (
          <p className="text-sm text-destructive">{errors.hooksNeeded.message}</p>
        )}
      </div>

      {/* Reference IP */}
      <div className="space-y-2">
        <LabelWithTooltip
          label="Reference IP"
          tip="Judul drama atau film yang jadi inspirasi tone dan gaya cerita. Contoh: 'Crash Landing on You', 'My Love from the Star'. AI akan hindari plagiat tapi ambil feel-nya."
        />
        <div className="flex gap-2">
          <Input
            placeholder="+ Add inspiration tag"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addRef();
              }
            }}
          />
          <Button type="button" variant="outline" onClick={addRef}>
            Add
          </Button>
        </div>
        {references && references.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {references.map((ref, idx) => (
              <Badge
                key={idx}
                variant="secondary"
                className="cursor-pointer"
                onClick={() => removeRef(idx)}
              >
                {ref} ×
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      {submitError && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {submitError}
        </div>
      )}
      <div className="flex items-center justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isFetchingPrompt}
            onClick={handleCopyPrompt}
          >
            {isFetchingPrompt ? "Building…" : "Get Prompt"}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Generating…" : "Generate Arc →"}
          </Button>
        </div>
      </div>
      </>)}

      {/* Stage 1 — arc prompt + paste */}
      {activeStep === "arc" && promptText && (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <LabelWithTooltip
              label="Arc Prompt"
              tip="Arc adalah kerangka narasi keseluruhan serial — tema utama, karakter, lokasi, twist, dan sinopsis tiap episode. Hasil JSON dari ChatGPT ini jadi fondasi seluruh pipeline berikutnya."
            />
              <Button type="button" variant="outline" size="sm" onClick={copyToClipboard}>
                {promptCopied ? "Copied!" : "Copy to clipboard"}
              </Button>
            </div>
            <Textarea
              readOnly
              rows={10}
              value={promptText}
              className="font-mono text-xs resize-y max-h-64 overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground">
              Paste into ChatGPT → get JSON → paste below.
            </p>
          </div>

          {!beatsPromptText && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">Paste Arc JSON</Label>
              <JsonEditor
                value={arcJson}
                onChange={setArcJson}
                placeholder='{ "title": "...", "theme": "...", "characters": [...], ... }'
              />
              {arcJsonError && (
                <p className="text-sm text-destructive">{arcJsonError}</p>
              )}
              <Button
                type="button"
                disabled={!arcJson.trim() || isAdvancingToCharacters}
                onClick={handleAdvanceToCharacters}
                className="w-full"
              >
                {isAdvancingToCharacters ? "Building character sheets prompt…" : "Continue to Character Sheets →"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Stage 1.5 — character sheets prompt + paste */}
      {activeStep === "characters" && charactersPromptText && (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Character Sheets Prompt</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(charactersPromptText);
                  setCharactersPromptCopied(true);
                  setTimeout(() => setCharactersPromptCopied(false), 2000);
                }}
              >
                {charactersPromptCopied ? "Copied!" : "Copy to clipboard"}
              </Button>
            </div>
            <Textarea
              readOnly
              rows={10}
              value={charactersPromptText}
              className="font-mono text-xs resize-y max-h-64 overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground">
              Paste into ChatGPT → get JSON array → paste below.
            </p>
          </div>

          {!beatsPromptText && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">Paste Character Sheets JSON</Label>
              <JsonEditor
                value={charactersJson}
                onChange={setCharactersJson}
                placeholder='[{ "name": "Elena Cruz", "physicalDescription": "...", "typicalOutfit": "...", "visualPromptSnippet": "..." }, ...]'
              />
              {charactersJsonError && (
                <p className="text-sm text-destructive">{charactersJsonError}</p>
              )}
              <Button
                type="button"
                disabled={!charactersJson.trim() || isAdvancingToBeats}
                onClick={handleAdvanceToBeats}
                className="w-full"
              >
                {isAdvancingToBeats ? "Building beats prompt…" : "Continue with Beat Sheets →"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Stage 2 — beat sheets prompt + paste */}
      {activeStep === "beat-sheets" && beatsPromptText && (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Beat Sheets Prompt</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(beatsPromptText);
                  setBeatsPromptCopied(true);
                  setTimeout(() => setBeatsPromptCopied(false), 2000);
                }}
              >
                {beatsPromptCopied ? "Copied!" : "Copy to clipboard"}
              </Button>
            </div>
            <Textarea
              readOnly
              rows={10}
              value={beatsPromptText}
              className="font-mono text-xs resize-y max-h-64 overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground">
              Paste into ChatGPT → get JSON array → paste below.
            </p>
          </div>

          {!voicesPromptText && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">Paste Beat Sheets JSON</Label>
              <JsonEditor
                value={beatsJson}
                onChange={setBeatsJson}
                placeholder='[{ "episodeIndex": 1, "episodeTitle": "...", "beats": [...] }, ...]'
              />
              {beatsJsonError && (
                <p className="text-sm text-destructive">{beatsJsonError}</p>
              )}
              <Button
                type="button"
                disabled={!beatsJson.trim() || isAdvancingToVoices}
                onClick={handleAdvanceToVoices}
                className="w-full"
              >
                {isAdvancingToVoices ? "Building voices prompt…" : "Continue with Beat Sheets →"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Stage 3 — voice profiles prompt + paste */}
      {activeStep === "voice-profiles" && voicesPromptText && (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Voice Profiles Prompt</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(voicesPromptText);
                  setVoicesPromptCopied(true);
                  setTimeout(() => setVoicesPromptCopied(false), 2000);
                }}
              >
                {voicesPromptCopied ? "Copied!" : "Copy to clipboard"}
              </Button>
            </div>
            <Textarea
              readOnly
              rows={8}
              value={voicesPromptText}
              className="font-mono text-xs resize-y max-h-64 overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground">
              Paste into ChatGPT → get JSON array → paste below.
            </p>
          </div>

          {!scriptsPromptText && (
            <div className="space-y-3">
              <Label className="text-sm font-medium">Paste Voice Profiles JSON</Label>
              <JsonEditor
                value={voicesJson}
                onChange={setVoicesJson}
                placeholder='[{ "character": { "name": "..." }, "voiceNotes": "...", "exampleLines": [...] }, ...]'
              />
              {voicesJsonError && (
                <p className="text-sm text-destructive">{voicesJsonError}</p>
              )}
              <Button
                type="button"
                disabled={!voicesJson.trim() || isAdvancingToScripts}
                onClick={handleAdvanceToScripts}
                className="w-full"
              >
                {isAdvancingToScripts ? "Building scripts prompt…" : "Continue with Voice Profiles →"}
              </Button>
            </div>
          )}
        </>
      )}

      {/* Stage 4 — scripts / dialogue prompt + paste */}
      {activeStep === "dialogue" && scriptsPromptText && (
        <>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Dialogue Scripts Prompt</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  await navigator.clipboard.writeText(scriptsPromptText);
                  setScriptsPromptCopied(true);
                  setTimeout(() => setScriptsPromptCopied(false), 2000);
                }}
              >
                {scriptsPromptCopied ? "Copied!" : "Copy to clipboard"}
              </Button>
            </div>
            <Textarea
              readOnly
              rows={10}
              value={scriptsPromptText}
              className="font-mono text-xs resize-y max-h-64 overflow-y-auto"
            />
            <p className="text-xs text-muted-foreground">
              Paste into ChatGPT → get JSON array → paste below → pipeline saved.
            </p>
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-medium">Paste Dialogue Scripts JSON</Label>
            <JsonEditor
              value={scriptsJson}
              onChange={setScriptsJson}
              placeholder='[{ "episodeIndex": 1, "episodeTitle": "...", "totalDurationSec": 90, "beatScripts": [...] }, ...]'
            />
            {scriptsJsonError && (
              <p className="text-sm text-destructive">{scriptsJsonError}</p>
            )}
            <Button
              type="button"
              disabled={!scriptsJson.trim() || isInjectingScripts}
              onClick={handleInjectScripts}
              className="w-full"
            >
              {isInjectingScripts ? "Saving pipeline…" : "Save Complete Pipeline →"}
            </Button>
            {savedProjectId && (
              <div className="rounded-md border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-400">
                Pipeline saved. Project ID: <span className="font-mono font-medium">{savedProjectId}</span>
              </div>
            )}
          </div>
        </>
      )}
    </form>
  );
}
