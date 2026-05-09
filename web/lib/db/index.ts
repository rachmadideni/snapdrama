import { createDb } from "@snapdrama/db";

export const db = createDb(process.env.DATABASE_URL!);
