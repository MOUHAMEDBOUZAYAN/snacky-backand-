import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { SettingsService } from './settings.service';
import { UpdateStoreSettingsDto } from './dto/settings.schemas';

@ApiTags('settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('store')
  @ApiOperation({
    summary: 'Get store opening hours and live open/closed status (public)',
    description:
      'Returns openTime, closeTime, manualClosed, closedMessage, computed isOpen (Africa/Casablanca), and nextOpenAt.',
  })
  @ApiOkResponse({ description: 'Store settings and open status' })
  getStore() {
    return this.settingsService.getStoreStatus();
  }

  @Patch('store')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update store opening hours or manual closed switch (ADMIN)',
    description:
      'Updates openTime, closeTime (HH:mm), manualClosed, and/or closedMessage.',
  })
  @ApiOkResponse({ description: 'Updated store settings and status' })
  updateStore(@Body() dto: UpdateStoreSettingsDto) {
    return this.settingsService.updateStoreSettings(dto);
  }
}
