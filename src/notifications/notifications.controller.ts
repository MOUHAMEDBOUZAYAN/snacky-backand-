import { Body, Controller, Delete, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import {
  DeletePushTokenDto,
  RegisterPushTokenDto,
} from './dto/notifications.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth.types';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Post('register-token')
  @ApiOperation({
    summary: 'Register Expo push token',
    description:
      'Upserts the Expo push token for the current user (deduped by token; reassigns to current user if already stored).',
  })
  @ApiCreatedResponse({ description: 'Token registered' })
  registerToken(
    @Body() dto: RegisterPushTokenDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.notificationsService.registerToken(user.id, dto);
  }

  @Delete('token')
  @ApiOperation({
    summary: 'Unregister Expo push token',
    description: 'Removes the token for the current user (e.g. on logout).',
  })
  @ApiOkResponse({ description: 'Token deleted (or already absent)' })
  deleteToken(@Body() dto: DeletePushTokenDto, @CurrentUser() user: AuthUser) {
    return this.notificationsService.deleteToken(user.id, dto);
  }
}
