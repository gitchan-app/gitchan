import axios, {
  type AxiosPromise,
  type AxiosRequestConfig,
  type AxiosResponse,
  type Method,
} from 'axios';
import type { ExecutionResult } from 'graphql';

import type { Link, Token } from '../../types';
import { decryptValue } from '../comms';
import { rendererLogError, rendererLogWarn } from '../logger';
import type { TypedDocumentString } from './graphql/generated/graphql';
import {
  clearRateLimitBackoff,
  getActiveBackoff,
  getErrorMessage,
  getRateLimitKey,
  RateLimitBackoffError,
  recordRateLimitResponse,
} from './rateLimit';
import { getNextURLFromLinkHeader, getResponseHeader } from './utils';

/**
 * ExecutionResult with HTTP response headers
 */
export type ExecutionResultWithHeaders<T> = ExecutionResult<T> & {
  headers: Record<string, string>;
};

export interface ApiRequestOptions {
  /**
   * Send If Modified Since with the last seen Last Modified value and reuse
   * the stored body when the server answers 304. Only used for GET.
   */
  conditional?: boolean;
}

interface ConditionalCacheEntry {
  lastModified: string;
  data: unknown;
  headers: Record<string, string>;
}

/**
 * Response headers that a 304 may leave out but callers still read.
 */
const CONDITIONAL_CACHED_HEADERS = ['link', 'x-github-sso', 'x-poll-interval'];

const conditionalCache = new Map<string, ConditionalCacheEntry>();

function getConditionalCacheKey(url: string, token: Token): string {
  return `${token}\n${url}`;
}

/**
 * Send a request unless the server asked the app to wait, and remember any
 * rate limit answer so the following requests wait too.
 */
async function sendRequest(
  config: AxiosRequestConfig,
  token?: Token,
): Promise<AxiosResponse> {
  const key = getRateLimitKey(String(config.url), token);
  const active = getActiveBackoff(key);

  if (active) {
    throw new RateLimitBackoffError(active.kind, active.until);
  }

  try {
    const response = await axios(config);
    clearRateLimitBackoff(key);
    return response;
  } catch (err) {
    const response = (err as { response?: AxiosResponse } | null)?.response;

    if (response) {
      const info = recordRateLimitResponse(
        key,
        response.status,
        response.headers,
        getErrorMessage(response.data),
      );

      if (info) {
        rendererLogWarn(
          'sendRequest',
          `GitHub ${info.kind} rate limit with status ${info.status}, pausing requests to ${getOriginForLog(config.url)} for ${Math.ceil(info.retryAfterMs / 1000)} seconds`,
        );
      }
    }

    throw err;
  }
}

function getOriginForLog(url: unknown): string {
  try {
    return new URL(String(url)).origin;
  } catch {
    return 'the API';
  }
}

function isSuccessStatus(status: number): boolean {
  return status >= 200 && status < 300;
}

/**
 * GET with If Modified Since. A 304 answer returns the stored body with the
 * new response headers, so callers see the same shape as a 200.
 */
async function sendConditionalGet(
  url: string,
  data: unknown,
  headers: Record<string, string>,
  token: Token,
): Promise<AxiosResponse> {
  const key = getConditionalCacheKey(url, token);
  const cached = conditionalCache.get(key);

  const response = await sendRequest(
    {
      method: 'GET',
      url,
      data,
      headers: cached
        ? { ...headers, 'If-Modified-Since': cached.lastModified }
        : headers,
      validateStatus: (status) =>
        isSuccessStatus(status) || (!!cached && status === 304),
    },
    token,
  );

  if (response?.status === 304 && cached) {
    const mergedHeaders: Record<string, string> = { ...cached.headers };
    for (const [name, value] of Object.entries(response.headers ?? {})) {
      if (value !== undefined && value !== null) {
        mergedHeaders[name.toLowerCase()] = String(value);
      }
    }

    return { ...response, data: cached.data, headers: mergedHeaders };
  }

  const lastModified = getResponseHeader(response?.headers, 'last-modified');

  if (lastModified) {
    const kept: Record<string, string> = {};
    for (const name of CONDITIONAL_CACHED_HEADERS) {
      const value = getResponseHeader(response.headers, name);
      if (value !== undefined) {
        kept[name] = value;
      }
    }

    conditionalCache.set(key, {
      lastModified,
      data: response.data,
      headers: kept,
    });
  } else {
    conditionalCache.delete(key);
  }

  return response;
}

/**
 * Drop one notification thread from every stored conditional response for a
 * token, after the app marked it read or done itself.
 */
