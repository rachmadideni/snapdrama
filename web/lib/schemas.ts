import { z } from "zod";

export const BriefSchema = z.object({
  logline: z.string().min(20, "Logline minimal 20 karakter").max(500),
  genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
  tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
  audience: z.string().min(1, "Pilih target audience"),
  language: z.enum(["en", "id", "zh", "es"]),
  episodes: z.coerce.number().int(),
  episodeLengthSec: z.coerce.number().int(),
  format: z.enum(["9:16", "16:9", "1:1"]),
  hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])).min(1, "Pilih minimal 1 hook"),
  references: z.array(z.string()).default([]),
});

export type Brief = z.infer<typeof BriefSchema>;
