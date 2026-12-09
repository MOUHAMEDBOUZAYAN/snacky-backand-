import {
  Body,
  Controller,
  Delete,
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
import { UsersService } from './users.service';
import {
  CreateCuisinierDto,
  CreateDriverDto,
  DriverRatingsQueryDto,
  DriverStatementQueryDto,
  DriverStatsQueryDto,
  ListUsersQueryDto,
  PayoutHistoryQueryDto,
  UpdateUserDto,
  UserIdParamDto,
} from './dto/users.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth.types';

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('drivers')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Create a delivery driver (ADMIN)',
    description:
      'Creates a LIVREUR with commissionPercent. Admins remain seed-only.',
  })
  @ApiCreatedResponse({ description: 'Driver created' })
  createDriver(@Body() dto: CreateDriverDto) {
    return this.usersService.createDriver(dto);
  }

  @Post('cuisiniers')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Create a kitchen cook account (ADMIN)',
    description:
      'Creates a CUISINIER (email, password, fullName; no phone or commission).',
  })
  @ApiCreatedResponse({ description: 'Cuisinier created' })
  createCuisinier(@Body() dto: CreateCuisinierDto) {
    return this.usersService.createCuisinier(dto);
  }

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'List users with stats (ADMIN)',
    description:
      'Paginated. Filter by role (CUSTOMER|ADMIN|LIVREUR|CUISINIER). For LIVREUR, includes commissionPercent + driverStats.',
  })
  @ApiOkResponse({ description: 'Paginated users with stats' })
  list(@Query() query: ListUsersQueryDto) {
    return this.usersService.list(query);
  }

  @Patch(':id/block')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Block a customer or driver (ADMIN)',
    description: 'Cannot block yourself or other admins.',
  })
  @ApiOkResponse({ description: 'User blocked' })
  block(@Param() params: UserIdParamDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.block(params.id, actor.id);
  }

  @Patch(':id/unblock')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Unblock a customer or driver (ADMIN)',
  })
  @ApiOkResponse({ description: 'User unblocked' })
  unblock(@Param() params: UserIdParamDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.unblock(params.id, actor.id);
  }

  @Patch(':id/payout-driver')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Settle unpaid driver commissions (ADMIN)',
    description:
      'Marks all COMPLETED & unpaid assigned orders as paid out, creates a DriverPayout history record, and returns amount just paid.',
  })
  @ApiOkResponse({ description: 'Payout result' })
  payoutDriver(@Param() params: UserIdParamDto) {
    return this.usersService.payoutDriver(params.id);
  }

  @Get(':id/payout-history')
  @Roles(UserRole.ADMIN, UserRole.LIVREUR)
  @ApiOperation({
    summary: 'Driver payout history',
    description:
      'ADMIN any driver; LIVREUR only their own id. Paginated DriverPayout records (newest first): amount, paidAt, ordersCount.',
  })
  @ApiOkResponse({ description: 'Paginated payout history' })
  payoutHistory(
    @Param() params: UserIdParamDto,
    @Query() query: PayoutHistoryQueryDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.getPayoutHistory(params.id, query, actor);
  }

  @Get(':id/driver-balance')
  @Roles(UserRole.ADMIN, UserRole.LIVREUR)
  @ApiOperation({
    summary: 'Driver balance (earned / unpaid / paid)',
    description:
      'ADMIN any driver; LIVREUR only their own id. Reuses all-time driver-stats earnings totals.',
  })
  @ApiOkResponse({ description: 'Driver balance' })
  driverBalance(
    @Param() params: UserIdParamDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.getDriverBalance(params.id, actor);
  }

  @Get(':id/driver-stats')
  @Roles(UserRole.ADMIN, UserRole.LIVREUR)
  @ApiOperation({
    summary: 'Driver earnings stats',
    description:
      'ADMIN any driver; LIVREUR only their own id. Optional inclusive ?from & ?to (ISO) filter completed/cancelled deliveries, earnings, and ratings in that window. Omit for all-time. App can send presets (today/yesterday/this week) or any calendar range as from/to.',
  })
  @ApiOkResponse({ description: 'Driver stats' })
  driverStats(
    @Param() params: UserIdParamDto,
    @Query() query: DriverStatsQueryDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.getDriverStats(params.id, actor, query);
  }

  @Get(':id/driver-ratings')
  @Roles(UserRole.ADMIN, UserRole.LIVREUR)
  @ApiOperation({
    summary: 'Driver ratings with comments',
    description:
      'ADMIN any driver; LIVREUR only their own id. Paginated ratings (newest first) with stars + comments. Optional inclusive ?from & ?to.',
  })
  @ApiOkResponse({ description: 'Paginated driver ratings' })
  driverRatings(
    @Param() params: UserIdParamDto,
    @Query() query: DriverRatingsQueryDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.getDriverRatings(params.id, query, actor);
  }

  @Get(':id/driver-statement')
  @Roles(UserRole.ADMIN, UserRole.LIVREUR)
  @ApiOperation({
    summary: 'Driver completed-order statement',
    description:
      'COMPLETED deliveries with commission & paid/unpaid. Supports unpaidOnly, from, to.',
  })
  @ApiOkResponse({ description: 'Driver statement' })
  driverStatement(
    @Param() params: UserIdParamDto,
    @Query() query: DriverStatementQueryDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.usersService.getDriverStatement(params.id, query, actor);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Update a user (ADMIN)',
    description:
      'Update fullName, email, phone, and/or commissionPercent (LIVREUR only for commission).',
  })
  @ApiOkResponse({ description: 'User updated' })
  update(@Param() params: UserIdParamDto, @Body() dto: UpdateUserDto) {
    return this.usersService.updateUser(params.id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Delete a user or driver (ADMIN)',
    description:
      'Cannot delete self or ADMIN. For LIVREUR, rejects if active deliveries or unpaid commissions exist.',
  })
  @ApiOkResponse({ description: 'User deleted' })
  remove(@Param() params: UserIdParamDto, @CurrentUser() actor: AuthUser) {
    return this.usersService.remove(params.id, actor);
  }

  @Get(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Get a user with order stats (ADMIN)' })
  @ApiOkResponse({ description: 'User detail with stats' })
  findOne(@Param() params: UserIdParamDto) {
    return this.usersService.findOne(params.id);
  }
}
