import { AxiosError, type AxiosResponse } from 'axios';

import { EVENTS } from '../../../shared/events';

import type { Hostname, Link } from '../../types';
import { Errors } from '../errors';
import { createSsoRequiredError, determineFailureType } from './errors';
import { RateLimitBackoffError } from './rateLimit';
import type { GitHubRESTError } from './types';

describe('renderer/utils/api/errors.ts', () => {
  it('network error', async () => {
    const mockError: Partial<AxiosError<GitHubRESTError>> = {
      code: AxiosError.ERR_NETWORK,
    };

    const result = determineFailureType(
      mockError as AxiosError<GitHubRESTError>,
    );

    expect(result).toBe(Errors.NETWORK);
  });

  describe('bad request errors', () => {
    it('bad credentials', async () => {
      const mockError: Partial<AxiosError<GitHubRESTError>> = {
        code: AxiosError.ERR_BAD_REQUEST,
        status: 401,
        response: createMockResponse(401, 'Bad credentials'),
      };

      const result = determineFailureType(
        mockError as AxiosError<GitHubRESTError>,
      );

      expect(result).toBe(Errors.BAD_CREDENTIALS);
    });

    it('missing scopes', async () => {
      const mockError: Partial<AxiosError<GitHubRESTError>> = {
        code: AxiosError.ERR_BAD_REQUEST,
        status: 403,
        response: createMockResponse(403, "Missing the 'notifications' scope"),
      };

      const result = determineFailureType(
        mockError as AxiosError<GitHubRESTError>,
      );

      expect(result).toBe(Errors.MISSING_SCOPES);
    });

    it('rate limited - primary', async () => {
      const mockError: Partial<AxiosError<GitHubRESTError>> = {
        code: AxiosError.ERR_BAD_REQUEST,
        status: 403,
        response: createMockResponse(403, 'API rate limit exceeded'),
      };

      const result = determineFailureType(
        mockError as AxiosError<GitHubRESTError>,
      );

      expect(result).toBe(Errors.RATE_LIMITED);
    });

    it('rate limited - secondary', async () => {
      const mockError: Partial<AxiosError<GitHubRESTError>> = {
        code: AxiosError.ERR_BAD_REQUEST,
        status: 403,
        response: createMockResponse(
          403,
          'You have exceeded a secondary rate limit',
        ),
      };

      const result = determineFailureType(
        mockError as AxiosError<GitHubRESTError>,
      );

      expect(result).toBe(Errors.RATE_LIMITED);
    });

    it('unhandled bad request error', async () => {
      const mockError: Partial<AxiosError<GitHubRESTError>> = {
        code: AxiosError.ERR_BAD_REQUEST,
        status: 400,
        response: createMockResponse(403, 'Oops! Something went wrong.'),
      };

      const result = determineFailureType(
        mockError as AxiosError<GitHubRESTError>,
      );

      expect(result).toBe(Errors.UNKNOWN);
    });
  });

  describe('rate limits, SSO and bodies without a message', () => {
    function errorWith(
      status: number,
      headers: Record<string, string>,
      data: unknown,
    ): AxiosError<GitHubRESTError> {
      return {
        code: AxiosError.ERR_BAD_REQUEST,
        status,
        response: {
          data,
          status,
          statusText: '',
          headers,
          config: { headers: undefined },
        },
      } as unknown as AxiosError<GitHubRESTError>;
    }

    it('429 with Retry-After is rate limited', () => {
      expect(
        determineFailureType(errorWith(429, { 'retry-after': '30' }, {})),
      ).toBe(Errors.RATE_LIMITED);
    });

    it('primary 403 without a message is rate limited', () => {
      expect(
        determineFailureType(
          errorWith(
            403,
            { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1' },
            undefined,
          ),
        ),
      ).toBe(Errors.RATE_LIMITED);
    });

    it('secondary 403 with Retry-After is rate limited', () => {
      expect(
        determineFailureType(
          errorWith(
            403,
            { 'retry-after': '60', 'x-ratelimit-remaining': '4000' },
            { message: 'You have exceeded a secondary rate limit.' },
          ),
        ),
      ).toBe(Errors.RATE_LIMITED);
    });

    it('a request held back by the app is rate limited', () => {
      expect(
        determineFailureType(new RateLimitBackoffError('secondary', 0)),
      ).toBe(Errors.RATE_LIMITED);
    });

    it('SSO 403 offers the authorization link on the same host', () => {
      const url =
        'https://ghe.example.com:8443/orgs/octo/sso?authorization_request=abc';
      const result = determineFailureType(
        errorWith(
          403,
          { 'x-github-sso': `required; url=${url}` },
          { message: 'Resource protected by organization SAML enforcement.' },
        ),
        'ghe.example.com:8443' as Hostname,
      );

      expect(result.title).toBe(Errors.SSO_REQUIRED.title);
      expect(result.action).toEqual({
        label: 'errors.ssoRequired.action',
        url,
      });
    });

    it('SSO 403 with a link to another host has no button', () => {
      const result = determineFailureType(
        errorWith(
          403,
          { 'X-GitHub-SSO': 'required; url=https://evil.example/sso' },
          {},
        ),
        'github.com' as Hostname,
      );

      expect(result).toBe(Errors.SSO_REQUIRED);
      expect(result.action).toBeUndefined();
    });

    it('createSsoRequiredError refuses http links', () => {
      expect(
        createSsoRequiredError(
          'http://github.com/orgs/octo/sso',
          'github.com' as Hostname,
        ),
      ).toBe(Errors.SSO_REQUIRED);
    });

    it.each([
      ['no body', undefined],
      ['null body', null],
      ['proxy HTML page', '<html><body>Access denied</body></html>'],
      ['empty object', {}],
      ['non string message', { message: { text: 'x' } }],
    ])('403 with %s does not throw and is unknown', (_name, data) => {
      expect(() =>
        determineFailureType(errorWith(403, {}, data)),
      ).not.toThrow();
      expect(determineFailureType(errorWith(403, {}, data))).toBe(
        Errors.UNKNOWN,
      );
    });

    it('401 without a body is bad credentials', () => {
      expect(determineFailureType(errorWith(401, {}, undefined))).toBe(
        Errors.BAD_CREDENTIALS,
      );
    });

    it('bad request without a response is unknown', () => {
      expect(
        determineFailureType({
          code: AxiosError.ERR_BAD_REQUEST,
        } as AxiosError<GitHubRESTError>),
      ).toBe(Errors.UNKNOWN);
    });

    it('non axios values are unknown', () => {
      expect(determineFailureType(null)).toBe(Errors.UNKNOWN);
      expect(determineFailureType(new TypeError('x'))).toBe(Errors.UNKNOWN);
    });
  });

  it('bad credentials - safe storage', async () => {
    const mockError: Partial<AxiosError<GitHubRESTError>> = {
      message: `Error invoking remote method '${EVENTS.SAFE_STORAGE_DECRYPT}': Error: Error while decrypting the ciphertext provided to safeStorage.decryptString. Ciphertext does not appear to be encrypted.`,
    };

    const result = determineFailureType(
      mockError as AxiosError<GitHubRESTError>,
    );

    expect(result).toBe(Errors.BAD_CREDENTIALS);
  });

  it('unknown error', async () => {
    const mockError: Partial<AxiosError<GitHubRESTError>> = {
      code: 'anything',
    };

    const result = determineFailureType(
      mockError as AxiosError<GitHubRESTError>,
    );

    expect(result).toBe(Errors.UNKNOWN);
  });
});

function createMockResponse(
  status: number,
  message: string,
): AxiosResponse<GitHubRESTError> {
  return {
    data: {
      message,
      documentation_url: 'https://some-url.com' as Link,
    },
    status,
    statusText: 'Some status text',
    headers: {},
    config: {
      headers: undefined,
    },
  };
}
