"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createColumnHelper,
  flexRender,
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
} from "@tanstack/react-table";
import type {
  SortingState,
  VisibilityState,
  PaginationState,
  ColumnFiltersState,
  FilterFn,
} from "@tanstack/react-table";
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
  RefreshCw,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

// Keys that are hidden when a feature is disabled
const FEATURE_GUARDS: Record<string, string[]> = {
  CRITIC_ENABLED: ["LLM_SCORING_MODEL"],
};

const CATEGORY_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string; description: string }
> = {
  llm:   { label: "Script / LLM",     icon: Brain,       color: "text-violet-500", description: "Seed language models for arc, script, and critic stages" },
  image: { label: "Image Generation",  icon: Image,       color: "text-blue-500",   description: "SeedDream / SeedEdit for scene and character image generation" },
  video: { label: "Video Generation",  icon: Video,       color: "text-emerald-500",description: "Seedance for clip generation from scene images" },
  audio: { label: "Voice / Audio",     icon: Volume2,     color: "text-amber-500",  description: "TTS model for character voice synthesis" },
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

type ProviderModelRow = {
  id: string;
  name: string;
  label: string;
  category: string;
  tag: string | null;
  enabled: boolean;
  domain: string | null;
  bpStatus: string | null;
  taskTypes: string[] | null;
  inputModalities: string[] | null;
  outputModalities: string[] | null;
  structuredOutputs: boolean | null;
  functionCalling: boolean | null;
  contextWindow: number | null;
  providerSlug: string;
  providerName: string;
};

// ── Provider Models (TanStack Query) ─────────────────────────────────────────

const providerModelKeys = {
  all: ["provider-models"] as const,
};

function useProviderModels() {
  return useQuery({
    queryKey: providerModelKeys.all,
    queryFn: async () => {
      const res = await fetch("/api/admin/provider-models");
      if (!res.ok) throw new Error("Failed to fetch provider models");
      return res.json() as Promise<{ models: ProviderModelRow[] }>;
    },
  });
}

function useSyncModels() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/sync-models", { method: "POST" });
      if (!res.ok) throw new Error("Sync failed");
      return res.json() as Promise<{ synced: number }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: providerModelKeys.all });
    },
  });
}

