import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { CLOUDINARY } from '../cloudinary/cloudinary.constants';
import type { CloudinaryClient } from '../cloudinary/cloudinary.provider';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  type UploadResponse,
} from './dto/uploads.schemas';

type CloudinaryDestroyResult = {
  result?: string;
};

@Injectable()
export class UploadsService {
  constructor(
    @Inject(CLOUDINARY) private readonly cloudinary: CloudinaryClient,
  ) {}

  assertValidImage(file: Express.Multer.File | undefined): Express.Multer.File {
    if (!file) {
      throw new BadRequestException('File is required (field name: "file")');
    }

    if (
      !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)
    ) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are allowed',
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Image must be 5 MB or smaller');
    }

    return file;
  }

  async uploadImage(file: Express.Multer.File): Promise<UploadResponse> {
    const valid = this.assertValidImage(file);

    try {
      const result = await new Promise<{
        secure_url: string;
        public_id: string;
      }>((resolve, reject) => {
        const stream = this.cloudinary.uploader.upload_stream(
          {
            folder: 'snacky/menu',
            resource_type: 'image',
            transformation: [
              { width: 1000, crop: 'limit' },
              { quality: 'auto', fetch_format: 'auto' },
            ],
          },
          (error, uploaded) => {
            if (error || !uploaded?.secure_url || !uploaded.public_id) {
              reject(
                error instanceof Error
                  ? error
                  : new Error(
                      typeof error === 'string'
                        ? error
                        : 'Cloudinary upload returned no result',
                    ),
              );
              return;
            }
            resolve({
              secure_url: uploaded.secure_url,
              public_id: uploaded.public_id,
            });
          },
        );
        stream.end(valid.buffer);
      });

      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Cloudinary upload failed';
      throw new InternalServerErrorException(message);
    }
  }

  async deleteImage(
    publicId: string,
  ): Promise<{ deleted: true; publicId: string }> {
    const normalized = decodeURIComponent(publicId).replace(/^\/+/, '');
    if (!normalized) {
      throw new BadRequestException('publicId is required');
    }

    try {
      const result = (await this.cloudinary.uploader.destroy(normalized, {
        resource_type: 'image',
      })) as CloudinaryDestroyResult;

      if (result.result === 'not found') {
        throw new NotFoundException(`Image "${normalized}" not found`);
      }

      if (result.result !== 'ok') {
        throw new InternalServerErrorException(
          `Failed to delete image: ${result.result ?? 'unknown'}`,
        );
      }

      return { deleted: true, publicId: normalized };
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Cloudinary delete failed';
      throw new InternalServerErrorException(message);
    }
  }
}
