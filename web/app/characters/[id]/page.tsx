"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, User2, Loader2, Pencil, Wand2, X, ZoomIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Character } from "@/lib/db/schema";

// ── Label maps ────────────────────────────────────────────────────────────────

const TROPE_LABEL: Record<string, string> = {
  "ceo": "CEO · 霸道总裁", "cinderella": "Cinderella · 灰姑娘",
  "pure-lead": "Pure Lead · 白月光", "avenger": "Avenger · 复仇者",
  "black-belly": "Black Belly · 腹黑", "strong-female": "Strong Female · 女强人",
  "pitiful-lead": "Pitiful Lead · 小可怜", "femme-fatale": "Femme Fatale · 蛇蝎美人",
  "second-male": "Second Male · 备胎男二", "scheming-rival": "Scheming Rival · 心机女配",
};

const EMOTIONAL_LABEL: Record<string, string> = {
  cold: "Cold · 冷漠", warm: "Warm · 温柔", tsundere: "Tsundere · 傲娇",
  fierce: "Fierce · 强势", cheerful: "Cheerful · 活泼", scheming: "Scheming · 心机",
};

const SOCIAL_LABEL: Record<string, string> = {
  "ceo-executive": "CEO / Executive · 集团总裁", "wealthy-heir": "Wealthy Heir · 豪门千金",
  "celebrity": "Celebrity · 明星", "middle-class": "Middle Class · 普通人",
  "commoner": "Commoner · 草根", "ancient-nobility": "Ancient Nobility · 古代贵族",
};

// ── Helper components ─────────────────────────────────────────────────────────

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="border-b pb-2">
        <p className="text-sm font-semibold">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, value, hint }: { label: string; value?: string | null; hint?: string }) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
      {hint && <p className="text-[10px] text-muted-foreground/60">{hint}</p>}
      <p className="text-sm leading-relaxed">{value}</p>
    </div>
  );
}

