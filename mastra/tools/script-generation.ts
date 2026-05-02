import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { DialogueMemoryHitSchema } from "../schemas";

export const dialogueMemoryLookupTool = createTool({
  id: "dialogue-memory-lookup",
  description:
    "Pull winning hook lines, cliff lines, and emotion patterns from past high-retention episodes.",
  inputSchema: z.object({
    query: z.string(),
    kinds: z
      .array(z.enum(["winning_hook_line", "winning_cliff_line", "emotion_pattern"]))
      .default(["winning_hook_line", "winning_cliff_line"]),
    topK: z.number().int().min(1).max(10).default(3),
  }),
  outputSchema: z.object({ hits: z.array(DialogueMemoryHitSchema) }),
  execute: async ({ kinds, topK }) => {
    // TODO: real pgvector query.
    const safeKinds = kinds ?? ["winning_hook_line", "winning_cliff_line"] as const;
    const stub = [
      { kind: "winning_hook_line" as const, snippet: '"Wait… this is your ring." (pause) "…when did we get married?"', score: 0.94 },
      { kind: "winning_cliff_line" as const, snippet: '"Don\'t answer that." (phone keeps ringing)', score: 0.89 },
      { kind: "emotion_pattern" as const, snippet: "Shock → denial → one sharp question. No explanation from antagonist.", score: 0.82 },
    ].filter((h) => safeKinds.includes(h.kind as typeof safeKinds[number])).slice(0, topK ?? 3);
    return { hits: stub };
  },
});

export const charVoiceLookupTool = createTool({
  id: "char-voice-lookup",
  description: "Retrieve voice profile for a character (speech rhythm, vocabulary, emotional defaults).",
  inputSchema: z.object({ characterName: z.string() }),
  outputSchema: z.object({ voiceNotes: z.string(), exampleLines: z.array(z.string()) }),
  execute: async (_inputData) => {
    // TODO: query char_voice_profiles table.
    return {
      voiceNotes: "Terse. Never over-explains. Uses questions as weapons. Cold but precise.",
      exampleLines: ['"Good morning, wife."', '"Did I say you could leave?"', '"You already know the answer."'],
    };
  },
});
