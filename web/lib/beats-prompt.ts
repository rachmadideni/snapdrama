export interface ArcForPrompt {
  title: string;
  characters: Array<{ name: string }>;
  locations: string[];
  episodes: Array<{ index: number; title: string; synopsis: string }>;
}

export function buildBeatsPrompt(
  episodeLengthSec: number,
  arc: ArcForPrompt,
): string {
  const n = arc.episodes.length;
  const char1 = arc.characters[0]?.name ?? "Character A";
  const char2 = arc.characters[1]?.name ?? "Character B";
  const totalSec = episodeLengthSec;

  const episodeList = arc.episodes
    .map((ep) => `  ${ep.index}. "${ep.title}" — ${ep.synopsis}`)
    .join("\n");

  const firstTitle = arc.episodes[0]?.title ?? "Episode 1 Title";

  return `Generate beat sheets for all ${n} episode${n > 1 ? "s" : ""} of this microdrama series.

Series: "${arc.title}"
Characters: ${arc.characters.map((c) => c.name).join(", ")}
Locations: ${arc.locations.join(", ")}
Episode length: ${totalSec} seconds each

Episodes:
${episodeList}

Beat types and timing:
- HOOK:  0–8s    — Grab attention in first 8 seconds
- SETUP: 8–25s   — Establish situation and stakes
- RISE:  25–50s  — Escalate tension/conflict
- TURN:  50–70s  — Twist or reveal that changes everything
- PEAK:  70–82s  — Climax moment
- CLIFF: 82–${totalSec}s — Cliffhanger that drives viewers to next episode

Return a JSON array with exactly ${n} beat sheet object${n > 1 ? "s" : ""}, one per episode.
Use EXACTLY this structure (fill "..." with real content):
[
  {
    "episodeIndex": 1,
    "episodeTitle": "${firstTitle}",
    "beats": [
      {"kind": "HOOK",  "startSec": 0,  "endSec": 8,        "description": "...", "characters": ["${char1}"],          "location": "..."},
      {"kind": "SETUP", "startSec": 8,  "endSec": 25,       "description": "...", "characters": ["${char1}", "${char2}"], "location": "..."},
      {"kind": "RISE",  "startSec": 25, "endSec": 50,       "description": "...", "characters": ["${char1}", "${char2}"], "location": "..."},
      {"kind": "TURN",  "startSec": 50, "endSec": 70,       "description": "...", "characters": ["${char1}", "${char2}"], "location": "..."},
      {"kind": "PEAK",  "startSec": 70, "endSec": 82,       "description": "...", "characters": ["${char1}"],          "location": "..."},
      {"kind": "CLIFF", "startSec": 82, "endSec": ${totalSec}, "description": "...", "characters": ["${char1}"],          "location": "..."}
    ]
  }
  ${n > 1 ? `,\n  ... (continue for all ${n} episodes)` : ""}
]

IMPORTANT: Respond with ONLY the JSON array. No markdown code blocks, no explanation, no preamble.`;
}
