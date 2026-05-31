"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Plus, User2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Character } from "@/lib/db/schema";

const ARCHETYPE_COLOR: Record<string, string> = {
  hero:            "text-blue-500 border-blue-500/30",
  villain:         "text-red-500 border-red-500/30",
  mentor:          "text-violet-500 border-violet-500/30",
  "love-interest": "text-pink-500 border-pink-500/30",
  sidekick:        "text-amber-500 border-amber-500/30",
  antagonist:      "text-orange-500 border-orange-500/30",
};

const TROPE_COLOR: Record<string, string> = {
  "ceo":            "text-blue-500 border-blue-500/30",
  "cinderella":     "text-pink-500 border-pink-500/30",
  "pure-lead":      "text-violet-400 border-violet-400/30",
  "avenger":        "text-red-500 border-red-500/30",
  "black-belly":    "text-slate-500 border-slate-500/30",
  "strong-female":  "text-emerald-500 border-emerald-500/30",
  "pitiful-lead":   "text-amber-500 border-amber-500/30",
  "femme-fatale":   "text-rose-600 border-rose-600/30",
  "second-male":    "text-sky-500 border-sky-500/30",
  "scheming-rival": "text-orange-500 border-orange-500/30",
};

const TROPE_LABEL: Record<string, string> = {
  "ceo": "CEO 霸道总裁", "cinderella": "Cinderella 灰姑娘", "pure-lead": "Pure Lead 白月光",
  "avenger": "Avenger 复仇者", "black-belly": "Black Belly 腹黑", "strong-female": "Strong Female 女强人",
  "pitiful-lead": "Pitiful Lead 小可怜", "femme-fatale": "Femme Fatale 蛇蝎美人",
  "second-male": "Second Male 备胎男二", "scheming-rival": "Scheming Rival 心机女配",
};

function CharacterCard({ character, onClick }: { character: Character; onClick: () => void }) {
  const tropeColor = character.characterTrope ? (TROPE_COLOR[character.characterTrope] ?? "") : "";
  const hasRef = !!character.referenceImageUrl;

  return (
    <div onClick={onClick} className="rounded-xl border bg-card hover:bg-muted/30 transition-colors cursor-pointer overflow-hidden">
      <div className="aspect-[3/4] bg-muted/50 flex items-center justify-center relative">
        {character.portraitUrl || character.referenceImageUrl ? (
          <img
            src={character.portraitUrl ?? character.referenceImageUrl!}
            alt={character.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <User2 className="h-10 w-10 text-muted-foreground/30" />
        )}
        {hasRef && !character.portraitUrl && (
          <span className="absolute bottom-1.5 right-1.5 text-[9px] bg-background/80 text-muted-foreground px-1.5 py-0.5 rounded">
            ref
          </span>
        )}
      </div>

      <div className="p-3 space-y-1.5">
        <p className="text-sm font-semibold truncate">{character.name}</p>

        <div className="flex items-center gap-1 flex-wrap">
          {character.characterTrope && (
            <Badge variant="outline" className={`text-[9px] h-4 px-1.5 font-normal ${tropeColor}`}>
              {TROPE_LABEL[character.characterTrope] ?? character.characterTrope}
            </Badge>
          )}
          {character.ethnicity && (
            <Badge variant="secondary" className="text-[9px] h-4 px-1.5 font-normal capitalize">
              {character.ethnicity.replace("-", " ")}
            </Badge>
          )}
          {character.emotionalType && (
            <Badge variant="secondary" className="text-[9px] h-4 px-1.5 font-normal capitalize">
              {character.emotionalType}
            </Badge>
          )}
        </div>

        {character.signatureConflict ? (
          <p className="text-[10px] text-muted-foreground line-clamp-2 italic">&ldquo;{character.signatureConflict}&rdquo;</p>
        ) : character.description ? (
          <p className="text-[10px] text-muted-foreground line-clamp-2">{character.description}</p>
        ) : null}
      </div>
    </div>
  );
}

export default function CharactersPage() {
  const router = useRouter();

  const { data, isLoading } = useQuery({
    queryKey: ["characters"],
    queryFn: async () => {
      const res = await fetch("/api/characters");
      if (!res.ok) throw new Error("Failed to fetch characters");
      return res.json() as Promise<{ characters: Character[] }>;
    },
  });

  const chars = data?.characters ?? [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Characters</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Standalone character library for drama production
          </p>
        </div>
        <Button onClick={() => router.push("/characters/new")} className="gap-2">
          <Plus className="h-4 w-4" />
          New Character
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground text-sm py-12 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      ) : chars.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center">
            <User2 className="h-8 w-8 text-muted-foreground/40" />
          </div>
          <div>
            <p className="text-sm font-medium">No characters yet</p>
            <p className="text-xs text-muted-foreground mt-1">
              Create your first character to build your cast library
            </p>
          </div>
          <Button variant="outline" onClick={() => router.push("/characters/new")} className="gap-2 mt-2">
            <Plus className="h-4 w-4" />
            New Character
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-3">
          {chars.map((c) => (
            <CharacterCard key={c.id} character={c} onClick={() => router.push(`/characters/${c.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}
