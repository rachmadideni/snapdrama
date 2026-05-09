"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  ImageIcon, ChevronDown, Plus, SlidersHorizontal,
  ArrowUp, RefreshCw, Grid3x3, Clapperboard, Check, MonitorSmartphone,
} from "lucide-react";

// ── Data ─────────────────────────────────────────────────────────────────────

const TYPE_OPTIONS = [
  { id: "portrait", label: "Portrait",   Icon: ImageIcon,    desc: "Single character portrait" },
  { id: "grid",     label: "Grid",       Icon: Grid3x3,      desc: "9-frame reference sheet" },
  { id: "scene",    label: "Scene",      Icon: Clapperboard, desc: "In-story scene image" },
] as const;

const MODEL_OPTIONS = [
  { id: "seedream-4-0",  label: "Seedream 4.0",  tag: "T2I",  desc: "High-quality text-to-image" },
  { id: "seededit-3-0",  label: "SeedEdit 3.0",  tag: "I2I",  desc: "Reference-guided editing" },
  { id: "seedream-lite", label: "Seedream Lite",  tag: "Fast", desc: "Low-latency generation" },
] as const;

const QUALITY_OPTIONS = ["2K", "HD", "4K"] as const;

const ASPECT_RATIOS = [
  { id: "auto",  label: "Auto", w: 0,    h: 0    },
  { id: "16:9",  label: "16:9", w: 18,   h: 10.1 },
  { id: "3:2",   label: "3:2",  w: 18,   h: 12   },
  { id: "4:3",   label: "4:3",  w: 18,   h: 13.5 },
  { id: "1:1",   label: "1:1",  w: 14,   h: 14   },
  { id: "3:4",   label: "3:4",  w: 13.5, h: 18   },
  { id: "2:3",   label: "2:3",  w: 12,   h: 18   },
  { id: "9:16",  label: "9:16", w: 10.1, h: 18   },
] as const;

const SUGGESTIONS = [
  { emoji: "✨", label: "Cinematic villain in silk robe" },
  { emoji: "👸", label: "Elegant CEO, power suit, cold gaze" },
  { emoji: "🗡️", label: "Brooding male lead, sharp jaw, dark hair" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function usePopup() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);
  return { open, setOpen, ref };
}

