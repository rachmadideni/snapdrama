import { cfAiRun } from "./cf-ai.js";

const model = () => process.env.CF_EMBEDDING_MODEL ?? "@cf/baai/bge-large-en-v1.5";

/** Returns one vector per input text. BGE Large = 1024-dim. */
export async function embed(texts: string[]): Promise<number[][]> {
  const result = await cfAiRun<{ data: number[][] }>(model(), { text: texts });
  return result.data;
}

export async function embedOne(text: string): Promise<number[]> {
  const [vec] = await embed([text]);
  return vec;
}
