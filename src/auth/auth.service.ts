import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { User, UserRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { Env } from '../config/env.validation';
import {
  AuthResponse,
  AuthTokens,
  GoogleLoginInput,
  LoginInput,
  RefreshResponse,
  RegisterInput,
  UserResponse,
} from './dto/auth.schemas';
import type {
  AuthUser,
  JwtAccessPayload,
  JwtRefreshPayload,
} from './types/auth.types';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<Env, true>,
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
}
