import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReservationStatus, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateReservationInput,
  ListReservationsQueryInput,
  ReservationResponse,
  UpdateReservationStatusInput,
} from './dto/reservations.schemas';
import type { AuthUser } from '../auth/types/auth.types';

const RESERVATION_STATUS_TRANSITIONS: Record<
  ReservationStatus,
  Array<'CONFIRMED' | 'CANCELLED'>
> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: [],
  CANCELLED: [],
};

@Injectable()
export class ReservationsService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(reservation: {
    id: string;
    userId: string | null;
    dateTime: Date;
    partySize: number;
    status: ReservationStatus;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): ReservationResponse {
    return {
      id: reservation.id,
      userId: reservation.userId,
      dateTime: reservation.dateTime.toISOString(),
      partySize: reservation.partySize,
      status: reservation.status,
      note: reservation.note,
      createdAt: reservation.createdAt.toISOString(),
      updatedAt: reservation.updatedAt.toISOString(),
    };
  }

  async create(
    dto: CreateReservationInput,
    userId: string | null,
  ): Promise<ReservationResponse> {
    const reservation = await this.prisma.reservation.create({
      data: {
        dateTime: new Date(dto.dateTime),
        partySize: dto.partySize,
        note: dto.note ?? null,
        userId,
        status: ReservationStatus.PENDING,
      },
    });

    return this.serialize(reservation);
  }

  async list(query: ListReservationsQueryInput) {
    const where: Prisma.ReservationWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.from || query.to) {
      where.dateTime = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    const [reservations, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        orderBy: { dateTime: 'asc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.reservation.count({ where }),
    ]);

    return {
      items: reservations.map((reservation) => this.serialize(reservation)),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listMine(userId: string, query: ListReservationsQueryInput) {
    const where: Prisma.ReservationWhereInput = { userId };

    if (query.status) {
      where.status = query.status;
    }

    if (query.from || query.to) {
      where.dateTime = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    const [reservations, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        orderBy: { dateTime: 'asc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.reservation.count({ where }),
    ]);

    return {
      items: reservations.map((reservation) => this.serialize(reservation)),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async findOne(id: string, viewer?: AuthUser): Promise<ReservationResponse> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation "${id}" not found`);
    }

    if (viewer && viewer.role !== UserRole.ADMIN) {
      if (!reservation.userId || reservation.userId !== viewer.id) {
        throw new ForbiddenException('You cannot access this reservation');
      }
    }

    return this.serialize(reservation);
  }

  async updateStatus(
    id: string,
    dto: UpdateReservationStatusInput,
  ): Promise<ReservationResponse> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
    });

    if (!reservation) {
      throw new NotFoundException(`Reservation "${id}" not found`);
    }

    const allowed = RESERVATION_STATUS_TRANSITIONS[reservation.status];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Illegal status transition: ${reservation.status} → ${dto.status}`,
      );
    }

    const updated = await this.prisma.reservation.update({
      where: { id },
      data: { status: dto.status },
    });

    return this.serialize(updated);
  }
}
