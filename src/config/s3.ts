import { S3Client } from '@aws-sdk/client-s3';
import dotenv from 'dotenv';

dotenv.config();

export const s3Client = new S3Client({
  region: process.env.AWS_S3_REGION || process.env.AWS_REGION || 'us-east-1',
});

export const S3_BUCKET_DESIGNS = process.env.S3_BUCKET_NAME || 'mep-design-uploads';
export const S3_BUCKET_GALLERY = process.env.S3_BUCKET_GALLERY || 'mep-design-gallery';

export const MAX_IMAGE_SIZE_MB = parseInt(process.env.MAX_FILE_SIZE_MB || '10');
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;
