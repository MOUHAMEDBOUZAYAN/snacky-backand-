import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

/** @deprecated Delivery is free — always 0. TODO: drop deliveryFee column later. */
export const DELIVERY_FEE_DH = 0;

export const orderStatusSchema = z.enum([
  'PENDING',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'COMPLETED',
  'CANCELLED',
]);

export const orderTypeSchema = z.enum(['PICKUP', 'DINE_IN', 'DELIVERY']);

export const paymentMethodSchema = z.enum(['CASH']);

export const orderItemInputSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.coerce.number().int().positive(),
  sizeId: z.string().min(1).optional().nullable(),
  /** @deprecated Prefer sauceIds — kept for backward compatibility */
  sauceId: z.string().min(1).optional().nullable(),
  sauceIds: z.array(z.string().min(1)).optional().default([]),
  extraIds: z.array(z.string().min(1)).optional().default([]),
});

export const createOrderSchema = z
  .object({
    type: orderTypeSchema,
    paymentMethod: paymentMethodSchema.default('CASH'),
    /**
     * Fixed place label from the app list (DELIVERY only).
     * Stored in Order.deliveryAddress.
     */
    deliveryPlace: z.string().trim().min(1).max(500).optional().nullable(),
    deliveryAddressDetail: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .optional()
      .nullable(),
    /**
     * @deprecated Unused — kept optional for older clients. TODO: drop columns later.
     */
    deliveryLatitude: z.coerce.number().optional().nullable(),
    /**
     * @deprecated Unused — kept optional for older clients. TODO: drop columns later.
     */
    deliveryLongitude: z.coerce.number().optional().nullable(),
    scheduledFor: z.iso.datetime().optional().nullable(),
    note: z.string().trim().max(500).optional().nullable(),
    items: z
      .array(orderItemInputSchema)
      .min(1, 'At least one item is required'),
  })
  .superRefine((data, ctx) => {
    const place = data.deliveryPlace?.trim() ?? '';
    const detail = data.deliveryAddressDetail?.trim() ?? '';

    if (data.scheduledFor) {
      const when = new Date(data.scheduledFor);
      if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        ctx.addIssue({
          code: 'custom',
          path: ['scheduledFor'],
          message: 'scheduledFor must be a future datetime',
        });
      }
    }

    if (data.type === 'DELIVERY') {
      if (!place) {
        ctx.addIssue({
          code: 'custom',
          path: ['deliveryPlace'],
          message: 'deliveryPlace is required when type is DELIVERY',
        });
      }
      return;
    }

    if (place) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryPlace'],
        message: 'deliveryPlace is only allowed when type is DELIVERY',
      });
    }

    if (detail) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryAddressDetail'],
        message: 'deliveryAddressDetail is only allowed when type is DELIVERY',
      });
    }
  });

export const listOrdersQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const listMyDeliveriesQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const updateOrderStatusSchema = z.object({
  status: orderStatusSchema,
});

export const orderIdParamSchema = z.object({
  id: z.string().min(1),
});

export const markOrdersPrintedSchema = z.object({
  ids: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one order id is required')
    .max(200, 'At most 200 order ids are allowed'),
});

export const orderItemExtraResponseSchema = z.object({
  name: z.string(),
  priceDelta: z.number(),
});

export const orderItemSauceResponseSchema = z.object({
  name: z.string(),
  priceDelta: z.number(),
});

export const orderItemResponseSchema = z.object({
  id: z.string(),
  menuItemId: z.string(),
  menuItemName: z.string(),
  quantity: z.number().int(),
  unitPrice: z.number(),
  size: z.string().nullable(),
  /** First sauce name — backward compatible with single-sauce clients */
  sauce: z.string().nullable(),
  sauces: z.array(orderItemSauceResponseSchema),
  extras: z.array(orderItemExtraResponseSchema),
});

/** Customer snapshot for admin order views (never includes passwordHash). */
export const orderCustomerResponseSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  phone: z.string().nullable(),
  email: z.string().email(),
});

export const orderDriverResponseSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  phone: z.string().nullable(),
});

const ratingScoreSchema = z.coerce.number().int().min(1).max(5);

export const createOrderRatingSchema = z
  .object({
    serviceRating: ratingScoreSchema,
    serviceComment: z.string().trim().max(500).optional().nullable(),
    driverRating: ratingScoreSchema.optional().nullable(),
    driverComment: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (
      data.driverComment != null &&
      data.driverComment.trim() !== '' &&
      data.driverRating == null
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['driverRating'],
        message: 'driverRating is required when driverComment is provided',
      });
    }
  });

export const orderRatingResponseSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  userId: z.string().uuid(),
  serviceRating: z.number().int(),
  serviceComment: z.string().nullable(),
  driverRating: z.number().int().nullable(),
  driverComment: z.string().nullable(),
  driverId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});

export const listRatingsQuerySchema = z.object({
  driverId: z.string().uuid().optional(),
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const adminRatingResponseSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  createdAt: z.string().datetime(),
  customerName: z.string(),
  serviceRating: z.number().int(),
  serviceComment: z.string().nullable(),
  driverRating: z.number().int().nullable(),
  driverComment: z.string().nullable(),
  driverName: z.string().nullable(),
  driverId: z.string().uuid().nullable(),
});

