import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

type RequestLike = {
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
};

function firstHeaderValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (Array.isArray(value) && value.length > 0) {
    const trimmed = value[0]?.trim() ?? '';
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

/**
 * ThrottlerGuard aware of Cloudflare Tunnel: reads the real client IP from
 * `cf-connecting-ip`, falling back to `x-forwarded-for` (first hop), then `req.ip`.
 */
@Injectable()
export class CloudflareThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as RequestLike;
    const headers = request.headers ?? {};

    const cfIp = firstHeaderValue(headers['cf-connecting-ip']);
    if (cfIp) {
      return Promise.resolve(cfIp);
    }

    const xff = firstHeaderValue(headers['x-forwarded-for']);
    if (xff) {
      const firstHop = xff.split(',')[0]?.trim();
      if (firstHop) {
        return Promise.resolve(firstHop);
      }
    }

    return Promise.resolve(request.ip ?? 'unknown');
  }
}
