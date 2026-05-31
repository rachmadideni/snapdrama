"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Loader2, X, Upload, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CharacterSchema, type CharacterInput } from "@/lib/schemas";

// ── Option constants ──────────────────────────────────────────────────────────

const TROPE_OPTIONS = [
  { value: "ceo",            label: "CEO",            cn: "霸道总裁" },
  { value: "cinderella",     label: "Cinderella",     cn: "灰姑娘" },
  { value: "pure-lead",      label: "Pure Lead",      cn: "白月光" },
  { value: "avenger",        label: "Avenger",        cn: "复仇者" },
  { value: "black-belly",    label: "Black Belly",    cn: "腹黑" },
  { value: "strong-female",  label: "Strong Female",  cn: "女强人" },
  { value: "pitiful-lead",   label: "Pitiful Lead",   cn: "小可怜" },
  { value: "femme-fatale",   label: "Femme Fatale",   cn: "蛇蝎美人" },
  { value: "second-male",    label: "Second Male",    cn: "备胎男二" },
  { value: "scheming-rival", label: "Scheming Rival", cn: "心机女配" },
] as const;

const EMOTIONAL_OPTIONS = [
  { value: "cold",     label: "Cold",     cn: "冷漠" },
  { value: "warm",     label: "Warm",     cn: "温柔" },
  { value: "tsundere", label: "Tsundere", cn: "傲娇" },
  { value: "fierce",   label: "Fierce",   cn: "强势" },
  { value: "cheerful", label: "Cheerful", cn: "活泼" },
  { value: "scheming", label: "Scheming", cn: "心机" },
] as const;

const GENDER_OPTIONS = [
  { value: "male",   label: "Male" },
  { value: "female", label: "Female" },
  { value: "other",  label: "Other" },
] as const;

const AGE_OPTIONS = [
  { value: "teen",        label: "Teen" },
  { value: "young-adult", label: "Young Adult" },
  { value: "adult",       label: "Adult" },
  { value: "middle-aged", label: "Middle Aged" },
  { value: "elderly",     label: "Elderly" },
] as const;

const ETHNICITY_OPTIONS = [
  { value: "chinese",        label: "Chinese" },
  { value: "korean",         label: "Korean" },
  { value: "japanese",       label: "Japanese" },
  { value: "southeast-asian",label: "Southeast Asian" },
  { value: "south-asian",    label: "South Asian" },
  { value: "western",        label: "Western" },
  { value: "african",        label: "African" },
  { value: "latino",         label: "Latino" },
  { value: "middle-eastern", label: "Middle Eastern" },
  { value: "mixed",          label: "Mixed" },
] as const;

const SOCIAL_OPTIONS = [
  { value: "ceo-executive",   label: "CEO / Executive",  cn: "集团总裁" },
  { value: "wealthy-heir",    label: "Wealthy Heir",     cn: "豪门千金" },
  { value: "celebrity",       label: "Celebrity",        cn: "明星" },
  { value: "middle-class",    label: "Middle Class",     cn: "普通人" },
  { value: "commoner",        label: "Commoner",         cn: "草根" },
  { value: "ancient-nobility",label: "Ancient Nobility", cn: "古代贵族" },
] as const;

// ── Reusable components ───────────────────────────────────────────────────────

