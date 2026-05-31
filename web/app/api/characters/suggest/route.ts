import { NextRequest, NextResponse } from "next/server";

const BASE_URL  = process.env.LLM_BASE_URL  ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY   = process.env.LLM_API_KEY   ?? "";
const MODEL     = process.env.LLM_FAST_MODEL ?? "seed-2-0-mini-260215";

const SYSTEM_PROMPT = `You are a Chinese short drama (微短剧) character designer.
Generate a COMPLETE CHARACTER CONSISTENCY SHEET in JSON format.
Every field must be specific — vague answers break visual and narrative consistency.
Output ONLY valid JSON matching the schema below.

Return this exact JSON structure (all fields optional except name):
{
  "name": "string — character full name",
  "gender": "male|female|other",
  "ageRange": "teen|young-adult|adult|middle-aged|elderly",
  "ethnicity": "chinese|korean|japanese|southeast-asian|south-asian|western|african|latino|middle-eastern|mixed",
  "characterTrope": "ceo|cinderella|pure-lead|avenger|black-belly|strong-female|pitiful-lead|femme-fatale|second-male|scheming-rival",
  "emotionalType": "cold|warm|tsundere|fierce|cheerful|scheming",
  "socialClass": "ceo-executive|wealthy-heir|celebrity|middle-class|commoner|ancient-nobility",
  "faceDescription": "specific facial features that never change between scenes",
  "hairDescription": "hair style and color — always identical",
  "signatureOutfit": "the outfit audiences remember this character by",
  "colorPalette": "2-3 colors defining their visual identity",
  "defaultExpression": "resting face — what audiences see most",
  "signatureEmotion": "the defining look in peak dramatic moments",
  "shotStyle": "camera framing that makes this character most powerful",
  "recurringGesture": "physical habit that appears repeatedly — builds recognition",
  "speechPattern": "how they talk: vocabulary, rhythm, sentence length",
  "personalityTags": ["tag1", "tag2", "tag3"],
  "coreWound": "the backstory trauma that explains all behavior",
  "signatureConflict": "one sentence that creates tension in every scene",
  "description": "2-3 sentence character bio and arc direction"
}

Rules:
- Make fields INTERNALLY CONSISTENT — trope, emotional type, speech pattern, core wound must all align
- faceDescription must specify ethnicity-appropriate features
- colorPalette must match the emotional type (cold characters = cool tones, warm = warm tones)
- signatureConflict must be one compelling sentence that works as a logline for this character
- personalityTags: 3-5 specific adjectives`;

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return NextResponse.json({ error: "LLM_API_KEY not set" }, { status: 500 });
  }

  const body = await req.json().catch(() => ({}));
  // Build context from whatever the user has already filled in
  const hints: string[] = [];
  if (body.characterTrope) hints.push(`Trope: ${body.characterTrope}`);
  if (body.emotionalType)  hints.push(`Emotional type: ${body.emotionalType}`);
  if (body.gender)         hints.push(`Gender: ${body.gender}`);
  if (body.ethnicity)      hints.push(`Ethnicity: ${body.ethnicity}`);
  if (body.socialClass)    hints.push(`Social class: ${body.socialClass}`);
  if (body.name)           hints.push(`Name hint: ${body.name}`);

  const userMessage = hints.length > 0
    ? `Generate a character with these constraints:\n${hints.join("\n")}\n\nFill in all remaining fields consistently.`
    : "Generate a compelling Chinese short drama character. Choose any trope and make all fields internally consistent.";

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userMessage },
      ],
      temperature: 0.85,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return NextResponse.json({ error: `LLM error: ${res.status}`, detail: err }, { status: 502 });
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) return NextResponse.json({ error: "Empty LLM response" }, { status: 502 });

  try {
    const suggestion = JSON.parse(content);
    return NextResponse.json(suggestion);
  } catch {
    return NextResponse.json({ error: "Failed to parse LLM JSON response" }, { status: 502 });
  }
}
