import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { OrderStatus, User, UserRole } from '@prisma/client';
import appleSignin from 'apple-signin-auth';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomInt } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { Env } from '../config/env.validation';
import {
  AppleLoginInput,
  AuthResponse,
  AuthTokens,
  ChangePasswordInput,
  DeleteMeInput,
  ForgotPasswordInput,
  GoogleLoginInput,
  LoginInput,
  RefreshResponse,
  RegisterInput,
  ResetPasswordInput,
  UpdateMeInput,
  UserResponse,
  VerifyResetCodeInput,
} from './dto/auth.schemas';
import type {
  AuthUser,
  JwtAccessPayload,
  JwtRefreshPayload,
} from './types/auth.types';

const BCRYPT_ROUNDS = 12;
/** Audience of native iOS identity tokens = the app bundle identifier. */
const APPLE_AUDIENCE = 'com.snackyfood.app';
const RESET_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const RESET_THROTTLE_MS = 60 * 1000; // 60 seconds between codes
const RESET_MAX_PER_HOUR = 5;
const RESET_MAX_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly mailService: MailService,
  ) {}

  serializeUser(
    user: Pick<
      User,
      | 'id'
      | 'phone'
      | 'email'
      | 'fullName'
      | 'role'
      | 'isBlocked'
      | 'googleId'
      | 'appleId'
      | 'commissionPercent'
      | 'createdAt'
      | 'updatedAt'
    >,
  ): UserResponse {
    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isBlocked: user.isBlocked,
      googleId: user.googleId,
      appleId: user.appleId,
      commissionPercent:
        user.role === UserRole.LIVREUR
          ? (user.commissionPercent?.toNumber() ?? null)
          : null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private async signTokens(user: {
    id: string;
    role: UserRole;
  }): Promise<AuthTokens> {
    const accessExpiresIn = this.config.get('JWT_ACCESS_EXPIRES_IN', {
      infer: true,
    });
    const refreshExpiresIn = this.config.get('JWT_REFRESH_EXPIRES_IN', {
      infer: true,
    });

    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      role: user.role,
      typ: 'access',
    };
    const refreshPayload: JwtRefreshPayload = {
      sub: user.id,
      typ: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.config.get('JWT_SECRET', { infer: true }),
        expiresIn: accessExpiresIn as JwtSignOptions['expiresIn'],
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
        expiresIn: refreshExpiresIn as JwtSignOptions['expiresIn'],
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: accessExpiresIn,
    };
  }

  private async buildAuthResponse(user: User): Promise<AuthResponse> {
    const tokens = await this.signTokens(user);
    return {
      user: this.serializeUser(user),
      tokens,
    };
  }

  async register(dto: RegisterInput): Promise<AuthResponse> {
    const existingPhone = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });
    if (existingPhone) {
      throw new ConflictException('Phone number is already registered');
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    if (existingEmail) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        phone: dto.phone,
        email: dto.email.toLowerCase(),
        fullName: dto.fullName,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
    });

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginInput): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.buildAuthResponse(user);
  }

  async googleLogin(dto: GoogleLoginInput): Promise<AuthResponse> {
    // TODO: remove [google-auth] diagnostic logs after Google sign-in is stable.
    const isDev =
      this.config.get('NODE_ENV', { infer: true }) === 'development';

    try {
      const webClientId = this.config.get('GOOGLE_WEB_CLIENT_ID', {
        infer: true,
      });
      const androidClientId = this.config.get('GOOGLE_ANDROID_CLIENT_ID', {
        infer: true,
      });

      console.log('[google-auth] verifying with audience', {
        GOOGLE_WEB_CLIENT_ID: webClientId || '(undefined/empty)',
        GOOGLE_ANDROID_CLIENT_ID: androidClientId || '(undefined/empty)',
      });

      let payload: {
        email?: string | null;
        email_verified?: boolean;
        name?: string | null;
        sub?: string;
        aud?: string | string[];
        iss?: string;
      };

      try {
        const ticket = await this.googleClient.verifyIdToken({
          idToken: dto.idToken,
          audience: [webClientId, androidClientId],
        });
        payload = ticket.getPayload() ?? {};
        console.log('[google-auth] token verified', {
          email: payload.email ?? null,
          aud: payload.aud ?? null,
          iss: payload.iss ?? null,
          email_verified: payload.email_verified ?? null,
          name: payload.name ?? null,
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : 'UnknownError';
        const message = err instanceof Error ? err.message : String(err);
        console.error('[google-auth] verify FAILED', { name, message, err });
        throw new UnauthorizedException(
          isDev
            ? `Invalid or expired Google ID token (${name}: ${message})`
            : 'Invalid or expired Google ID token',
        );
      }

      const email = payload.email?.toLowerCase().trim();
      const googleId = payload.sub;
      const emailVerified = payload.email_verified === true;

      if (!email || !googleId || !emailVerified) {
        console.error('[google-auth] invalid claims', {
          hasEmail: Boolean(email),
          hasSub: Boolean(googleId),
          email_verified: payload.email_verified ?? null,
        });
        throw new UnauthorizedException(
          isDev
            ? `Invalid Google ID token claims (email=${Boolean(email)}, sub=${Boolean(googleId)}, email_verified=${String(payload.email_verified)})`
            : 'Invalid Google ID token claims',
        );
      }

      const fullName =
        payload.name?.trim() || email.split('@')[0] || 'Google User';

      let user = await this.prisma.user.findUnique({ where: { email } });

      if (user) {
        if (!user.googleId) {
          user = await this.prisma.user.update({
            where: { id: user.id },
            data: { googleId },
          });
          console.log('[google-auth] existing user found; linked googleId', {
            userId: user.id,
            email: user.email,
          });
        } else {
          console.log('[google-auth] existing user found', {
            userId: user.id,
            email: user.email,
          });
        }
        return this.buildAuthResponse(user);
      }

      console.log('[google-auth] user not found; creating CUSTOMER', {
        email,
        googleId,
      });

      const passwordHash = await bcrypt.hash(
        randomBytes(32).toString('hex'),
        BCRYPT_ROUNDS,
      );

      try {
        user = await this.prisma.user.create({
          data: {
            email,
            fullName,
            googleId,
            phone: null,
            passwordHash,
            role: UserRole.CUSTOMER,
          },
        });
      } catch (err) {
        console.error('[google-auth] Prisma create FAILED', err);
        throw new InternalServerErrorException(
          isDev
            ? `Google sign-in user create failed: ${err instanceof Error ? err.message : String(err)}`
            : 'Google sign-in failed while creating user',
        );
      }

      console.log('[google-auth] user created', {
        userId: user.id,
        email: user.email,
      });

      return this.buildAuthResponse(user);
    } catch (err) {
      console.error('[google-auth] handler error:', err);
      throw err;
    }
  }

  async appleLogin(dto: AppleLoginInput): Promise<AuthResponse> {
    let claims: Awaited<ReturnType<typeof appleSignin.verifyIdToken>>;
    try {
      // Checks the RS256 signature against Apple's JWKS, plus iss, aud and exp.
      claims = await appleSignin.verifyIdToken(dto.identityToken, {
        audience: APPLE_AUDIENCE,
      });
    } catch (err) {
      console.error(
        '[apple-auth] verify FAILED',
        err instanceof Error ? err.message : String(err),
      );
      throw new UnauthorizedException(
        'Invalid or expired Apple identity token',
      );
    }

    const appleId = claims.sub;
    if (!appleId) {
      throw new UnauthorizedException('Invalid Apple identity token claims');
    }

    const linked = await this.prisma.user.findUnique({ where: { appleId } });
    if (linked) {
      return this.buildAuthResponse(linked);
    }

    // Apple sends booleans as either true or "true". Never link on an unverified email.
    const emailVerified = String(claims.email_verified) === 'true';
    const email = emailVerified
      ? claims.email?.toLowerCase().trim()
      : undefined;

    // `User.email` is required, so a first sign-in without one cannot create an account.
    if (!email) {
      throw new UnauthorizedException(
        "Apple n'a pas partagé votre e-mail. Retirez Snacky dans Réglages > Identifiant Apple > Se connecter avec Apple, puis réessayez.",
      );
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      const user = existing.appleId
        ? existing
        : await this.prisma.user.update({
            where: { id: existing.id },
            data: { appleId },
          });
      return this.buildAuthResponse(user);
    }

    const passwordHash = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      BCRYPT_ROUNDS,
    );
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName || email.split('@')[0] || 'Apple User',
        appleId,
        phone: null,
        passwordHash,
        role: UserRole.CUSTOMER,
      },
    });

    return this.buildAuthResponse(user);
  }

  async refresh(refreshToken: string): Promise<RefreshResponse> {
    let payload: JwtRefreshPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(
        refreshToken,
        {
          secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.typ !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return {
      tokens: await this.signTokens(user),
    };
  }

  me(user: AuthUser): UserResponse {
    return this.serializeUser(user);
  }

  async updateMe(actor: AuthUser, dto: UpdateMeInput): Promise<UserResponse> {
    let nextPhone: string | undefined;
    if (dto.phone !== undefined) {
      const normalized = dto.phone.trim();
      const taken = await this.prisma.user.findFirst({
        where: { phone: normalized, id: { not: actor.id } },
        select: { id: true },
      });
      if (taken) {
        throw new ConflictException('Ce numéro est déjà utilisé');
      }
      nextPhone = normalized;
    }

    const updated = await this.prisma.user.update({
      where: { id: actor.id },
      data: {
        ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
        ...(dto.fullName !== undefined
          ? { fullName: dto.fullName.trim() }
          : {}),
      },
    });

    return this.serializeUser(updated);
  }

  async forgotPassword(dto: ForgotPasswordInput): Promise<{ success: true }> {
    const email = dto.email.trim();
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, email: true },
    });

    if (!user) {
      // Never leak whether the email exists.
      return { success: true };
    }

    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const [latest, recentCount] = await Promise.all([
      this.prisma.passwordReset.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.passwordReset.count({
        where: {
          userId: user.id,
          createdAt: { gte: oneHourAgo },
        },
      }),
    ]);

    if (
      latest &&
      now.getTime() - latest.createdAt.getTime() < RESET_THROTTLE_MS
    ) {
      return { success: true };
    }

    if (recentCount >= RESET_MAX_PER_HOUR) {
      return { success: true };
    }

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeHash = await bcrypt.hash(code, BCRYPT_ROUNDS);
    const expiresAt = new Date(now.getTime() + RESET_CODE_TTL_MS);

    await this.prisma.$transaction([
      this.prisma.passwordReset.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.passwordReset.create({
        data: {
          userId: user.id,
          codeHash,
          expiresAt,
          attempts: 0,
        },
      }),
    ]);

    await this.mailService.sendPasswordResetCode(user.email, code);

    return { success: true };
  }

  private async validateResetCode(emailInput: string, codeInput: string) {
    const email = emailInput.trim();
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (!user) {
      throw new BadRequestException('Code invalide ou expiré');
    }

    const now = new Date();
    const reset = await this.prisma.passwordReset.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!reset) {
      throw new BadRequestException('Code invalide ou expiré');
    }

    const nextAttempts = reset.attempts + 1;
    if (nextAttempts > RESET_MAX_ATTEMPTS) {
      await this.prisma.passwordReset.update({
        where: { id: reset.id },
        data: { attempts: nextAttempts, usedAt: now },
      });
      throw new BadRequestException(
        'Trop de tentatives. Veuillez demander un nouveau code.',
      );
    }

    const matches = await bcrypt.compare(codeInput.trim(), reset.codeHash);
    if (!matches) {
      await this.prisma.passwordReset.update({
        where: { id: reset.id },
        data: { attempts: nextAttempts },
      });
      throw new BadRequestException('Code incorrect');
    }

    return { user, reset, now };
  }

  async verifyResetCode(dto: VerifyResetCodeInput): Promise<{ valid: true }> {
    await this.validateResetCode(dto.email, dto.code);
    return { valid: true };
  }

  async resetPassword(dto: ResetPasswordInput): Promise<AuthResponse> {
    const { user, reset, now } = await this.validateResetCode(
      dto.email,
      dto.code,
    );

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);

    const [updatedUser] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      }),
      this.prisma.passwordReset.update({
        where: { id: reset.id },
        data: { usedAt: now },
      }),
    ]);

    return this.buildAuthResponse(updatedUser);
  }

  async changePassword(
    actor: AuthUser,
    dto: ChangePasswordInput,
  ): Promise<{ success: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Mot de passe actuel incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    return { success: true };
  }

  /**
   * Self-service account deletion (App Store 5.1.1(v) / Play).
   * ADMIN cannot delete. LIVREUR blocked by active deliveries or unpaid commissions.
   * Email/password accounts must confirm with the current password; Google/Apple skip it.
   */
  async deleteMe(
    actor: AuthUser,
    dto: DeleteMeInput,
  ): Promise<{ success: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        id: true,
        role: true,
        passwordHash: true,
        googleId: true,
        appleId: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Impossible de supprimer un compte administrateur',
      );
    }

    if (user.role === UserRole.LIVREUR) {
      const [activeDeliveries, unpaidCommission] = await Promise.all([
        this.prisma.order.count({
          where: {
            assignedDriverId: user.id,
            status: {
              in: [
                OrderStatus.PENDING,
                OrderStatus.PREPARING,
                OrderStatus.READY,
                OrderStatus.OUT_FOR_DELIVERY,
              ],
            },
          },
        }),
        this.prisma.order.findFirst({
          where: {
            assignedDriverId: user.id,
            status: OrderStatus.COMPLETED,
            driverPaidOut: false,
            driverCommissionAmount: { gt: 0 },
          },
          select: { id: true },
        }),
      ]);

      if (activeDeliveries > 0) {
        throw new ConflictException('Vous avez des livraisons en cours');
      }

      if (unpaidCommission) {
        throw new ConflictException("Réglez d'abord vos commissions impayées");
      }
    }

    const isSocialAccount = Boolean(user.googleId || user.appleId);
    const password = dto.password?.trim() ?? '';

    if (!isSocialAccount) {
      if (!password) {
        throw new UnauthorizedException('Mot de passe incorrect');
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Mot de passe incorrect');
      }
    } else if (password) {
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException('Mot de passe incorrect');
      }
    }

    await this.prisma.user.delete({ where: { id: user.id } });

    return { success: true };
  }
}
