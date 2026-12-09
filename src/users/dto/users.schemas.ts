import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import {
  passwordSchema,
  phoneSchema,
  userRoleSchema,
} from '../../auth/dto/auth.schemas';

/** Stable error code when a blocked customer tries to place an order. */
export const USER_BLOCKED_CODE = 'USER_BLOCKED' as const;

/** Fixed block reason shown to the app / admin UI. */
export const USER_BLOCKED_MESSAGE =
  'Account blocked due to too many unfulfilled orders' as const;

export const listUsersQuerySchema = z.object({
  search: z.string().trim().min(1).max(120).optional(),
  role: userRoleSchema.optional().default('CUSTOMER'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const createDriverSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.email(),
  phone: phoneSchema,
  password: passwordSchema,
  commissionPercent: z.coerce
    .number()
    .min(0, 'commissionPercent must be >= 0')
    .max(100, 'commissionPercent must be <= 100'),
});

/** Kitchen cook account — no phone, no commission. */
export const createCuisinierSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.email(),
  password: passwordSchema,
});

export const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    phone: phoneSchema.optional(),
    email: z.email().optional(),
    commissionPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.phone !== undefined ||
      data.email !== undefined ||
      data.commissionPercent !== undefined,
    { message: 'At least one field is required' },
  );

export const driverStatementQuerySchema = z.object({
  unpaidOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/** Optional inclusive ISO range (app sends presets or calendar picks as from/to). */
const dateRangeRefine = (
  data: { from?: string; to?: string },
  ctx: z.RefinementCtx,
) => {
  if (data.from && data.to && new Date(data.from) > new Date(data.to)) {
    ctx.addIssue({
      code: 'custom',
      path: ['to'],
      message: 'to must be greater than or equal to from',
    });
  }
};

export const driverStatsQuerySchema = z
  .object({
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
  })
  .superRefine(dateRangeRefine);

export const driverRatingsQuerySchema = z
  .object({
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .superRefine(dateRangeRefine);

export const userOrderStatsSchema = z.object({
  totalOrders: z.number().int(),
  completedOrders: z.number().int(),
  cancelledOrders: z.number().int(),
  cancelRate: z.number(),
});

export const driverStatsSchema = z.object({
  totalDeliveries: z.number().int(),
  completedDeliveries: z.number().int(),
  cancelledDeliveries: z.number().int(),
  totalEarned: z.number(),
  unpaidAmount: z.number(),
  paidAmount: z.number(),
  averageDriverRating: z.number().nullable(),
  ratingsCount: z.number().int(),
  // TODO: averageDeliveryDurationSeconds + on-time rate (deliveredAt <= scheduledFor).
});

export const driverRatingItemSchema = z.object({
  orderId: z.string(),
  date: z.string().datetime(),
  driverRating: z.number().int(),
  driverComment: z.string().nullable(),
  serviceRating: z.number().int(),
  customerName: z.string(),
});

export const paginatedDriverRatingsSchema = z.object({
  items: z.array(driverRatingItemSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const adminUserResponseSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
  phone: z.string().nullable(),
  role: userRoleSchema,
  isBlocked: z.boolean(),
  commissionPercent: z.number().nullable().optional(),
  createdAt: z.string().datetime(),
  totalOrders: z.number().int(),
  completedOrders: z.number().int(),
  cancelledOrders: z.number().int(),
  cancelRate: z.number(),
  /** Present when listing/detailing LIVREUR users. */
  driverStats: driverStatsSchema.optional(),
});

export const paginatedUsersResponseSchema = z.object({
  items: z.array(adminUserResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const driverStatementItemSchema = z.object({
  orderId: z.string(),
  completedAt: z.string().datetime(),
  orderTotal: z.number(),
  commissionPercent: z.number(),
  commissionAmount: z.number(),
  paidOut: z.boolean(),
  paidOutAt: z.string().datetime().nullable(),
});

export const driverStatementResponseSchema = z.object({
  items: z.array(driverStatementItemSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const payoutDriverResponseSchema = z.object({
  driverId: z.string().uuid(),
  ordersPaid: z.number().int(),
  amountPaid: z.number(),
  paidOutAt: z.string().datetime(),
});

export const payoutHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const driverPayoutItemSchema = z.object({
  id: z.string(),
  amount: z.number(),
  paidAt: z.string().datetime(),
  ordersCount: z.number().int(),
  orderIds: z.array(z.string()).optional(),
});

export const paginatedPayoutHistorySchema = z.object({
  items: z.array(driverPayoutItemSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const driverBalanceSchema = z.object({
  totalEarned: z.number(),
  unpaidAmount: z.number(),
  paidAmount: z.number(),
});

export class ListUsersQueryDto extends createZodDto(listUsersQuerySchema) {}
export class UserIdParamDto extends createZodDto(userIdParamSchema) {}
export class CreateDriverDto extends createZodDto(createDriverSchema) {}
export class CreateCuisinierDto extends createZodDto(createCuisinierSchema) {}
export class UpdateUserDto extends createZodDto(updateUserSchema) {}
export class DriverStatementQueryDto extends createZodDto(
  driverStatementQuerySchema,
) {}
export class DriverStatsQueryDto extends createZodDto(driverStatsQuerySchema) {}
export class DriverRatingsQueryDto extends createZodDto(
  driverRatingsQuerySchema,
) {}
export class PayoutHistoryQueryDto extends createZodDto(
  payoutHistoryQuerySchema,
) {}

export type ListUsersQueryInput = z.infer<typeof listUsersQuerySchema>;
export type CreateDriverInput = z.infer<typeof createDriverSchema>;
export type CreateCuisinierInput = z.infer<typeof createCuisinierSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type DriverStatementQueryInput = z.infer<
  typeof driverStatementQuerySchema
>;
export type DriverStatsQueryInput = z.infer<typeof driverStatsQuerySchema>;
export type DriverRatingsQueryInput = z.infer<typeof driverRatingsQuerySchema>;
export type PayoutHistoryQueryInput = z.infer<typeof payoutHistoryQuerySchema>;
export type AdminUserResponse = z.infer<typeof adminUserResponseSchema>;
export type PaginatedUsersResponse = z.infer<
  typeof paginatedUsersResponseSchema
>;
export type DriverStats = z.infer<typeof driverStatsSchema>;
export type DriverRatingItem = z.infer<typeof driverRatingItemSchema>;
export type PaginatedDriverRatings = z.infer<
  typeof paginatedDriverRatingsSchema
>;
export type DriverStatementResponse = z.infer<
  typeof driverStatementResponseSchema
>;
export type PayoutDriverResponse = z.infer<typeof payoutDriverResponseSchema>;
export type DriverPayoutItem = z.infer<typeof driverPayoutItemSchema>;
export type PaginatedPayoutHistory = z.infer<
  typeof paginatedPayoutHistorySchema
>;
export type DriverBalance = z.infer<typeof driverBalanceSchema>;
