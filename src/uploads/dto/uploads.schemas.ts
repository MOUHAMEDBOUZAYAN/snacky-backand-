import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const uploadResponseSchema = z.object({
  url: z.string().url(),
  publicId: z.string().min(1),
});

export const deleteUploadParamSchema = z.object({
  /** Cloudinary public_id — may include folder segments (URL-encoded in path). */
  publicId: z.string().trim().min(1).max(500),
});

export class UploadResponseDto extends createZodDto(uploadResponseSchema) {}
export class DeleteUploadParamDto extends createZodDto(
  deleteUploadParamSchema,
) {}

export type UploadResponse = z.infer<typeof uploadResponseSchema>;
