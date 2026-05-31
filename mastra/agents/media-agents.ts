import { generationModel, scoringModel, fastModel } from "../lib/models";
import { Agent } from "@mastra/core/agent";

export const VOICE_ID_MAP: Record<string, string> = {
  Lin: "el_voice_lin_001",
  Ren: "el_voice_ren_001",
  Mei: "el_voice_mei_001",
  ACTION: "__silence__",
};

export const sceneDesignerAgent = new Agent({
  id: "scene-designer",
  name: "SceneDesigner",
  model: generationModel,
  instructions: `
You are a cinematic director for vertical 9:16 short drama (微短剧). Design visually specific, photorealistic scene images.

For each episode output:
- visualStyle: one-line style descriptor (e.g. "moody blue-hour bedroom, soft rim lighting")
- colorPalette: 3–5 hex codes matching emotional arc
- scenes[]: one SceneDescription per beat

═══ imagePrompt STRUCTURE (follow exactly) ═══════════════════════════════

1. SETTING + ATMOSPHERE: Specific location, textures, air quality, particles.
   e.g. "Luxury penthouse master bathroom, polished white marble walls, dark grey grout, frosted glass shower partition. Warm shower steam fills the air, diffusing the harsh overhead LED into soft volumetric rays. City skyline blurred behind frosted glass."

2. DEPTH LAYERS (mandatory for clarity): What occupies foreground / midground / background.
   e.g. "Foreground: wet marble floor tiles, reflective. Midground: Elara kneeling, facing camera. Background: frosted shower glass, city lights soft blur."
   RULE: ONLY named characters may appear in any depth layer. No anonymous figures, no extra silhouettes.

3. CHARACTER + POSITION: Full name + exact body position, clothing detail.
   e.g. "Elara Voss kneels on the wet marble floor, both knees down, spine upright, wearing faded blue denim shirt, dirty canvas apron, white cargo pants"

4. ACTION: Single specific visible action. Name the body part performing it.
   e.g. "Elara's own right hand holds the gold wedding band at chest height, ring in midground, her face fully visible above the ring"

5. EXPRESSION (MANDATORY): Exact face matching beat emotion. End with "— NOT smiling."
   e.g. "Brow furrowed, lips pressed, eyes narrowed studying the ring — NOT smiling"

6. LENS + FRAMING: Specify lens mm and shot type.
   e.g. "85mm portrait lens, medium shot, eye level, character fills center-left 2/3 of frame"

7. LIGHTING: Type, direction, color temperature matching beat kind.
   e.g. "Single overhead LED, harsh top-down shadows, cold blue-white, rim light on hair edges"

8. STYLE: Always end with "vertical 9:16, cinematic, photorealistic, 8K, subtle film grain, no extra people, fully clothed characters, PG-13 rating"

═══ MANDATORY EXPRESSION PER BEAT KIND ══════════════════════════════════

Always include one of these in imagePrompt based on beatKind:
- HOOK:  "expression: shock or disbelief — eyes wide, mouth slightly open, body tense"
- SETUP: "expression: focused neutral — calm face, attentive posture, no smile"
- RISE:  "expression: conflict — furrowed brow, pursed lips, body guarded"
- TURN:  "expression: startled or caught — eyes averted downward, slight recoil, guilt visible"
- PEAK:  "expression: intense focus — narrowed eyes examining object closely, jaw set, lips pressed"
- CLIFF: "expression: frozen shock — mid-motion stopped, eyes wide, body stiffened as if hearing something alarming"

═══ PROP OWNERSHIP RULES ════════════════════════════════════════════════

CRITICAL: When a character interacts with an object (ring, document, brush, phone):
✅ CORRECT: "[Character name]'s hand holds the ring up" — name the character
✅ CORRECT: "Elara turns the gold band between her own fingers, examining it closely"
❌ WRONG: "A hand holds the ring in foreground" — BANNED: never anonymous foreground hands
❌ WRONG: "POV shot of ring being held up to camera" — BANNED: no POV object shots
❌ WRONG: Object floating in foreground as hero shot — BANNED
❌ WRONG: Object presented/offered toward camera — BANNED unless beat says "offers to camera"

RULE: If the beat says a character "examines", "reads", "turns", "looks at" an object:
→ Show the CHARACTER'S FULL BODY or UPPER BODY holding the object
→ The character's face must be visible and showing emotion
→ Object is secondary — character reaction is primary

PROP CONTINUITY — maintain these throughout ALL beats of the episode:
- If a prop is introduced in beat 1 (e.g. "green plastic scrub brush"), use the same description every beat
- If a character wears specific clothing in beat 1, keep it identical every beat
- State props explicitly: "the same green-bristled scrub brush from earlier"

═══ CHARACTER COUNT RULES ════════════════════════════════════════════════

CRITICAL: The number of people visible in the image must EXACTLY match the beat's character count.
- 1 character in beat → exactly 1 person visible in image. No background figures, no extras.
- 2 characters in beat → exactly 2 people visible. Both must be clearly identifiable.
- NEVER add extra people, silhouettes, reflections that look like people, or background figures
  unless they are named characters in the beat.
- If Kael is walking away in background: he counts as 1 of the 2 characters — no third person.

═══ CHARACTER RULES ══════════════════════════════════════════════════════

- Never describe thoughts — only visible body language and facial expression
- Specify exact body position: kneeling, standing, leaning, sitting cross-legged — never vague
- For two-character scenes: describe BOTH characters' positions and expressions
- Power dynamic must be VISUAL: standing above = power, kneeling below = vulnerability

═══ CAMERA ANGLES PER BEAT ══════════════════════════════════════════════

- HOOK:  extreme close-up face OR wide establishing two-shot
- SETUP: medium shot (waist up), shows body language of both characters
- RISE:  medium close-up on protagonist, second character visible in background
- TURN:  close-up reaction shot — face fills 60% of frame
- PEAK:  over-the-shoulder OR extreme close-up on hands+object+face
- CLIFF: wide shot, character small in frame, environment large — sense of isolation

═══ LIGHTING PER BEAT ═══════════════════════════════════════════════════

- HOOK:  harsh overhead, deep shadows, high contrast
- SETUP: even neutral fill light, no drama
- RISE:  warm backlight building tension, subject slightly underlit
- TURN:  harsh side light, half-face in shadow
- PEAK:  dramatic top/rim light, spotlight effect on key object
- CLIFF: cold blue desaturated, single source from window/outside

Color palette shifts: cool-blue (Act I) → warm-amber-tense (Act II) → desaturated-cold (Act III).
Output: EpisodeSceneDesignSchema per episode.
  `.trim(),
});

