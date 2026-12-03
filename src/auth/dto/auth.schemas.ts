import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';

export const userRoleSchema = z.enum([
  'CUSTOMER',
  'ADMIN',
  'LIVREUR',
  'CUISINIER',
]);

/** E.164-ish phone: digits with optional leading + */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{8,15}$/, 'Phone must be 8–15 digits, optional leading +');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const registerSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.email(),
  phone: phoneSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1, 'Password is required'),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(1, 'idToken is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const userResponseSchema = z.object({
  id: z.string().uuid(),
  phone: z.string().nullable(),
  email: z.string().email(),
  fullName: z.string(),
  role: userRoleSchema,
  isBlocked: z.boolean(),
  /** Present for LIVREUR — used to estimate delivery earnings (total × percent / 100). */
  commissionPercent: z.number().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal('Bearer'),
  expiresIn: z.string(),
});

export const authResponseSchema = z.object({
  user: userResponseSchema,
  tokens: authTokensSchema,
});

/** Refresh returns nested tokens only (no user). */
export const refreshResponseSchema = z.object({
  tokens: authTokensSchema,
});

export class RegisterDto extends createZodDto(registerSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class GoogleLoginDto extends createZodDto(googleLoginSchema) {}
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type AuthTokens = z.infer<typeof authTokensSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
