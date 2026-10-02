import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const reservationStatusSchema = z.enum([
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
]);

export const createReservationSchema = z
  .object({
    dateTime: z.iso.datetime(),
    partySize: z.coerce.number().int().positive().max(50),
    note: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (new Date(value.dateTime).getTime() <= Date.now()) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateTime'],
        message: 'dateTime must be in the future',
      });
    }
  });

export const listReservationsQuerySchema = z
  .object({
    status: reservationStatusSchema.optional(),
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .superRefine((value, ctx) => {
    if (
      value.from &&
      value.to &&
      new Date(value.from).getTime() > new Date(value.to).getTime()
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: '`from` must be before or equal to `to`',
      });
    }
  });

export const updateReservationStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'CANCELLED']),
});

export const reservationIdParamSchema = z.object({
  id: z.string().min(1),
});

export const reservationResponseSchema = z.object({
  id: z.string(),
  userId: z.string().uuid().nullable(),
  dateTime: z.string().datetime(),
  partySize: z.number().int(),
  status: reservationStatusSchema,
  note: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const paginatedReservationsResponseSchema = z.object({
  items: z.array(reservationResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export class CreateReservationDto extends createZodDto(
  createReservationSchema,
) {}
export class ListReservationsQueryDto extends createZodDto(
  listReservationsQuerySchema,
) {}
export class UpdateReservationStatusDto extends createZodDto(
  updateReservationStatusSchema,
) {}
export class ReservationIdParamDto extends createZodDto(
  reservationIdParamSchema,
) {}

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type ListReservationsQueryInput = z.infer<
  typeof listReservationsQuerySchema
>;
export type UpdateReservationStatusInput = z.infer<
  typeof updateReservationStatusSchema
>;
export type ReservationResponse = z.infer<typeof reservationResponseSchema>;
