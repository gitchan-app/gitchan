import { getResponseHeader } from './utils';

/**
 * Primary means the hourly request budget is used up.
 * Secondary means the server asked the app to slow down for a while.
 */
export type RateLimitKind = 'primary' | 'secondary';

export interface RateLimitInfo {
  kind: RateLimitKind;
  status: number;
  retryAfterMs: number;
}

interface BackoffState {
  kind: RateLimitKind;
  until: number;
  attempts: number;
}

export const RATE_LIMIT_BACKOFF_ERROR_CODE = 'ERR_GITCHAN_RATE_LIMIT_BACKOFF';

const DEFAULT_SECONDARY_BACKOFF_MS = 60 * 1000;
const MIN_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 60 * 60 * 1000;

const backoffs = new Map<string, BackoffState>();

/**
 * Thrown instead of sending a request while the server asked the app to wait.
 */
export class RateLimitBackoffError extends Error {
  readonly code = RATE_LIMIT_BACKOFF_ERROR_CODE;
  readonly kind: RateLimitKind;
  readonly retryAt: number;

  constructor(kind: RateLimitKind, retryAt: number) {
    super(
      `GitHub ${kind} rate limit, waiting until ${new Date(retryAt).toISOString()}`,
    );
    this.name = 'RateLimitBackoffError';
    this.kind = kind;
    this.retryAt = retryAt;
  }
}

export function isRateLimitBackoffError(
  err: unknown,
): err is RateLimitBackoffError {
  return (
    err instanceof RateLimitBackoffError ||
    (err as { code?: string } | null)?.code === RATE_LIMIT_BACKOFF_ERROR_CODE
  );
}

/**
 * Pull the message field out of a GitHub error body.
 *
 * Bodies that are not JSON objects, such as a proxy error page, give an
 * empty string so callers never fail on a missing message.
 */
export function getErrorMessage(data: unknown): string {
  if (data && typeof data === 'object') {
    const message = (data as { message?: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
  }

  return '';
}

function parseRetryAfterMs(value: string, now: number): number | null {
  const trimmed = value.trim();

  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) {
    return null;
  }

  return Math.max(0, date - now);
}

function clampBackoff(ms: number): number {
  return Math.min(Math.max(ms, MIN_BACKOFF_MS), MAX_BACKOFF_MS);
}

/**
 * Decide whether a response means the app hit a GitHub rate limit, and how
 * long to wait before the next request.
 *
 * Follows the GitHub REST guidance. A wait given by the server always wins.
 * Without one, a used up budget waits until the reset time, and a secondary
 * limit waits one minute, doubling for each repeat.
 */
export function getRateLimitInfo(
  status: number,
  headers: unknown,
  message: string,
  now = Date.now(),
  attempt = 1,
): RateLimitInfo | null {
  const remaining = getResponseHeader(headers, 'x-ratelimit-remaining');
  const reset = getResponseHeader(headers, 'x-ratelimit-reset');
  const retryAfter = getResponseHeader(headers, 'retry-after');

  const budgetUsedUp = remaining?.trim() === '0';
  const mentionsRateLimit = /rate limit/i.test(message ?? '');

  const isRateLimited =
    status === 429 ||
    (status === 403 &&
      (budgetUsedUp || retryAfter !== undefined || mentionsRateLimit));

  if (!isRateLimited) {
    return null;
  }

  const kind: RateLimitKind = budgetUsedUp ? 'primary' : 'secondary';

  let waitMs: number | null = null;

  if (retryAfter !== undefined) {
    waitMs = parseRetryAfterMs(retryAfter, now);
  }

  if (waitMs === null && budgetUsedUp && reset && /^\d+$/.test(reset.trim())) {
    const untilReset = Number(reset.trim()) * 1000 - now;
    if (untilReset > 0) {
      waitMs = untilReset;
    }
  }

  if (waitMs === null) {
    waitMs = DEFAULT_SECONDARY_BACKOFF_MS * 2 ** Math.max(0, attempt - 1);
  }

  return { kind, status, retryAfterMs: clampBackoff(waitMs) };
}

/**
 * Backoff is tracked per API origin, per API kind and per token, because
 * GitHub counts REST and GraphQL separately and per user.
 */
export function getRateLimitKey(url: string, token?: string): string {
  let origin = url;
  let bucket = 'rest';

  try {
    const parsed = new URL(url);
    origin = parsed.origin;
    bucket = parsed.pathname.endsWith('/graphql') ? 'graphql' : 'rest';
  } catch {
    // Keep the raw value as the key.
  }

  return `${origin}\n${bucket}\n${token ?? ''}`;
}

export function getActiveBackoff(
  key: string,
  now = Date.now(),
): BackoffState | null {
  const state = backoffs.get(key);

  if (!state || state.until <= now) {
    return null;
  }

  return state;
}

/**
 * Remember a rate limit response so later requests wait.
 */
export function recordRateLimitResponse(
  key: string,
  status: number,
  headers: unknown,
  message: string,
  now = Date.now(),
): RateLimitInfo | null {
  const previous = backoffs.get(key);
  const attempt = (previous?.attempts ?? 0) + 1;
  const info = getRateLimitInfo(status, headers, message, now, attempt);

  if (info) {
    backoffs.set(key, {
      kind: info.kind,
      until: now + info.retryAfterMs,
      attempts: attempt,
    });
  }

  return info;
}

export function clearRateLimitBackoff(key: string): void {
  backoffs.delete(key);
}

export function resetRateLimitState(): void {
  backoffs.clear();
}
