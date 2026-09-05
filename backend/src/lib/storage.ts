import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { createWriteStream, createReadStream, existsSync, mkdirSync, unlinkSync, statSync } from 'fs';
import { pipeline } from 'stream/promises';
import path from 'path';
import { env } from '../config/env';
import { log } from './logger';

export interface StoredFile {
  key: string;
  url?: string;
}

export interface StorageProvider {
  readonly name: string;
  save(filePath: string, key: string, mime: string): Promise<StoredFile>;
  download(key: string): Promise<NodeJS.ReadableStream>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  getUrl(key: string): Promise<string | undefined>;
}

function safeJoin(root: string, key: string): string {
  const normalized = path.normalize(key).replace(/^([.][.][\\/])+/, '');
  const target = path.resolve(root, normalized);
  if (!target.startsWith(path.resolve(root))) {
    throw new Error('Invalid storage key');
  }
  return target;
}

export class LocalStorageProvider implements StorageProvider {
  readonly name = 'local';

  constructor(private root: string) {
    mkdirSync(root, { recursive: true });
  }

  private resolve(key: string): string {
    return safeJoin(this.root, key);
  }

  async save(filePath: string, key: string, _mime: string): Promise<StoredFile> {
    const dest = this.resolve(key);
    mkdirSync(path.dirname(dest), { recursive: true });
    await pipeline(createReadStream(filePath), createWriteStream(dest));
    return { key, url: undefined };
  }

  download(key: string): Promise<NodeJS.ReadableStream> {
    return Promise.resolve(createReadStream(this.resolve(key)));
  }

  async delete(key: string): Promise<void> {
    const dest = this.resolve(key);
    if (existsSync(dest)) unlinkSync(dest);
  }

  async exists(key: string): Promise<boolean> {
    const dest = this.resolve(key);
    return existsSync(dest) && statSync(dest).isFile();
  }

  async getUrl(key: string): Promise<string | undefined> {
    if (env.apiUrl) {
      return `${env.apiUrl}/api/files/serve/${key}`;
    }
    return undefined;
  }
}

export class S3StorageProvider implements StorageProvider {
  readonly name = 's3';
  private client: S3Client;
  private bucket: string;

  constructor() {
    this.bucket = env.s3.bucket ?? '';
    if (!this.bucket) throw new Error('S3_BUCKET is required when STORAGE_PROVIDER=s3');
    this.client = new S3Client({
      endpoint: env.s3.endpoint || undefined,
      region: env.s3.region,
      forcePathStyle: !env.s3.publicUrl,
      credentials: env.s3.accessKey
        ? { accessKeyId: env.s3.accessKey, secretAccessKey: env.s3.secretKey ?? '' }
        : undefined,
    });
  }

  async save(filePath: string, key: string, mime: string): Promise<StoredFile> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentType: mime,
      })
    );
    return { key, url: await this.getUrl(key) ?? undefined };
  }

  async download(key: string): Promise<NodeJS.ReadableStream> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key })
    );
    return res.Body as NodeJS.ReadableStream;
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async getUrl(key: string): Promise<string | undefined> {
    if (env.s3.publicUrl) return `${env.s3.publicUrl.replace(/\/$/, '')}/${key}`;
    return `${env.apiUrl}/api/files/serve/${key}`;
  }
}

let storage: StorageProvider | null = null;

export function getStorage(): StorageProvider {
  if (storage) return storage;
  if (env.storageProvider === 's3') {
    storage = new S3StorageProvider();
  } else {
    storage = new LocalStorageProvider(env.uploadDir);
  }
  log(`Storage provider: ${storage.name}`);
  return storage;
}
