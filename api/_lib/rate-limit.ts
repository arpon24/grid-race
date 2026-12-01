import { Ratelimit, type Duration } from '@upstash/ratelimit';
import { ApiError } from './http.js';
import { redis } from './redis.js';

type LimitName = 'create' | 'join' | 'state' | 'mark' | 'rematch' | 'leave';

const LIMITS: Record<LimitName, { tokens: number; window: Duration; prefix: string }> = {
  create: { tokens: 12, window: '1 m', prefix: 'grid-race:limit:create' },
  join: { tokens: 24, window: '1 m', prefix: 'grid-race:limit:join' },
  state: { tokens: 150, window: '1 m', prefix: 'grid-race:limit:state' },
  mark: { tokens: 300, window: '1 m', prefix: 'grid-race:limit:mark' },
  rematch: { tokens: 30, window: '1 m', prefix: 'grid-race:limit:rematch' },
  leave: { tokens: 30, window: '1 m', prefix: 'grid-race:limit:leave' },
};

const limiters = new Map<LimitName, Ratelimit>();

function getLimiter(name: LimitName): Ratelimit {
  const existing = limiters.get(name);
  if (existing) {
    return existing;
  }

  const config = LIMITS[name];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(config.tokens, config.window),
    prefix: config.prefix,
    analytics: false,
  });
  limiters.set(name, limiter);
  return limiter;
}

export async function enforceRateLimit(name: LimitName, identifier: string): Promise<void> {
  const result = await getLimiter(name).limit(identifier);
  if (result.success) {
    return;
  }

  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  throw new ApiError(429, 'Too many requests. Wait a moment and try again.', {
    'Retry-After': String(retryAfter),
  });
}
