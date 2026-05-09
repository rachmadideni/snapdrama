"use client";

import { useEffect, useState } from "react";
import {
  Brain,
  Image,
  Video,
  Volume2,
  Settings2,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ToggleLeft,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type AiModelOption = {
  id: string;
  name: string;
  label: string;
  category: string;
  tag: string | null;
  provider: string | null;
  enabled: boolean;
};

// Keys that are hidden when a feature is disabled
const FEATURE_GUARDS: Record<string, string[]> = {
  CRITIC_ENABLED: ["LLM_SCORING_MODEL"],
};

const CATEGORY_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string; description: string }
> = {
  llm:   { label: "Script / LLM",     icon: Brain,       color: "text-violet-500", description: "BytePlus Ark — Seed language models for arc, script, and critic stages" },
  image: { label: "Image Generation",  icon: Image,       color: "text-blue-500",   description: "BytePlus Ark — SeedDream / SeedEdit for scene and character image generation" },
  video: { label: "Video Generation",  icon: Video,       color: "text-emerald-500",description: "BytePlus Ark — Seedance for clip generation from scene images" },
  audio: { label: "Voice / Audio",     icon: Volume2,     color: "text-amber-500",  description: "ElevenLabs — TTS model for character voice synthesis" },
};

// ── Types ─────────────────────────────────────────────────────────────────────

type ModelConfig = {
  key: string;
  value: string;
  label: string;
  category: string;
  description: string | null;
};

type SaveState = "idle" | "saving" | "saved" | "error";

// ── Components ────────────────────────────────────────────────────────────────

