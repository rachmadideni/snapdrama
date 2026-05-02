export interface MemoryHit {
  kind: "winning_hook" | "trope_cliche";
  snippet: string;
  score: number;
}

export interface PromptBrief {
  logline: string;
  genre: string;
  tone: string;
  audience: string;
  language: string;
  episodes: number;
  episodeLengthSec: number;
  format: string;
  hooksNeeded: string[];
  references?: string[];
}

function buildActRanges(n: number) {
  if (n === 1) return [{ act: "I", range: [1, 1] as [number, number] }];
  const a1 = Math.ceil(n * 0.25);
  const a2 = Math.ceil(n * 0.75);
  return [
    { act: "I",   range: [1, a1] as [number, number] },
    { act: "II",  range: [a1 + 1, a2] as [number, number] },
    { act: "III", range: [a2 + 1, n] as [number, number] },
  ];
}

function getActForEpisode(idx: number, actRanges: ReturnType<typeof buildActRanges>): string {
  for (const r of actRanges) {
    if (idx >= r.range[0] && idx <= r.range[1]) return r.act;
  }
  return "I";
}

export function buildArcPrompt(brief: PromptBrief, hits: MemoryHit[]): string {
  const memoryBlock = hits
    .map((h) => `- [${h.kind} ${h.score.toFixed(2)}] ${h.snippet}`)
    .join("\n");

  const actRanges = buildActRanges(brief.episodes);

  const actsJson = actRanges
    .map((r) => {
      const label = r.act === "I" ? "Setup summary" : r.act === "II" ? "Conflict summary" : "Resolution summary";
      return `    { "act": "${r.act}", "episodeRange": [${r.range[0]}, ${r.range[1]}], "summary": "${label}" }`;
    })
    .join(",\n");

  const episodesJson = Array.from({ length: brief.episodes }, (_, i) => {
    const idx = i + 1;
    const act = getActForEpisode(idx, actRanges);
    return `    { "index": ${idx}, "title": "Episode ${idx} Title", "synopsis": "one sentence synopsis", "act": "${act}" }`;
  }).join(",\n");

  const jsonExample = `{
  "title": "Series Title",
  "theme": "one sentence theme",
  "hookPremise": "episode 1 hook — what happens in first 8 seconds",
  "twist": "main plot twist revealed mid-series",
  "characters": [
    { "name": "Name", "role": "protagonist/antagonist/etc", "age": 25, "traits": ["trait1", "trait2"] }
  ],
  "locations": ["Location 1", "Location 2"],
  "acts": [
${actsJson}
  ],
  "episodes": [
${episodesJson}
  ]
}`;

  const actCount = actRanges.length;
  return `Generate a narrative arc for this microdrama series.

Brief:
${JSON.stringify(brief, null, 2)}

Memory hits (use winning hooks, avoid clichés):
${memoryBlock}

Use EXACTLY this JSON structure (${brief.episodes} episode${brief.episodes > 1 ? "s" : ""} total, ${actCount} act${actCount > 1 ? "s" : ""}):
${jsonExample}`;
}

export const STUB_MEMORY_HITS: MemoryHit[] = [
  { kind: "winning_hook", snippet: "Wakes up married — ring on finger, no memory.", score: 0.92 },
  { kind: "trope_cliche", snippet: "Long-lost heir reveal in episode 1.", score: 0.78 },
];