function useToggleProviderModel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const res = await fetch(`/api/admin/provider-models/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error("Toggle failed");
      return res.json();
    },
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: providerModelKeys.all });
      const prev = queryClient.getQueryData(providerModelKeys.all);
      queryClient.setQueryData(providerModelKeys.all, (old: { models: ProviderModelRow[] } | undefined) => {
        if (!old) return old;
        return { models: old.models.map((m) => m.id === id ? { ...m, enabled } : m) };
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      queryClient.setQueryData(providerModelKeys.all, ctx?.prev);
    },
  });
}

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
  const [draft, setDraft]               = useState<Record<string, string>>({});
  const [loading, setLoading]           = useState(true);
  const [saveState, setSaveState]       = useState<SaveState>("idle");
  const [selectedProvider, setSelectedProvider] = useState<string>("all");
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>(
    () => Object.fromEntries(["llm", "image", "video", "audio"].map((cat) => [cat, true]))
  );

  const { data: providerModelsData, isLoading: isLoadingProviderModels } = useProviderModels();
  const syncMutation   = useSyncModels();
  const toggleMutation = useToggleProviderModel();
  const providerModelRows = providerModelsData?.models ?? [];

  // ── TanStack Table ──────────────────────────────────────────────────────────
  const [sorting, setSorting]               = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter]     = useState("");
  const [columnFilters, setColumnFilters]   = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({ taskTypes: false, features: false });
  const [pagination, setPagination]         = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });

  const bpStatusFilterFn: FilterFn<ProviderModelRow> = (row, _columnId, filterValue) => {
    if (!filterValue || filterValue === "all") return true;
    if (filterValue === "active") return row.original.bpStatus == null;
    return row.original.bpStatus === filterValue;
  };

  const columnHelper = useMemo(() => createColumnHelper<ProviderModelRow>(), []);

  const catalogColumns = useMemo(() => [
    columnHelper.accessor("name", {
      header: "Model ID",
      cell: (info) => (
        <span className="font-mono truncate max-w-[180px] block" title={info.getValue()}>
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor("label", {
      header: "Label",
      cell: (info) => (
        <span className="text-muted-foreground truncate max-w-[140px] block" title={info.getValue()}>
          {info.getValue()}
        </span>
      ),
    }),
    columnHelper.accessor("domain", {
      header: "Domain",
      cell: (info) =>
        info.getValue() ? (
          <Badge variant="outline" className="text-[10px] h-4 px-1.5 font-normal">
            {info.getValue()}
          </Badge>
        ) : null,
    }),
    columnHelper.accessor("taskTypes", {
      header: "Task Types",
      enableSorting: false,
      cell: (info) => {
        const types = info.getValue() ?? [];
        return (
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {types.slice(0, 2).map((t) => (
              <span key={t} className="inline-block px-1.5 rounded bg-muted text-muted-foreground text-[10px]">
                {t}
              </span>
            ))}
            {types.length > 2 && (
              <span className="text-[10px] text-muted-foreground/60">+{types.length - 2}</span>
            )}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "modalities",
      header: "Modalities",
      enableSorting: false,
      cell: ({ row }) => {
        const m = row.original;
        return (
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <span>{(m.inputModalities ?? []).join(", ") || "—"}</span>
            {m.outputModalities?.length ? (
              <>
                <span className="text-muted-foreground/40">→</span>
                <span>{m.outputModalities.join(", ")}</span>
              </>
            ) : null}
          </div>
        );
      },
    }),
    columnHelper.display({
      id: "features",
      header: "Features",
      enableSorting: false,
      cell: ({ row }) => {
        const m = row.original;
        return (
          <div className="flex items-center gap-1.5">
            <span
              title="Structured Outputs"
              className={cn(
                "text-[10px] font-mono px-1 rounded",
                m.structuredOutputs === true
                  ? "bg-emerald-500/10 text-emerald-500"
                  : "bg-muted text-muted-foreground/40"
              )}
            >
              {"{}"}
            </span>
            <span
              title="Function Calling"
              className={cn(
                "text-[10px] px-1 rounded",
                m.functionCalling === true
                  ? "bg-blue-500/10 text-blue-500"
                  : "bg-muted text-muted-foreground/40"
              )}
            >
              fn
            </span>
          </div>
        );
      },
    }),
    columnHelper.accessor("contextWindow", {
      header: "Context",
      cell: (info) => {
        const v = info.getValue();
        if (!v) return <span className="text-muted-foreground">—</span>;
        return (
          <span className="text-muted-foreground tabular-nums">
            {v >= 1_000_000 ? `${(v / 1_000_000).toFixed(0)}M` : `${Math.round(v / 1024)}K`}
          </span>
        );
      },
    }),
    columnHelper.accessor("bpStatus", {
      header: "BP Status",
      filterFn: bpStatusFilterFn,
      cell: (info) => {
        const s = info.getValue();
        if (s === "Retiring")
          return <Badge variant="outline" className="text-[10px] h-4 px-1.5 text-amber-500 border-amber-500/30">Retiring</Badge>;
        if (s === "Shutdown")
          return <Badge variant="outline" className="text-[10px] h-4 px-1.5 text-red-500 border-red-500/30">Shutdown</Badge>;
        return null;
      },
    }),
    columnHelper.accessor("enabled", {
      header: "Status",
      cell: (info) => (
        <Badge variant={info.getValue() ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
          {info.getValue() ? "On" : "Off"}
        </Badge>
      ),
    }),
    columnHelper.display({
      id: "action",
      header: "Action",
      enableHiding: false,
      enableSorting: false,
      cell: ({ row }) => {
        const m = row.original;
        const isPending = toggleMutation.isPending && toggleMutation.variables?.id === m.id;
        const isLocked = m.bpStatus === "Retiring" || m.bpStatus === "Shutdown";
        return (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-[11px] px-2"
            disabled={isPending || isLocked}
            title={isLocked ? `Disabled — model is ${m.bpStatus}` : undefined}
            onClick={() => toggleMutation.mutate({ id: m.id, enabled: !m.enabled })}
          >
            {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : m.enabled ? "Disable" : "Enable"}
          </Button>
        );
      },
    }),
  ], [columnHelper, toggleMutation]);

  const catalogData = useMemo(() => providerModelRows, [providerModelRows]);

  const table = useReactTable({
    data: catalogData,
    columns: catalogColumns,
    state: { sorting, globalFilter, columnFilters, columnVisibility, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => row.id,
    globalFilterFn: "includesString",
    autoResetPageIndex: true,
  });

  useEffect(() => {
    fetch("/api/settings/models")
      .then((r) => r.json())
      .then(({ configs }) => {
        setConfigs(configs as ModelConfig[]);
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

  // Per-category domain allowlist (null = no domain filter)
  const CATEGORY_DOMAIN: Record<string, string[] | null> = {
    llm:   ["LLM", "VLM"],   // VLM models (seed-2-0) also support TextGeneration
    image: null,
    video: null,
    audio: null,
  };

  // Per-config-key model filter
  const CONFIG_KEY_FILTER: Record<string, (m: ProviderModelRow) => boolean> = {
    IMAGE_I2I_MODEL: (m) => (m.taskTypes as string[] | null ?? []).includes("ImageToImage"),
  };

  // Model options from provider_models (enabled only), grouped by category
  const modelOptions = useMemo(() => {
    const enabled = providerModelRows.filter((m) => {
      if (!m.enabled) return false;
      const domainFilter = CATEGORY_DOMAIN[m.category];
      if (domainFilter && (!m.domain || !domainFilter.includes(m.domain))) return false;
      return true;
    });
    return enabled.reduce<Record<string, ProviderModelRow[]>>((acc, m) => {
      (acc[m.category] ??= []).push(m);
      return acc;
    }, {});
  }, [providerModelRows]);

  // Unique providers from enabled provider_models
  const allProviders = useMemo(
    () => Array.from(new Set(providerModelRows.filter((m) => m.enabled).map((m) => m.providerSlug))).sort(),
    [providerModelRows]
  );

  if (loading) {
    return (
      <div className="p-8 flex items-center gap-3 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading model settings…</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center">
          <Settings2 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">Model Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure AI models per pipeline stage and browse the model catalog
          </p>
        </div>
      </div>

      <Tabs defaultValue="settings">
        <TabsList>
          <TabsTrigger value="settings">Model Settings</TabsTrigger>
          <TabsTrigger value="catalog">Model Catalog</TabsTrigger>
        </TabsList>

        {/* ── Tab: Model Settings ───────────────────────────────────────────── */}
        <TabsContent value="settings" className="space-y-6 mt-4">
          {/* Save button */}
          <div className="flex justify-end">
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

          {/* Feature flags */}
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

          {/* Model sections per category */}
          {categoryOrder.map((cat) => {
            const rows = grouped[cat];
            if (!rows?.length) return null;
            const meta = CATEGORY_META[cat];
            const Icon = meta.icon;
            const isCollapsed = collapsedCategories[cat] ?? true;

            return (
              <section key={cat} className="rounded-xl border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCollapsedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                  className="w-full px-5 py-4 bg-muted/30 flex items-center gap-3 hover:bg-muted/50 transition-colors text-left"
                >
                  <Icon className={cn("h-5 w-5 shrink-0", meta.color)} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">{meta.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{meta.description}</p>
                  </div>
                  {isCollapsed
                    ? <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />}
                </button>

                {!isCollapsed && <div className="divide-y border-t">
                  {rows.map((config) => {
                    const keyFilter = CONFIG_KEY_FILTER[config.key];
                    const options = (modelOptions[cat] ?? []).filter(
                      (m) => (selectedProvider === "all" || m.providerSlug === selectedProvider)
                        && (!keyFilter || keyFilter(m))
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
                              setDraft((prev) => ({ ...prev, [config.key]: val ?? "" }))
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
                </div>}
              </section>
            );
          })}

          {isDirty && (
            <p className="text-xs text-muted-foreground text-center">
              Unsaved changes — click Save Changes to apply
            </p>
          )}
        </TabsContent>

        {/* ── Tab: Model Catalog ────────────────────────────────────────────── */}
        <TabsContent value="catalog" className="space-y-3 mt-4">
          {/* Toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            <Input
              placeholder="Search models…"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="h-7 text-xs w-48"
            />

            {/* BP Status filter */}
            <div className="flex items-center rounded-lg border overflow-hidden text-xs">
              {(["all", "active", "Retiring", "Shutdown"] as const).map((val) => {
                const active = (columnFilters.find((f) => f.id === "bpStatus")?.value ?? "all") === val;
                const label = val === "all" ? "All" : val === "active" ? "Active" : val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setColumnFilters(val === "all"
                        ? []
                        : [{ id: "bpStatus", value: val }]
                      )
                    }
                    className={cn(
                      "px-2.5 py-1 border-r last:border-r-0 transition-colors",
                      active
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground transition-colors">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Columns
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {table.getAllLeafColumns()
                  .filter((col) => col.getCanHide())
                  .map((col) => (
                    <DropdownMenuCheckboxItem
                      key={col.id}
                      checked={col.getIsVisible()}
                      onCheckedChange={(v) => col.toggleVisibility(v)}
                      className="text-xs capitalize"
                    >
                      {typeof col.columnDef.header === "string" ? col.columnDef.header : col.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="ml-auto flex items-center gap-2">
              {syncMutation.isSuccess && (
                <Badge variant="secondary" className="text-xs">{syncMutation.data?.synced} synced</Badge>
              )}
              {syncMutation.isError && (
                <Badge variant="destructive" className="text-xs">Sync failed</Badge>
              )}
              <span className="text-xs text-muted-foreground">
                {table.getFilteredRowModel().rows.length} models
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
                className="h-7 gap-1.5 text-xs"
              >
                {syncMutation.isPending
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <RefreshCw className="h-3.5 w-3.5" />}
                Sync from BytePlus
              </Button>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-xl border overflow-hidden">
            {isLoadingProviderModels ? (
              <div className="px-4 py-10 flex items-center justify-center gap-2 text-muted-foreground text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading…
              </div>
            ) : providerModelRows.length === 0 ? (
              <div className="px-4 py-10 text-center text-muted-foreground text-xs">
                No models yet. Click &quot;Sync from BytePlus&quot; to fetch the model catalog.
              </div>
            ) : (
              <table className="w-full text-xs table-fixed">
                <thead>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <tr key={headerGroup.id} className="bg-muted/30 border-b text-muted-foreground">
                      {headerGroup.headers.map((header) => (
                        <th
                          key={header.id}
                          className={cn(
                            "px-3 py-2.5 text-left font-medium",
                            header.column.getCanSort() && "cursor-pointer select-none hover:text-foreground"
                          )}
                          onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                        >
                          <div className="flex items-center gap-1">
                            {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                            {header.column.getIsSorted() === "asc" && <ChevronUp className="h-3 w-3" />}
                            {header.column.getIsSorted() === "desc" && <ChevronDown className="h-3 w-3" />}
                          </div>
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y">
                  {table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/20 transition-colors">
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2">
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

          </div>

          {/* Pagination — outside overflow container */}
          {table.getPageCount() > 1 && (
            <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
              <span>
                Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
                {" "}· {table.getFilteredRowModel().rows.length} total
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost" size="icon" className="h-6 w-6"
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost" size="icon" className="h-6 w-6"
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
