import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const deliveryPlaceIdParamSchema = z.object({
  id: z.string().min(1),
});

export const createDeliveryPlaceSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(300),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateDeliveryPlaceSchema = z
  .object({
    label: z.string().trim().min(1, 'Label is required').max(300).optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.label !== undefined ||
      data.sortOrder !== undefined ||
      data.isActive !== undefined,
    { message: 'At least one field is required' },
  );

export const deliveryPlaceResponseSchema = z.object({
  id: z.string(),
  label: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export class DeliveryPlaceIdParamDto extends createZodDto(
  deliveryPlaceIdParamSchema,
) {}
export class CreateDeliveryPlaceDto extends createZodDto(
  createDeliveryPlaceSchema,
) {}
export class UpdateDeliveryPlaceDto extends createZodDto(
  updateDeliveryPlaceSchema,
) {}

export type CreateDeliveryPlaceInput = z.infer<
  typeof createDeliveryPlaceSchema
>;
export type UpdateDeliveryPlaceInput = z.infer<
  typeof updateDeliveryPlaceSchema
>;
export type DeliveryPlaceResponse = z.infer<typeof deliveryPlaceResponseSchema>;
