import { Injectable, NotFoundException } from '@nestjs/common';
import type { DeliveryPlace } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateDeliveryPlaceInput,
  DeliveryPlaceResponse,
  UpdateDeliveryPlaceInput,
} from './dto/delivery-places.schemas';

@Injectable()
export class DeliveryPlacesService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(place: DeliveryPlace): DeliveryPlaceResponse {
    return {
      id: place.id,
      label: place.label,
      isActive: place.isActive,
      sortOrder: place.sortOrder,
      createdAt: place.createdAt.toISOString(),
      updatedAt: place.updatedAt.toISOString(),
    };
  }

  async listActive(): Promise<DeliveryPlaceResponse[]> {
    const places = await this.prisma.deliveryPlace.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    return places.map((p) => this.serialize(p));
  }

  async listAll(): Promise<DeliveryPlaceResponse[]> {
    const places = await this.prisma.deliveryPlace.findMany({
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    return places.map((p) => this.serialize(p));
  }

  async create(dto: CreateDeliveryPlaceInput): Promise<DeliveryPlaceResponse> {
    const created = await this.prisma.deliveryPlace.create({
      data: {
        label: dto.label.trim(),
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return this.serialize(created);
  }

  async update(
    id: string,
    dto: UpdateDeliveryPlaceInput,
  ): Promise<DeliveryPlaceResponse> {
    const existing = await this.prisma.deliveryPlace.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`DeliveryPlace "${id}" not found`);
    }

    const updated = await this.prisma.deliveryPlace.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    return this.serialize(updated);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.deliveryPlace.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`DeliveryPlace "${id}" not found`);
    }

    await this.prisma.deliveryPlace.delete({ where: { id } });
    return { deleted: true, id };
  }
}