export const paginatedRatingsResponseSchema = z.object({
  items: z.array(adminRatingResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const orderResponseSchema = z.object({
  id: z.string(),
  /** Friendly sequential display number (1, 2, 3, …). */
  orderNumber: z.number().int(),
  userId: z.string().uuid().nullable(),
  status: orderStatusSchema,
  type: orderTypeSchema,
  paymentMethod: paymentMethodSchema,
  /** Place label for DELIVERY orders (from deliveryPlace on create). */
  deliveryAddress: z.string().nullable(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryLatitude: z.number().nullable().optional(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryLongitude: z.number().nullable().optional(),
  deliveryAddressDetail: z.string().nullable().optional(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryDistanceKm: z.number().nullable().optional(),
  /** @deprecated Always 0 — delivery is free. TODO: drop column later. */
  deliveryFee: z.number(),
  assignedDriverId: z.string().uuid().nullable().optional(),
  driverCommissionAmount: z.number().nullable().optional(),
  driverPaidOut: z.boolean().optional(),
  driverPaidOutAt: z.string().datetime().nullable().optional(),
  scheduledFor: z.string().datetime().nullable(),
  acceptedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  deliveryDurationSeconds: z.number().int().nullable(),
  note: z.string().nullable(),
  /** Kitchen ticket already auto-printed. */
  ticketPrinted: z.boolean(),
  /** Transient: only on PATCH /orders/:id/status — true once, when ticketPrinted flipped. */
  printTicketNow: z.boolean().optional(),
  total: z.number(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  items: z.array(orderItemResponseSchema),
  /** Whether this order already has a customer rating. */
  hasRated: z.boolean(),
  /** Full rating when present (order detail / mine). */
  rating: orderRatingResponseSchema.nullable().optional(),
  /** Present on ADMIN list/detail only; null for guest orders. */
  customer: orderCustomerResponseSchema.nullable().optional(),
  /** Present when a driver is assigned (admin / driver views). */
  assignedDriver: orderDriverResponseSchema.nullable().optional(),
});

export const availableDeliveryResponseSchema = z.object({
  id: z.string(),
  /** Friendly sequential display number (1, 2, 3, …). */
  orderNumber: z.number().int(),
  status: orderStatusSchema,
  type: orderTypeSchema,
  /** Place label for the driver UI. */
  deliveryAddress: z.string().nullable(),
  deliveryAddressDetail: z.string().nullable(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryLatitude: z.number().nullable().optional(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryLongitude: z.number().nullable().optional(),
  /** @deprecated Unused. TODO: drop column later. */
  deliveryDistanceKm: z.number().nullable().optional(),
  /** @deprecated Always 0 — delivery is free. TODO: drop column later. */
  deliveryFee: z.number(),
  total: z.number(),
  paymentMethod: paymentMethodSchema.nullable().optional(),
  note: z.string().nullable(),
  scheduledFor: z.string().datetime().nullable(),
  acceptedAt: z.string().datetime().nullable().optional(),
  deliveredAt: z.string().datetime().nullable().optional(),
  deliveryDurationSeconds: z.number().int().nullable().optional(),
  createdAt: z.string().datetime(),
  customer: z
    .object({
      fullName: z.string(),
      phone: z.string().nullable(),
    })
    .nullable(),
  items: z.array(
    z.object({
      id: z.string(),
      menuItemId: z.string(),
      menuItemName: z.string(),
      quantity: z.number().int(),
      unitPrice: z.number(),
      size: z.string().nullable(),
      sauce: z.string().nullable(),
      sauces: z.array(orderItemSauceResponseSchema).optional().default([]),
      extras: z.array(orderItemExtraResponseSchema).optional().default([]),
    }),
  ),
});

export const paginatedOrdersResponseSchema = z.object({
  items: z.array(orderResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export const paginatedAvailableDeliveriesSchema = z.object({
  items: z.array(availableDeliveryResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export class CreateOrderDto extends createZodDto(createOrderSchema) {}
export class ListOrdersQueryDto extends createZodDto(listOrdersQuerySchema) {}
export class ListMyDeliveriesQueryDto extends createZodDto(
  listMyDeliveriesQuerySchema,
) {}
export class UpdateOrderStatusDto extends createZodDto(
  updateOrderStatusSchema,
) {}
export class OrderIdParamDto extends createZodDto(orderIdParamSchema) {}
export class MarkOrdersPrintedDto extends createZodDto(
  markOrdersPrintedSchema,
) {}
export class CreateOrderRatingDto extends createZodDto(
  createOrderRatingSchema,
) {}
export class ListRatingsQueryDto extends createZodDto(listRatingsQuerySchema) {}

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListOrdersQueryInput = z.infer<typeof listOrdersQuerySchema>;
export type ListMyDeliveriesQueryInput = z.infer<
  typeof listMyDeliveriesQuerySchema
>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type MarkOrdersPrintedInput = z.infer<typeof markOrdersPrintedSchema>;
export type OrderCustomerResponse = z.infer<typeof orderCustomerResponseSchema>;
export type OrderResponse = z.infer<typeof orderResponseSchema>;
export type AvailableDeliveryResponse = z.infer<
  typeof availableDeliveryResponseSchema
>;
export type PaginatedAvailableDeliveries = z.infer<
  typeof paginatedAvailableDeliveriesSchema
>;
export type CreateOrderRatingInput = z.infer<typeof createOrderRatingSchema>;
export type OrderRatingResponse = z.infer<typeof orderRatingResponseSchema>;
export type ListRatingsQueryInput = z.infer<typeof listRatingsQuerySchema>;
export type AdminRatingResponse = z.infer<typeof adminRatingResponseSchema>;
export type PaginatedRatingsResponse = z.infer<
  typeof paginatedRatingsResponseSchema
>;
