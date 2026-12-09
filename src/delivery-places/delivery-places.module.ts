import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DeliveryPlacesController } from './delivery-places.controller';
import { DeliveryPlacesService } from './delivery-places.service';

@Module({
  imports: [AuthModule],
  controllers: [DeliveryPlacesController],
  providers: [DeliveryPlacesService],
  exports: [DeliveryPlacesService],
})
export class DeliveryPlacesModule {}
