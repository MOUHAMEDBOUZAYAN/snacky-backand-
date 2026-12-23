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

export const appleLoginSchema = z.object({
  identityToken: z.string().min(1, 'identityToken is required'),
  /** Only sent by iOS on the first authorization. */
  fullName: z.string().trim().max(120).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.email(),
});

export const verifyResetCodeSchema = z.object({
  email: z.email(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Code must be 6 digits'),
});

export const resetPasswordSchema = z.object({
  email: z.email(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Code must be 6 digits'),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export const updateMeSchema = z
  .object({
    phone: phoneSchema.optional(),
    fullName: z.string().trim().min(1).max(120).optional(),
  })
  .refine((data) => data.phone !== undefined || data.fullName !== undefined, {
    message: 'At least one field is required',
  });

/** Self-service account deletion. Password is required only when the user has a real password. */
export const deleteMeSchema = z.preprocess(
  (value) => (value == null ? {} : value),
  z.object({
    password: z.string().min(1).max(72).optional(),
  }),
);

export const userResponseSchema = z.object({
  id: z.string().uuid(),
  phone: z.string().nullable(),
  email: z.string().email(),
  fullName: z.string(),
  role: userRoleSchema,
  isBlocked: z.boolean(),
  /** Present when the account was created or linked via Google Sign-In. */
  googleId: z.string().nullable().optional(),
  /** Present when the account was created or linked via Sign in with Apple. */
  appleId: z.string().nullable().optional(),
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
export class AppleLoginDto extends createZodDto(appleLoginSchema) {}
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}
export class VerifyResetCodeDto extends createZodDto(verifyResetCodeSchema) {}
export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}
export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
export class UpdateMeDto extends createZodDto(updateMeSchema) {}
export class DeleteMeDto extends createZodDto(deleteMeSchema) {}

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
export type AppleLoginInput = z.infer<typeof appleLoginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
export type UserResponse = z.infer<typeof userResponseSchema>;
export type AuthTokens = z.infer<typeof authTokensSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
