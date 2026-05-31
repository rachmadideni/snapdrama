import { NextRequest, NextResponse } from "next/server";
import { uploadBuffer } from "@/lib/minio";
import crypto from "crypto";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

export async function POST(req: NextRequest) {
  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Invalid form data" }, { status: 400 });

  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "Only JPEG, PNG, WEBP allowed" }, { status: 400 });
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const hash   = crypto.createHash("md5").update(buffer).digest("hex");
  const ext    = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key    = `characters/refs/${hash}.${ext}`;

  const url = await uploadBuffer(buffer, file.type, key);

  return NextResponse.json({ url, hash });
}
