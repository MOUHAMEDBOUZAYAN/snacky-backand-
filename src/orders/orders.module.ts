import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { OrdersController } from './orders.controller';
import { RatingsController } from './ratings.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [AuthModule, NotificationsModule, SettingsModule],
  controllers: [OrdersController, RatingsController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
