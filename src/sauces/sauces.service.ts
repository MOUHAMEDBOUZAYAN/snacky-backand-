import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateSauceInput,
  SauceResponse,
  UpdateSauceInput,
} from './dto/sauces.schemas';

const sauceSelect = {
  id: true,
  name: true,
  isActive: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} as const;

type SauceRow = {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class SaucesService {
  constructor(private readonly prisma: PrismaService) {}

  private serialize(row: SauceRow): SauceResponse {
    return {
      id: row.id,
      name: row.name,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Global catalog only (no category). */
  private catalogWhere(
    activeOnly: boolean,
  ): Prisma.SauceWhereInput {
    return {
      categoryId: null,
      ...(activeOnly ? { isActive: true } : {}),
    };
  }

  async listActive(): Promise<SauceResponse[]> {
    const rows = await this.prisma.sauce.findMany({
      where: this.catalogWhere(true),
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: sauceSelect,
    });
    return rows.map((row) => this.serialize(row));
  }

  async listAll(): Promise<SauceResponse[]> {
    const rows = await this.prisma.sauce.findMany({
      where: this.catalogWhere(false),
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: sauceSelect,
    });
    return rows.map((row) => this.serialize(row));
  }

  async create(dto: CreateSauceInput): Promise<SauceResponse> {
    const row = await this.prisma.sauce.create({
      data: {
        name: dto.name.trim(),
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
        categoryId: null,
        priceDelta: 0,
      },
      select: sauceSelect,
    });
    return this.serialize(row);
  }

  async update(id: string, dto: UpdateSauceInput): Promise<SauceResponse> {
    await this.ensureCatalogSauce(id);
    const row = await this.prisma.sauce.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
      select: sauceSelect,
    });
    return this.serialize(row);
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    await this.ensureCatalogSauce(id);
    await this.prisma.sauce.delete({ where: { id } });
    return { id, deleted: true };
  }

  private async ensureCatalogSauce(id: string) {
    const row = await this.prisma.sauce.findFirst({
      where: { id, categoryId: null },
      select: { id: true },
    });
    if (!row) {
      throw new NotFoundException(`Sauce "${id}" not found`);
    }
  }
}
