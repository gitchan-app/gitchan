import {
  getActiveBackoff,
  getErrorMessage,
  getRateLimitInfo,
  getRateLimitKey,
  isRateLimitBackoffError,
  RateLimitBackoffError,
  recordRateLimitResponse,
  resetRateLimitState,
} from './rateLimit';

const now = 1_800_000_000_000;
const nowSeconds = now / 1000;

describe('renderer/utils/api/rateLimit.ts', () => {
  afterEach(() => {
    resetRateLimitState();
  });

  describe('getRateLimitInfo', () => {
    it('429 with Retry-After waits the given seconds', () => {
      expect(getRateLimitInfo(429, { 'retry-after': '30' }, '', now)).toEqual({
        kind: 'secondary',
        status: 429,
        retryAfterMs: 30_000,
      });
    });

    it('429 with an HTTP date in Retry-After waits until that date', () => {
      const date = new Date(now + 90_000).toUTCString();

      expect(
        getRateLimitInfo(429, { 'Retry-After': date }, '', now)?.retryAfterMs,
      ).toBe(90_000);
    });

    it('429 without headers waits one minute', () => {
      expect(getRateLimitInfo(429, {}, '', now)).toEqual({
        kind: 'secondary',
        status: 429,
        retryAfterMs: 60_000,
      });
    });

    it('primary 403 waits until X-RateLimit-Reset', () => {
      expect(
        getRateLimitInfo(
          403,
          {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(nowSeconds + 600),
          },
          'API rate limit exceeded for user ID 1.',
          now,
        ),
      ).toEqual({ kind: 'primary', status: 403, retryAfterMs: 600_000 });
    });

    it('primary 429 is told apart from secondary 429', () => {
      expect(
        getRateLimitInfo(
          429,
          {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(nowSeconds + 120),
          },
          '',
          now,
        ),
      ).toEqual({ kind: 'primary', status: 429, retryAfterMs: 120_000 });
    });

    it('Retry-After wins over X-RateLimit-Reset', () => {
      expect(
        getRateLimitInfo(
          403,
          {
            'retry-after': '5',
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(nowSeconds + 600),
          },
          '',
          now,
        )?.retryAfterMs,
      ).toBe(5_000);
    });

    it('secondary 403 with Retry-After and remaining budget', () => {
      expect(
        getRateLimitInfo(
          403,
          { 'retry-after': '45', 'x-ratelimit-remaining': '4321' },
          'You have exceeded a secondary rate limit.',
          now,
        ),
      ).toEqual({ kind: 'secondary', status: 403, retryAfterMs: 45_000 });
    });

    it('secondary 403 with only a message waits one minute and doubles on repeats', () => {
      const message = 'You have exceeded a secondary rate limit.';

      expect(getRateLimitInfo(403, {}, message, now, 1)?.retryAfterMs).toBe(
        60_000,
      );
      expect(getRateLimitInfo(403, {}, message, now, 2)?.retryAfterMs).toBe(
        120_000,
      );
      expect(getRateLimitInfo(403, {}, message, now, 3)?.retryAfterMs).toBe(
        240_000,
      );
      expect(getRateLimitInfo(403, {}, message, now, 20)?.retryAfterMs).toBe(
        3_600_000,
      );
    });

    it('a reset time in the past falls back to one minute', () => {
      expect(
        getRateLimitInfo(
          403,
          {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(nowSeconds - 30),
          },
          '',
          now,
        )?.retryAfterMs,
      ).toBe(60_000);
    });

    it('caps very long waits at one hour', () => {
      expect(
        getRateLimitInfo(429, { 'retry-after': '999999' }, '', now)
          ?.retryAfterMs,
      ).toBe(3_600_000);
    });

    it('returns null for other errors', () => {
      expect(getRateLimitInfo(403, {}, 'Resource not accessible', now)).toBe(
        null,
      );
      expect(
        getRateLimitInfo(403, { 'x-ratelimit-remaining': '12' }, '', now),
      ).toBe(null);
      expect(getRateLimitInfo(404, { 'retry-after': '5' }, '', now)).toBe(null);
      expect(getRateLimitInfo(500, {}, 'rate limit', now)).toBe(null);
    });

    it('copes with missing headers and message', () => {
      expect(getRateLimitInfo(403, undefined, undefined, now)).toBe(null);
      expect(getRateLimitInfo(429, null, undefined, now)?.kind).toBe(
        'secondary',
      );
    });
  });

  describe('getErrorMessage', () => {
    it('reads the message of a GitHub error body', () => {
      expect(getErrorMessage({ message: 'Bad credentials' })).toBe(
        'Bad credentials',
      );
    });

    it.each([
      undefined,
      null,
      '',
      '<html>Blocked by proxy</html>',
      {},
      { message: 42 },
    ])('returns an empty string for %p', (data) => {
      expect(getErrorMessage(data)).toBe('');
    });
  });

  describe('backoff registry', () => {
    it('keys REST and GraphQL separately per origin and token', () => {
      const rest = getRateLimitKey(
        'https://ghe.example.com:8443/api/v3/notifications',
        'token-a',
      );
      const graphql = getRateLimitKey(
        'https://ghe.example.com:8443/api/graphql',
        'token-a',
      );
      const otherToken = getRateLimitKey(
        'https://ghe.example.com:8443/api/v3/user',
        'token-b',
      );

      expect(rest).not.toBe(graphql);
      expect(rest).not.toBe(otherToken);
      expect(
        getRateLimitKey('https://ghe.example.com:8443/api/v3/user', 'token-a'),
      ).toBe(rest);
    });

    it('records a wait and lets it expire', () => {
      const key = getRateLimitKey('https://api.github.com/notifications', 't');

      recordRateLimitResponse(key, 429, { 'retry-after': '10' }, '', now);

      expect(getActiveBackoff(key, now + 9_999)).toMatchObject({
        kind: 'secondary',
        until: now + 10_000,
      });
      expect(getActiveBackoff(key, now + 10_000)).toBe(null);
    });

    it('doubles the wait for repeated secondary limits without headers', () => {
      const key = getRateLimitKey('https://api.github.com/notifications', 't');
      const message = 'You have exceeded a secondary rate limit';

      expect(
        recordRateLimitResponse(key, 403, {}, message, now)?.retryAfterMs,
      ).toBe(60_000);
      expect(
        recordRateLimitResponse(key, 403, {}, message, now)?.retryAfterMs,
      ).toBe(120_000);
    });

    it('ignores responses that are not rate limits', () => {
      const key = getRateLimitKey('https://api.github.com/notifications', 't');

      expect(recordRateLimitResponse(key, 404, {}, '', now)).toBe(null);
      expect(getActiveBackoff(key, now)).toBe(null);
    });
  });

  it('recognises the backoff error', () => {
    const err = new RateLimitBackoffError('primary', now);

    expect(isRateLimitBackoffError(err)).toBe(true);
    expect(isRateLimitBackoffError(new Error('other'))).toBe(false);
    expect(isRateLimitBackoffError(null)).toBe(false);
    expect(err.message).toContain('primary');
  });
});
