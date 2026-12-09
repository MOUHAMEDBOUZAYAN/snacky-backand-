import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, OrderType, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AvailableDeliveryResponse,
  CreateOrderInput,
  CreateOrderRatingInput,
  ListMyDeliveriesQueryInput,
  ListOrdersQueryInput,
  ListRatingsQueryInput,
  OrderRatingResponse,
  OrderResponse,
  PaginatedAvailableDeliveries,
  PaginatedRatingsResponse,
  UpdateOrderStatusInput,
} from './dto/orders.schemas';
import {
  USER_BLOCKED_CODE,
  USER_BLOCKED_MESSAGE,
} from '../users/dto/users.schemas';
import type { AuthUser } from '../auth/types/auth.types';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';

export const DELIVERY_ALREADY_TAKEN_MESSAGE = 'Déjà prise' as const;

const DRIVER_ALLOWED_STATUSES: OrderStatus[] = [
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  PREPARING: [OrderStatus.READY, OrderStatus.CANCELLED],
  /** Overridden for DELIVERY in getAllowedTransitions (READY → OUT_FOR_DELIVERY). */
  READY: [OrderStatus.COMPLETED],
  OUT_FOR_DELIVERY: [OrderStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
};

/** Type-aware allowed next statuses (DELIVERY inserts OUT_FOR_DELIVERY after READY). */
function getAllowedTransitions(
  status: OrderStatus,
  type: OrderType,
): OrderStatus[] {
  if (status === OrderStatus.READY) {
    return type === OrderType.DELIVERY
      ? [OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED]
      : [OrderStatus.COMPLETED, OrderStatus.CANCELLED];
  }
  if (status === OrderStatus.OUT_FOR_DELIVERY) {
    return type === OrderType.DELIVERY
      ? [OrderStatus.COMPLETED, OrderStatus.CANCELLED]
      : [];
  }
  return ORDER_STATUS_TRANSITIONS[status];
}

const ratingSelect = {
  id: true,
  orderId: true,
  userId: true,
  serviceRating: true,
  serviceComment: true,
  driverRating: true,
  driverComment: true,
  driverId: true,
  createdAt: true,
} as const;

const orderItemsInclude = {
  items: {
    include: {
      menuItem: {
        select: { id: true, name: true },
      },
      sauces: {
        orderBy: { name: 'asc' as const },
      },
      extras: {
        orderBy: { name: 'asc' as const },
      },
    },
  },
  rating: { select: ratingSelect },
} satisfies Prisma.OrderInclude;

/** Customer-facing / create responses — no customer payload. */
const orderInclude = orderItemsInclude;

const customerSelect = {
  id: true,
  fullName: true,
  phone: true,
  email: true,
} as const;

const driverSelect = {
  id: true,
  fullName: true,
  phone: true,
} as const;

/** Admin list/detail — includes related user + assigned driver (safe fields only). */
const adminOrderInclude = {
  ...orderItemsInclude,
  user: { select: customerSelect },
  assignedDriver: { select: driverSelect },
} satisfies Prisma.OrderInclude;

/** Driver views — customer contact + items. */
const driverOrderInclude = {
  ...orderItemsInclude,
  user: { select: customerSelect },
  assignedDriver: { select: driverSelect },
} satisfies Prisma.OrderInclude;

type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type AdminOrderWithItems = Prisma.OrderGetPayload<{
  include: typeof adminOrderInclude;
}>;
type DriverOrderWithItems = Prisma.OrderGetPayload<{
  include: typeof driverOrderInclude;
}>;

type PreparedLine = {
  menuItemId: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  sizeId: string | null;
  sizeName: string | null;
  sizePriceDelta: Prisma.Decimal | null;
  sauceId: string | null;
  sauceName: string | null;
  saucePriceDelta: Prisma.Decimal | null;
  sauces: { sauceId: string; name: string; priceDelta: Prisma.Decimal }[];
  extras: { extraId: string; name: string; priceDelta: Prisma.Decimal }[];
};

function resolveSauceIds(line: {
  sauceId?: string | null;
  sauceIds?: string[];
}): string[] {
  const ids = [...(line.sauceIds ?? [])];
  if (line.sauceId) ids.unshift(line.sauceId);
  return [...new Set(ids)];
}

function serializeItemSauces(item: {
  sauces: { name: string; priceDelta: Prisma.Decimal }[];
  sauceName: string | null;
  saucePriceDelta: Prisma.Decimal | null;
}) {
  const rows =
    item.sauces.length > 0
      ? item.sauces
      : item.sauceName
        ? [
            {
              name: item.sauceName,
              priceDelta: item.saucePriceDelta ?? new Prisma.Decimal(0),
            },
          ]
        : [];

  return {
    sauce: rows[0]?.name ?? null,
    sauces: rows.map((row) => ({
      name: row.name,
      priceDelta: row.priceDelta.toNumber(),
    })),
  };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * DELIVERY stores the fixed place label in deliveryAddress.
   * TODO: drop deliveryLatitude / deliveryLongitude / deliveryDistanceKm columns later.
   */
  private resolveDeliveryFields(dto: CreateOrderInput) {
    if (dto.type !== OrderType.DELIVERY) {
      return {
        deliveryAddress: null,
        deliveryAddressDetail: null,
        deliveryLatitude: null,
        deliveryLongitude: null,
        deliveryDistanceKm: null,
      };
    }

    return {
      deliveryAddress: dto.deliveryPlace!.trim(),
      deliveryAddressDetail: dto.deliveryAddressDetail?.trim() || null,
      deliveryLatitude: null,
      deliveryLongitude: null,
      deliveryDistanceKm: null,
    };
  }

  private serializeRating(rating: {
    id: string;
    orderId: string;
    userId: string;
    serviceRating: number;
    serviceComment: string | null;
    driverRating: number | null;
    driverComment: string | null;
    driverId: string | null;
    createdAt: Date;
  }): OrderRatingResponse {
    return {
      id: rating.id,
      orderId: rating.orderId,
      userId: rating.userId,
      serviceRating: rating.serviceRating,
      serviceComment: rating.serviceComment,
      driverRating: rating.driverRating,
      driverComment: rating.driverComment,
      driverId: rating.driverId,
      createdAt: rating.createdAt.toISOString(),
    };
  }

  private serializeOrder(
    order: OrderWithItems | AdminOrderWithItems | DriverOrderWithItems,
    options?: { includeCustomer?: boolean; includeDriver?: boolean },
  ): OrderResponse {
    const rating =
      'rating' in order && order.rating
        ? this.serializeRating(order.rating)
        : null;

    const base: OrderResponse = {
      id: order.id,
      orderNumber: order.dailyNumber ?? order.orderNumber,
      userId: order.userId,
      status: order.status,
      type: order.type,
      paymentMethod: order.paymentMethod,
      deliveryAddress: order.deliveryAddress,
      deliveryAddressDetail: order.deliveryAddressDetail ?? null,
      deliveryLatitude: order.deliveryLatitude?.toNumber() ?? null,
      deliveryLongitude: order.deliveryLongitude?.toNumber() ?? null,
      deliveryDistanceKm: order.deliveryDistanceKm?.toNumber() ?? null,
      deliveryFee: order.deliveryFee.toNumber(),
      assignedDriverId: order.assignedDriverId ?? null,
      driverCommissionAmount: order.driverCommissionAmount?.toNumber() ?? null,
      driverPaidOut: order.driverPaidOut,
      driverPaidOutAt: order.driverPaidOutAt?.toISOString() ?? null,
      scheduledFor: order.scheduledFor?.toISOString() ?? null,
      acceptedAt: order.acceptedAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      deliveryDurationSeconds: order.deliveryDurationSeconds ?? null,
      note: order.note,
      ticketPrinted: order.ticketPrinted,
      total: order.total.toNumber(),
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      hasRated: rating != null,
      rating,
      items: order.items.map((item) => {
        const sauceFields = serializeItemSauces(item);
        return {
          id: item.id,
          menuItemId: item.menuItemId,
          menuItemName: item.menuItem.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice.toNumber(),
          size: item.sizeName,
          ...sauceFields,
          extras: item.extras.map((extra) => ({
            name: extra.name,
            priceDelta: extra.priceDelta.toNumber(),
          })),
        };
      }),
    };

    if (options?.includeCustomer) {
      const user =
        'user' in order && order.user && 'email' in order.user
          ? order.user
          : null;
      base.customer = user
        ? {
            id: user.id,
            fullName: user.fullName,
            phone: user.phone,
            email: user.email,
          }
        : null;
    }

    if (options?.includeDriver) {
      const driver = 'assignedDriver' in order ? order.assignedDriver : null;
      base.assignedDriver = driver
        ? {
            id: driver.id,
            fullName: driver.fullName,
            phone: driver.phone,
          }
        : null;
    }

    return base;
  }

  private serializeAvailableDelivery(
    order: DriverOrderWithItems,
  ): AvailableDeliveryResponse {
    return {
      id: order.id,
      orderNumber: order.dailyNumber ?? order.orderNumber,
      status: order.status,
      type: order.type,
      deliveryAddress: order.deliveryAddress,
      deliveryAddressDetail: order.deliveryAddressDetail ?? null,
      deliveryLatitude: order.deliveryLatitude?.toNumber() ?? null,
      deliveryLongitude: order.deliveryLongitude?.toNumber() ?? null,
      deliveryDistanceKm: order.deliveryDistanceKm?.toNumber() ?? null,
      deliveryFee: order.deliveryFee.toNumber(),
      total: order.total.toNumber(),
      paymentMethod: order.paymentMethod,
      note: order.note,
      scheduledFor: order.scheduledFor?.toISOString() ?? null,
      acceptedAt: order.acceptedAt?.toISOString() ?? null,
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      deliveryDurationSeconds: order.deliveryDurationSeconds ?? null,
      createdAt: order.createdAt.toISOString(),
      customer: order.user
        ? { fullName: order.user.fullName, phone: order.user.phone }
        : null,
      items: order.items.map((item) => {
        const sauceFields = serializeItemSauces(item);
        return {
          id: item.id,
          menuItemId: item.menuItemId,
          menuItemName: item.menuItem.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice.toNumber(),
          size: item.sizeName,
          ...sauceFields,
          extras: item.extras.map((extra) => ({
            name: extra.name,
            priceDelta: extra.priceDelta.toNumber(),
          })),
        };
      }),
    };
  }

  async create(
    dto: CreateOrderInput,
    userId: string | null,
  ): Promise<OrderResponse> {
    await this.settings.assertOpen();

    if (userId) {
      const account = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { isBlocked: true, phone: true },
      });

      if (account?.isBlocked) {
        throw new ForbiddenException({
          code: USER_BLOCKED_CODE,
          message: USER_BLOCKED_MESSAGE,
        });
      }

      if (!account?.phone?.trim()) {
        throw new ConflictException({
          code: 'PHONE_REQUIRED',
          message: 'Ajoutez votre numéro de téléphone avant de commander',
        });
      }
    }

    const menuItemIds = [...new Set(dto.items.map((item) => item.menuItemId))];
    const menuItems = await this.prisma.menuItem.findMany({
      where: { id: { in: menuItemIds } },
    });
    const menuItemsById = new Map(menuItems.map((item) => [item.id, item]));

    const sizeIds = [
      ...new Set(
        dto.items
          .map((item) => item.sizeId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const sauceIds = [
      ...new Set(dto.items.flatMap((item) => resolveSauceIds(item))),
    ];
    const extraIds = [
      ...new Set(dto.items.flatMap((item) => item.extraIds ?? [])),
    ];

    const [sizes, sauces, extras] = await Promise.all([
      sizeIds.length
        ? this.prisma.size.findMany({ where: { id: { in: sizeIds } } })
        : Promise.resolve([]),
      sauceIds.length
        ? this.prisma.sauce.findMany({ where: { id: { in: sauceIds } } })
        : Promise.resolve([]),
      extraIds.length
        ? this.prisma.extra.findMany({ where: { id: { in: extraIds } } })
        : Promise.resolve([]),
    ]);

    const sizesById = new Map(sizes.map((row) => [row.id, row]));
    const saucesById = new Map(sauces.map((row) => [row.id, row]));
    const extrasById = new Map(extras.map((row) => [row.id, row]));

    const lineItems: PreparedLine[] = [];
    let itemsTotal = new Prisma.Decimal(0);

    for (const line of dto.items) {
      const menuItem = menuItemsById.get(line.menuItemId);

      if (!menuItem) {
        throw new BadRequestException(
          `Menu item "${line.menuItemId}" does not exist`,
        );
      }

      if (!menuItem.isAvailable) {
        throw new BadRequestException(
          `Menu item "${menuItem.name}" is not available`,
        );
      }

      let sizeId: string | null = null;
      let sizeName: string | null = null;
      let sizePriceDelta: Prisma.Decimal | null = null;
      let unitPrice = menuItem.price;

      if (line.sizeId) {
        const size = sizesById.get(line.sizeId);
        if (
          !size ||
          !size.isActive ||
          size.categoryId !== menuItem.categoryId
        ) {
          throw new BadRequestException(
            `Size "${line.sizeId}" is invalid for menu item "${menuItem.name}"`,
          );
        }
        sizeId = size.id;
        sizeName = size.name;
        sizePriceDelta = size.priceDelta;
        unitPrice = unitPrice.add(size.priceDelta);
      }

      let sauceId: string | null = null;
      let sauceName: string | null = null;
      let saucePriceDelta: Prisma.Decimal | null = null;
      const lineSauces: PreparedLine['sauces'] = [];

      if (menuItem.requiresSauce) {
        const chosenIds = [
          ...new Set(
            [...(line.sauceIds ?? []), ...(line.sauceId ? [line.sauceId] : [])]
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ];
        if (chosenIds.length === 0) {
          throw new BadRequestException('Veuillez choisir une sauce');
        }
        for (const id of chosenIds) {
          const sauce = saucesById.get(id);
          if (!sauce || !sauce.isActive) {
            throw new BadRequestException('Sauce invalide');
          }
          lineSauces.push({
            sauceId: sauce.id,
            name: sauce.name,
            priceDelta: sauce.priceDelta,
          });
          unitPrice = unitPrice.add(sauce.priceDelta);
        }
        // Legacy single-sauce columns mirror the first selected sauce.
        const first = lineSauces[0]!;
        sauceId = first.sauceId;
        sauceName = first.name;
        saucePriceDelta = first.priceDelta;
      }

      const uniqueExtraIds = [...new Set(line.extraIds ?? [])];
      const lineExtras: PreparedLine['extras'] = [];

      for (const extraId of uniqueExtraIds) {
        const extra = extrasById.get(extraId);
        if (
          !extra ||
          !extra.isActive ||
          extra.categoryId !== menuItem.categoryId
        ) {
          throw new BadRequestException(
            `Extra "${extraId}" is invalid for menu item "${menuItem.name}"`,
          );
        }
        lineExtras.push({
          extraId: extra.id,
          name: extra.name,
          priceDelta: extra.priceDelta,
        });
        unitPrice = unitPrice.add(extra.priceDelta);
      }

      itemsTotal = itemsTotal.add(unitPrice.mul(line.quantity));
      lineItems.push({
        menuItemId: menuItem.id,
        quantity: line.quantity,
        unitPrice,
        sizeId,
        sizeName,
        sizePriceDelta,
        sauceId,
        sauceName,
        saucePriceDelta,
        sauces: lineSauces,
        extras: lineExtras,
      });
    }

    const deliveryFee = new Prisma.Decimal(0);
    const total = itemsTotal;
    const deliveryFields = this.resolveDeliveryFields(dto);

    const order = await this.prisma.$transaction(async (tx) => {
      const ymd = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Casablanca',
      }).format(new Date());
      const businessDate = new Date(`${ymd}T00:00:00.000Z`);
      const counter = await tx.orderDailyCounter.upsert({
        where: { businessDate },
        create: { businessDate, lastNumber: 1 },
        update: { lastNumber: { increment: 1 } },
      });
      const dailyNumber = counter.lastNumber;

      return tx.order.create({
        data: {
          businessDate,
          dailyNumber,
          type: dto.type,
          paymentMethod: dto.paymentMethod,
          ...deliveryFields,
          deliveryFee,
          scheduledFor: dto.scheduledFor ? new Date(dto.scheduledFor) : null,
          note: dto.note ?? null,
          userId,
          status: OrderStatus.PENDING,
          total,
          items: {
            create: lineItems.map((line) => ({
              menuItemId: line.menuItemId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              sizeId: line.sizeId,
              sizeName: line.sizeName,
              sizePriceDelta: line.sizePriceDelta,
              sauceId: line.sauceId,
              sauceName: line.sauceName,
              saucePriceDelta: line.saucePriceDelta,
              sauces: {
                create: line.sauces.map((sauce) => ({
                  sauceId: sauce.sauceId,
                  name: sauce.name,
                  priceDelta: sauce.priceDelta,
                })),
              },
              extras: {
                create: line.extras.map((extra) => ({
                  extraId: extra.extraId,
                  name: extra.name,
                  priceDelta: extra.priceDelta,
                })),
              },
            })),
          },
        },
        include: orderInclude,
      });
    });

    this.notifications.notifyAdminsNewOrder(order.id, order.dailyNumber);

    return this.serializeOrder(order);
  }

  async list(query: ListOrdersQueryInput) {
    const where: Prisma.OrderWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: adminOrderInclude,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) =>
        this.serializeOrder(order, {
          includeCustomer: true,
          includeDriver: true,
        }),
      ),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listMine(userId: string, query: ListOrdersQueryInput) {
    const where: Prisma.OrderWhereInput = { userId };

    if (query.status) {
      where.status = query.status;
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) => this.serializeOrder(order)),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listAvailableDeliveries(
    query: ListOrdersQueryInput,
  ): Promise<PaginatedAvailableDeliveries> {
    const where: Prisma.OrderWhereInput = {
      type: OrderType.DELIVERY,
      status: { in: [OrderStatus.PREPARING, OrderStatus.READY] },
      assignedDriverId: null,
    };

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: driverOrderInclude,
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) => this.serializeAvailableDelivery(order)),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listMyDeliveries(driverId: string, query: ListMyDeliveriesQueryInput) {
    const where: Prisma.OrderWhereInput = {
      assignedDriverId: driverId,
    };

    if (query.status) {
      where.status = query.status;
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: driverOrderInclude,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) =>
        this.serializeOrder(order, {
          includeCustomer: true,
          includeDriver: true,
        }),
      ),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async acceptDelivery(
    orderId: string,
    driver: AuthUser,
  ): Promise<OrderResponse> {
    if (driver.isBlocked) {
      throw new ForbiddenException({
        code: USER_BLOCKED_CODE,
        message: USER_BLOCKED_MESSAGE,
      });
    }

    const driverUser = await this.prisma.user.findUnique({
      where: { id: driver.id },
      select: {
        id: true,
        role: true,
        isBlocked: true,
        commissionPercent: true,
      },
    });

    if (
      !driverUser ||
      driverUser.role !== UserRole.LIVREUR ||
      driverUser.isBlocked
    ) {
      throw new ForbiddenException(
        'Only active livreurs can accept deliveries',
      );
    }

    if (driverUser.commissionPercent == null) {
      throw new BadRequestException(
        'Driver commissionPercent is not configured',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });

      if (!order) {
        throw new NotFoundException(`Order "${orderId}" not found`);
      }

      if (
        order.type !== OrderType.DELIVERY ||
        (order.status !== OrderStatus.PREPARING &&
          order.status !== OrderStatus.READY) ||
        order.assignedDriverId != null
      ) {
        throw new ConflictException(DELIVERY_ALREADY_TAKEN_MESSAGE);
      }

      const commission = order.total
        .mul(driverUser.commissionPercent!)
        .div(100);

      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          type: OrderType.DELIVERY,
          status: { in: [OrderStatus.PREPARING, OrderStatus.READY] },
          assignedDriverId: null,
        },
        data: {
          assignedDriverId: driver.id,
          driverCommissionAmount: commission,
          driverPaidOut: false,
          driverPaidOutAt: null,
          acceptedAt: new Date(),
          // Accept = claim + start delivery (skip READY → OUT_FOR_DELIVERY step).
          status: OrderStatus.OUT_FOR_DELIVERY,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(DELIVERY_ALREADY_TAKEN_MESSAGE);
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: adminOrderInclude,
      });
    });

    return this.serializeOrder(updated, {
      includeCustomer: true,
      includeDriver: true,
    });
  }

  async findOne(id: string, viewer?: AuthUser): Promise<OrderResponse> {
    const isAdmin = viewer?.role === UserRole.ADMIN;
    const isCook = viewer?.role === UserRole.CUISINIER;
    const isDriver = viewer?.role === UserRole.LIVREUR;

    const order = await this.prisma.order.findUnique({
      where: { id },
      include: isAdmin || isCook || isDriver ? adminOrderInclude : orderInclude,
    });

    if (!order) {
      throw new NotFoundException(`Order "${id}" not found`);
    }

    if (viewer && !isAdmin && !isCook) {
      const isOwner = order.userId === viewer.id;
      const isAssignedDriver = isDriver && order.assignedDriverId === viewer.id;
      if (!isOwner && !isAssignedDriver) {
        throw new ForbiddenException('You cannot access this order');
      }
    }

    const isAssignedDriver = isDriver && order.assignedDriverId === viewer?.id;

    return this.serializeOrder(order, {
      includeCustomer: isAdmin || isCook || isAssignedDriver,
      includeDriver: isAdmin || isCook || isDriver,
    });
  }

  async updateStatus(
    id: string,
    dto: UpdateOrderStatusInput,
    actor: AuthUser,
  ): Promise<OrderResponse> {
    const order = await this.prisma.order.findUnique({ where: { id } });

    if (!order) {
      throw new NotFoundException(`Order "${id}" not found`);
    }

    const isAdmin = actor.role === UserRole.ADMIN;
    const isDriver = actor.role === UserRole.LIVREUR;
    const isCook = actor.role === UserRole.CUISINIER;

    if (!isAdmin && !isDriver && !isCook) {
      throw new ForbiddenException('Insufficient permissions');
    }

    if (isCook) {
      const isNonDeliveryComplete =
        order.status === OrderStatus.READY &&
        dto.status === OrderStatus.COMPLETED &&
        (order.type === OrderType.PICKUP || order.type === OrderType.DINE_IN);
      const isKitchenTransition =
        (order.status === OrderStatus.PENDING &&
          (dto.status === OrderStatus.PREPARING ||
            dto.status === OrderStatus.CANCELLED)) ||
        (order.status === OrderStatus.PREPARING &&
          (dto.status === OrderStatus.READY ||
            dto.status === OrderStatus.CANCELLED)) ||
        isNonDeliveryComplete;
      if (!isKitchenTransition) {
        throw new ForbiddenException(
          'Cuisiniers may only move orders PENDING→PREPARING, PREPARING→READY, READY→COMPLETED (PICKUP/DINE_IN), or cancel from PENDING/PREPARING',
        );
      }
    }

    if (isDriver) {
      if (order.assignedDriverId !== actor.id) {
        throw new ForbiddenException(
          'You can only update orders assigned to you',
        );
      }
      if (!DRIVER_ALLOWED_STATUSES.includes(dto.status)) {
        throw new BadRequestException(
          'Livreurs may only set OUT_FOR_DELIVERY, COMPLETED, or CANCELLED',
        );
      }
    }

    if (
      dto.status === OrderStatus.OUT_FOR_DELIVERY &&
      order.type !== OrderType.DELIVERY
    ) {
      throw new BadRequestException(
        'OUT_FOR_DELIVERY is only allowed for DELIVERY orders',
      );
    }

    const allowed = getAllowedTransitions(order.status, order.type);
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Illegal status transition: ${order.status} → ${dto.status}`,
      );
    }

    const data: Prisma.OrderUpdateInput = { status: dto.status };

    // Cancelled after assignment → zero commission (earnings only on COMPLETED).
    if (dto.status === OrderStatus.CANCELLED && order.assignedDriverId) {
      data.driverCommissionAmount = new Prisma.Decimal(0);
    }

    if (
      dto.status === OrderStatus.COMPLETED &&
      order.type === OrderType.DELIVERY
    ) {
      const deliveredAt = new Date();
      data.deliveredAt = deliveredAt;
      if (order.acceptedAt) {
        data.deliveryDurationSeconds = Math.max(
          0,
          Math.floor(
            (deliveredAt.getTime() - order.acceptedAt.getTime()) / 1000,
          ),
        );
      }
    }

    // Auto-print once: flip ticketPrinted atomically with the PREPARING change,
    // so only the call that flips the flag gets printTicketNow=true.
    let printedNow = false;
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status === OrderStatus.PREPARING) {
        const { count } = await tx.order.updateMany({
          where: { id, ticketPrinted: false },
          data: { ticketPrinted: true },
        });
        printedNow = count === 1;
      }
      return tx.order.update({
        where: { id },
        data,
        include: adminOrderInclude,
      });
    });

    this.notifications.notifyOrderStatusChanged({
      orderId: updated.id,
      userId: updated.userId,
      status: updated.status,
      type: updated.type,
    });

    if (
      updated.type === OrderType.DELIVERY &&
      updated.status === OrderStatus.READY &&
      updated.assignedDriverId == null
    ) {
      this.notifications.notifyLivreursDeliveryReady(updated.id);
    }

    return {
      ...this.serializeOrder(updated, {
        includeCustomer: true,
        includeDriver: true,
      }),
      printTicketNow: printedNow,
    };
  }

  async markTicketPrinted(id: string): Promise<OrderResponse> {
    const existing = await this.prisma.order.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Order "${id}" not found`);
    }

    const updated = await this.prisma.order.update({
      where: { id },
      data: { ticketPrinted: true },
      include: adminOrderInclude,
    });

    return this.serializeOrder(updated, {
      includeCustomer: true,
      includeDriver: true,
    });
  }

  async markTicketsPrinted(ids: string[]): Promise<{ count: number }> {
    const { count } = await this.prisma.order.updateMany({
      where: { id: { in: ids } },
      data: { ticketPrinted: true },
    });

    return { count };
  }

  async createRating(
    orderId: string,
    dto: CreateOrderRatingInput,
    actor: AuthUser,
  ): Promise<OrderRatingResponse> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { rating: { select: { id: true } } },
    });

    if (!order) {
      throw new NotFoundException(`Order "${orderId}" not found`);
    }

    if (!order.userId || order.userId !== actor.id) {
      throw new ForbiddenException('You can only rate your own orders');
    }

    if (order.status !== OrderStatus.COMPLETED) {
      throw new BadRequestException('Only COMPLETED orders can be rated');
    }

    if (order.rating) {
      throw new ConflictException('Order already rated');
    }

    const wantsDriverRating =
      dto.driverRating != null ||
      (dto.driverComment != null && dto.driverComment.trim() !== '');

    if (wantsDriverRating) {
      if (order.type !== OrderType.DELIVERY || !order.assignedDriverId) {
        throw new BadRequestException(
          'driverRating is only allowed for DELIVERY orders with an assigned driver',
        );
      }
      if (dto.driverRating == null) {
        throw new BadRequestException(
          'driverRating is required when rating a driver',
        );
      }
    }

    const rating = await this.prisma.orderRating.create({
      data: {
        orderId: order.id,
        userId: actor.id,
        serviceRating: dto.serviceRating,
        serviceComment: dto.serviceComment?.trim() || null,
        driverRating: wantsDriverRating ? dto.driverRating! : null,
        driverComment: wantsDriverRating
          ? dto.driverComment?.trim() || null
          : null,
        driverId: wantsDriverRating ? order.assignedDriverId : null,
      },
    });

    return this.serializeRating(rating);
  }

  async getRating(
    orderId: string,
    actor: AuthUser,
  ): Promise<OrderRatingResponse | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        assignedDriverId: true,
        rating: { select: ratingSelect },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order "${orderId}" not found`);
    }

    const isAdmin = actor.role === UserRole.ADMIN;
    const isOwner = order.userId === actor.id;
    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('You cannot access this rating');
    }

    return order.rating ? this.serializeRating(order.rating) : null;
  }

  async listRatings(
    query: ListRatingsQueryInput,
  ): Promise<PaginatedRatingsResponse> {
    const where: Prisma.OrderRatingWhereInput = {};

    if (query.driverId) {
      where.driverId = query.driverId;
    }

    if (query.from || query.to) {
      where.createdAt = {};
      if (query.from) where.createdAt.gte = new Date(query.from);
      if (query.to) where.createdAt.lte = new Date(query.to);
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.orderRating.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
        include: {
          user: { select: { fullName: true } },
          driver: { select: { fullName: true } },
        },
      }),
      this.prisma.orderRating.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        createdAt: row.createdAt.toISOString(),
        customerName: row.user.fullName,
        serviceRating: row.serviceRating,
        serviceComment: row.serviceComment,
        driverRating: row.driverRating,
        driverComment: row.driverComment,
        driverName: row.driver?.fullName ?? null,
        driverId: row.driverId,
      })),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }
}
