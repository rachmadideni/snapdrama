export interface ArcForVoicesPrompt {
  title: string;
  theme: string;
  characters: Array<{ name: string; role?: string; age?: number; traits?: string[] }>;
}

export function buildVoiceProfilesPrompt(
  brief: { genre: string; tone: string },
  arc: ArcForVoicesPrompt,
): string {
  const charList = arc.characters
    .map((c) => `  - ${c.name} (${c.role ?? "character"}${c.age ? `, age ${c.age}` : ""}): ${(c.traits ?? []).join(", ")}`)
    .join("\n");

  const exampleProfile = `{
    "character": { "name": "${arc.characters[0]?.name ?? "Character Name"}", "role": "${arc.characters[0]?.role ?? "protagonist"}", "age": ${arc.characters[0]?.age ?? 25}, "traits": ${JSON.stringify(arc.characters[0]?.traits ?? ["trait1", "trait2"])} },
    "voiceNotes": "How this character speaks — sentence length, vocabulary level, emotional defaults, speech patterns.",
    "exampleLines": [
      "An example line of dialogue that captures their voice.",
      "Another example line."
    ]
  }`;

  return `Build voice profiles for all ${arc.characters.length} character${arc.characters.length > 1 ? "s" : ""} in this story.

Series: "${arc.title}"
Theme: ${arc.theme}
Genre: ${brief.genre} | Tone: ${brief.tone}

Characters:
${charList}

For each character, define how they speak — their vocabulary range, sentence length, emotional register, quirks, and catchphrases.

Return a JSON array with exactly ${arc.characters.length} voice profile object${arc.characters.length > 1 ? "s" : ""}.
Use EXACTLY this structure (fill with real content for each character):
[
  ${exampleProfile}${arc.characters.length > 1 ? `,\n  ... (continue for all ${arc.characters.length} characters)` : ""}
]

IMPORTANT: Respond with ONLY the JSON array. No markdown code blocks, no explanation, no preamble.`;
}
