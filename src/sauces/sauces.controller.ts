import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { SaucesService } from './sauces.service';
import {
  CreateSauceDto,
  SauceIdParamDto,
  UpdateSauceDto,
} from './dto/sauces.schemas';

@ApiTags('sauces')
@Controller('sauces')
export class SaucesController {
  constructor(private readonly saucesService: SaucesService) {}

  @Get()
  @ApiOperation({
    summary: 'List active sauces',
    description: 'Public catalog, ordered by sortOrder.',
  })
  @ApiOkResponse({ description: 'Active sauces' })
  list() {
    return this.saucesService.listActive();
  }

  @Get('all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List all sauces (ADMIN)',
    description: 'Active and inactive, ordered by sortOrder.',
  })
  @ApiOkResponse({ description: 'All sauces' })
  listAll() {
    return this.saucesService.listAll();
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a sauce (ADMIN)' })
  @ApiCreatedResponse({ description: 'Sauce created' })
  create(@Body() dto: CreateSauceDto) {
    return this.saucesService.create(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a sauce (ADMIN)' })
  @ApiOkResponse({ description: 'Sauce updated' })
  update(@Param() params: SauceIdParamDto, @Body() dto: UpdateSauceDto) {
    return this.saucesService.update(params.id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a sauce (ADMIN)' })
  @ApiOkResponse({ description: 'Sauce deleted' })
  remove(@Param() params: SauceIdParamDto) {
    return this.saucesService.remove(params.id);
  }
}
