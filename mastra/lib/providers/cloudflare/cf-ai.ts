const CF_BASE = () =>
  `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID ?? ""}/ai/run`;

function authHeader(): string {
  const token = process.env.CF_AI_TOKEN ?? "";
  if (!token) throw new Error("CF_AI_TOKEN not set");
  return `Bearer ${token}`;
}

/** JSON response — LLM completions, embeddings. */
export async function cfAiRun<T>(model: string, body: unknown): Promise<T> {
  const res = await fetch(`${CF_BASE()}/${encodeURIComponent(model)}`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success: boolean; result: T; errors: unknown[] };
  if (!json.success) throw new Error(`CF AI error (${model}): ${JSON.stringify(json.errors)}`);
  return json.result;
}

/** Binary response — images, TTS audio. */
export async function cfAiRunBinary(model: string, body: unknown): Promise<ArrayBuffer> {
  const res = await fetch(`${CF_BASE()}/${encodeURIComponent(model)}`, {
    method: "POST",
    headers: {
      Authorization: authHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`CF AI binary error ${res.status} (${model}): ${text}`);
  }
  return res.arrayBuffer();
}
