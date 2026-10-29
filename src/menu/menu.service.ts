import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCategoryInput,
  CreateMenuItemInput,
  CreateOptionInput,
  MenuQueryInput,
  UpdateCategoryInput,
  UpdateMenuItemInput,
  UpdateOptionInput,
} from './dto/menu.schemas';

type MenuItemRecord = {
  id: string;
  name: string;
  description: string | null;
  price: Prisma.Decimal;
  imageUrl: string | null;
  isAvailable: boolean;
  requiresSauce: boolean;
  categoryId: string;
  createdAt: Date;
  updatedAt: Date;
  category?: {
    id: string;
    name: string;
    slug: string;
    sortOrder: number;
    isActive: boolean;
  };
};

type OptionRecord = {
  id: string;
  categoryId: string | null;
  name: string;
  priceDelta: Prisma.Decimal;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type SerializedOption = {
  id: string;
  categoryId: string | null;
  name: string;
  priceDelta: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type CategoryOptions = {
  sizes: SerializedOption[];
  sauces: SerializedOption[];
  extras: SerializedOption[];
};

@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeOption(option: OptionRecord) {
    return {
      id: option.id,
      categoryId: option.categoryId,
      name: option.name,
      priceDelta: option.priceDelta.toNumber(),
      sortOrder: option.sortOrder,
      isActive: option.isActive,
      createdAt: option.createdAt,
      updatedAt: option.updatedAt,
    };
  }

  private serializeMenuItem(item: MenuItemRecord) {
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      price: item.price.toNumber(),
      imageUrl: item.imageUrl,
      isAvailable: item.isAvailable,
      requiresSauce: item.requiresSauce,
      categoryId: item.categoryId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      ...(item.category
        ? {
            category: {
              id: item.category.id,
              name: item.category.name,
              slug: item.category.slug,
              sortOrder: item.category.sortOrder,
              isActive: item.category.isActive,
            },
          }
        : {}),
    };
  }

  private optionOrderBy: Prisma.SizeOrderByWithRelationInput[] = [
    { sortOrder: 'asc' },
    { name: 'asc' },
  ];

  async getCategoryOptions(
    categoryId: string,
    includeInactive = false,
  ): Promise<CategoryOptions> {
    await this.ensureCategoryExists(categoryId);

    const where = includeInactive
      ? { categoryId }
      : { categoryId, isActive: true };

    const [sizes, sauces, extras] = await Promise.all([
      this.prisma.size.findMany({ where, orderBy: this.optionOrderBy }),
      this.prisma.sauce.findMany({ where, orderBy: this.optionOrderBy }),
      this.prisma.extra.findMany({ where, orderBy: this.optionOrderBy }),
    ]);

    return {
      sizes: sizes.map((row) => this.serializeOption(row)),
      sauces: sauces.map((row) => this.serializeOption(row)),
      extras: extras.map((row) => this.serializeOption(row)),
    };
  }

  async listMenu(query: MenuQueryInput) {
    const where: Prisma.MenuItemWhereInput = {};

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.availableOnly) {
      where.isAvailable = true;
    }

    if (query.grouped) {
      const categories = await this.prisma.category.findMany({
        where: {
          isActive: true,
          ...(query.categoryId ? { id: query.categoryId } : {}),
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          menuItems: {
            where: query.availableOnly ? { isAvailable: true } : undefined,
            orderBy: { name: 'asc' },
          },
        },
      });

      return categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        sortOrder: category.sortOrder,
        isActive: category.isActive,
        items: category.menuItems.map((item) => this.serializeMenuItem(item)),
      }));
    }

    const items = await this.prisma.menuItem.findMany({
      where,
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            sortOrder: true,
            isActive: true,
          },
        },
      },
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
    });

    return items.map((item) => this.serializeMenuItem(item));
  }

  async getMenuItem(id: string) {
    const item = await this.prisma.menuItem.findUnique({
      where: { id },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            sortOrder: true,
            isActive: true,
          },
        },
      },
    });

    if (!item) {
      throw new NotFoundException(`Menu item "${id}" not found`);
    }

    const options = await this.getCategoryOptions(item.categoryId, false);

    return {
      ...this.serializeMenuItem(item),
      options,
    };
  }

  async createMenuItem(dto: CreateMenuItemInput) {
    await this.ensureCategoryExists(dto.categoryId);

    const item = await this.prisma.menuItem.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        price: new Prisma.Decimal(dto.price),
        imageUrl: dto.imageUrl ?? null,
        isAvailable: dto.isAvailable,
        requiresSauce: dto.requiresSauce,
        categoryId: dto.categoryId,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            sortOrder: true,
            isActive: true,
          },
        },
      },
    });

    return this.serializeMenuItem(item);
  }

  async updateMenuItem(id: string, dto: UpdateMenuItemInput) {
    await this.ensureMenuItemExists(id);

    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }

    const item = await this.prisma.menuItem.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.price !== undefined
          ? { price: new Prisma.Decimal(dto.price) }
          : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.isAvailable !== undefined
          ? { isAvailable: dto.isAvailable }
          : {}),
        ...(dto.requiresSauce !== undefined
          ? { requiresSauce: dto.requiresSauce }
          : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            sortOrder: true,
            isActive: true,
          },
        },
      },
    });

    return this.serializeMenuItem(item);
  }

  async deleteMenuItem(id: string) {
    await this.ensureMenuItemExists(id);
    await this.prisma.menuItem.delete({ where: { id } });
    return { id, deleted: true };
  }

  async listCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async getCategory(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        menuItems: {
          orderBy: { name: 'asc' },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category "${id}" not found`);
    }

    return {
      ...category,
      menuItems: category.menuItems.map((item) => this.serializeMenuItem(item)),
    };
  }

  async createCategory(dto: CreateCategoryInput) {
    return this.prisma.category.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
  }

  async updateCategory(id: string, dto: UpdateCategoryInput) {
    await this.ensureCategoryExists(id);

    return this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteCategory(id: string) {
    await this.ensureCategoryExists(id);

    const itemCount = await this.prisma.menuItem.count({
      where: { categoryId: id },
    });

    if (itemCount > 0) {
      throw new ConflictException(
        `Category "${id}" still has ${itemCount} menu item(s). Move or delete them first.`,
      );
    }

    await this.prisma.category.delete({ where: { id } });
    return { id, deleted: true };
  }

  // ── Size / Sauce / Extra CRUD ──────────────────────────────────────────

  async createSize(dto: CreateOptionInput) {
    await this.ensureCategoryExists(dto.categoryId);
    const row = await this.prisma.size.create({
      data: this.toOptionCreateData(dto),
    });
    return this.serializeOption(row);
  }

  async updateSize(id: string, dto: UpdateOptionInput) {
    await this.ensureSizeExists(id);
    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }
    const row = await this.prisma.size.update({
      where: { id },
      data: this.toOptionUpdateData(dto),
    });
    return this.serializeOption(row);
  }

  async deleteSize(id: string) {
    await this.ensureSizeExists(id);
    await this.prisma.size.delete({ where: { id } });
    return { id, deleted: true };
  }

  async createSauce(dto: CreateOptionInput) {
    await this.ensureCategoryExists(dto.categoryId);
    const row = await this.prisma.sauce.create({
      data: this.toOptionCreateData(dto),
    });
    return this.serializeOption(row);
  }

  async updateSauce(id: string, dto: UpdateOptionInput) {
    await this.ensureSauceExists(id);
    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }
    const row = await this.prisma.sauce.update({
      where: { id },
      data: this.toOptionUpdateData(dto),
    });
    return this.serializeOption(row);
  }

  async deleteSauce(id: string) {
    await this.ensureSauceExists(id);
    await this.prisma.sauce.delete({ where: { id } });
    return { id, deleted: true };
  }

  async createExtra(dto: CreateOptionInput) {
    await this.ensureCategoryExists(dto.categoryId);
    const row = await this.prisma.extra.create({
      data: this.toOptionCreateData(dto),
    });
    return this.serializeOption(row);
  }

  async updateExtra(id: string, dto: UpdateOptionInput) {
    await this.ensureExtraExists(id);
    if (dto.categoryId) {
      await this.ensureCategoryExists(dto.categoryId);
    }
    const row = await this.prisma.extra.update({
      where: { id },
      data: this.toOptionUpdateData(dto),
    });
    return this.serializeOption(row);
  }

  async deleteExtra(id: string) {
    await this.ensureExtraExists(id);
    await this.prisma.extra.delete({ where: { id } });
    return { id, deleted: true };
  }

  private toOptionCreateData(dto: CreateOptionInput) {
    return {
      name: dto.name,
      priceDelta: new Prisma.Decimal(dto.priceDelta),
      sortOrder: dto.sortOrder,
      isActive: dto.isActive,
      categoryId: dto.categoryId,
    };
  }

  private toOptionUpdateData(dto: UpdateOptionInput) {
    return {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.priceDelta !== undefined
        ? { priceDelta: new Prisma.Decimal(dto.priceDelta) }
        : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
    };
  }

  private async ensureCategoryExists(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundException(`Category "${id}" not found`);
    }
  }

  private async ensureMenuItemExists(id: string) {
    const item = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Menu item "${id}" not found`);
    }
  }

  private async ensureSizeExists(id: string) {
    const row = await this.prisma.size.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Size "${id}" not found`);
    }
  }

  private async ensureSauceExists(id: string) {
    const row = await this.prisma.sauce.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Sauce "${id}" not found`);
    }
  }

  private async ensureExtraExists(id: string) {
    const row = await this.prisma.extra.findUnique({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Extra "${id}" not found`);
    }
  }
}
