---
name: add-pipeline-stage
description: "Step-by-step guide to add a new stage to the SnapDrama Mastra pipeline. Covers schemas, tools, agents, workflow, and registration in index.ts. Use this whenever asked to extend the pipeline with a new stage."
metadata:
  author: SnapDrama
  version: "1.0.0"
---

# Adding a New Pipeline Stage

SnapDrama pipeline stages: Story/Planning → Script → Critic/Optimizer → Media Agents.
Each stage = schemas + tools + agents + workflow, all wired into one Mastra instance.

## Step 1 — Add schemas to `schemas.ts`

All schemas live in one file: `mastra/schemas.ts`. Never create a separate schema file.

Add your input, output, and intermediate schemas at the bottom, in dependency order.
Always export the type alongside the schema:

```typescript
// mastra/schemas.ts

export const MyStageInputSchema = z.object({
  // depends on previous stage output, e.g.:
  mediaPackage: MediaPackageSchema,
  // ... new fields
});
export type MyStageInput = z.infer<typeof MyStageInputSchema>;

export const MyStageOutputSchema = z.object({
  // ...
});
export type MyStageOutput = z.infer<typeof MyStageOutputSchema>;
```

## Step 2 — Create tools in `tools/`

Create `mastra/tools/my-stage.ts`. Each tool = one external API call or DB query.

```typescript
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

export const myExternalTool = createTool({
  id: "my-external-call",
  description: "One sentence: what this tool does and when to use it.",
  inputSchema: z.object({ /* ... */ }),
  outputSchema: z.object({ /* ... */ }),
  execute: async ({ context }) => {
    // TODO: real API call
    // Pattern: call API → upload result to R2 → return URL
    return { /* stub */ };
  },
});
```

Rules:
- One tool = one external concern (one API, one DB table)
- Stub with `// TODO` comment — real wiring comes later via `wire-storage` skill
- `uploadToR2` helper is in `tools/media-agents.ts` — import and reuse it

## Step 3 — Create agents in `agents/`

Create `mastra/agents/my-stage.ts`. Import tools from step 2.

```typescript
import { Agent } from "@mastra/core/agent";
import { myExternalTool } from "../tools/my-stage";

export const myPrimaryAgent = new Agent({
  id: "my-primary-agent",
  name: "MyPrimaryAgent",
  model: "anthropic/claude-sonnet-4-6",   // see model routing below
  tools: { myExternalTool },
  instructions: `
One paragraph. State the agent's job, constraints, and output schema name.
Be specific — vague instructions = hallucinated output.
  `.trim(),
});
```

**Model routing rule:**
| Task | Model |
|------|-------|
| Deep critique / senior review | `anthropic/claude-opus-4-7` |
| Creative generation / patching | `anthropic/claude-sonnet-4-6` |
| Cheap/fast / high-volume tasks | `anthropic/claude-haiku-4-5-20251001` |

## Step 4 — Create workflow in `workflows/`

Create `mastra/workflows/my-stage.ts`. Use the Mastra pattern that fits:

| Pattern | When |
|---------|------|
| `.dountil(loop, condition)` | Score-gated loop — keep regenerating until quality threshold |
| `.branch([[cond, step], ...])` | Route to different steps based on previous output |
| `.parallel([step1, step2])` | Two independent heavy steps — run concurrently |
| `.then(step)` | Simple sequential |

```typescript
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { MyStageInputSchema, MyStageOutputSchema } from "../schemas";
import { myPrimaryAgent } from "../agents/my-stage";

const myStep = createStep({
  id: "my-step",
  inputSchema: MyStageInputSchema,
  outputSchema: MyStageOutputSchema,
  execute: async ({ inputData }) => {
    const res = await myPrimaryAgent.generate(
      `Your prompt here. Input: ${JSON.stringify(inputData)}`,
      { structuredOutput: { schema: MyStageOutputSchema } },
    );
    return res.object;
  },
});

const persistStep = createStep({
  id: "persist-my-stage",
  inputSchema: MyStageOutputSchema,
  outputSchema: MyStageOutputSchema,
  execute: async ({ inputData }) => {
    // TODO: Drizzle insert — wire later
    return inputData;
  },
});

export const myStageWorkflow = createWorkflow({
  id: "my-stage",
  inputSchema: MyStageInputSchema,
  outputSchema: MyStageOutputSchema,
})
  .then(myStep)
  .then(persistStep)
  .commit();
```

## Step 5 — Register in `index.ts`

Add agents and workflow to the single Mastra instance:

```typescript
// mastra/index.ts

import { myPrimaryAgent } from "./agents/my-stage";
import { myStageWorkflow } from "./workflows/my-stage";

export const mastra = new Mastra({
  agents: {
    // ... existing agents ...
    myPrimaryAgent,
  },
  workflows: {
    // ... existing workflows ...
    myStageWorkflow,
  },
});

// Add pipeline helper
export async function runMyStage(input: MyStageInput): Promise<MyStageOutput> {
  const run = await mastra.getWorkflow("myStageWorkflow").createRunAsync();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") throw new Error(`My stage failed: ${result.status}`);
  return result.result as MyStageOutput;
}

// Update runFullPipeline to include new stage
export async function runFullPipeline(brief: Brief) {
  const bible = await runStoryPlanning(brief);
  const scriptPackage = await runScriptGeneration(bible);
  const criticReport = await runCriticOptimizer({ bible, scriptPackage });
  const mediaPackage = await runMediaAgents(criticReport);
  const myOutput = await runMyStage(mediaPackage);  // ← add here
  return myOutput;
}
```

## Step 6 — Add example to `example.ts`

Add a case to the switch statement in `mastra/example.ts`:

```typescript
case "mystage": {
  // run up to this stage and log output
  break;
}
```

Add npm script to `package.json`:
```json
"example:mystage": "tsx example.ts mystage"
```

## Checklist

- [ ] Schemas added to `schemas.ts` (bottom, in dependency order)
- [ ] Tools file `tools/my-stage.ts` created
- [ ] Agents file `agents/my-stage.ts` created
- [ ] Workflow file `workflows/my-stage.ts` created
- [ ] Agent + workflow registered in `index.ts`
- [ ] Pipeline helper added to `index.ts`
- [ ] `runFullPipeline` updated if stage is sequential
- [ ] Example case added to `example.ts`
- [ ] npm script added to `package.json`
