import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { DeliveryPlacesService } from './delivery-places.service';
import {
  CreateDeliveryPlaceDto,
  DeliveryPlaceIdParamDto,
  UpdateDeliveryPlaceDto,
} from './dto/delivery-places.schemas';

@ApiTags('delivery-places')
@Controller('delivery-places')
export class DeliveryPlacesController {
  constructor(private readonly deliveryPlacesService: DeliveryPlacesService) {}

  @Get()
  @ApiOperation({
    summary: 'List active delivery places (public)',
    description: 'Ordered by sortOrder ascending.',
  })
  @ApiOkResponse({ description: 'Active delivery places' })
  listActive() {
    return this.deliveryPlacesService.listActive();
  }

  @Get('all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List all delivery places (ADMIN)',
    description: 'Active and inactive, ordered by sortOrder ascending.',
  })
  @ApiOkResponse({ description: 'All delivery places' })
  listAll() {
    return this.deliveryPlacesService.listAll();
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a delivery place (ADMIN)' })
  @ApiCreatedResponse({ description: 'Delivery place created' })
  create(@Body() dto: CreateDeliveryPlaceDto) {
    return this.deliveryPlacesService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a delivery place (ADMIN)' })
  @ApiOkResponse({ description: 'Delivery place updated' })
  update(
    @Param() params: DeliveryPlaceIdParamDto,
    @Body() dto: UpdateDeliveryPlaceDto,
  ) {
    return this.deliveryPlacesService.update(params.id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a delivery place (ADMIN)' })
  @ApiOkResponse({ description: 'Delivery place deleted' })
  remove(@Param() params: DeliveryPlaceIdParamDto) {
    return this.deliveryPlacesService.remove(params.id);
  }
}
