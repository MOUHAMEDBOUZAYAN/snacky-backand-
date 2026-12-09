import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminUserResponse,
  CreateCuisinierInput,
  CreateDriverInput,
  DriverBalance,
  DriverRatingsQueryInput,
  DriverStatementQueryInput,
  DriverStatementResponse,
  DriverStats,
  DriverStatsQueryInput,
  ListUsersQueryInput,
  PaginatedDriverRatings,
  PaginatedPayoutHistory,
  PaginatedUsersResponse,
  PayoutDriverResponse,
  PayoutHistoryQueryInput,
  UpdateUserInput,
} from './dto/users.schemas';
import type { AuthUser } from '../auth/types/auth.types';

type UserRow = {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isBlocked: boolean;
  commissionPercent: Prisma.Decimal | null;
  createdAt: Date;
};

type OrderStats = {
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  cancelRate: number;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private emptyStats(): OrderStats {
    return {
      totalOrders: 0,
      completedOrders: 0,
      cancelledOrders: 0,
      cancelRate: 0,
    };
  }

  private emptyDriverStats(): DriverStats {
    return {
      totalDeliveries: 0,
      completedDeliveries: 0,
      cancelledDeliveries: 0,
      totalEarned: 0,
      unpaidAmount: 0,
      paidAmount: 0,
      averageDriverRating: null,
      ratingsCount: 0,
    };
  }

  private buildStatsMap(
    rows: {
      userId: string | null;
      status: OrderStatus;
      _count: { _all: number };
    }[],
  ): Map<string, OrderStats> {
    const map = new Map<string, OrderStats>();

    for (const row of rows) {
      if (!row.userId) continue;

      const current = map.get(row.userId) ?? this.emptyStats();
      current.totalOrders += row._count._all;

      if (row.status === OrderStatus.COMPLETED) {
        current.completedOrders += row._count._all;
      }
      if (row.status === OrderStatus.CANCELLED) {
        current.cancelledOrders += row._count._all;
      }

      map.set(row.userId, current);
    }

    for (const stats of map.values()) {
      stats.cancelRate =
        stats.totalOrders === 0
          ? 0
          : Number((stats.cancelledOrders / stats.totalOrders).toFixed(4));
    }

    return map;
  }

  private serializeUser(
    user: UserRow,
    stats: OrderStats = this.emptyStats(),
    driverStats?: DriverStats,
  ): AdminUserResponse {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isBlocked: user.isBlocked,
      commissionPercent:
        user.role === UserRole.LIVREUR
          ? (user.commissionPercent?.toNumber() ?? null)
          : null,
      createdAt: user.createdAt.toISOString(),
      totalOrders: stats.totalOrders,
      completedOrders: stats.completedOrders,
      cancelledOrders: stats.cancelledOrders,
      cancelRate: stats.cancelRate,
      ...(driverStats ? { driverStats } : {}),
    };
  }

  private async loadStatsForUsers(
    userIds: string[],
  ): Promise<Map<string, OrderStats>> {
    if (userIds.length === 0) {
      return new Map();
    }

    const grouped = await this.prisma.order.groupBy({
      by: ['userId', 'status'],
      where: { userId: { in: userIds } },
      _count: { _all: true },
    });

    return this.buildStatsMap(grouped);
  }

  /**
   * Inclusive datetime bounds for query filters (single-day from=00:00 / to=23:59 works).
   */
  private inclusiveDateFilter(
    from?: string,
    to?: string,
  ): Prisma.DateTimeFilter | undefined {
    if (!from && !to) return undefined;
    const filter: Prisma.DateTimeFilter = {};
    if (from) filter.gte = new Date(from);
    if (to) filter.lte = new Date(to);
    return filter;
  }

  async computeDriverStats(
    driverId: string,
    range?: Pick<DriverStatsQueryInput, 'from' | 'to'>,
  ): Promise<DriverStats> {
    const orderDate = this.inclusiveDateFilter(range?.from, range?.to);
    const ratingDate = this.inclusiveDateFilter(range?.from, range?.to);

    const orderWhere: Prisma.OrderWhereInput = {
      assignedDriverId: driverId,
      ...(orderDate ? { updatedAt: orderDate } : {}),
    };

    const ratingWhere: Prisma.OrderRatingWhereInput = {
      driverId,
      driverRating: { not: null },
      ...(ratingDate ? { createdAt: ratingDate } : {}),
    };

    const [deliveries, ratingAgg] = await Promise.all([
      this.prisma.order.findMany({
        where: orderWhere,
        select: {
          status: true,
          driverCommissionAmount: true,
          driverPaidOut: true,
        },
      }),
      this.prisma.orderRating.aggregate({
        where: ratingWhere,
        _avg: { driverRating: true },
        _count: { _all: true },
      }),
    ]);

    const stats = this.emptyDriverStats();
    stats.totalDeliveries = deliveries.length;

    for (const row of deliveries) {
      if (row.status === OrderStatus.COMPLETED) {
        stats.completedDeliveries += 1;
        const amount = row.driverCommissionAmount?.toNumber() ?? 0;
        stats.totalEarned += amount;
        if (row.driverPaidOut) {
          stats.paidAmount += amount;
        } else {
          stats.unpaidAmount += amount;
        }
      } else if (row.status === OrderStatus.CANCELLED) {
        stats.cancelledDeliveries += 1;
      }
    }

    stats.totalEarned = Number(stats.totalEarned.toFixed(2));
    stats.unpaidAmount = Number(stats.unpaidAmount.toFixed(2));
    stats.paidAmount = Number(stats.paidAmount.toFixed(2));
    stats.ratingsCount = ratingAgg._count._all;
    stats.averageDriverRating =
      ratingAgg._avg.driverRating != null
        ? Number(ratingAgg._avg.driverRating.toFixed(2))
        : null;
    return stats;
  }

  private async loadDriverStatsMap(
    driverIds: string[],
  ): Promise<Map<string, DriverStats>> {
    const map = new Map<string, DriverStats>();
    if (driverIds.length === 0) return map;

    const [deliveries, ratingGroups] = await Promise.all([
      this.prisma.order.findMany({
        where: { assignedDriverId: { in: driverIds } },
        select: {
          assignedDriverId: true,
          status: true,
          driverCommissionAmount: true,
          driverPaidOut: true,
        },
      }),
      this.prisma.orderRating.groupBy({
        by: ['driverId'],
        where: {
          driverId: { in: driverIds },
          driverRating: { not: null },
        },
        _avg: { driverRating: true },
        _count: { _all: true },
      }),
    ]);

    for (const id of driverIds) {
      map.set(id, this.emptyDriverStats());
    }

    for (const row of deliveries) {
      if (!row.assignedDriverId) continue;
      const stats = map.get(row.assignedDriverId);
      if (!stats) continue;
      stats.totalDeliveries += 1;
      if (row.status === OrderStatus.COMPLETED) {
        stats.completedDeliveries += 1;
        const amount = row.driverCommissionAmount?.toNumber() ?? 0;
        stats.totalEarned += amount;
        if (row.driverPaidOut) {
          stats.paidAmount += amount;
        } else {
          stats.unpaidAmount += amount;
        }
      } else if (row.status === OrderStatus.CANCELLED) {
        stats.cancelledDeliveries += 1;
      }
    }

    for (const group of ratingGroups) {
      if (!group.driverId) continue;
      const stats = map.get(group.driverId);
      if (!stats) continue;
      stats.ratingsCount = group._count._all;
      stats.averageDriverRating =
        group._avg.driverRating != null
          ? Number(group._avg.driverRating.toFixed(2))
          : null;
    }

    for (const stats of map.values()) {
      stats.totalEarned = Number(stats.totalEarned.toFixed(2));
      stats.unpaidAmount = Number(stats.unpaidAmount.toFixed(2));
      stats.paidAmount = Number(stats.paidAmount.toFixed(2));
    }

    return map;
  }

  private userSelect = {
    id: true,
    fullName: true,
    email: true,
    phone: true,
    role: true,
    isBlocked: true,
    commissionPercent: true,
    createdAt: true,
  } as const;

  async createDriver(dto: CreateDriverInput): Promise<AdminUserResponse> {
    const email = dto.email.toLowerCase().trim();
    const phone = dto.phone.trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { id: true, email: true, phone: true },
    });

    if (existing) {
      throw new ConflictException(
        existing.email === email
          ? 'Email is already registered'
          : 'Phone is already registered',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phone,
        passwordHash,
        role: UserRole.LIVREUR,
        commissionPercent: new Prisma.Decimal(dto.commissionPercent),
      },
      select: this.userSelect,
    });

    return this.serializeUser(user, this.emptyStats(), this.emptyDriverStats());
  }

  async createCuisinier(dto: CreateCuisinierInput): Promise<AdminUserResponse> {
    const email = dto.email.toLowerCase().trim();

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phone: null,
        passwordHash,
        role: UserRole.CUISINIER,
      },
      select: this.userSelect,
    });

    return this.serializeUser(user, this.emptyStats());
  }

  async list(query: ListUsersQueryInput): Promise<PaginatedUsersResponse> {
    const where: Prisma.UserWhereInput = {
      role: query.role,
    };

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: this.userSelect,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.user.count({ where }),
    ]);

    const statsMap = await this.loadStatsForUsers(users.map((u) => u.id));
    const driverIds =
      query.role === UserRole.LIVREUR ? users.map((u) => u.id) : [];
    const driverStatsMap = await this.loadDriverStatsMap(driverIds);

    return {
      items: users.map((user) =>
        this.serializeUser(
          user,
          statsMap.get(user.id) ?? this.emptyStats(),
          query.role === UserRole.LIVREUR
            ? (driverStatsMap.get(user.id) ?? this.emptyDriverStats())
            : undefined,
        ),
      ),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async findOne(id: string): Promise<AdminUserResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: this.userSelect,
    });

    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    const statsMap = await this.loadStatsForUsers([user.id]);
    const driverStats =
      user.role === UserRole.LIVREUR
        ? await this.computeDriverStats(user.id)
        : undefined;

    return this.serializeUser(
      user,
      statsMap.get(user.id) ?? this.emptyStats(),
      driverStats,
    );
  }

  async updateUser(
    id: string,
    dto: UpdateUserInput,
  ): Promise<AdminUserResponse> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    if (dto.commissionPercent !== undefined) {
      if (user.role !== UserRole.LIVREUR) {
        throw new BadRequestException(
          'commissionPercent can only be set on LIVREUR users',
        );
      }
    }

    let nextEmail: string | undefined;
    if (dto.email !== undefined) {
      const normalized = dto.email.trim().toLowerCase();
      if (normalized !== user.email.toLowerCase()) {
        const emailTaken = await this.prisma.user.findFirst({
          where: {
            email: { equals: normalized, mode: 'insensitive' },
            id: { not: id },
          },
          select: { id: true },
        });
        if (emailTaken) {
          throw new ConflictException('Email is already registered');
        }
      }
      nextEmail = normalized;
    }

    let nextPhone: string | undefined;
    if (dto.phone !== undefined) {
      const normalized = dto.phone.trim();
      if (normalized !== user.phone) {
        const phoneTaken = await this.prisma.user.findFirst({
          where: { phone: normalized, id: { not: id } },
          select: { id: true },
        });
        if (phoneTaken) {
          throw new ConflictException('Phone number is already registered');
        }
      }
      nextPhone = normalized;
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined
          ? { fullName: dto.fullName.trim() }
          : {}),
        ...(nextEmail !== undefined ? { email: nextEmail } : {}),
        ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
        ...(dto.commissionPercent !== undefined
          ? {
              commissionPercent:
                dto.commissionPercent == null
                  ? null
                  : new Prisma.Decimal(dto.commissionPercent),
            }
          : {}),
      },
      select: this.userSelect,
    });

    const statsMap = await this.loadStatsForUsers([updated.id]);
    const driverStats =
      updated.role === UserRole.LIVREUR
        ? await this.computeDriverStats(updated.id)
        : undefined;

    return this.serializeUser(
      updated,
      statsMap.get(updated.id) ?? this.emptyStats(),
      driverStats,
    );
  }

  async remove(id: string, actor: AuthUser): Promise<{ success: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true },
    });

    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    if (user.id === actor.id) {
      throw new ForbiddenException(
        'Vous ne pouvez pas supprimer votre propre compte',
      );
    }

    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Impossible de supprimer un compte administrateur',
      );
    }

    if (user.role === UserRole.LIVREUR) {
      const [activeDeliveries, unpaidCommission] = await Promise.all([
        this.prisma.order.count({
          where: {
            assignedDriverId: id,
            status: {
              in: [
                OrderStatus.PENDING,
                OrderStatus.PREPARING,
                OrderStatus.READY,
                OrderStatus.OUT_FOR_DELIVERY,
              ],
            },
          },
        }),
        this.prisma.order.findFirst({
          where: {
            assignedDriverId: id,
            status: OrderStatus.COMPLETED,
            driverPaidOut: false,
            driverCommissionAmount: { gt: 0 },
          },
          select: { id: true },
        }),
      ]);

      if (activeDeliveries > 0) {
        throw new ConflictException('Ce livreur a des livraisons en cours');
      }

      if (unpaidCommission) {
        throw new ConflictException("Réglez d'abord les commissions impayées");
      }
    }

    await this.prisma.user.delete({ where: { id } });

    return { success: true };
  }

  async block(id: string, actorId: string): Promise<AdminUserResponse> {
    return this.setBlocked(id, actorId, true);
  }

  async unblock(id: string, actorId: string): Promise<AdminUserResponse> {
    return this.setBlocked(id, actorId, false);
  }

  private async setBlocked(
    id: string,
    actorId: string,
    isBlocked: boolean,
  ): Promise<AdminUserResponse> {
    if (id === actorId) {
      throw new BadRequestException('You cannot block or unblock yourself');
    }

    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User "${id}" not found`);
    }

    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException('Admins cannot be blocked or unblocked');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { isBlocked },
      select: this.userSelect,
    });

    const statsMap = await this.loadStatsForUsers([updated.id]);
    const driverStats =
      updated.role === UserRole.LIVREUR
        ? await this.computeDriverStats(updated.id)
        : undefined;

    return this.serializeUser(
      updated,
      statsMap.get(updated.id) ?? this.emptyStats(),
      driverStats,
    );
  }

  private assertCanViewDriver(driverId: string, actor: AuthUser): void {
    if (actor.role === UserRole.ADMIN) return;
    if (actor.role === UserRole.LIVREUR && actor.id === driverId) return;
    throw new ForbiddenException('You cannot access this driver data');
  }

  async getDriverStats(
    driverId: string,
    actor: AuthUser,
    query: DriverStatsQueryInput = {},
  ): Promise<DriverStats> {
    this.assertCanViewDriver(driverId, actor);

    const user = await this.prisma.user.findUnique({
      where: { id: driverId },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User "${driverId}" not found`);
    }
    if (user.role !== UserRole.LIVREUR) {
      throw new BadRequestException('User is not a LIVREUR');
    }

    return this.computeDriverStats(driverId, query);
  }

  async getDriverRatings(
    driverId: string,
    query: DriverRatingsQueryInput,
    actor: AuthUser,
  ): Promise<PaginatedDriverRatings> {
    this.assertCanViewDriver(driverId, actor);

    const user = await this.prisma.user.findUnique({
      where: { id: driverId },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User "${driverId}" not found`);
    }
    if (user.role !== UserRole.LIVREUR) {
      throw new BadRequestException('User is not a LIVREUR');
    }

    const createdAt = this.inclusiveDateFilter(query.from, query.to);
    const where: Prisma.OrderRatingWhereInput = {
      driverId,
      driverRating: { not: null },
      ...(createdAt ? { createdAt } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.orderRating.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
        select: {
          orderId: true,
          createdAt: true,
          driverRating: true,
          driverComment: true,
          serviceRating: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.orderRating.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        orderId: row.orderId,
        date: row.createdAt.toISOString(),
        driverRating: row.driverRating!,
        driverComment: row.driverComment,
        serviceRating: row.serviceRating,
        customerName: row.user.fullName,
      })),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async payoutDriver(driverId: string): Promise<PayoutDriverResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: driverId },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User "${driverId}" not found`);
    }
    if (user.role !== UserRole.LIVREUR) {
      throw new BadRequestException('User is not a LIVREUR');
    }

    const paidOutAt = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const unpaid = await tx.order.findMany({
        where: {
          assignedDriverId: driverId,
          status: OrderStatus.COMPLETED,
          driverPaidOut: false,
        },
        select: { id: true, driverCommissionAmount: true },
      });

      if (unpaid.length === 0) {
        return { ordersPaid: 0, amountPaid: 0 };
      }

      await tx.order.updateMany({
        where: { id: { in: unpaid.map((o) => o.id) } },
        data: { driverPaidOut: true, driverPaidOutAt: paidOutAt },
      });

      const amountPaid = unpaid.reduce(
        (sum, o) => sum + (o.driverCommissionAmount?.toNumber() ?? 0),
        0,
      );
      const amountPaidRounded = Number(amountPaid.toFixed(2));

      await tx.driverPayout.create({
        data: {
          driverId,
          amount: new Prisma.Decimal(amountPaidRounded),
          paidAt: paidOutAt,
          ordersCount: unpaid.length,
          orderIds: unpaid.map((o) => o.id),
        },
      });

      return {
        ordersPaid: unpaid.length,
        amountPaid: amountPaidRounded,
      };
    });

    return {
      driverId,
      ordersPaid: result.ordersPaid,
      amountPaid: result.amountPaid,
      paidOutAt: paidOutAt.toISOString(),
    };
  }

  async getPayoutHistory(
    driverId: string,
    query: PayoutHistoryQueryInput,
    actor: AuthUser,
  ): Promise<PaginatedPayoutHistory> {
    this.assertCanViewDriver(driverId, actor);

    const user = await this.prisma.user.findUnique({
      where: { id: driverId },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User "${driverId}" not found`);
    }
    if (user.role !== UserRole.LIVREUR) {
      throw new BadRequestException('User is not a LIVREUR');
    }

    const where: Prisma.DriverPayoutWhereInput = { driverId };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.driverPayout.findMany({
        where,
        orderBy: { paidAt: 'desc' },
        take: query.limit,
        skip: query.offset,
        select: {
          id: true,
          amount: true,
          paidAt: true,
          ordersCount: true,
          orderIds: true,
        },
      }),
      this.prisma.driverPayout.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        amount: row.amount.toNumber(),
        paidAt: row.paidAt.toISOString(),
        ordersCount: row.ordersCount,
        orderIds: row.orderIds,
      })),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getDriverBalance(
    driverId: string,
    actor: AuthUser,
  ): Promise<DriverBalance> {
    const stats = await this.getDriverStats(driverId, actor);
    return {
      totalEarned: stats.totalEarned,
      unpaidAmount: stats.unpaidAmount,
      paidAmount: stats.paidAmount,
    };
  }

  async getDriverStatement(
    driverId: string,
    query: DriverStatementQueryInput,
    actor: AuthUser,
  ): Promise<DriverStatementResponse> {
    this.assertCanViewDriver(driverId, actor);

    const user = await this.prisma.user.findUnique({
      where: { id: driverId },
      select: { id: true, role: true },
    });
    if (!user) {
      throw new NotFoundException(`User "${driverId}" not found`);
    }
    if (user.role !== UserRole.LIVREUR) {
      throw new BadRequestException('User is not a LIVREUR');
    }

    const where: Prisma.OrderWhereInput = {
      assignedDriverId: driverId,
      status: OrderStatus.COMPLETED,
    };

    if (query.unpaidOnly) {
      where.driverPaidOut = false;
    }

    if (query.from || query.to) {
      where.updatedAt = {};
      if (query.from) where.updatedAt.gte = new Date(query.from);
      if (query.to) where.updatedAt.lte = new Date(query.to);
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: query.limit,
        skip: query.offset,
        select: {
          id: true,
          total: true,
          driverCommissionAmount: true,
          driverPaidOut: true,
          driverPaidOutAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: orders.map((order) => {
        const orderTotal = order.total.toNumber();
        const commissionAmount = order.driverCommissionAmount?.toNumber() ?? 0;
        const commissionPercent =
          orderTotal > 0
            ? Number(((commissionAmount / orderTotal) * 100).toFixed(2))
            : 0;

        return {
          orderId: order.id,
          completedAt: order.updatedAt.toISOString(),
          orderTotal,
          commissionPercent,
          commissionAmount,
          paidOut: order.driverPaidOut,
          paidOutAt: order.driverPaidOutAt?.toISOString() ?? null,
        };
      }),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }
}
