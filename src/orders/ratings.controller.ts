import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { OrdersService } from './orders.service';
import { ListRatingsQueryDto } from './dto/orders.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('ratings')
@Controller('ratings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@ApiBearerAuth()
export class RatingsController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @ApiOperation({
    summary: 'List order ratings (ADMIN)',
    description:
      'Paginated ratings with customer/driver names and scores. Filter by driverId and date range.',
  })
  @ApiOkResponse({ description: 'Paginated ratings' })
  list(@Query() query: ListRatingsQueryDto) {
    return this.ordersService.listRatings(query);
  }
}
