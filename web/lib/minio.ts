import { S3Client, PutObjectCommand, CreateBucketCommand, HeadBucketCommand, PutBucketPolicyCommand } from "@aws-sdk/client-s3";

const s3 = new S3Client({
  endpoint: process.env.MINIO_ENDPOINT ?? "http://localhost:9000",
  region: "us-east-1",
  credentials: {
    accessKeyId: process.env.MINIO_ACCESS_KEY ?? "snapdrama",
    secretAccessKey: process.env.MINIO_SECRET_KEY ?? "snapdrama123",
  },
  forcePathStyle: true,
});

const BUCKET = process.env.MINIO_BUCKET ?? "snapdrama";
const PUBLIC_URL = process.env.MINIO_PUBLIC_URL ?? `http://localhost:9000/${BUCKET}`;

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
