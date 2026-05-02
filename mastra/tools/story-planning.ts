import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { MemoryHitSchema } from "../schemas";

export const memoryLookupTool = createTool({
  id: "memory-lookup",
  description:
    "Pull similar past hooks, trope clichés, char archetypes from pgvector. Use before drafting arc to avoid repeats and reuse winners.",
  inputSchema: z.object({
    query: z.string(),
    kinds: z.array(z.enum(["winning_hook", "trope_cliche", "char_archetype"])).default(["winning_hook", "trope_cliche"]),
    topK: z.number().int().min(1).max(20).default(5),
  }),
  outputSchema: z.object({ hits: z.array(MemoryHitSchema) }),
  execute: async ({ kinds, topK }) => {
    // TODO: real pgvector cosine query.
    const safeKinds = kinds ?? ["winning_hook", "trope_cliche"] as const;
    const stub = [
      { kind: "winning_hook" as const, snippet: "Wakes up married — ring on finger, no memory.", score: 0.92 },
      { kind: "trope_cliche" as const, snippet: "Long-lost heir reveal in episode 1.", score: 0.78 },
      { kind: "char_archetype" as const, snippet: "Cold CEO with hidden trauma, foil to outspoken maid.", score: 0.71 },
    ].filter((h) => safeKinds.includes(h.kind as typeof safeKinds[number])).slice(0, topK ?? 5);
    return { hits: stub };
  },
});

export const tropeFreshnessTool = createTool({
  id: "trope-freshness-score",
  description: "Score how fresh a logline is vs. the cliché index. 0–100, higher = fresher.",
  inputSchema: z.object({ logline: z.string() }),
  outputSchema: z.object({ score: z.number(), nearestCliches: z.array(z.string()) }),
  execute: async (_inputData) => {
    return { score: 62, nearestCliches: ["fake marriage", "amnesia heir"] };
  },
});
