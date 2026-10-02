import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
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
import { ReservationsService } from './reservations.service';
import {
  CreateReservationDto,
  ListReservationsQueryDto,
  ReservationIdParamDto,
  UpdateReservationStatusDto,
} from './dto/reservations.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth.types';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a reservation',
    description:
      'dateTime must be in the future. Starts as PENDING. Attaches user when Bearer token is present; guests allowed.',
  })
  @ApiCreatedResponse({ description: 'Reservation created' })
  create(@Body() dto: CreateReservationDto, @CurrentUser() user?: AuthUser) {
    return this.reservationsService.create(dto, user?.id ?? null);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List my reservations' })
  @ApiOkResponse({ description: 'Paginated reservations for the current user' })
  listMine(
    @CurrentUser() user: AuthUser,
    @Query() query: ListReservationsQueryDto,
  ) {
    return this.reservationsService.listMine(user.id, query);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List all reservations (ADMIN)',
    description:
      'Upcoming first. Filter by status and optional from/to date range.',
  })
  @ApiOkResponse({ description: 'Paginated reservations' })
  list(@Query() query: ListReservationsQueryDto) {
    return this.reservationsService.list(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a reservation by id',
    description: 'Admins can view any; customers only their own.',
  })
  @ApiOkResponse({ description: 'Reservation details' })
  findOne(
    @Param() params: ReservationIdParamDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reservationsService.findOne(params.id, user);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update reservation status (ADMIN)',
    description: 'Allowed from PENDING: CONFIRMED or CANCELLED.',
  })
  @ApiOkResponse({ description: 'Reservation status updated' })
  updateStatus(
    @Param() params: ReservationIdParamDto,
    @Body() dto: UpdateReservationStatusDto,
  ) {
    return this.reservationsService.updateStatus(params.id, dto);
  }
}
