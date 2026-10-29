import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

/** Shared money field — mirror this schema in the React Native app. */
export const moneySchema = z.coerce
  .number()
  .positive('Price must be greater than 0')
  .multipleOf(0.01);

export const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must be lowercase ascii letters, numbers, and hyphens',
  );

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
  slug: categorySlugSchema,
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createMenuItemSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(1000).optional().nullable(),
  price: moneySchema,
  imageUrl: z.string().url().optional().nullable(),
  isAvailable: z.boolean().default(true),
  requiresSauce: z.boolean().default(false),
  categoryId: z.string().min(1),
});

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const menuQuerySchema = z.object({
  categoryId: z.string().min(1).optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  grouped: z
    .enum(['true', 'false'])
    .optional()
    .default('false')
    .transform((value) => value === 'true'),
});

export const idParamSchema = z.object({
  id: z.string().min(1),
});

/** Price delta for sizes/sauces/extras — ≥ 0, two decimal places. */
export const priceDeltaSchema = z.coerce
  .number()
  .min(0, 'priceDelta must be ≥ 0')
  .multipleOf(0.01);

export const createOptionSchema = z.object({
  name: z.string().trim().min(1).max(100),
  priceDelta: priceDeltaSchema.default(0),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  categoryId: z.string().min(1),
});

export const updateOptionSchema = createOptionSchema.partial();

export const categoryOptionsQuerySchema = z.object({
  all: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

/** Public option shape — always includes `id` for the app to reference selections. */
export const optionResponseSchema = z.object({
  id: z.string(),
  categoryId: z.string().nullable(),
  name: z.string(),
  priceDelta: z.number(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const categoryOptionsResponseSchema = z.object({
  sizes: z.array(optionResponseSchema),
  sauces: z.array(optionResponseSchema),
  extras: z.array(optionResponseSchema),
});

export class CreateCategoryDto extends createZodDto(createCategorySchema) {}
export class UpdateCategoryDto extends createZodDto(updateCategorySchema) {}
export class CreateMenuItemDto extends createZodDto(createMenuItemSchema) {}
export class UpdateMenuItemDto extends createZodDto(updateMenuItemSchema) {}
export class MenuQueryDto extends createZodDto(menuQuerySchema) {}
export class IdParamDto extends createZodDto(idParamSchema) {}
export class CreateOptionDto extends createZodDto(createOptionSchema) {}
export class UpdateOptionDto extends createZodDto(updateOptionSchema) {}
export class CategoryOptionsQueryDto extends createZodDto(
  categoryOptionsQuerySchema,
) {}

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type MenuQueryInput = z.infer<typeof menuQuerySchema>;
export type CreateOptionInput = z.infer<typeof createOptionSchema>;
export type UpdateOptionInput = z.infer<typeof updateOptionSchema>;
export type CategoryOptionsQueryInput = z.infer<
  typeof categoryOptionsQuerySchema
>;
export type OptionResponse = z.infer<typeof optionResponseSchema>;
export type CategoryOptionsResponse = z.infer<
  typeof categoryOptionsResponseSchema
>;
