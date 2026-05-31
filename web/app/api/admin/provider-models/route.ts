import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { providerModels, aiProviders } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  const rows = await db
    .select({
      id:               providerModels.id,
      name:             providerModels.name,
      label:            providerModels.label,
      category:         providerModels.category,
      tag:              providerModels.tag,
      enabled:          providerModels.enabled,
      domain:           providerModels.domain,
      bpStatus:         providerModels.bpStatus,
      taskTypes:        providerModels.taskTypes,
      inputModalities:  providerModels.inputModalities,
      outputModalities: providerModels.outputModalities,
      structuredOutputs: providerModels.structuredOutputs,
      functionCalling:  providerModels.functionCalling,
      contextWindow:    providerModels.contextWindow,
      providerSlug:     aiProviders.slug,
      providerName:     aiProviders.name,
    })
    .from(providerModels)
    .innerJoin(aiProviders, eq(providerModels.providerId, aiProviders.id))
    .orderBy(providerModels.category, providerModels.label);

  return NextResponse.json({ models: rows });
}
