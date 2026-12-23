import { UserRole, type Prisma } from '@prisma/client';

export type AuthUser = {
  id: string;
  phone: string | null;
  email: string;
  fullName: string;
  role: UserRole;
  isBlocked: boolean;
  googleId: string | null;
  appleId: string | null;
  commissionPercent: Prisma.Decimal | null;
  createdAt: Date;
  updatedAt: Date;
};

export type JwtAccessPayload = {
  sub: string;
  role: UserRole;
  typ: 'access';
};

export type JwtRefreshPayload = {
  sub: string;
  typ: 'refresh';
};
