import { S3Client, PutObjectCommand, CreateBucketCommand, HeadBucketCommand, PutBucketPolicyCommand } from "@aws-sdk/client-s3";

// Storage provider priority: B2 → R2 → MinIO (local dev)
// B2:    set B2_KEY_ID + B2_APPLICATION_KEY + B2_ENDPOINT + B2_BUCKET + B2_PUBLIC_URL
// R2:    set CF_ACCOUNT_ID + R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY + R2_BUCKET + R2_PUBLIC_URL
// MinIO: set MINIO_ENDPOINT (or use defaults) — local dev only
const provider = process.env.B2_KEY_ID
  ? "b2"
  : process.env.CF_ACCOUNT_ID
  ? "r2"
  : "minio";

const s3 = provider === "b2"
  ? new S3Client({
      endpoint: `https://${process.env.B2_ENDPOINT}`,
      region: process.env.B2_REGION ?? "us-west-004",
      credentials: {
        accessKeyId:     process.env.B2_KEY_ID             ?? "",
        secretAccessKey: process.env.B2_APPLICATION_KEY    ?? "",
      },
      forcePathStyle: true,
    })
  : provider === "r2"
  ? new S3Client({
      region: "auto",
      endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
      },
    })
  : new S3Client({
      endpoint: process.env.MINIO_ENDPOINT ?? "http://localhost:9000",
      region: "us-east-1",
      credentials: {
        accessKeyId: process.env.MINIO_ACCESS_KEY ?? "snapdrama",
        secretAccessKey: process.env.MINIO_SECRET_KEY ?? "snapdrama123",
      },
      forcePathStyle: true,
    });

const BUCKET = provider === "b2"
  ? (process.env.B2_BUCKET ?? "snapdrama-assets")
  : provider === "r2"
  ? (process.env.R2_BUCKET ?? "snapdrama-assets")
  : (process.env.MINIO_BUCKET ?? "snapdrama");

const PUBLIC_URL = provider === "b2"
  ? (process.env.B2_PUBLIC_URL ?? "")
  : provider === "r2"
  ? (process.env.R2_PUBLIC_URL ?? "https://pub-placeholder.r2.dev")
  : (process.env.MINIO_PUBLIC_URL ?? `http://localhost:9000/${BUCKET}`);

let bucketReady = false;

let ensurePromise: Promise<void> | null = null;

async function ensureBucket(): Promise<void> {
  if (bucketReady) return;
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: BUCKET }));
    } catch {
      try {
        await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
      } catch (err) {
        const code = (err as { Code?: string; name?: string }).Code ?? (err as { name?: string }).name;
        if (code !== "BucketAlreadyOwnedByYou" && code !== "BucketAlreadyExists") throw err;
      }
      await s3.send(
        new PutBucketPolicyCommand({
          Bucket: BUCKET,
          Policy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [{ Effect: "Allow", Principal: { AWS: ["*"] }, Action: ["s3:GetObject"], Resource: [`arn:aws:s3:::${BUCKET}/*`] }],
          }),
        }),
      );
    }
    bucketReady = true;
  })();
  return ensurePromise;
}

export function toCharacterKey(name: string): string {
  return `cs_${name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "")}`;
}

export async function uploadBuffer(buffer: Buffer, contentType: string, key: string): Promise<string> {
  await ensureBucket();
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );
  return `${PUBLIC_URL}/${key}`;
}

export async function uploadFromUrl(sourceUrl: string, key: string): Promise<string> {
  await ensureBucket();
  const res = await fetch(sourceUrl);
  if (!res.ok) throw new Error(`Failed to fetch source image: ${res.status} ${res.statusText}`);

  const contentType = res.headers.get("content-type") ?? "image/jpeg";
  const buffer = Buffer.from(await res.arrayBuffer());

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    }),
  );

  return `${PUBLIC_URL}/${key}`;
}
