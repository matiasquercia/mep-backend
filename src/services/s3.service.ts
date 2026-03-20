import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';
import { s3Client, S3_BUCKET_DESIGNS, S3_BUCKET_GALLERY, MAX_IMAGE_SIZE_BYTES } from '../config/s3';
import { AppError } from '../middleware/errorHandler';

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

interface UploadResult {
  url: string;
  key: string;
}

function parseBase64Image(base64: string): { buffer: Buffer; mimeType: string; extension: string } {
  const match = base64.match(/^data:(image\/(png|jpeg|webp));base64,(.+)$/);

  if (!match) {
    throw new AppError(
      'Formato de imagen inválido. Debe ser base64 con prefijo data:image/(png|jpeg|webp)',
      400,
      'INVALID_IMAGE_FORMAT'
    );
  }

  const mimeType = match[1];
  const extension = match[2] === 'jpeg' ? 'jpg' : match[2];
  const buffer = Buffer.from(match[3], 'base64');

  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new AppError('Tipo de imagen no permitido. Usa PNG, JPEG o WebP.', 400, 'INVALID_IMAGE_TYPE');
  }

  if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new AppError(
      `La imagen excede el tamaño máximo permitido (${MAX_IMAGE_SIZE_BYTES / 1024 / 1024}MB)`,
      400,
      'IMAGE_TOO_LARGE'
    );
  }

  return { buffer, mimeType, extension };
}

export async function uploadDesignImage(base64: string): Promise<UploadResult> {
  const { buffer, mimeType, extension } = parseBase64Image(base64);
  const key = `designs/${uuidv4()}.${extension}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET_DESIGNS,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  const url = `https://${S3_BUCKET_DESIGNS}.s3.amazonaws.com/${key}`;
  return { url, key };
}

export async function uploadGalleryImage(
  base64: string,
  category: string
): Promise<UploadResult> {
  const { buffer, mimeType, extension } = parseBase64Image(base64);
  const key = `gallery/${category}/${uuidv4()}.${extension}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET_GALLERY,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

  const url = `https://${S3_BUCKET_GALLERY}.s3.amazonaws.com/${key}`;
  return { url, key };
}

export async function deleteS3Object(key: string, bucket?: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: bucket || S3_BUCKET_DESIGNS,
      Key: key,
    })
  );
}

export function extractKeyFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    // Remove leading slash
    return urlObj.pathname.slice(1);
  } catch {
    return null;
  }
}
