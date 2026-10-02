import { Global, Module } from '@nestjs/common';
import { CloudinaryProvider } from './cloudinary.provider';
import { CLOUDINARY } from './cloudinary.constants';

@Global()
@Module({
  providers: [CloudinaryProvider],
  exports: [CLOUDINARY],
})
export class CloudinaryModule {}
