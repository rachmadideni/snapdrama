export interface VoiceProfileForPrompt {
  character?: { name: string };
  name?: string;
  voiceNotes?: string;
  exampleLines?: string[];
}

export interface BeatSheetForPrompt {
  episodeIndex: number;
  episodeTitle: string;
  beats: Array<{
    kind: string;
    startSec: number;
    endSec: number;
    description: string;
    characters: string[];
    location: string;
  }>;
}

export function buildScriptsPrompt(
  brief: { genre: string; tone: string; episodeLengthSec: number },
  arc: { title: string; theme: string },
  beatSheets: BeatSheetForPrompt[],
  voiceProfiles: VoiceProfileForPrompt[],
): string {
  const voiceBlock = voiceProfiles
    .map((p) => {
      const name = p.character?.name ?? p.name ?? "Character";
      const example = p.exampleLines?.[0] ?? "";
      return `  ${name}: ${p.voiceNotes ?? ""}${example ? `\n    Example: "${example}"` : ""}`;
    })
    .join("\n");

  const beatSheetsBlock = JSON.stringify(beatSheets, null, 2);

  const n = beatSheets.length;
  const firstEp = beatSheets[0];
  const char1 = voiceProfiles[0]?.character?.name ?? voiceProfiles[0]?.name ?? "CHARACTER_A";
  const char2 = voiceProfiles[1]?.character?.name ?? voiceProfiles[1]?.name ?? "CHARACTER_B";

  const exampleScript = `{
    "episodeIndex": ${firstEp?.episodeIndex ?? 1},
    "episodeTitle": "${firstEp?.episodeTitle ?? "Episode Title"}",
    "totalDurationSec": ${brief.episodeLengthSec},
    "beatScripts": [
      {
        "beatKind": "HOOK",
        "startSec": 0,
        "endSec": 8,
        "lines": [
          {"speaker": "${char1}", "text": "Opening dialogue line.", "emotionTag": "tense", "durationHint": 4},
          {"speaker": "ACTION", "text": "Brief scene direction.", "emotionTag": "neutral", "durationHint": 2}
        ]
      },
      {
        "beatKind": "SETUP",
        "startSec": 8,
        "endSec": 25,
        "lines": [
          {"speaker": "${char1}", "text": "Line establishing situation.", "emotionTag": "neutral", "durationHint": 3},
          {"speaker": "${char2}", "text": "Response line.", "emotionTag": "cold", "durationHint": 3}
        ]
      }
    ]
  }`;

  return `Write dialogue scripts for all ${n} episode${n > 1 ? "s" : ""} of this microdrama series.

Series: "${arc.title}" | Theme: ${arc.theme}
Genre: ${brief.genre} | Tone: ${brief.tone}
Target episode length: ${brief.episodeLengthSec}s

Character voices:
${voiceBlock}

Beat sheets (write dialogue that matches each beat's description, timing, and characters):
${beatSheetsBlock}

Rules:
- Each line should be SHORT — 5-10 words max (this is vertical video, not film)
- HOOK beat must hook viewer in first 8 seconds — dramatic or shocking opening
- CLIFF beat must end with a cliffhanger — cut off mid-action or reveal
- emotionTag must be one of: neutral, tense, angry, heartbroken, shocked, warm, cold, desperate, smug, fearful
- durationHint = estimated seconds to deliver the line
- Use "ACTION" as speaker for scene directions (not dialogue)

Return a JSON array with exactly ${n} episode script object${n > 1 ? "s" : ""}.
Example structure for episode 1:
${exampleScript}

IMPORTANT: Respond with ONLY the JSON array. No markdown code blocks, no explanation, no preamble.`;
}
