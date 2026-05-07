// Pixazo API client — Flux T2I + Tracks BGM
// Auth: Ocp-Apim-Subscription-Key header

const BASE = "https://gateway.pixazo.ai";

function headers() {
  return {
    "Ocp-Apim-Subscription-Key": process.env.PIXAZO_API_KEY!,
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
  };
}

// ── Flux T2I (synchronous) ────────────────────────────────────────────────────

export interface FluxT2IRequest {
  prompt: string;
  seed?: number;
  num_steps?: number;
}

export async function fluxT2I(req: FluxT2IRequest): Promise<string> {
  if (!process.env.PIXAZO_API_KEY) throw new Error("PIXAZO_API_KEY env var not set");
  // flux-1-schnell — free tier, 9:16 portrait (768×1344)
  const res = await fetch(`${BASE}/flux-1-schnell/v1/getData`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      prompt: req.prompt,
      num_steps: req.num_steps ?? 4,
      seed: req.seed ?? Math.floor(Math.random() * 999999),
      width: 768,
      height: 1344,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Pixazo Flux T2I ${res.status}: ${err}`);
  }

  // Note: if fetch() throws "fetch failed", catch it outside with:
  // catch (e) { throw new Error(`fetch failed: ${(e as any)?.cause?.message ?? e}`); }

  const json = await res.json() as { output?: string; images?: { url: string }[] };
  const url = json.output ?? json.images?.[0]?.url;
  if (!url) throw new Error(`Pixazo Flux T2I: no image URL in response: ${JSON.stringify(json)}`);
  return url;
}

// ── Tracks BGM (async — submit + poll) ───────────────────────────────────────

export interface TracksRequest {
  prompt: string;
  instrumental?: boolean;
  duration?: number;
  bpm?: number;
  infer_steps?: number;
  guidance_scale?: number;
  seed?: number;
  lyrics?: string;
}

export async function tracksGenerate(req: TracksRequest): Promise<string> {
  // Submit
  const submitRes = await fetch(`${BASE}/tracks/v1/generate`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      instrumental: true,
      duration: 120,
      bpm: 120,
      infer_steps: 25,
      guidance_scale: 7.5,
      seed: 42,
      lyrics: "",
      ...req,
    }),
  });

  if (!submitRes.ok) {
    const err = await submitRes.text();
    throw new Error(`Pixazo Tracks submit ${submitRes.status}: ${err}`);
  }

  const submit = await submitRes.json() as { task_id?: string; request_id?: string; id?: string };
  const taskId = submit.task_id ?? submit.request_id ?? submit.id;
  if (!taskId) throw new Error(`Pixazo Tracks: no task_id in response`);

  // Poll until done (cap 10 min)
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 8_000));

    const statusRes = await fetch(`${BASE}/tracks/v1/result/${taskId}`, {
      headers: headers(),
    });
    if (!statusRes.ok) continue;

    const status = await statusRes.json() as {
      status?: string;
      output_url?: string;
      audio_url?: string;
      url?: string;
      error?: string;
    };

    const done = ["completed", "succeeded", "ready", "done"].includes(status.status ?? "");
    const failed = ["failed", "error"].includes(status.status ?? "");

    if (failed) throw new Error(`Pixazo Tracks failed: ${status.error ?? status.status}`);
    if (done) {
      const url = status.output_url ?? status.audio_url ?? status.url;
      if (!url) throw new Error("Pixazo Tracks: done but no audio URL");
      return url;
    }
  }

  throw new Error("Pixazo Tracks: timeout after 10 min");
}
