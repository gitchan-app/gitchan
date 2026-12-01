import type { AxiosResponse } from 'axios';

import { Constants } from '../../constants';
import type { Hostname } from '../../types';
import { getGraphQLApiUrl, getRestApiBaseUrl } from '../hosts';

export function getGitHubAPIBaseUrl(hostname: Hostname): URL {
  return getRestApiBaseUrl(hostname);
}

export function getGitHubGraphQLUrl(hostname: Hostname): URL {
  return getGraphQLApiUrl(hostname);
}

/**
 * Read a response header without caring about its case.
 */
export function getResponseHeader(
  headers: unknown,
  name: string,
): string | undefined {
  if (!headers || typeof headers !== 'object') {
    return undefined;
  }

  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === wanted && value !== undefined && value !== null) {
      return String(value);
    }
  }

  return undefined;
}

/**
 * Minimum polling interval the server asks for, in milliseconds.
 *
 * Returns null when the header is missing or not a positive number of
 * seconds. The value is capped at the longest interval the app supports.
 */
export function getPollIntervalMs(headers: unknown): number | null {
  const value = getResponseHeader(headers, 'x-poll-interval');

  if (!value || !/^\d+$/.test(value.trim())) {
    return null;
  }

  const seconds = Number(value.trim());
  if (seconds <= 0) {
    return null;
  }

  return Math.min(
    seconds * 1000,
    Constants.MAX_FETCH_NOTIFICATIONS_INTERVAL_MS,
  );
}

export function getNextURLFromLinkHeader(
  response: AxiosResponse,
): string | null {
  const linkHeader = response.headers.link;
  const matches = linkHeader?.match(/<([^<>]+)>;\s*rel="next"/);
  return matches ? matches[1] : null;
}

export function getNumberFromUrl(url: string): number {
  return Number.parseInt(url.split('/').pop(), 10);
}
