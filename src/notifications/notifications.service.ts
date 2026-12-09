import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, UserRole } from '@prisma/client';
import Expo, { ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { PrismaService } from '../prisma/prisma.service';
import {
  DeletePushTokenInput,
  PushTokenResponse,
  RegisterPushTokenInput,
} from './dto/notifications.schemas';

export type PushPayload = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

const ORDER_STATUS_PUSH: Partial<
  Record<OrderStatus, { title: string; body: string }>
> = {
  PREPARING: {
    title: 'Commande en préparation',
    body: 'Votre commande est en préparation 👨‍🍳',
  },
  READY: {
    title: 'Commande prête',
    body: 'Votre commande est prête ✅',
  },
  OUT_FOR_DELIVERY: {
    title: 'En livraison',
    body: 'Votre commande est en route 🛵',
  },
  COMPLETED: {
    title: 'Commande terminée',
    body: 'Commande livrée, bon appétit ! 🎉',
  },
  CANCELLED: {
    title: 'Commande annulée',
    body: 'Votre commande a été annulée',
  },
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly expo = new Expo();

  constructor(private readonly prisma: PrismaService) {}

  private serializeToken(row: {
    id: string;
    token: string;
    userId: string;
    createdAt: Date;
    updatedAt: Date;
  }): PushTokenResponse {
    return {
      id: row.id,
      token: row.token,
      userId: row.userId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async registerToken(
    userId: string,
    dto: RegisterPushTokenInput,
  ): Promise<PushTokenResponse> {
    const token = dto.token.trim();

    const existing = await this.prisma.pushToken.findUnique({
      where: { token },
    });

    if (existing) {
      const updated = await this.prisma.pushToken.update({
        where: { token },
        data: { userId },
      });
      return this.serializeToken(updated);
    }

    const created = await this.prisma.pushToken.create({
      data: { userId, token },
    });
    return this.serializeToken(created);
  }

  async deleteToken(
    userId: string,
    dto: DeletePushTokenInput,
  ): Promise<{ deleted: boolean }> {
    const token = dto.token.trim();
    const result = await this.prisma.pushToken.deleteMany({
      where: { token, userId },
    });
    return { deleted: result.count > 0 };
  }

  /** Fire-and-forget wrapper used by order flows (never throws to callers). */
  notifySafe(label: string, task: () => Promise<void>): void {
    void task().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Push notify failed (${label}): ${message}`);
    });
  }

  async sendToUser(userId: string, payload: PushPayload): Promise<void> {
    const rows = await this.prisma.pushToken.findMany({
      where: { userId },
      select: { token: true },
    });
    await this.sendToTokens(
      rows.map((row) => row.token),
      payload,
    );
  }

  async sendToUsers(userIds: string[], payload: PushPayload): Promise<void> {
    if (userIds.length === 0) return;

    const rows = await this.prisma.pushToken.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
      select: { token: true },
    });
    await this.sendToTokens(
      rows.map((row) => row.token),
      payload,
    );
  }

  async sendToRole(role: UserRole, payload: PushPayload): Promise<void> {
    const users = await this.prisma.user.findMany({
      where: {
        role,
        isBlocked: false,
      },
      select: { id: true },
    });
    await this.sendToUsers(
      users.map((user) => user.id),
      payload,
    );
  }

  notifyOrderStatusChanged(input: {
    orderId: string;
    userId: string | null;
    status: OrderStatus;
    type: string;
  }): void {
    if (!input.userId) return;

    const copy = ORDER_STATUS_PUSH[input.status];
    if (!copy) return;

    this.notifySafe(`order-status:${input.orderId}:${input.status}`, () =>
      this.sendToUser(input.userId!, {
        title: copy.title,
        body: copy.body,
        data: {
          orderId: input.orderId,
          type: 'ORDER_STATUS',
          status: input.status,
          orderType: input.type,
        },
      }),
    );
  }

  notifyAdminsNewOrder(orderId: string, dailyNumber?: number | null): void {
    const short = orderId.slice(-6).toUpperCase();
    this.notifySafe(`new-order-admin:${orderId}`, () =>
      this.sendToRole(UserRole.ADMIN, {
        title: 'Nouvelle commande',
        body: `Nouvelle commande #${dailyNumber ?? short} 🔔`,
        data: {
          orderId,
          type: 'NEW_ORDER',
        },
      }),
    );
  }

  notifyLivreursDeliveryReady(orderId: string): void {
    this.notifySafe(`delivery-ready:${orderId}`, () =>
      this.sendToRole(UserRole.LIVREUR, {
        title: 'Livraison disponible',
        body: 'Nouvelle livraison disponible 📦',
        data: {
          orderId,
          type: 'DELIVERY_AVAILABLE',
        },
      }),
    );
  }

  private async sendToTokens(
    tokens: string[],
    payload: PushPayload,
  ): Promise<void> {
    const unique = [
      ...new Set(tokens.map((token) => token.trim()).filter(Boolean)),
    ];
    const valid = unique.filter((token) => Expo.isExpoPushToken(token));
    const invalid = unique.filter((token) => !Expo.isExpoPushToken(token));

    if (invalid.length > 0) {
      await this.prisma.pushToken.deleteMany({
        where: { token: { in: invalid } },
      });
      this.logger.warn(
        `Removed ${invalid.length} invalid Expo push token(s) from DB`,
      );
    }

    if (valid.length === 0) return;

    const messages: ExpoPushMessage[] = valid.map((to) => ({
      to: to,
      sound: 'default',
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
    }));

    const chunks = this.expo.chunkPushNotifications(messages);
    const tickets: ExpoPushTicket[] = [];

    for (const chunk of chunks) {
      try {
        const ticketChunk = await this.expo.sendPushNotificationsAsync(chunk);
        tickets.push(...ticketChunk);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Expo push send failed: ${message}`);
      }
    }

    const staleTokens: string[] = [];
    tickets.forEach((ticket, index) => {
      if (ticket.status === 'error') {
        const token = valid[index];
        const errorCode = ticket.details?.error;
        this.logger.warn(
          `Expo ticket error for ${token ?? 'unknown'}: ${ticket.message} (${errorCode ?? 'n/a'})`,
        );
        if (
          errorCode === 'DeviceNotRegistered' ||
          errorCode === 'InvalidCredentials'
        ) {
          if (token) staleTokens.push(token);
        }
      }
    });

    if (staleTokens.length > 0) {
      await this.prisma.pushToken.deleteMany({
        where: { token: { in: staleTokens } },
      });
      this.logger.warn(
        `Removed ${staleTokens.length} DeviceNotRegistered/invalid push token(s)`,
      );
    }
  }
}
