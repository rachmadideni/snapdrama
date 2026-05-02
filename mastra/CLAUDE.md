# @mastra — Pipeline Package

Mastra workflow orchestration for SnapDrama's AI content pipeline.
See root `CLAUDE.md` for system-wide context and data flow.

---

## Structure

```
mastra/
├── schemas.ts          # ALL Zod schemas — single source of truth
├── agents/
│   ├── story-planning.ts
│   ├── script-generation.ts
│   ├── critic-optimizer.ts
│   └── media-agents.ts
├── tools/
│   ├── story-planning.ts
│   ├── script-generation.ts
│   ├── critic-optimizer.ts
│   └── media-agents.ts   ← R2 client + upload helper here
├── workflows/
│   ├── story-planning.ts   # .dountil() — score ≥ 75 OR iter ≥ 3
│   ├── script-generation.ts # .dountil() — avgScore ≥ 80 OR iter ≥ 3
│   ├── critic-optimizer.ts  # .branch() — score < 75 → optimize, else skip
│   └── media-agents.ts      # .parallel() — imageGen + voiceSynth concurrent
├── index.ts            # single Mastra instance + pipeline helpers
└── example.ts          # CLI runner: npm run example:[story|script|critic|media|full]
```

---

## Workflows

| Workflow | Input | Output | Mastra Pattern |
|----------|-------|--------|----------------|
| `storyPlanningWorkflow` | `Brief` | `Bible` | `.dountil()` |
| `scriptGenerationWorkflow` | `Bible` | `ScriptPackage` | `.dountil()` |
| `criticOptimizerWorkflow` | `CriticInput` | `CriticReport` | `.branch()` |
| `mediaAgentsWorkflow` | `CriticReport` | `MediaPackage` | `.parallel()` |

Run full pipeline end-to-end: `runFullPipeline(brief)` in `index.ts`.

---

## Agents & Model Routing

| Model | Use for |
|-------|---------|
| `anthropic/claude-opus-4-7` | CriticPlanner, ScriptCritic, HolisticCritic — strict scoring |
| `anthropic/claude-sonnet-4-6` | ArcGenerator, DialogueWriter, SceneDesigner — creative generation |
| `anthropic/claude-haiku-4-5-20251001` | BeatPlanner, SubtitleGenerator, ManifestBuilder — cheap/fast tasks |

For POC/dev, swap to free alternatives:
- `google/gemini-2.0-flash` — free tier, good structured output
- `groq/llama-3.3-70b-versatile` — free tier, fast

---

## Schemas

All schemas live in `schemas.ts`. Import from there — never from individual agent/tool files.

```typescript
import { BriefSchema, BibleSchema, ScriptPackageSchema, ... } from "./schemas";
```

Pipeline schema chain:
```
BriefSchema → BibleSchema → ScriptPackageSchema → CriticReportSchema → MediaPackageSchema
```

---

## Adding a New Agent

1. Define agent in `agents/<stage>.ts` using `new Agent({ id, name, model, tools, instructions })`
2. Add any new tools in `tools/<stage>.ts` using `createTool({ id, description, inputSchema, outputSchema, execute })`
3. Register agent in `index.ts` under `mastra = new Mastra({ agents: { ...newAgent } })`
4. If adding a new schema, add to `schemas.ts`

---

## Adding a New Tool

Tools are stub implementations with `// TODO` comments for real API calls.
Pattern: stub returns plausible fake data, real implementation replaces the body.

```typescript
export const myTool = createTool({
  id: "my-tool",
  description: "...",
  inputSchema: z.object({ ... }),
  outputSchema: z.object({ ... }),
  execute: async ({ context }) => {
    // TODO: real API call
    return { ... };
  },
});
```

---

## Storage (wiring TODO items)

| File | TODO |
|------|------|
| `tools/story-planning.ts` | `memoryLookupTool` → pgvector cosine query |
| `tools/critic-optimizer.ts` | `signalStoreTool` → embed + insert memory_signals |
| `tools/media-agents.ts` | `uploadToR2` → real `PutObjectCommand` to Cloudflare R2 |
| `workflows/story-planning.ts` | `persistStep` → Drizzle insert Bible |
| `workflows/script-generation.ts` | `persistScriptsStep` → Drizzle insert ScriptPackage |
| `workflows/critic-optimizer.ts` | `persistReportStep` → Drizzle insert CriticReport |
| `workflows/media-agents.ts` | `persistMediaStep` → Drizzle insert MediaPackage |

---

## Scripts

```bash
npm run dev              # Mastra Studio at http://localhost:4111
npm run example:story    # Brief → Bible
npm run example:script   # Brief → Bible → ScriptPackage
npm run example:critic   # Brief → ... → CriticReport
npm run example:media    # Brief → ... → MediaPackage
npm run example:full     # Full pipeline end-to-end
```
