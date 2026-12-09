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
import { OrdersService } from './orders.service';
import {
  CreateOrderDto,
  CreateOrderRatingDto,
  ListMyDeliveriesQueryDto,
  ListOrdersQueryDto,
  MarkOrdersPrintedDto,
  OrderIdParamDto,
  UpdateOrderStatusDto,
} from './dto/orders.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth.types';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create an order',
    description:
      'Server computes unitPrice and total from items only (delivery is free — deliveryFee always 0). DELIVERY requires deliveryPlace (fixed place label from the app list), stored as deliveryAddress. Optional scheduledFor (ISO datetime, must be in the future). Guests allowed without token.',
  })
  @ApiCreatedResponse({ description: 'Order created' })
  create(@Body() dto: CreateOrderDto, @CurrentUser() user?: AuthUser) {
    return this.ordersService.create(dto, user?.id ?? null);
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List my orders' })
  @ApiOkResponse({ description: 'Paginated orders for the current user' })
  listMine(@CurrentUser() user: AuthUser, @Query() query: ListOrdersQueryDto) {
    return this.ordersService.listMine(user.id, query);
  }

  @Get('available-deliveries')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LIVREUR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List grabable deliveries (LIVREUR)',
    description:
      'DELIVERY orders with status READY and no assignedDriverId. Includes deliveryAddress (place label) and scheduledFor. First to accept wins.',
  })
  @ApiOkResponse({ description: 'Available deliveries' })
  listAvailable(@Query() query: ListOrdersQueryDto) {
    return this.ordersService.listAvailableDeliveries(query);
  }

  @Get('my-deliveries')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LIVREUR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List my assigned deliveries (LIVREUR)',
    description:
      'Active + history. Filter by status. deliveryAddress is the place label; scheduledFor is the customer requested time.',
  })
  @ApiOkResponse({ description: 'Driver deliveries' })
  listMyDeliveries(
    @CurrentUser() user: AuthUser,
    @Query() query: ListMyDeliveriesQueryDto,
  ) {
    return this.ordersService.listMyDeliveries(user.id, query);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.CUISINIER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List all orders (ADMIN or CUISINIER)',
    description:
      'Newest first. Filter by status; paginate with limit/offset. Each order includes customer and assignedDriver when present.',
  })
  @ApiOkResponse({ description: 'Paginated orders with customer' })
  list(@Query() query: ListOrdersQueryDto) {
    return this.ordersService.list(query);
  }

  @Patch(':id/accept-delivery')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.LIVREUR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Accept a delivery (LIVREUR)',
    description:
      'Atomic claim: READY + unassigned → assign driver, set acceptedAt, snapshot commission. Else 409 Déjà prise. Status unchanged until driver patches status.',
  })
  @ApiOkResponse({ description: 'Order assigned to driver' })
  acceptDelivery(
    @Param() params: OrderIdParamDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.acceptDelivery(params.id, user);
  }

  @Post(':id/rating')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Rate a completed order (customer owner)',
    description:
      'Requires COMPLETED ownership. One rating per order (409 if already rated). driverRating only for DELIVERY with assigned driver.',
  })
  @ApiCreatedResponse({ description: 'Rating created' })
  createRating(
    @Param() params: OrderIdParamDto,
    @Body() dto: CreateOrderRatingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.createRating(params.id, dto, user);
  }

  @Get(':id/rating')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get order rating (owner or ADMIN)',
    description: 'Returns the rating or null if not yet rated.',
  })
  @ApiOkResponse({ description: 'Rating or null' })
  getRating(@Param() params: OrderIdParamDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.getRating(params.id, user);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get an order by id',
    description:
      'Admins and cuisiniers can view any order; customers their own; livreurs their assigned deliveries. Includes hasRated/rating.',
  })
  @ApiOkResponse({ description: 'Order details' })
  findOne(@Param() params: OrderIdParamDto, @CurrentUser() user: AuthUser) {
    return this.ordersService.findOne(params.id, user);
  }

  @Post('tickets/mark-printed')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.CUISINIER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark multiple order tickets as printed (ADMIN or CUISINIER)',
    description: 'Sets ticketPrinted=true for up to 200 orders at once.',
  })
  @ApiOkResponse({ description: 'Number of updated orders' })
  markTicketsPrinted(@Body() dto: MarkOrdersPrintedDto) {
    return this.ordersService.markTicketsPrinted(dto.ids);
  }

  @Patch(':id/ticket-printed')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.CUISINIER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Mark a single order ticket as printed (ADMIN or CUISINIER)',
    description: 'Sets ticketPrinted=true and returns the updated order.',
  })
  @ApiOkResponse({ description: 'Order updated with ticketPrinted=true' })
  markTicketPrinted(@Param() params: OrderIdParamDto) {
    return this.ordersService.markTicketPrinted(params.id);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.LIVREUR, UserRole.CUISINIER)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update order status (ADMIN, CUISINIER or assigned LIVREUR)',
    description:
      'ADMIN: full transitions. CUISINIER: kitchen only (PENDING→PREPARING, PREPARING→READY, READY→COMPLETED for PICKUP/DINE_IN, CANCELLED from PENDING/PREPARING). Moving to PREPARING returns printTicketNow=true exactly once per order (atomic ticketPrinted flip), false otherwise. LIVREUR: acceptDelivery assigns driver and sets OUT_FOR_DELIVERY; then only own order OUT_FOR_DELIVERY→COMPLETED (or CANCELLED). DELIVERY COMPLETED sets deliveredAt and deliveryDurationSeconds (from acceptedAt).',
  })
  @ApiOkResponse({ description: 'Order status updated' })
  updateStatus(
    @Param() params: OrderIdParamDto,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ordersService.updateStatus(params.id, dto, user);
  }
}
