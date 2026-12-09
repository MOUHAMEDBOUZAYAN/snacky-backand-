import { ConflictException, Injectable } from '@nestjs/common';
import type { StoreSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  StoreSettingsResponse,
  UpdateStoreSettingsInput,
} from './dto/settings.schemas';

const STORE_SETTINGS_ID = 'default';
const STORE_TIMEZONE = 'Africa/Casablanca';
const DEFAULT_CLOSED_MESSAGE = 'Le snack est actuellement fermé';

interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  hhmm: string;
}

const casablancaFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: STORE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function getCasablancaParts(date: Date): LocalDateTimeParts {
  const parts = casablancaFormatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((p) => p.type === type)?.value ?? '0';
    return Number.parseInt(found, 10);
  };

  const year = lookup('year');
  const month = lookup('month');
  const day = lookup('day');
  const hour = lookup('hour') % 24;
  const minute = lookup('minute');
  const second = lookup('second');
  const hhmm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return { year, month, day, hour, minute, second, hhmm };
}

function casablancaLocalToUtcIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): string {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const shown = getCasablancaParts(new Date(guessUtc));
  const shownAsUtc = Date.UTC(
    shown.year,
    shown.month - 1,
    shown.day,
    shown.hour,
    shown.minute,
    shown.second,
    0,
  );
  const offsetMs = shownAsUtc - guessUtc;
  return new Date(guessUtc - offsetMs).toISOString();
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getStoreSettings(): Promise<StoreSettings> {
    return this.prisma.storeSettings.upsert({
      where: { id: STORE_SETTINGS_ID },
      update: {},
      create: { id: STORE_SETTINGS_ID },
    });
  }

  computeStatus(
    settings: Pick<StoreSettings, 'openTime' | 'closeTime' | 'manualClosed'>,
    now: Date = new Date(),
  ): { isOpen: boolean; nextOpenAt: string } {
    const parts = getCasablancaParts(now);
    const { openTime, closeTime, manualClosed } = settings;

    const withinHours =
      closeTime > openTime
        ? parts.hhmm >= openTime && parts.hhmm < closeTime
        : parts.hhmm >= openTime || parts.hhmm < closeTime;

    const isOpen = !manualClosed && withinHours;

    const [openHourStr, openMinuteStr] = openTime.split(':');
    const openHour = Number.parseInt(openHourStr ?? '10', 10);
    const openMinute = Number.parseInt(openMinuteStr ?? '0', 10);

    const dayOffset = parts.hhmm < openTime ? 0 : 1;
    const nextOpenAt = casablancaLocalToUtcIso(
      parts.year,
      parts.month,
      parts.day + dayOffset,
      openHour,
      openMinute,
    );

    return { isOpen, nextOpenAt };
  }

  private serialize(settings: StoreSettings): StoreSettingsResponse {
    const { isOpen, nextOpenAt } = this.computeStatus(settings);
    return {
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      manualClosed: settings.manualClosed,
      closedMessage: settings.closedMessage,
      isOpen,
      nextOpenAt,
    };
  }

  async getStoreStatus(): Promise<StoreSettingsResponse> {
    const settings = await this.getStoreSettings();
    return this.serialize(settings);
  }

  async updateStoreSettings(
    dto: UpdateStoreSettingsInput,
  ): Promise<StoreSettingsResponse> {
    await this.getStoreSettings();

    const closedMessage =
      dto.closedMessage === undefined
        ? undefined
        : dto.closedMessage === null || dto.closedMessage.trim() === ''
          ? null
          : dto.closedMessage.trim();

    const updated = await this.prisma.storeSettings.update({
      where: { id: STORE_SETTINGS_ID },
      data: {
        ...(dto.openTime !== undefined ? { openTime: dto.openTime } : {}),
        ...(dto.closeTime !== undefined ? { closeTime: dto.closeTime } : {}),
        ...(dto.manualClosed !== undefined
          ? { manualClosed: dto.manualClosed }
          : {}),
        ...(closedMessage !== undefined ? { closedMessage } : {}),
      },
    });

    return this.serialize(updated);
  }

  async assertOpen(): Promise<void> {
    const settings = await this.getStoreSettings();
    const { isOpen, nextOpenAt } = this.computeStatus(settings);

    if (!isOpen) {
      throw new ConflictException({
        message: settings.closedMessage?.trim() || DEFAULT_CLOSED_MESSAGE,
        nextOpenAt,
        isOpen: false,
      });
    }
  }
}
