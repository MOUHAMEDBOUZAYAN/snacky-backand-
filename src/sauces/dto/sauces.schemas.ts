import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const createSauceSchema = z.object({
  name: z.string().trim().min(1).max(100),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

export const updateSauceSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.isActive !== undefined ||
      data.sortOrder !== undefined,
    { message: 'At least one field is required' },
  );

export const sauceIdParamSchema = z.object({
  id: z.string().min(1),
});

export const sauceResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class CreateSauceDto extends createZodDto(createSauceSchema) {}
export class UpdateSauceDto extends createZodDto(updateSauceSchema) {}
export class SauceIdParamDto extends createZodDto(sauceIdParamSchema) {}

export type CreateSauceInput = z.infer<typeof createSauceSchema>;
export type UpdateSauceInput = z.infer<typeof updateSauceSchema>;
export type SauceResponse = z.infer<typeof sauceResponseSchema>;
