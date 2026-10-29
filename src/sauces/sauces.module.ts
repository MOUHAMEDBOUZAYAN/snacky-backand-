import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SaucesController } from './sauces.controller';
import { SaucesService } from './sauces.service';

@Module({
  imports: [AuthModule],
  controllers: [SaucesController],
  providers: [SaucesService],
  exports: [SaucesService],
})
export class SaucesModule {}