function ChipField({ label, value, map }: { label: string; value?: string | null; map?: Record<string, string> }) {
  if (!value) return null;
  const display = map?.[value] ?? value.replace(/-/g, " ");
  return (
    <div className="flex items-center gap-2">
      <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wide w-28 shrink-0">{label}</p>
      <Badge variant="outline" className="text-xs capitalize">{display}</Badge>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CharacterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError]     = useState<string | null>(null);
  const [lightbox, setLightbox]     = useState(false);

  const { data: character, isLoading } = useQuery({
    queryKey: ["character", id],
    queryFn: async () => {
      const res = await fetch(`/api/characters/${id}`);
      if (!res.ok) throw new Error("Character not found");
      return res.json() as Promise<Character>;
    },
  });

  async function handleGeneratePortrait() {
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch(`/api/characters/${id}/generate-portrait`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setGenError(err.error ?? "Generation failed");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["character", id] });
    } catch {
      setGenError("Network error during generation.");
    } finally {
      setGenerating(false);
    }
  }

  if (isLoading) {
    return (
      <div className="p-8 flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading…</span>
      </div>
    );
  }

  if (!character) {
    return (
      <div className="p-8 text-sm text-muted-foreground">Character not found.</div>
    );
  }

  return (
    <div className="p-6 max-w-3xl space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-semibold">{character.name}</h1>
            {character.signatureConflict && (
              <p className="text-sm text-muted-foreground mt-1 italic">&ldquo;{character.signatureConflict}&rdquo;</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            disabled={generating || !character?.appearancePrompt}
            title={!character?.appearancePrompt ? "Fill Visual Anchor fields first" : undefined}
            onClick={handleGeneratePortrait}
          >
            {generating
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <Wand2 className="h-3.5 w-3.5" />}
            {generating ? "Generating…" : "Generate Portrait"}
          </Button>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => router.push(`/characters/${id}/edit`)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        </div>
      </div>

      {genError && (
        <p className="text-sm text-destructive">{genError}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-8">
        {/* Portrait / Reference Image */}
        <div className="space-y-3">
          <div
            className={cn(
              "aspect-[3/4] rounded-xl border bg-muted/50 overflow-hidden flex items-center justify-center relative group",
              (character.portraitUrl || character.referenceImageUrl) && "cursor-zoom-in"
            )}
            onClick={() => (character.portraitUrl || character.referenceImageUrl) && setLightbox(true)}
          >
            {character.portraitUrl || character.referenceImageUrl ? (
              <>
                <img
                  src={character.portraitUrl ?? character.referenceImageUrl!}
                  alt={character.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                  <ZoomIn className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow" />
                </div>
              </>
            ) : (
              <User2 className="h-12 w-12 text-muted-foreground/20" />
            )}
          </div>
          {character.referenceImageUrl && !character.portraitUrl && (
            <p className="text-[10px] text-muted-foreground text-center">Reference image · no portrait yet</p>
          )}
          {character.appearancePrompt && (
            <div className="rounded-lg bg-muted/40 p-3">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1">Appearance Prompt</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{character.appearancePrompt}</p>
            </div>
          )}
        </div>

        {/* Consistency Sheet */}
        <div className="space-y-8">

          {/* Section 1: Identity */}
          <Section title="Identity" subtitle="剧情定位">
            <div className="space-y-2">
              <ChipField label="Trope"    value={character.characterTrope} map={TROPE_LABEL} />
              <ChipField label="Emotion"  value={character.emotionalType}  map={EMOTIONAL_LABEL} />
              <ChipField label="Gender"   value={character.gender} />
              <ChipField label="Age"      value={character.ageRange} />
              <ChipField label="Ethnicity" value={character.ethnicity} />
              <ChipField label="Class"    value={character.socialClass}    map={SOCIAL_LABEL} />
            </div>
            {character.description && (
              <p className="text-sm text-muted-foreground leading-relaxed pt-1">{character.description}</p>
            )}
            {(character.personalityTags as string[] | null)?.length ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(character.personalityTags as string[]).map((t) => (
                  <Badge key={t} variant="secondary" className="text-xs">{t}</Badge>
                ))}
              </div>
            ) : null}
          </Section>

          {/* Section 2: Visual Anchor */}
          <Section title="Visual Anchor" subtitle="视觉锚点 — Fixed traits used in every image prompt">
            <Field label="Face"           value={character.faceDescription} />
            <Field label="Hair"           value={character.hairDescription} />
            <Field label="Signature Outfit" value={character.signatureOutfit} />
            <Field label="Color Palette"  value={character.colorPalette} />
          </Section>

          {/* Section 3: Expression Signature */}
          <Section title="Expression Signature" subtitle="标志性表情">
            <Field label="Default Expression"  value={character.defaultExpression} />
            <Field label="Signature Emotion"   value={character.signatureEmotion} />
            <Field label="Shot Style"          value={character.shotStyle} />
          </Section>

          {/* Section 4: Behavioral Signature */}
          <Section title="Behavioral Signature" subtitle="行为标志">
            <Field label="Recurring Gesture" value={character.recurringGesture} />
            <Field label="Speech Pattern"    value={character.speechPattern} />
          </Section>

          {/* Section 5: Narrative Anchor */}
          <Section title="Narrative Anchor" subtitle="叙事锚点">
            <Field label="Core Wound"         value={character.coreWound} />
            <Field label="Signature Conflict" value={character.signatureConflict} />
          </Section>

        </div>
      </div>

      {/* Lightbox */}
      {lightbox && (character.portraitUrl || character.referenceImageUrl) && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(false)}
        >
          <button
            className="absolute top-4 right-4 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            onClick={() => setLightbox(false)}
          >
            <X className="h-4 w-4 text-white" />
          </button>
          <img
            src={character.portraitUrl ?? character.referenceImageUrl!}
            alt={character.name}
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
