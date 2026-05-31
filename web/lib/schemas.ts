import { z } from "zod";

export const BriefSchema = z.object({
  logline: z.string().min(20, "Logline minimal 20 karakter").max(500),
  genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
  tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
  audience: z.string().min(1, "Pilih target audience"),
  language: z.enum(["en", "id"]),
  episodes: z.coerce.number().int(),
  episodeLengthSec: z.coerce.number().int(),
  format: z.enum(["9:16", "16:9", "1:1"]),
  hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])).min(1, "Pilih minimal 1 hook"),
  references: z.array(z.string()).default([]),
});

export type Brief = z.infer<typeof BriefSchema>;

export const CharacterSchema = z.object({
  // Identity
  name:             z.string().min(1, "Name is required").max(100),
  gender:           z.enum(["male", "female", "other"]).optional(),
  ageRange:         z.enum(["teen", "young-adult", "adult", "middle-aged", "elderly"]).optional(),
  ethnicity:        z.enum(["chinese", "korean", "japanese", "southeast-asian", "south-asian", "western", "african", "latino", "middle-eastern", "mixed"]).optional(),
  characterTrope:   z.enum(["ceo", "cinderella", "pure-lead", "avenger", "black-belly", "strong-female", "pitiful-lead", "femme-fatale", "second-male", "scheming-rival"]).optional(),
  emotionalType:    z.enum(["cold", "warm", "tsundere", "fierce", "cheerful", "scheming"]).optional(),
  socialClass:      z.enum(["ceo-executive", "wealthy-heir", "celebrity", "middle-class", "commoner", "ancient-nobility"]).optional(),
  // Visual Anchor
  referenceImageUrl:  z.string().url().optional(),
  referenceImageHash: z.string().optional(),
  faceDescription:  z.string().max(300).optional(),
  hairDescription:  z.string().max(200).optional(),
  signatureOutfit:  z.string().max(300).optional(),
  colorPalette:     z.string().max(200).optional(),
  // Expression Signature
  defaultExpression: z.string().max(400).optional(),
  signatureEmotion:  z.string().max(400).optional(),
  shotStyle:         z.string().max(400).optional(),
  // Behavioral Signature
  recurringGesture: z.string().max(400).optional(),
  speechPattern:    z.string().max(500).optional(),
  personalityTags:  z.array(z.string()).default([]),
  // Narrative Anchor
  coreWound:         z.string().max(500).optional(),
  signatureConflict: z.string().max(500).optional(),
  description:       z.string().max(1000).optional(),
});

export type CharacterInput = z.infer<typeof CharacterSchema>;