function SectionHeader({ number, title, subtitle }: { number: string; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-3 pb-4 border-b">
      <span className="h-6 w-6 rounded-full bg-muted flex items-center justify-center text-[11px] font-bold text-muted-foreground shrink-0 mt-0.5">
        {number}
      </span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

function FieldLabel({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="space-y-0.5">
      <label className="text-xs font-medium text-foreground">{label}</label>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function ChipGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string; cn?: string }[];
  value: T | undefined;
  onChange: (v: T | undefined) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(active ? undefined : opt.value)}
            className={cn(
              "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
              active
                ? "bg-foreground text-background border-foreground"
                : "border-border text-muted-foreground hover:border-foreground hover:text-foreground"
            )}
          >
            {opt.label}
            {"cn" in opt && opt.cn && (
              <span className="ml-1 opacity-50 text-[10px]">{opt.cn}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [input, setInput] = useState("");

  function addTag(tag: string) {
    const t = tag.trim();
    if (t && !value.includes(t)) onChange([...value, t]);
    setInput("");
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(input); } }}
          placeholder="Type a trait and press Enter…"
          className="h-8 text-xs"
        />
        <Button type="button" variant="outline" size="sm" className="h-8 text-xs px-3 shrink-0" onClick={() => addTag(input)}>
          Add
        </Button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-xs gap-1 pl-2 pr-1">
              {tag}
              <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none",
        className
      )}
      {...props}
    />
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function NewCharacterPage() {
  const router = useRouter();
  const [submitting, setSubmitting]   = useState(false);
  const [suggesting, setSuggesting]   = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [refPreview, setRefPreview]   = useState<string | null>(null);
  const [uploading, setUploading]     = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { register, handleSubmit, watch, setValue, getValues, formState: { errors } } = useForm<CharacterInput>({
    resolver: zodResolver(CharacterSchema),
    defaultValues: { personalityTags: [] },
  });

  const handleFileUpload = useCallback(async (file: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/characters/upload-ref", { method: "POST", body: fd });
      if (!res.ok) { const e = await res.json(); alert(e.error ?? "Upload failed"); return; }
      const { url, hash } = await res.json();
      setValue("referenceImageUrl", url);
      setValue("referenceImageHash", hash);
      setRefPreview(url);
    } finally {
      setUploading(false);
    }
  }, [setValue]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  }, [handleFileUpload]);

  async function handleSuggest() {
    setSuggesting(true);
    setServerError(null);
    try {
      // Pass whatever the user has filled so far as context
      const current = getValues();
      const context = {
        characterTrope: current.characterTrope,
        emotionalType:  current.emotionalType,
        gender:         current.gender,
        ethnicity:      current.ethnicity,
        socialClass:    current.socialClass,
        name:           current.name || undefined,
      };
      const res = await fetch("/api/characters/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(context),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setServerError(err.error ?? "Suggestion failed");
        return;
      }
      const s = await res.json();
      // Populate all returned fields — don't overwrite manually set identity chips
      if (s.name             && !current.name)           setValue("name",             s.name);
      if (s.gender           && !current.gender)         setValue("gender",           s.gender);
      if (s.ageRange         && !current.ageRange)       setValue("ageRange",         s.ageRange);
      if (s.ethnicity        && !current.ethnicity)      setValue("ethnicity",        s.ethnicity);
      if (s.characterTrope   && !current.characterTrope) setValue("characterTrope",   s.characterTrope);
      if (s.emotionalType    && !current.emotionalType)  setValue("emotionalType",    s.emotionalType);
      if (s.socialClass      && !current.socialClass)    setValue("socialClass",      s.socialClass);
      // Always overwrite descriptive fields
      if (s.faceDescription)   setValue("faceDescription",   s.faceDescription);
      if (s.hairDescription)   setValue("hairDescription",   s.hairDescription);
      if (s.signatureOutfit)   setValue("signatureOutfit",   s.signatureOutfit);
      if (s.colorPalette)      setValue("colorPalette",      s.colorPalette);
      if (s.defaultExpression) setValue("defaultExpression", s.defaultExpression);
      if (s.signatureEmotion)  setValue("signatureEmotion",  s.signatureEmotion);
      if (s.shotStyle)         setValue("shotStyle",         s.shotStyle);
      if (s.recurringGesture)  setValue("recurringGesture",  s.recurringGesture);
      if (s.speechPattern)     setValue("speechPattern",     s.speechPattern);
      if (s.personalityTags?.length) setValue("personalityTags", s.personalityTags);
      if (s.coreWound)         setValue("coreWound",         s.coreWound);
      if (s.signatureConflict) setValue("signatureConflict", s.signatureConflict);
      if (s.description)       setValue("description",       s.description);
    } catch {
      setServerError("Network error during suggestion.");
    } finally {
      setSuggesting(false);
    }
  }

  async function onSubmit(data: CharacterInput) {
    setSubmitting(true);
    setServerError(null);
    try {
      const res = await fetch("/api/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setServerError(err.error ?? "Something went wrong");
        return;
      }
      router.push("/characters");
    } catch {
      setServerError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const gender    = watch("gender");
  const ageRange  = watch("ageRange");
  const ethnicity = watch("ethnicity");
  const trope     = watch("characterTrope");
  const emotional = watch("emotionalType");
  const social    = watch("socialClass");
  const tags      = watch("personalityTags");

  return (
    <div className="p-6 max-w-2xl space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold">New Character</h1>
            <p className="text-sm text-muted-foreground">Chinese short drama consistency sheet</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleSuggest}
          disabled={suggesting || submitting}
          className="gap-2 shrink-0"
        >
          {suggesting
            ? <Loader2 className="h-4 w-4 animate-spin" />
            : <Sparkles className="h-4 w-4" />}
          {suggesting ? "Generating…" : "Suggest Character"}
        </Button>
      </div>

      <form onSubmit={handleSubmit(onSubmit, (errs) => {
        const messages = Object.entries(errs).map(([k, v]) => `${k}: ${(v as { message?: string }).message ?? "invalid"}`);
        setServerError(`Validation error — ${messages.join(" · ")}`);
      })} className="space-y-10">

        {/* ── Section 1: Identity ───────────────────────────────────────────── */}
        <div className="space-y-5">
          <SectionHeader number="1" title="Identity" subtitle="剧情定位 — Narrative role and character foundation" />

          <div className="space-y-1.5">
            <FieldLabel label="Name *" />
            <Input
              {...register("name")}
              placeholder="e.g. Li Weichen"
              className={cn("max-w-xs", errors.name && "border-destructive")}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Character Trope" hint="剧情定位 — The formula role that triggers immediate audience recognition" />
            <ChipGroup options={TROPE_OPTIONS} value={trope} onChange={(v) => setValue("characterTrope", v)} />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Emotional Type" hint="情感基调 — How this character consistently expresses emotion" />
            <ChipGroup options={EMOTIONAL_OPTIONS} value={emotional} onChange={(v) => setValue("emotionalType", v)} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <FieldLabel label="Gender" />
              <ChipGroup options={GENDER_OPTIONS} value={gender} onChange={(v) => setValue("gender", v)} />
            </div>
            <div className="space-y-1.5">
              <FieldLabel label="Age Range" />
              <ChipGroup options={AGE_OPTIONS} value={ageRange} onChange={(v) => setValue("ageRange", v)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Ethnicity" hint="Visual anchor for image generation consistency" />
            <ChipGroup options={ETHNICITY_OPTIONS} value={ethnicity} onChange={(v) => setValue("ethnicity", v)} />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Social Class" hint="社会地位 — Defines their world, lifestyle, and power dynamic" />
            <ChipGroup options={SOCIAL_OPTIONS} value={social} onChange={(v) => setValue("socialClass", v)} />
          </div>
        </div>

        {/* ── Section 2: Visual Anchor ──────────────────────────────────────── */}
        <div className="space-y-5">
          <SectionHeader number="2" title="Visual Anchor" subtitle="视觉锚点 — Fixed traits used in EVERY image generation prompt" />

          {/* Reference Image */}
          <div className="space-y-1.5">
            <FieldLabel label="Reference Photo" hint="Used as I2I base for consistent image generation. If provided, SeedEdit I2I will be used." />
            <div
              className={cn(
                "relative border-2 border-dashed rounded-xl transition-colors cursor-pointer",
                refPreview ? "border-border" : "border-muted-foreground/25 hover:border-muted-foreground/50"
              )}
              onDrop={onDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); }}
              />
              {refPreview ? (
                <div className="relative">
                  <img src={refPreview} alt="Reference" className="w-full max-h-64 object-contain rounded-xl" />
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setRefPreview(null); setValue("referenceImageUrl", undefined); setValue("referenceImageHash", undefined); }}
                    className="absolute top-2 right-2 h-6 w-6 rounded-full bg-background/80 border flex items-center justify-center hover:bg-background"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                  {uploading
                    ? <Loader2 className="h-6 w-6 animate-spin" />
                    : <Upload className="h-6 w-6" />}
                  <p className="text-xs">{uploading ? "Uploading…" : "Drop image or click to upload"}</p>
                  <p className="text-[11px] opacity-60">JPEG, PNG, WEBP · max 10MB</p>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <FieldLabel label="Face" hint="Specific features — never changes between scenes" />
              <Textarea {...register("faceDescription")} rows={2} placeholder="sharp jawline, deep-set almond eyes, high nose bridge" />
            </div>
            <div className="space-y-1.5">
              <FieldLabel label="Hair" hint="Style + color — always identical" />
              <Input {...register("hairDescription")} placeholder="shoulder-length black hair, always worn down" className="h-8 text-xs" />
            </div>
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Signature Outfit" hint="标志性服装 — The outfit audiences always remember them in" />
            <Textarea {...register("signatureOutfit")} rows={2} placeholder="Navy blue tailored suit, no tie, top button undone" />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Color Palette" hint="个人色调 — 2–3 colors that define this character's visual identity" />
            <Input {...register("colorPalette")} placeholder="Steel grey, midnight navy, ice white" className="text-xs" />
          </div>
        </div>

        {/* ── Section 3: Expression Signature ──────────────────────────────── */}
        <div className="space-y-5">
          <SectionHeader number="3" title="Expression Signature" subtitle="标志性表情 — Consistent emotional presentation across all scenes" />

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <FieldLabel label="Default Expression" hint="Resting face — what audiences see most" />
              <Input {...register("defaultExpression")} placeholder="Slight downward gaze, neutral lips" className="text-xs" />
            </div>
            <div className="space-y-1.5">
              <FieldLabel label="Signature Emotion" hint="The defining look in peak dramatic moments" />
              <Input {...register("signatureEmotion")} placeholder="Cold smirk — eyes sharp, one corner of mouth barely lifted" className="text-xs" />
            </div>
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Shot Style" hint="Camera framing that makes this character most powerful on screen" />
            <Input {...register("shotStyle")} placeholder="Low angle looking up, medium close-up, dramatic backlighting" className="text-xs" />
          </div>
        </div>

        {/* ── Section 4: Behavioral Signature ──────────────────────────────── */}
        <div className="space-y-5">
          <SectionHeader number="4" title="Behavioral Signature" subtitle="行为标志 — Consistent physical and dialogue patterns across episodes" />

          <div className="space-y-1.5">
            <FieldLabel label="Recurring Gesture" hint="Physical habit that appears repeatedly — builds character recognition" />
            <Input {...register("recurringGesture")} placeholder="Adjusts watch cufflink when hiding emotions" className="text-xs" />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Speech Pattern" hint="说话风格 — How they talk: vocabulary, rhythm, sentence length" />
            <Textarea {...register("speechPattern")} rows={2} placeholder="Short declarative sentences. Never asks. States. Uses 'I said' not 'I think'." />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Personality Tags" />
            <TagInput value={tags ?? []} onChange={(v) => setValue("personalityTags", v)} />
          </div>
        </div>

        {/* ── Section 5: Narrative Anchor ───────────────────────────────────── */}
        <div className="space-y-5">
          <SectionHeader number="5" title="Narrative Anchor" subtitle="叙事锚点 — The wound and conflict that drives every scene" />

          <div className="space-y-1.5">
            <FieldLabel label="Core Wound" hint="核心创伤 — The backstory trauma that explains all behavior" />
            <Textarea {...register("coreWound")} rows={2} placeholder="Abandoned by family at 8, built empire alone — intimacy = weakness to him" />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Signature Conflict" hint="核心矛盾 — One sentence that creates tension in every scene they appear in" />
            <Textarea {...register("signatureConflict")} rows={2} placeholder="He destroys everything he touches, but she's the one thing he refuses to let go" />
          </div>

          <div className="space-y-1.5">
            <FieldLabel label="Background / Bio" hint="General character background and story arc direction" />
            <Textarea {...register("description")} rows={3} placeholder="Full character backstory, motivation, and where they're headed…" />
          </div>
        </div>

        {serverError && <p className="text-sm text-destructive">{serverError}</p>}

        <div className="flex items-center gap-3 pt-2 border-t">
          <Button type="submit" disabled={submitting} className="gap-2">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Creating…" : "Create Character"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.back()}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
