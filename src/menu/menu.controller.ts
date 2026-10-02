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
import { MenuService } from './menu.service';
import {
  CategoryOptionsQueryDto,
  CreateCategoryDto,
  CreateMenuItemDto,
  CreateOptionDto,
  IdParamDto,
  MenuQueryDto,
  UpdateCategoryDto,
  UpdateMenuItemDto,
  UpdateOptionDto,
} from './dto/menu.schemas';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('menu')
@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get()
  @ApiOperation({
    summary: 'List menu items',
    description:
      'Supports filtering by categoryId / availableOnly. Set grouped=true to return items nested under categories.',
  })
  @ApiOkResponse({ description: 'Menu items (flat or grouped)' })
  listMenu(@Query() query: MenuQueryDto) {
    return this.menuService.listMenu(query);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List categories' })
  @ApiOkResponse({ description: 'All categories' })
  listCategories() {
    return this.menuService.listCategories();
  }

  @Get('categories/:id/options')
  @ApiOperation({
    summary: 'Get category product options',
    description:
      'Returns sizes, sauces, and extras for a category (each with id, name, priceDelta, sortOrder, isActive). Active-only by default; pass ?all=true to include inactive.',
  })
  @ApiOkResponse({
    description: '{ sizes, sauces, extras } — each option includes id',
  })
  getCategoryOptions(
    @Param() params: IdParamDto,
    @Query() query: CategoryOptionsQueryDto,
  ) {
    return this.menuService.getCategoryOptions(params.id, query.all === true);
  }

  @Get('categories/:id')
  @ApiOperation({ summary: 'Get a category with its items' })
  @ApiOkResponse({ description: 'Category details' })
  getCategory(@Param() params: IdParamDto) {
    return this.menuService.getCategory(params.id);
  }

  @Post('categories')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a category (ADMIN)' })
  @ApiCreatedResponse({ description: 'Category created' })
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.menuService.createCategory(dto);
  }

  @Patch('categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a category (ADMIN)' })
  @ApiOkResponse({ description: 'Category updated' })
  updateCategory(@Param() params: IdParamDto, @Body() dto: UpdateCategoryDto) {
    return this.menuService.updateCategory(params.id, dto);
  }

  @Delete('categories/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a category (ADMIN)' })
  @ApiOkResponse({ description: 'Category deleted' })
  deleteCategory(@Param() params: IdParamDto) {
    return this.menuService.deleteCategory(params.id);
  }

  // ── Sizes (ADMIN) ──────────────────────────────────────────────────────

  @Post('sizes')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a size option (ADMIN)' })
  @ApiCreatedResponse({ description: 'Size created' })
  createSize(@Body() dto: CreateOptionDto) {
    return this.menuService.createSize(dto);
  }

  @Patch('sizes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a size option (ADMIN)' })
  @ApiOkResponse({ description: 'Size updated' })
  updateSize(@Param() params: IdParamDto, @Body() dto: UpdateOptionDto) {
    return this.menuService.updateSize(params.id, dto);
  }

  @Delete('sizes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a size option (ADMIN)' })
  @ApiOkResponse({ description: 'Size deleted' })
  deleteSize(@Param() params: IdParamDto) {
    return this.menuService.deleteSize(params.id);
  }

  // ── Sauces (ADMIN) ─────────────────────────────────────────────────────

  @Post('sauces')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a sauce option (ADMIN)' })
  @ApiCreatedResponse({ description: 'Sauce created' })
  createSauce(@Body() dto: CreateOptionDto) {
    return this.menuService.createSauce(dto);
  }

  @Patch('sauces/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a sauce option (ADMIN)' })
  @ApiOkResponse({ description: 'Sauce updated' })
  updateSauce(@Param() params: IdParamDto, @Body() dto: UpdateOptionDto) {
    return this.menuService.updateSauce(params.id, dto);
  }

  @Delete('sauces/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a sauce option (ADMIN)' })
  @ApiOkResponse({ description: 'Sauce deleted' })
  deleteSauce(@Param() params: IdParamDto) {
    return this.menuService.deleteSauce(params.id);
  }

  // ── Extras (ADMIN) ─────────────────────────────────────────────────────

  @Post('extras')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an extra option (ADMIN)' })
  @ApiCreatedResponse({ description: 'Extra created' })
  createExtra(@Body() dto: CreateOptionDto) {
    return this.menuService.createExtra(dto);
  }

  @Patch('extras/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an extra option (ADMIN)' })
  @ApiOkResponse({ description: 'Extra updated' })
  updateExtra(@Param() params: IdParamDto, @Body() dto: UpdateOptionDto) {
    return this.menuService.updateExtra(params.id, dto);
  }

  @Delete('extras/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an extra option (ADMIN)' })
  @ApiOkResponse({ description: 'Extra deleted' })
  deleteExtra(@Param() params: IdParamDto) {
    return this.menuService.deleteExtra(params.id);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a menu item by id',
    description:
      'Includes the item plus its category product options. Each size/sauce/extra includes id (for order payloads), name, priceDelta, sortOrder, and isActive.',
  })
  @ApiOkResponse({
    description: 'Menu item with options (options include ids)',
  })
  getMenuItem(@Param() params: IdParamDto) {
    return this.menuService.getMenuItem(params.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a menu item (ADMIN)' })
  @ApiCreatedResponse({ description: 'Menu item created' })
  createMenuItem(@Body() dto: CreateMenuItemDto) {
    return this.menuService.createMenuItem(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a menu item (ADMIN)' })
  @ApiOkResponse({ description: 'Menu item updated' })
  updateMenuItem(@Param() params: IdParamDto, @Body() dto: UpdateMenuItemDto) {
    return this.menuService.updateMenuItem(params.id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a menu item (ADMIN)' })
  @ApiOkResponse({ description: 'Menu item deleted' })
  deleteMenuItem(@Param() params: IdParamDto) {
    return this.menuService.deleteMenuItem(params.id);
  }
}