function FeatureToggle({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={cn(
        "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        enabled ? "bg-primary" : "bg-muted border border-input"
      )}
    >
      <span
        className={cn(
          "inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform",
          enabled ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ModelSettingsPage() {
  const [configs, setConfigs]           = useState<ModelConfig[]>([]);
  const [modelOptions, setModelOptions] = useState<Record<string, AiModelOption[]>>({});
  const [draft, setDraft]               = useState<Record<string, string>>({});
  const [loading, setLoading]           = useState(true);
  const [saveState, setSaveState]       = useState<SaveState>("idle");
  const [selectedProvider, setSelectedProvider] = useState<string>("all");

  useEffect(() => {
    Promise.all([
      fetch("/api/settings/models").then((r) => r.json()),
      fetch("/api/settings/ai-models").then((r) => r.json()),
    ]).then(([{ configs }, { grouped }]) => {
      setConfigs(configs as ModelConfig[]);
      setModelOptions(grouped as Record<string, AiModelOption[]>);
      const initial: Record<string, string> = {};
      for (const c of configs as ModelConfig[]) initial[c.key] = c.value;
      setDraft(initial);
      setLoading(false);
    });
  }, []);

  const isDirty = configs.some((c) => draft[c.key] !== c.value);

  async function handleSave() {
    setSaveState("saving");
    const payload = Object.entries(draft).map(([key, value]) => ({ key, value }));
    try {
      const res = await fetch("/api/settings/models", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      setConfigs((prev) => prev.map((c) => ({ ...c, value: draft[c.key] ?? c.value })));
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 3000);
    } catch {
      setSaveState("error");
      setTimeout(() => setSaveState("idle"), 3000);
    }
  }

  const grouped = configs.reduce<Record<string, ModelConfig[]>>((acc, c) => {
    (acc[c.category] ??= []).push(c);
    return acc;
  }, {});

  // Keys disabled by feature flags
  const disabledByFeature = new Set<string>();
  for (const [flagKey, guardedKeys] of Object.entries(FEATURE_GUARDS)) {
    if (draft[flagKey] === "false") {
      for (const k of guardedKeys) disabledByFeature.add(k);
    }
  }

  const categoryOrder = ["llm", "image", "video", "audio"];
  const featureRows = grouped["feature"] ?? [];

  // Unique providers from all model options
  const allProviders = Array.from(
    new Set(
      Object.values(modelOptions)
        .flat()
        .map((m) => m.provider)
        .filter(Boolean) as string[]
    )
  ).sort();

  if (loading) {
    return (
      <div className="p-8 flex items-center gap-3 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading model settings…</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
            <Settings2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">Model Settings</h1>
            <p className="text-sm text-muted-foreground">
              Select AI models per pipeline stage — saved to database, not .env
            </p>
          </div>
        </div>

        <Button
          onClick={handleSave}
          disabled={!isDirty || saveState === "saving"}
          className="gap-2 min-w-28"
        >
          {saveState === "saving" && <Loader2 className="h-4 w-4 animate-spin" />}
          {saveState === "saved"  && <CheckCircle2 className="h-4 w-4" />}
          {saveState === "error"  && <AlertCircle className="h-4 w-4" />}
          {saveState === "idle"   && <Save className="h-4 w-4" />}
          {saveState === "saving" ? "Saving…"
            : saveState === "saved"  ? "Saved"
            : saveState === "error"  ? "Failed"
            : "Save Changes"}
        </Button>
      </div>

      {/* Provider filter */}
      {allProviders.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground font-medium shrink-0">Provider:</span>
          <button
            type="button"
            onClick={() => setSelectedProvider("all")}
            className={cn(
              "px-3 py-1 rounded-full text-xs font-medium border transition-colors",
              selectedProvider === "all"
                ? "bg-foreground text-background border-foreground"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            )}
          >
            All
          </button>
          {allProviders.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setSelectedProvider(p)}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium border transition-colors",
                selectedProvider === p
                  ? "bg-foreground text-background border-foreground"
                  : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* Feature flags section */}
      {featureRows.length > 0 && (
        <section className="rounded-xl border overflow-hidden">
          <div className="px-5 py-4 bg-muted/30 border-b flex items-start gap-3">
            <ToggleLeft className="h-5 w-5 mt-0.5 shrink-0 text-orange-500" />
            <div>
              <p className="text-sm font-semibold">Pipeline Features</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Enable or disable optional pipeline stages
              </p>
            </div>
          </div>
          <div className="divide-y">
            {featureRows.map((config) => {
              const enabled = draft[config.key] === "true";
              return (
                <div key={config.key} className="px-5 py-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">{config.label}</p>
                      <Badge
                        variant={enabled ? "default" : "secondary"}
                        className="text-[10px] px-1.5 py-0"
                      >
                        {enabled ? "ON" : "OFF"}
                      </Badge>
                    </div>
                    {config.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {config.description}
                      </p>
                    )}
                    <code className="text-[10px] text-muted-foreground/60 font-mono">
                      {config.key}
                    </code>
                  </div>
                  <FeatureToggle
                    enabled={enabled}
                    onChange={(v) =>
                      setDraft((prev) => ({ ...prev, [config.key]: String(v) }))
                    }
                  />
                  {draft[config.key] !== config.value && (
                    <div className="h-2 w-2 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Model sections */}
      {categoryOrder.map((cat) => {
        const rows = grouped[cat];
        if (!rows?.length) return null;
        const meta = CATEGORY_META[cat];
        const Icon = meta.icon;

        return (
          <section key={cat} className="rounded-xl border overflow-hidden">
            <div className="px-5 py-4 bg-muted/30 border-b flex items-start gap-3">
              <Icon className={cn("h-5 w-5 mt-0.5 shrink-0", meta.color)} />
              <div>
                <p className="text-sm font-semibold">{meta.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{meta.description}</p>
              </div>
            </div>

            <div className="divide-y">
              {rows.map((config) => {
                const options = (modelOptions[cat] ?? []).filter(
                  (m) => m.enabled && (selectedProvider === "all" || m.provider === selectedProvider)
                );
                const current = draft[config.key] ?? config.value;
                const isDisabled = disabledByFeature.has(config.key);

                return (
                  <div
                    key={config.key}
                    className={cn(
                      "px-5 py-4 flex items-center gap-4 transition-opacity",
                      isDisabled && "opacity-40 pointer-events-none"
                    )}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium">{config.label}</p>
                        {isDisabled && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 gap-1">
                            <Zap className="h-2.5 w-2.5" />
                            Feature off
                          </Badge>
                        )}
                      </div>
                      {config.description && (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">
                          {config.description}
                        </p>
                      )}
                      <code className="text-[10px] text-muted-foreground/60 font-mono">
                        {config.key}
                      </code>
                    </div>

                    {options.length === 0 ? (
                      <div className="w-64 h-8 flex items-center px-2.5 rounded-lg border border-dashed border-border text-xs text-muted-foreground gap-2">
                        <span className="truncate">No models for this provider</span>
                        {current && (
                          <code className="ml-auto text-[10px] text-muted-foreground/50 font-mono truncate max-w-24" title={current}>
                            {current}
                          </code>
                        )}
                      </div>
                    ) : (
                    <Select
                      value={current}
                      onValueChange={(val) =>
                        setDraft((prev) => ({ ...prev, [config.key]: val }))
                      }
                    >
                      <SelectTrigger className="w-64">
                        <SelectValue placeholder="Select model…" />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((opt) => (
                          <SelectItem key={opt.id} value={opt.name}>
                            <span className="flex items-center gap-2">
                              {opt.label}
                              {opt.tag && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] px-1.5 py-0 font-normal"
                                >
                                  {opt.tag}
                                </Badge>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    )}

                    {!isDisabled && draft[config.key] !== config.value && (
                      <div className="h-2 w-2 rounded-full bg-amber-400 shrink-0" title="Unsaved change" />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {isDirty && (
        <p className="text-xs text-muted-foreground text-center">
          Unsaved changes — click Save Changes to apply
        </p>
      )}
    </div>
  );
}
