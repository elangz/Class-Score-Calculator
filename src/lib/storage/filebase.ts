/**
 * ObjectStore backed by Filebase's S3-compatible API.
 *
 * Settings: FILEBASE_ACCESS_KEY, FILEBASE_SECRET_KEY, FILEBASE_BUCKET.
 * Optional FILEBASE_ENDPOINT (defaults to https://s3.filebase.com) for
 * testing against another S3-compatible service.
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { z } from "zod";
import {
  PreconditionFailedError,
  StorageError,
  type ObjectStore,
} from "./object-store";

const ConfigSchema = z.object({
  FILEBASE_ACCESS_KEY: z.string().min(1, "FILEBASE_ACCESS_KEY is not set"),
  FILEBASE_SECRET_KEY: z.string().min(1, "FILEBASE_SECRET_KEY is not set"),
  FILEBASE_BUCKET: z.string().min(3, "FILEBASE_BUCKET is not set"),
  FILEBASE_ENDPOINT: z.string().url().default("https://s3.filebase.com"),
});

export type FilebaseConfig = z.infer<typeof ConfigSchema>;

/** True if the Filebase settings are present (not whether they're correct). */
export function isFilebaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.FILEBASE_ACCESS_KEY && env.FILEBASE_SECRET_KEY && env.FILEBASE_BUCKET);
}

export function readFilebaseConfig(env: NodeJS.ProcessEnv = process.env): FilebaseConfig {
  const result = ConfigSchema.safeParse(env);
  if (!result.success) {
    // Name the missing settings, never their values.
    throw new StorageError(
      `Filebase isn't configured: ${result.error.issues.map((i) => i.message).join("; ")}`
    );
  }
  return result.data;
}

function statusOf(error: unknown): number | undefined {
  return error instanceof S3ServiceException ? error.$metadata?.httpStatusCode : undefined;
}

function isNotFound(error: unknown): boolean {
  return (
    statusOf(error) === 404 ||
    (error instanceof S3ServiceException && (error.name === "NoSuchKey" || error.name === "NotFound"))
  );
}

function isPreconditionFailed(error: unknown): boolean {
  return (
    statusOf(error) === 412 ||
    // Some S3 services report a lost race on a conditional write as 409.
    statusOf(error) === 409 ||
    (error instanceof S3ServiceException && error.name === "PreconditionFailed")
  );
}

function wrap(action: string, error: unknown): StorageError {
  const status = statusOf(error);
  return new StorageError(
    `Filebase ${action} failed${status ? ` (HTTP ${status})` : ""}.`,
    { cause: error }
  );
}

export function createFilebaseStore(config: FilebaseConfig = readFilebaseConfig()): ObjectStore {
  const client = new S3Client({
    endpoint: config.FILEBASE_ENDPOINT,
    region: "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.FILEBASE_ACCESS_KEY,
      secretAccessKey: config.FILEBASE_SECRET_KEY,
    },
    // The SDK retries network errors, throttling and 5xx responses with
    // backoff. It never retries 412, so lost conditional writes surface at once.
    maxAttempts: 3,
  });
  const Bucket = config.FILEBASE_BUCKET;

  return {
    async get(key) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        const body = (await result.Body?.transformToString("utf-8")) ?? "";
        if (!result.ETag) throw new StorageError("Filebase returned an object without an ETag.");
        return { body, etag: result.ETag };
      } catch (error) {
        if (isNotFound(error)) return null;
        if (error instanceof StorageError) throw error;
        throw wrap("read", error);
      }
    },

    async put(key, body, options = {}) {
      try {
        const result = await client.send(
          new PutObjectCommand({
            Bucket,
            Key: key,
            Body: body,
            ContentType: "application/json",
            IfNoneMatch: options.ifNoneMatch,
            IfMatch: options.ifMatch,
          })
        );
        if (!result.ETag) throw new StorageError("Filebase didn't return an ETag for a write.");
        return result.ETag;
      } catch (error) {
        if (isPreconditionFailed(error)) throw new PreconditionFailedError(key);
        if (error instanceof StorageError) throw error;
        throw wrap("write", error);
      }
    },

    async delete(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
      } catch (error) {
        if (isNotFound(error)) return;
        throw wrap("delete", error);
      }
    },

    async list(prefix) {
      const keys: string[] = [];
      let ContinuationToken: string | undefined;
      try {
        do {
          const page = await client.send(
            new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken })
          );
          for (const item of page.Contents ?? []) if (item.Key) keys.push(item.Key);
          ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
        } while (ContinuationToken);
      } catch (error) {
        throw wrap("list", error);
      }
      return keys;
    },
  };
}