export function forgetCachedNotificationThread(
  token: Token,
  threadId: string,
): void {
  const prefix = `${token}\n`;

  for (const [key, entry] of conditionalCache) {
    if (key.startsWith(prefix) && Array.isArray(entry.data)) {
      entry.data = entry.data.filter(
        (item: { id?: unknown }) => String(item?.id) !== String(threadId),
      );
    }
  }
}

export function clearConditionalRequestCache(): void {
  conditionalCache.clear();
}

/**
 * Perform an unauthenticated API request
 *
 * @param url
 * @param method
 * @param data
 * @returns
 */
export async function apiRequest(
  url: Link,
  method: Method,
  data = {},
): Promise<AxiosPromise | null> {
  const headers = await getHeaders(url);

  return sendRequest({ method, url, data, headers });
}

/**
 * Perform an authenticated API request
 *
 * @param url
 * @param method
 * @param token
 * @param data
 * @param fetchAllRecords whether to fetch all records or just the first page
 * @returns
 */
export async function apiRequestAuth(
  url: Link,
  method: Method,
  token: Token,
  data = {},
  fetchAllRecords = false,
  options: ApiRequestOptions = {},
): AxiosPromise | null {
  const headers = await getHeaders(url, token);
  const conditional =
    options.conditional === true && String(method).toUpperCase() === 'GET';

  const send = (requestUrl: string) =>
    conditional
      ? sendConditionalGet(requestUrl, data, headers, token)
      : sendRequest({ method, url: requestUrl, data, headers }, token);

  if (!fetchAllRecords) {
    return send(url);
  }

  let response: AxiosResponse | null = null;
  let combinedData = [];

  try {
    let nextUrl: string | null = url;

    while (nextUrl) {
      response = await send(nextUrl);

      // If no data is returned, break the loop
      if (!response?.data) {
        break;
      }

      combinedData = combinedData.concat(response.data); // Accumulate data

      nextUrl = getNextURLFromLinkHeader(response);
    }
  } catch (err) {
    rendererLogError('apiRequestAuth', 'API request failed:', err);

    throw err;
  }

  return {
    ...response,
    data: combinedData,
  } as AxiosResponse;
}

/**
 * Perform a GraphQL API request for account
 *
 * @param account
 * @param query
 * @param variables
 * @returns
 */
export async function performGraphQLRequest<TResult, TVariables>(
  url: Link,
  token: Token,
  query: TypedDocumentString<TResult, TVariables>,
  ...[variables]: TVariables extends Record<string, never> ? [] : [TVariables]
) {
  const headers = await getHeaders(url, token);

  return sendGraphQLRequest(
    {
      method: 'POST',
      url,
      data: {
        query,
        variables,
      },
      headers: headers,
    },
    token,
  ) as Promise<ExecutionResultWithHeaders<TResult>>;
}

/**
 * Perform a GraphQL API request using a raw query string instead of a TypedDocumentString.
 *
 * Useful for dynamically composed queries (e.g., merged queries built at runtime).
 */
export async function performGraphQLRequestString<TResult>(
  url: Link,
  token: Token,
  query: string,
  variables?: Record<string, unknown>,
): Promise<ExecutionResultWithHeaders<TResult>> {
  const headers = await getHeaders(url, token);

  return sendGraphQLRequest(
    {
      method: 'POST',
      url,
      data: {
        query,
        variables,
      },
      headers: headers,
    },
    token,
  ) as Promise<ExecutionResultWithHeaders<TResult>>;
}

/**
 * GraphQL can report a used up budget inside a 200 answer. Treat that like
 * a rate limit response so later GraphQL requests wait as well.
 */
async function sendGraphQLRequest(
  config: AxiosRequestConfig,
  token: Token,
): Promise<ExecutionResultWithHeaders<unknown>> {
  const response = await sendRequest(config, token);
  const errors = (response?.data as ExecutionResult | undefined)?.errors;
  const rateLimitError = Array.isArray(errors)
    ? errors.find(
        (error) => (error as { type?: string })?.type === 'RATE_LIMITED',
      )
    : undefined;

  if (rateLimitError) {
    recordRateLimitResponse(
      getRateLimitKey(String(config.url), token),
      429,
      response.headers,
      rateLimitError.message ?? '',
    );
  }

  return {
    ...response?.data,
    headers: response?.headers,
  };
}

/**
 * Construct headers for API requests
 *
 * No Cache Control header is sent. It is not on the GitHub CORS allow list,
 * and the notifications list stays fresh through conditional requests.
 */
export async function getHeaders(_url: Link, token?: Token) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if (token) {
    const decryptedToken = (await decryptValue(token)) as Token;

    headers.Authorization = `token ${decryptedToken}`;
  }

  return headers;
}
