import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

/** Expo push tokens look like ExponentPushToken[xxxxxx]. */
export const expoPushTokenSchema = z
  .string()
  .trim()
  .min(20)
  .max(200)
  .refine(
    (value) =>
      value.startsWith('ExponentPushToken[') ||
      value.startsWith('ExpoPushToken['),
    'Must be a valid Expo push token',
  );

export const registerPushTokenSchema = z.object({
  token: expoPushTokenSchema,
});

export const deletePushTokenSchema = z.object({
  token: expoPushTokenSchema,
});

export const pushTokenResponseSchema = z.object({
  id: z.string(),
  token: z.string(),
  userId: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const deletePushTokenResponseSchema = z.object({
  deleted: z.boolean(),
});

export class RegisterPushTokenDto extends createZodDto(
  registerPushTokenSchema,
) {}
export class DeletePushTokenDto extends createZodDto(deletePushTokenSchema) {}

export type RegisterPushTokenInput = z.infer<typeof registerPushTokenSchema>;
export type DeletePushTokenInput = z.infer<typeof deletePushTokenSchema>;
export type PushTokenResponse = z.infer<typeof pushTokenResponseSchema>;
