// LLM provider router — selected at module init time.
// Worker loads model_configs from DB into process.env before dynamic-importing
// the pipeline, so process.env.LLM_PROVIDER reflects the DB value on first use.
// To switch providers, update model_configs and restart the worker.

import {
  scoringModel as bpScoring,
  generationModel as bpGeneration,
  fastModel as bpFast,
} from "./byteplus-ark.js";
import { cfScoringModel, cfGenerationModel, cfFastModel } from "./cloudflare-llm.js";

const isCF =
  (process.env.LLM_PROVIDER ?? "byteplus").trim().toLowerCase() === "cloudflare";

export const scoringModel    = isCF ? cfScoringModel    : bpScoring;
export const generationModel = isCF ? cfGenerationModel : bpGeneration;
export const fastModel       = isCF ? cfFastModel       : bpFast;
export const defaultModel    = generationModel;
