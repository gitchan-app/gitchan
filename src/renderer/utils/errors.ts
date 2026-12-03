import type { AccountNotifications, ErrorType, GitifyError } from '../types';

/**
 * Error titles and descriptions are stored as i18n translation keys and are
 * resolved at render time (see `components/Oops.tsx`).
 */

export const Errors: Record<ErrorType, GitifyError> = {
  BAD_CREDENTIALS: {
    title: 'errors.badCredentials.title',
    descriptions: ['errors.badCredentials.description'],
    emojis: ['🔓'],
  },
  MISSING_SCOPES: {
    title: 'errors.missingScopes.title',
    descriptions: ['errors.missingScopes.description'],
    emojis: ['🔭'],
  },
  NETWORK: {
    title: 'errors.network.title',
    descriptions: [
      'errors.network.description1',
      'errors.network.description2',
    ],
    emojis: ['🛜'],
  },
  RATE_LIMITED: {
    title: 'errors.rateLimited.title',
    descriptions: ['errors.rateLimited.description'],
    emojis: ['😮‍💨'],
  },
  SSO_REQUIRED: {
    title: 'errors.ssoRequired.title',
    descriptions: ['errors.ssoRequired.description'],
    emojis: ['🔐'],
  },
  UNKNOWN: {
    title: 'errors.unknown.title',
    descriptions: ['errors.unknown.description'],
    emojis: ['🤔', '🥲', '😳', '🫠', '🙃', '🙈'],
  },
};

/**
 * Check if all accounts have errors
 */
export function doesAllAccountsHaveErrors(
  accountNotifications: AccountNotifications[],
) {
  return (
    accountNotifications.length > 0 &&
    accountNotifications.every((account) => account.error !== null)
  );
}

/**
 * Check if all account errors are the same
 */
export function areAllAccountErrorsSame(
  accountNotifications: AccountNotifications[],
) {
  if (accountNotifications.length === 0) {
    return true;
  }

  // Errors that carry a link are copies, so compare the kind of error.
  const firstTitle = accountNotifications[0].error?.title ?? null;
  return accountNotifications.every(
    (account) => (account.error?.title ?? null) === firstTitle,
  );
}
