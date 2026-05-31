import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { aiProviders, providerModels } from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";

type BpModel = {
  id: string;
  name: string;
  domain?: string;
  status?: string;
  task_type?: string[];
  modalities?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  features?: {
    structured_outputs?: { json_object?: boolean; json_schema?: boolean };
    tools?: { function_calling?: boolean };
  };
  token_limits?: { context_window?: number };
};

function inferCategory(id: string): string {
  if (id.includes("seedream") || id.includes("seededit")) return "image";
  if (id.includes("seedance") || id.includes("video")) return "video";
  if (id.includes("tts") || id.includes("audio")) return "audio";
  return "llm";
}

function inferTag(id: string): string | null {
  if (id.includes("i2i")) return "I2I";
  if (id.includes("seedream")) return "T2I";
  if (id.includes("pro")) return "Pro";
  if (id.includes("lite")) return "Lite";
  if (id.includes("mini")) return "Fast";
  return null;
}

export async function POST() {
  const [provider] = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.slug, "byteplus-ark"));

  if (!provider) {
    return NextResponse.json({ error: "byteplus-ark provider not in DB" }, { status: 500 });
  }

  const apiKey = process.env[provider.apiKeyEnv];
  if (!apiKey) {
    return NextResponse.json({ error: `${provider.apiKeyEnv} not set` }, { status: 500 });
  }

  const res = await fetch(`${provider.baseUrl}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    return NextResponse.json({ error: `BytePlus API ${res.status} ${res.statusText}` }, { status: 502 });
  }

  const body = await res.json() as { data: BpModel[] };
  const rows = body.data.map((m) => ({
    id: crypto.randomUUID(),
    providerId: provider.id,
    name: m.id,
    label: m.name ?? m.id,
    category: inferCategory(m.id),
    tag: inferTag(m.id),
    domain: m.domain ?? null,
    bpStatus: m.status ?? null,
    taskTypes: m.task_type ?? null,
    inputModalities: m.modalities?.input_modalities ?? null,
    outputModalities: m.modalities?.output_modalities ?? null,
    structuredOutputs: m.features?.structured_outputs
      ? (m.features.structured_outputs.json_schema === true || m.features.structured_outputs.json_object === true)
      : null,
    functionCalling: m.features?.tools?.function_calling ?? null,
    contextWindow: m.token_limits?.context_window ?? null,
    enabled: m.status !== "Retiring" && m.status !== "Shutdown",
  }));

  await db
    .insert(providerModels)
    .values(rows)
    .onConflictDoUpdate({
      target: providerModels.name,
      set: {
        label:             sql`excluded.label`,
        providerId:        sql`excluded.provider_id`,
        category:          sql`excluded.category`,
        tag:               sql`excluded.tag`,
        domain:            sql`excluded.domain`,
        bpStatus:          sql`excluded.bp_status`,
        taskTypes:         sql`excluded.task_types`,
        inputModalities:   sql`excluded.input_modalities`,
        outputModalities:  sql`excluded.output_modalities`,
        structuredOutputs: sql`excluded.structured_outputs`,
        functionCalling:   sql`excluded.function_calling`,
        contextWindow:     sql`excluded.context_window`,
        // force off when BP status is Retiring/Shutdown; otherwise preserve manual toggle
        enabled: sql`CASE WHEN excluded.bp_status IN ('Retiring', 'Shutdown') THEN false ELSE ${providerModels.enabled} END`,
      },
    });

  return NextResponse.json({ synced: rows.length });
}
