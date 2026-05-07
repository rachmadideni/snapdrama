import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const BodySchema = z.object({
  brief: z.object({
    logline: z.string(),
    genre: z.string(),
    tone: z.string(),
    audience: z.string(),
    language: z.string(),
  }),
  arc: z.object({
    title: z.string().optional(),
    theme: z.string().optional(),
    characters: z.array(z.object({
      name: z.string(),
      role: z.string().optional(),
      age: z.union([z.string(), z.number()]).optional(),
      traits: z.array(z.string()).optional(),
    })).optional(),
  }),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { brief, arc } = parsed.data;
  const characters = arc.characters ?? [];

  const prompt = `You are a visual development artist creating AI image generation reference sheets for a ${brief.genre} web drama series (${brief.tone} tone, audience: ${brief.audience}).

Series: "${arc.title ?? "Untitled"}"
Theme: ${arc.theme ?? "N/A"}
Logline: ${brief.logline}

Create a CHARACTER VISUAL REFERENCE SHEET for each character. These prompts will be used in AI image generators to maintain consistent character appearance across all scenes.

CHARACTERS:
${characters.map((c, i) => `${i + 1}. ${c.name}${c.role ? ` (${c.role})` : ""}${c.age ? `, age ${c.age}` : ""}${c.traits?.length ? ` — ${c.traits.join(", ")}` : ""}`).join("\n")}

## Prompt Formula
Every pose prompt must follow: [character anchor] + [base position] + [arm/hand modifier] + [emotional/contextual detail] + [technical suffix]

- character anchor: full name + hair + eyes + skin + build + outfit (must be identical across all poses for this character)
- technical suffix: always end with "white background, studio lighting, sharp focus, photorealistic, 9:16 vertical"

## Pose Selection Rules
- frontNeutral: contrapposto stance (weight on one foot, slight hip shift) — establishes canonical look
- signaturePose: pick pose that reveals personality from traits. Use layering: base position + arm modifier + emotional detail. Examples:
  - confident/ambitious → "standing straight, hands on hips, chin lifted, determined expression"
  - reserved/cold → "standing with arms crossed, weight shifted to one side, guarded expression"
  - warm/nurturing → "slight forward lean, hands clasped in front, soft open expression"
  - playful/bold → "weight on one foot, one hand in pocket, slight smirk"
- sideProfile: left side profile, neutral standing — technical reference for face/silhouette consistency
- backView: back view, neutral standing — technical reference for hair/outfit detail
- bust: close-up bust shot (shoulders to top of head), front-facing, expressive — for face consistency

Return a JSON array. Each object must be:
{
  "name": "character name",
  "physicalDescription": "hair color, style, length — eye color — skin tone — build/height — distinguishing features",
  "typicalOutfit": "specific outfit: fabric, fit, color palette, accessories — chosen for their role and drama tone",
  "visualPromptSnippet": "ANCHOR — compact self-contained descriptor used as prefix in scene prompts. Must include: name, hair, eyes, skin, build, signature outfit. Example: 'Elena Cruz, long straight dark brown hair, deep brown eyes, light olive skin, slim 168cm, fitted black blazer and tailored trousers'",
  "posePrompts": {
    "frontNeutral": "[character anchor], full body, front view, contrapposto stance, weight on left foot, arms relaxed at sides, neutral expression, [technical suffix]",
    "signaturePose": "[character anchor], full body, [base position from traits], [arm/hand modifier], [emotional detail matching personality], [technical suffix]",
    "sideProfile": "[character anchor], full body, left side profile, standing straight, arms at sides, neutral expression, [technical suffix]",
    "backView": "[character anchor], full body, back view, standing straight, arms at sides, [technical suffix]",
    "bust": "[character anchor], bust shot, front facing, [signature emotional expression from traits], shallow depth of field, [technical suffix]"
  }
}

CRITICAL RULES:
- All posePrompts must be fully expanded — no placeholders, no variables
- character anchor must be word-for-word identical across all 5 poses for the same character
- Do NOT combine contradictory positions (arms crossed + hands on hips)
- signaturePose must reflect the character's personality traits — not generic
- Language: English only
- Return ONLY the JSON array, no explanation, no markdown`;

  return NextResponse.json({ prompt });
}
