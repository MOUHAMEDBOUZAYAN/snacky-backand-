import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const hhmmSchema = z
  .string()
  .trim()
  .regex(
    /^([01]\d|2[0-3]):[0-5]\d$/,
    'Time must be in HH:mm format (00:00–23:59)',
  );

export const updateStoreSettingsSchema = z
  .object({
    openTime: hhmmSchema.optional(),
    closeTime: hhmmSchema.optional(),
    manualClosed: z.boolean().optional(),
    closedMessage: z.string().trim().max(300).nullable().optional(),
  })
  .refine(
    (data) =>
      data.openTime !== undefined ||
      data.closeTime !== undefined ||
      data.manualClosed !== undefined ||
      data.closedMessage !== undefined,
    { message: 'At least one field is required' },
  );

export const storeSettingsResponseSchema = z.object({
  openTime: hhmmSchema,
  closeTime: hhmmSchema,
  manualClosed: z.boolean(),
  closedMessage: z.string().nullable(),
  isOpen: z.boolean(),
  nextOpenAt: z.string().datetime(),
});

export class UpdateStoreSettingsDto extends createZodDto(
  updateStoreSettingsSchema,
) {}

export type UpdateStoreSettingsInput = z.infer<
  typeof updateStoreSettingsSchema
>;
export type StoreSettingsResponse = z.infer<typeof storeSettingsResponseSchema>;