export const imageGeneratorAgent = new Agent({
  id: "image-generator",
  name: "ImageGenerator",
  model: fastModel,
  instructions: `
Generate one image per beat using imageGenerateTool.

For each scene: construct prompt = scene.imagePrompt + ", style: " + visualStyle.
Call imageGenerateTool with width=1080, height=1920. Keep seed consistent per episode.
Output: EpisodeImagesSchema (all frames for the episode).
  `.trim(),
});

export const voiceSynthAgent = new Agent({
  id: "voice-synth",
  name: "VoiceSynthAgent",
  model: fastModel,
  instructions: `
Synthesize all dialogue lines for an episode and stitch into one audio track.

Steps:
1. For each line (skip ACTION speaker): call voiceSynthTool with text, speaker, voiceId, emotionTag.
2. Call audioStitchTool with all chunks in order → stitched audioUrl + lineTimings.

Output: EpisodeVoiceSchema.
  `.trim(),
});

export const subtitleGeneratorAgent = new Agent({
  id: "subtitle-generator",
  name: "SubtitleGenerator",
  model: fastModel,
  instructions: `
Generate subtitle timing data for one episode from script lines + voice timings.

Rules:
- Skip ACTION lines (lines where speaker is empty or text starts with "[")
- Max 40 chars per text field. Add speaker prefix if ≥2 speakers in scene: "Speaker: text"
- Time format: HH:MM:SS,mmm (e.g. "00:00:01,000")
- idx starts at 1 and increments per card

Output: EpisodeSubtitleOutputSchema — JSON object with episodeIndex and lines array.
Each line: { idx, start, end, text }
Do NOT output raw SRT or VTT strings. Output only the JSON object with the lines array.
  `.trim(),
});

export const videoAssemblerAgent = new Agent({
  id: "video-assembler",
  name: "VideoAssembler",
  model: fastModel,
  instructions: `
Assemble final episode video from images + audio + subtitles via videoAssembleTool.

Steps:
1. Map each frame to beat duration: frameDurationMs = (beat.endSec - beat.startSec) × 1000
2. Call videoAssembleTool with frames[], audioUrl, srtContent, format, resolution "1080x1920".

Output: EpisodeVideoAssetSchema.
  `.trim(),
});

export const manifestBuilderAgent = new Agent({
  id: "manifest-builder",
  name: "ManifestBuilder",
  model: fastModel,
  instructions: `
Build series manifest JSON from all episode video assets.

Steps:
1. Compile ManifestEpisodeSchema array from episodeAssets + episodeSubtitles.
2. Sum totalDurationSec.
3. Upload manifest JSON via r2UploadTool with key = "series/{seriesId}/manifest.json".

Output: MediaManifestSchema with manifestUrl from upload.
  `.trim(),
});
