"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

// ── Collapsible JSON tree ─────────────────────────────────────────────────────

function JsonValue({ value }: { value: unknown }) {
  if (value === null) return <span className="text-zinc-400">null</span>;
  if (typeof value === "boolean") return <span className="text-purple-500">{String(value)}</span>;
  if (typeof value === "number") return <span className="text-blue-500">{value}</span>;
  if (typeof value === "string") {
    const display = value.length > 80 ? value.slice(0, 80) + "…" : value;
    return <span className="text-emerald-600 dark:text-emerald-400">"{display}"</span>;
  }
  return <span>{String(value)}</span>;
}

function JsonNode({ k, value, depth }: { k?: string; value: unknown; depth: number }) {
  const isObject = value !== null && typeof value === "object";
  const isArray = Array.isArray(value);
  // Auto-collapse: arrays/objects at depth > 0 start collapsed
  const [collapsed, setCollapsed] = useState(depth > 0);

  const toggle = () => setCollapsed((c) => !c);

  if (!isObject) {
    return (
      <div className="flex items-start gap-1 py-0.5 text-xs font-mono leading-5">
        {k !== undefined && (
          <span className="text-sky-600 dark:text-sky-400 shrink-0">"{k}"<span className="text-zinc-400">: </span></span>
        )}
        <JsonValue value={value} />
      </div>
    );
  }

  const entries = isArray
    ? (value as unknown[]).map((v, i) => [String(i), v] as [string, unknown])
    : Object.entries(value as Record<string, unknown>);
  const count = entries.length;
  const open = isArray ? "[" : "{";
  const close = isArray ? "]" : "}";
  const summary = isArray ? `${count} item${count !== 1 ? "s" : ""}` : `${count} key${count !== 1 ? "s" : ""}`;

  return (
    <div className="py-0.5 text-xs font-mono leading-5">
      <div className="flex items-center gap-1 cursor-pointer select-none" onClick={toggle}>
        {k !== undefined && (
          <span className="text-sky-600 dark:text-sky-400 shrink-0">"{k}"<span className="text-zinc-400">: </span></span>
        )}
        <span className="text-zinc-500">{open}</span>
        {collapsed ? (
          <>
            <span className="text-zinc-400 italic text-[11px]">{summary}</span>
            <span className="text-zinc-500">{close}</span>
            <span className="ml-1 text-[10px] text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-1 rounded">▶</span>
          </>
        ) : (
          <span className="ml-1 text-[10px] text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-1 rounded">▼</span>
        )}
      </div>
      {!collapsed && (
        <>
          <div className="ml-4 border-l border-zinc-200 dark:border-zinc-700 pl-2">
            {entries.map(([ek, ev]) => (
              <JsonNode key={ek} k={isArray ? undefined : ek} value={ev} depth={depth + 1} />
            ))}
          </div>
          <span className="text-zinc-500">{close}</span>
        </>
      )}
    </div>
  );
}

function JsonTree({ parsed }: { parsed: unknown }) {
  return (
    <div className="overflow-auto max-h-64 rounded-md bg-zinc-50 dark:bg-zinc-900 border px-3 py-2">
      <JsonNode value={parsed} depth={0} />
    </div>
  );
}

// ── Public component ──────────────────────────────────────────────────────────

interface JsonEditorProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
}

export function JsonEditor({ value, onChange, placeholder, rows = 8, className }: JsonEditorProps) {
  const [mode, setMode] = useState<"raw" | "tree">("raw");
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<unknown>(null);

  const tryParse = useCallback((raw: string) => {
    if (!raw.trim()) {
      setParsed(null);
      setParseError(null);
      setMode("raw");
      return;
    }
    try {
      const p = JSON.parse(raw);
      setParsed(p);
      setParseError(null);
      setMode("tree");
    } catch (e) {
      setParseError((e as Error).message);
      setMode("raw");
    }
  }, []);

  const handleChange = (v: string) => {
    onChange(v);
    // Don't auto-switch to tree while typing — wait for blur
    if (!v.trim()) {
      setParsed(null);
      setParseError(null);
      setMode("raw");
    }
  };

  const handleBlur = () => tryParse(value);

  const handleEditRaw = () => setMode("raw");

  return (
    <div className={`space-y-1 ${className ?? ""}`}>
      {mode === "raw" ? (
        <Textarea
          rows={rows}
          placeholder={placeholder}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          onPaste={(e) => {
            // Auto-parse on paste after a tick (value not yet updated)
            setTimeout(() => tryParse(e.currentTarget.value), 0);
          }}
          className="font-mono text-xs resize-y"
        />
      ) : (
        <div className="space-y-1">
          <JsonTree parsed={parsed} />
          <button
            type="button"
            onClick={handleEditRaw}
            className="text-[11px] text-zinc-400 hover:text-zinc-600 underline underline-offset-2"
          >
            Edit raw JSON
          </button>
        </div>
      )}
      {parseError && mode === "raw" && value.trim() && (
        <p className="text-[11px] text-destructive font-mono">{parseError}</p>
      )}
    </div>
  );
}
