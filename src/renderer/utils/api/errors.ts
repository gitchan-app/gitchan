import { AxiosError } from 'axios';

import type { GitifyError, Hostname } from '../../types';
import { Errors } from '../errors';
import {
  getErrorMessage,
  getRateLimitInfo,
  isRateLimitBackoffError,
} from './rateLimit';
import { getGitHubSsoHeader, getSafeSsoAuthorizationUrl } from './sso';
import type { GitHubRESTError } from './types';

/**
 * Build the SAML SSO error, with an authorization button only when the link
 * from the server points at the same GitHub host over https.
 */
export function createSsoRequiredError(
  url: string | null,
  hostname?: Hostname,
): GitifyError {
  const safeUrl = getSafeSsoAuthorizationUrl(
    { type: 'required', url },
    hostname,
  );

  if (!safeUrl) {
    return Errors.SSO_REQUIRED;
  }

  return {
    ...Errors.SSO_REQUIRED,
    action: { label: 'errors.ssoRequired.action', url: safeUrl },
  };
}

export function determineFailureType(
  err: AxiosError<GitHubRESTError> | unknown,
  hostname?: Hostname,
): GitifyError {
  if (isRateLimitBackoffError(err)) {
    return Errors.RATE_LIMITED;
  }

  const axiosError = err as Partial<AxiosError<GitHubRESTError>> | null;
  const code = axiosError?.code;

  if (code === AxiosError.ERR_NETWORK) {
    return Errors.NETWORK;
  }

  if (
    typeof axiosError?.message === 'string' &&
    axiosError.message.includes('safeStorage')
  ) {
    return Errors.BAD_CREDENTIALS;
  }

  if (code !== AxiosError.ERR_BAD_REQUEST || !axiosError?.response) {
    return Errors.UNKNOWN;
  }

  const { status, headers, data } = axiosError.response;
  const message = getErrorMessage(data);

  if (status === 401) {
    return Errors.BAD_CREDENTIALS;
  }

  if (getRateLimitInfo(status, headers, message)) {
    return Errors.RATE_LIMITED;
  }

  if (status === 403) {
    const sso = getGitHubSsoHeader(headers);
    if (sso?.type === 'required') {
      return createSsoRequiredError(sso.url, hostname);
    }

    if (message.includes("Missing the 'notifications' scope")) {
      return Errors.MISSING_SCOPES;
    }
  }

  return Errors.UNKNOWN;
}
