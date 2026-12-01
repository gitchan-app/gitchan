import axios from 'axios';

import { mockToken } from '../../__mocks__/state-mocks';
import type { Link } from '../../types';
import * as logger from '../logger';
import { mockAuthHeaders, mockNoAuthHeaders } from './__mocks__/request-mocks';
import { FetchAuthenticatedUserDetailsDocument } from './graphql/generated/graphql';
import { RateLimitBackoffError, resetRateLimitState } from './rateLimit';
import {
  apiRequest,
  apiRequestAuth,
  clearConditionalRequestCache,
  forgetCachedNotificationThread,
  getHeaders,
  performGraphQLRequest,
  performGraphQLRequestString,
} from './request';

jest.mock('axios');

const url = 'https://example.com' as Link;
const method = 'get';
const notificationsUrl =
  'https://ghe.example.internal:8443/api/v3/notifications?participating=false' as Link;
const mockedAxios = axios as unknown as jest.Mock;

function httpError(
  status: number,
  headers: Record<string, string> = {},
  data: unknown = {},
) {
  return Object.assign(new Error(`Request failed with status ${status}`), {
    code: 'ERR_BAD_REQUEST',
    response: { status, headers, data },
  });
}

describe('renderer/utils/api/request.ts', () => {
  beforeEach(() => {
    jest.spyOn(logger, 'rendererLogWarn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    mockedAxios.mockReset();
    clearConditionalRequestCache();
    resetRateLimitState();
  });

  describe('apiRequest', () => {
    it('should make a request with the correct parameters', async () => {
      const data = { key: 'value' };

      await apiRequest(url, method, data);

      expect(axios).toHaveBeenCalledWith({
        method,
        url,
        data,
        headers: mockNoAuthHeaders,
      });
    });

    it('should make a request with the correct parameters and default data', async () => {
      const data = {};
      await apiRequest(url, method);

      expect(axios).toHaveBeenCalledWith({
        method,
        url,
        data,
        headers: mockNoAuthHeaders,
      });
    });
  });

  describe('apiRequestAuth', () => {
    afterEach(() => {
      jest.clearAllMocks();
    });

    it('should make an authenticated request with the correct parameters', async () => {
      const data = { key: 'value' };

      await apiRequestAuth(url, method, mockToken, data);

      expect(axios).toHaveBeenCalledWith({
        method,
        url,
        data,
        headers: mockAuthHeaders,
      });
    });

    it('should make an authenticated request with the correct parameters and default data', async () => {
      const data = {};

      await apiRequestAuth(url, method, mockToken);

      expect(axios).toHaveBeenCalledWith({
        method,
        url,
        data,
        headers: mockAuthHeaders,
      });
    });
  });

  describe('performGraphQLRequest', () => {
    it('should performGraphQLRequest with the correct parameters and default data', async () => {
      (axios as unknown as jest.Mock).mockResolvedValue({
        data: { data: {}, errors: [] },
        headers: {},
      });
      const expectedData = {
        query: FetchAuthenticatedUserDetailsDocument,
        variables: undefined,
      };

      await performGraphQLRequest(
        url,
        mockToken,
        FetchAuthenticatedUserDetailsDocument,
      );

      expect(axios).toHaveBeenCalledWith({
        method: 'POST',
        url,
        data: expectedData,
        headers: mockAuthHeaders,
      });
    });
  });

  describe('performGraphQLRequestString', () => {
    it('should performGraphQLRequestString with the correct parameters and default data', async () => {
      (axios as unknown as jest.Mock).mockResolvedValue({
        data: { data: {}, errors: [] },
        headers: {},
      });
      const queryString = 'query Foo { repository { issue { title } } }';
      const expectedData = {
        query: queryString,
        variables: undefined,
      };

      await performGraphQLRequestString(url, mockToken, queryString);

      expect(axios).toHaveBeenCalledWith({
        method: 'POST',
        url,
        data: expectedData,
        headers: mockAuthHeaders,
      });
    });
  });

  describe('getHeaders', () => {
    it('should get headers correctly', async () => {
      expect(await getHeaders(url)).toEqual(mockNoAuthHeaders);

      expect(await getHeaders(url, mockToken)).toEqual(mockAuthHeaders);
    });

    it('should never force no-cache, which the GitHub CORS allow list does not permit', async () => {
      for (const target of [
        'https://api.github.com/notifications',
        'https://example.com/api/v3/notifications',
        'https://example.com/login/oauth/access_token',
      ]) {
        const headers = await getHeaders(target as Link, mockToken);
        expect(Object.keys(headers)).not.toContain('Cache-Control');
      }
    });
  });

  describe('conditional notification requests', () => {
    it('should send If-Modified-Since after a Last-Modified answer and reuse the list on 304', async () => {
      mockedAxios
        .mockResolvedValueOnce({
          status: 200,
          data: [{ id: '1' }, { id: '2' }],
          headers: {
            'last-modified': 'Tue, 01 Dec 2026 10:00:00 GMT',
            'x-poll-interval': '60',
          },
        })
        .mockResolvedValueOnce({
          status: 304,
          data: '',
          headers: { 'x-poll-interval': '120' },
        });

      const first = await apiRequestAuth(
        notificationsUrl,
        'GET',
        mockToken,
        {},
        false,
        { conditional: true },
      );
      expect(first.data).toEqual([{ id: '1' }, { id: '2' }]);
      expect(mockedAxios.mock.calls[0][0].headers).not.toHaveProperty(
        'If-Modified-Since',
      );
      expect(mockedAxios.mock.calls[0][0].validateStatus(304)).toBe(false);

      const second = await apiRequestAuth(
        notificationsUrl,
        'GET',
        mockToken,
        {},
        false,
        { conditional: true },
      );

      const secondConfig = mockedAxios.mock.calls[1][0];
      expect(secondConfig.headers['If-Modified-Since']).toBe(
        'Tue, 01 Dec 2026 10:00:00 GMT',
      );
      expect(secondConfig.validateStatus(304)).toBe(true);
      expect(secondConfig.validateStatus(500)).toBe(false);
      expect(second.status).toBe(304);
      expect(second.data).toEqual([{ id: '1' }, { id: '2' }]);
      expect(second.headers['x-poll-interval']).toBe('120');
    });

    it('should forget a thread the app marked read so a 304 does not bring it back', async () => {
      mockedAxios
        .mockResolvedValueOnce({
          status: 200,
          data: [{ id: '1' }, { id: '2' }],
          headers: { 'last-modified': 'Tue, 01 Dec 2026 10:00:00 GMT' },
        })
        .mockResolvedValueOnce({ status: 304, data: '', headers: {} });

      await apiRequestAuth(notificationsUrl, 'GET', mockToken, {}, false, {
        conditional: true,
      });

      forgetCachedNotificationThread(mockToken, '1');

      const second = await apiRequestAuth(
        notificationsUrl,
        'GET',
        mockToken,
        {},
        false,
        { conditional: true },
      );
      expect(second.data).toEqual([{ id: '2' }]);
    });

    it('should follow the stored next page link when a page answers 304', async () => {
      const page2 = `${notificationsUrl}&page=2`;
      mockedAxios
        .mockResolvedValueOnce({
          status: 200,
          data: [{ id: '1' }],
          headers: {
            'last-modified': 'Tue, 01 Dec 2026 10:00:00 GMT',
            link: `<${page2}>; rel="next"`,
          },
        })
        .mockResolvedValueOnce({
          status: 200,
          data: [{ id: '2' }],
          headers: { 'last-modified': 'Tue, 01 Dec 2026 10:00:00 GMT' },
        })
        .mockResolvedValueOnce({ status: 304, data: '', headers: {} })
        .mockResolvedValueOnce({ status: 304, data: '', headers: {} });

      const first = await apiRequestAuth(
        notificationsUrl,
        'GET',
        mockToken,
        {},
        true,
        { conditional: true },
      );
      expect(first.data).toEqual([{ id: '1' }, { id: '2' }]);

      const second = await apiRequestAuth(
        notificationsUrl,
        'GET',
        mockToken,
        {},
        true,
        { conditional: true },
      );
      expect(mockedAxios).toHaveBeenCalledTimes(4);
      expect(mockedAxios.mock.calls[3][0].url).toBe(page2);
      expect(second.data).toEqual([{ id: '1' }, { id: '2' }]);
    });

    it('should not keep anything without a Last-Modified answer', async () => {
      mockedAxios
        .mockResolvedValueOnce({
          status: 200,
          data: [{ id: '1' }],
          headers: {},
        })
        .mockResolvedValueOnce({ status: 200, data: [], headers: {} });

      await apiRequestAuth(notificationsUrl, 'GET', mockToken, {}, false, {
        conditional: true,
      });
      await apiRequestAuth(notificationsUrl, 'GET', mockToken, {}, false, {
        conditional: true,
      });

      expect(mockedAxios.mock.calls[1][0].headers).not.toHaveProperty(
        'If-Modified-Since',
      );
    });

    it('should ignore the conditional option for other methods', async () => {
      await apiRequestAuth(notificationsUrl, 'PATCH', mockToken, {}, false, {
        conditional: true,
      });

      expect(mockedAxios).toHaveBeenCalledWith({
        method: 'PATCH',
        url: notificationsUrl,
        data: {},
        headers: mockAuthHeaders,
      });
    });
  });

  describe('rate limit backoff', () => {
    it('should stop sending requests to the same API until Retry-After passes', async () => {
      const now = 1_800_000_000_000;
      const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(now);

      mockedAxios.mockRejectedValueOnce(
        httpError(429, { 'retry-after': '30' }, { message: 'Too many' }),
      );

      await expect(
        apiRequestAuth(notificationsUrl, 'GET', mockToken),
      ).rejects.toMatchObject({ response: { status: 429 } });

      await expect(
        apiRequestAuth(notificationsUrl, 'GET', mockToken),
      ).rejects.toBeInstanceOf(RateLimitBackoffError);
      expect(mockedAxios).toHaveBeenCalledTimes(1);

      mockedAxios.mockResolvedValueOnce({ status: 200, data: [], headers: {} });
      nowSpy.mockReturnValue(now + 30_001);

      await apiRequestAuth(notificationsUrl, 'GET', mockToken);
      expect(mockedAxios).toHaveBeenCalledTimes(2);
    });

    it('should keep GraphQL working while REST waits', async () => {
      mockedAxios.mockRejectedValueOnce(
        httpError(
          403,
          { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '4102444800' },
          { message: 'API rate limit exceeded' },
        ),
      );

      await expect(
        apiRequestAuth(notificationsUrl, 'GET', mockToken),
      ).rejects.toBeDefined();

      mockedAxios.mockResolvedValueOnce({
        status: 200,
        data: { data: {} },
        headers: {},
      });

      await performGraphQLRequestString(
        'https://ghe.example.internal:8443/api/graphql' as Link,
        mockToken,
        'query { viewer { login } }',
      );
      expect(mockedAxios).toHaveBeenCalledTimes(2);
    });

    it('should wait after a GraphQL RATE_LIMITED error inside a 200 answer', async () => {
      const graphqlUrl = 'https://api.github.com/graphql' as Link;
      mockedAxios.mockResolvedValueOnce({
        status: 200,
        data: {
          errors: [
            { type: 'RATE_LIMITED', message: 'API rate limit exceeded' },
          ],
        },
        headers: { 'x-ratelimit-remaining': '0' },
      });

      await performGraphQLRequestString(graphqlUrl, mockToken, 'query { a }');

      await expect(
        performGraphQLRequestString(graphqlUrl, mockToken, 'query { a }'),
      ).rejects.toBeInstanceOf(RateLimitBackoffError);
      expect(mockedAxios).toHaveBeenCalledTimes(1);
    });

    it('should not back off on other errors', async () => {
      mockedAxios.mockRejectedValueOnce(
        httpError(404, {}, { message: 'Not Found' }),
      );

      await expect(
        apiRequestAuth(notificationsUrl, 'GET', mockToken),
      ).rejects.toBeDefined();

      mockedAxios.mockResolvedValueOnce({ status: 200, data: [], headers: {} });
      await apiRequestAuth(notificationsUrl, 'GET', mockToken);
      expect(mockedAxios).toHaveBeenCalledTimes(2);
    });
  });
});
