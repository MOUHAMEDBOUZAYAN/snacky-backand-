import {
  BadRequestException,
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  UploadResponseDto,
} from './dto/uploads.schemas';
import { UploadsService } from './uploads.service';

@ApiTags('uploads')
@Controller('uploads')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post()
  @ApiOperation({
    summary: 'Upload a menu image (ADMIN)',
    description:
      'Multipart form-data field "file". Accepts JPEG/PNG/WebP up to 5 MB. Stores in Cloudinary folder snacky/menu with auto quality/format and max width 1000px. Returns { url, publicId }.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'JPEG, PNG, or WebP image (max 5 MB)',
        },
      },
    },
  })
  @ApiOkResponse({
    description: 'Uploaded image',
    type: UploadResponseDto,
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES },
      fileFilter: (_req, file, callback) => {
        if (
          !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(
            file.mimetype,
          )
        ) {
          callback(
            new BadRequestException(
              'Only JPEG, PNG, and WebP images are allowed',
            ),
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File) {
    return this.uploadsService.uploadImage(file);
  }

  @Delete('*publicId')
  @ApiOperation({
    summary: 'Delete a Cloudinary image (ADMIN)',
    description:
      'Pass the Cloudinary public_id as a path (may include folders), e.g. /uploads/snacky/menu/abc123. URL-encode if needed.',
  })
  @ApiParam({
    name: 'publicId',
    description: 'Cloudinary public_id (e.g. snacky/menu/xyz)',
    example: 'snacky/menu/abc123',
  })
  @ApiOkResponse({ description: 'Image deleted' })
  remove(@Param('publicId') publicId: string) {
    return this.uploadsService.deleteImage(publicId);
  }
}