function AspectIcon({ w, h, selected }: { w: number; h: number; selected: boolean }) {
  const color = selected ? "#374151" : "#9ca3af"; // gray-700 or gray-400
  return (
    <svg viewBox="0 0 22 22" className="w-6 h-6">
      <rect
        x={(22 - w) / 2} y={(22 - h) / 2}
        width={w} height={h}
        rx="1.5" ry="1.5"
        fill="none" stroke={color} strokeWidth="1.5"
      />
    </svg>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CharactersPage() {
  const [prompt, setPrompt]           = useState("");
  const [selectedType, setSelectedType]   = useState<typeof TYPE_OPTIONS[number]>(TYPE_OPTIONS[0]);
  const [selectedModel, setSelectedModel] = useState<typeof MODEL_OPTIONS[number]>(MODEL_OPTIONS[0]);
  const [selectedQuality, setSelectedQuality] = useState<typeof QUALITY_OPTIONS[number]>("2K");
  const [selectedAspect, setSelectedAspect]   = useState("auto");

  const typePopup    = usePopup();
  const settingsPopup = usePopup();
  const modelSubPopup  = usePopup();
  const qualitySubPopup = usePopup();

  const closeAll = () => {
    typePopup.setOpen(false);
    settingsPopup.setOpen(false);
  };

  const handleSuggestion = useCallback((label: string) => setPrompt(label), []);

  return (
    <div className="flex-1 min-h-full flex flex-col items-center justify-center bg-[#f4f4f5] px-4 py-16">

      {/* ── Input card ─────────────────────────────────────────────── */}
      <div className="w-full max-w-2xl">
        <div className="bg-white rounded-2xl shadow-lg overflow-visible">

          {/* Textarea */}
          <textarea
            className="w-full resize-none px-5 pt-5 pb-3 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none rounded-t-2xl min-h-[110px]"
            placeholder={'Describe your character (e.g., "cinematic Monkey King")'}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />

          {/* Toolbar */}
          <div className="flex items-center gap-1 px-4 py-3 border-t border-gray-100">

            {/* + attach */}
            <button className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
              <Plus className="h-4 w-4" />
            </button>

            <div className="w-px h-4 bg-gray-200 mx-1" />

            {/* Type selector */}
            <div className="relative" ref={typePopup.ref}>
              <button
                onClick={() => { typePopup.setOpen((o) => !o); settingsPopup.setOpen(false); }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-gray-100 text-sm font-medium text-gray-700 transition-colors"
              >
                <selectedType.Icon className="h-4 w-4 text-gray-500" />
                <span>{selectedType.label}</span>
                <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform ${typePopup.open ? "rotate-180" : ""}`} />
              </button>

              {typePopup.open && (
                <div className="absolute top-full left-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-50">
                  <p className="px-3 py-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Generation type</p>
                  {TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => { setSelectedType(opt); typePopup.setOpen(false); }}
                      className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 text-left transition-colors"
                    >
                      <opt.Icon className="h-4 w-4 text-gray-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800">{opt.label}</p>
                        <p className="text-xs text-gray-400 truncate">{opt.desc}</p>
                      </div>
                      {selectedType.id === opt.id && <Check className="h-3.5 w-3.5 text-gray-500 shrink-0" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="w-px h-4 bg-gray-200 mx-1" />

            {/* Settings pill — teal, opens big popup */}
            <div className="relative" ref={settingsPopup.ref}>
              <button
                onClick={() => { settingsPopup.setOpen((o) => !o); typePopup.setOpen(false); }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium text-gray-700 transition-colors ${settingsPopup.open ? "bg-gray-100" : "hover:bg-gray-100"}`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-gray-500" />
                <span>{selectedModel.label}</span>
                <span className="text-gray-300 mx-0.5">|</span>
                <span>{selectedAspect}</span>
                <span className="text-gray-300 mx-0.5">|</span>
                <span>{selectedQuality}</span>
              </button>

              {/* ── Settings popup ───────────────────────────────────── */}
              {settingsPopup.open && (
                <div className="absolute top-full left-0 mt-2 w-[460px] bg-white rounded-2xl shadow-2xl border border-gray-100 p-4 z-50">

                  {/* Model and quality */}
                  <p className="text-xs text-gray-400 mb-2">Model and quality</p>
                  <div className="flex gap-2 mb-4">

                    {/* Model sub-selector */}
                    <div className="relative flex-1" ref={modelSubPopup.ref}>
                      <button
                        onClick={() => { modelSubPopup.setOpen((o) => !o); qualitySubPopup.setOpen(false); }}
                        className="w-full flex items-center justify-between px-4 py-3 bg-gray-100 hover:bg-gray-150 rounded-xl text-sm font-semibold text-gray-800 transition-colors"
                      >
                        <span>{selectedModel.label}</span>
                        <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${modelSubPopup.open ? "rotate-180" : ""}`} />
                      </button>
                      {modelSubPopup.open && (
                        <div className="absolute top-full left-0 mt-1 w-full bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50">
                          {MODEL_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              onClick={() => { setSelectedModel(opt); modelSubPopup.setOpen(false); }}
                              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-left transition-colors"
                            >
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-medium text-gray-800">{opt.label}</span>
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{opt.tag}</span>
                                </div>
                                <p className="text-xs text-gray-400">{opt.desc}</p>
                              </div>
                              {selectedModel.id === opt.id && <Check className="h-3.5 w-3.5 text-gray-500 shrink-0" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Quality sub-selector */}
                    <div className="relative w-32" ref={qualitySubPopup.ref}>
                      <button
                        onClick={() => { qualitySubPopup.setOpen((o) => !o); modelSubPopup.setOpen(false); }}
                        className="w-full flex items-center justify-between px-4 py-3 bg-gray-100 hover:bg-gray-150 rounded-xl text-sm font-semibold text-gray-800 transition-colors"
                      >
                        <span>{selectedQuality}</span>
                        <ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${qualitySubPopup.open ? "rotate-180" : ""}`} />
                      </button>
                      {qualitySubPopup.open && (
                        <div className="absolute top-full right-0 mt-1 w-full bg-white rounded-xl shadow-xl border border-gray-100 py-1 z-50">
                          {QUALITY_OPTIONS.map((q) => (
                            <button
                              key={q}
                              onClick={() => { setSelectedQuality(q); qualitySubPopup.setOpen(false); }}
                              className="w-full flex items-center justify-between px-3 py-2 hover:bg-gray-50 text-sm text-gray-800 transition-colors"
                            >
                              {q}
                              {selectedQuality === q && <Check className="h-3.5 w-3.5 text-gray-500" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Aspect ratio */}
                  <p className="text-xs text-gray-400 mb-2">Aspect ratio</p>
                  <div className="bg-gray-100 rounded-xl p-2">
                    <div className="flex items-center gap-1">
                      {ASPECT_RATIOS.map((ar) => (
                        <button
                          key={ar.id}
                          onClick={() => setSelectedAspect(ar.id)}
                          className={`flex flex-col items-center gap-1 px-2 py-2 rounded-lg flex-1 transition-colors ${
                            selectedAspect === ar.id
                              ? "bg-white shadow-sm"
                              : "hover:bg-white/60"
                          }`}
                        >
                          {ar.id === "auto"
                            ? <MonitorSmartphone className={`h-5 w-5 ${selectedAspect === "auto" ? "text-gray-700" : "text-gray-400"}`} />
                            : <AspectIcon w={ar.w} h={ar.h} selected={selectedAspect === ar.id} />
                          }
                          <span className={`text-[10px] font-medium leading-none ${selectedAspect === ar.id ? "text-gray-700" : "text-gray-500"}`}>
                            {ar.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Submit button */}
            <div className="flex-1" />
            <button
              disabled={!prompt.trim()}
              className="h-9 w-9 rounded-full bg-gray-200 hover:bg-gray-900 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors group"
            >
              <ArrowUp className="h-4 w-4 text-gray-600 group-hover:text-white transition-colors" />
            </button>
          </div>
        </div>

        {/* ── Suggestion chips ──────────────────────────────────────── */}
        <div className="flex items-center gap-2.5 mt-4 flex-wrap">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              onClick={() => handleSuggestion(s.label)}
              className="flex items-center gap-2 px-4 py-2 bg-white rounded-full text-sm text-gray-700 hover:bg-gray-50 shadow-sm hover:shadow-md transition-all border border-gray-200"
            >
              <span>{s.emoji}</span>
              <span>{s.label}</span>
            </button>
          ))}
          <button className="h-9 w-9 flex items-center justify-center bg-white rounded-full shadow-sm hover:bg-gray-50 hover:shadow-md transition-all border border-gray-200">
            <RefreshCw className="h-3.5 w-3.5 text-gray-500" />
          </button>
        </div>
      </div>
    </div>
  );
}
