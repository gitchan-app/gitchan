import type {
  Account,
  AccountNotifications,
  GitifyNotification,
  GitifyState,
  GitifySubject,
  SettingsState,
} from '../../types';
import {
  fetchNotificationDetailsForList,
  listNotificationsForAuthenticatedUser,
} from '../api/client';
import { determineFailureType } from '../api/errors';
import type { FetchMergedDetailsTemplateQuery } from '../api/graphql/generated/graphql';
import { getGitHubSsoHeader } from '../api/sso';
import { transformNotification } from '../api/transform';
import type { RawGitHubNotification } from '../api/types';
import { getPollIntervalMs } from '../api/utils';
import { rendererLogError, rendererLogWarn } from '../logger';
import {
  filterBaseNotifications,
  filterDetailedNotifications,
} from './filters/filter';
import { getFlattenedNotificationsByRepo } from './group';
import { createNotificationHandler } from './handlers';

/**
 * Get the count of notifications across all accounts.
 *
 * @param accountNotifications - The account notifications to check.
 * @returns The count of all notifications.
 */
export function getNotificationCount(
  accountNotifications: AccountNotifications[],
) {
  return accountNotifications.reduce(
    (sum, account) => sum + account.notifications.length,
    0,
  );
}

/**
 * Get the count of notifications across all accounts.
 *
 * @param accountNotifications - The account notifications to check.
 * @returns The count of unread notifications.
 */
export function getUnreadNotificationCount(
  accountNotifications: AccountNotifications[],
) {
  return accountNotifications.reduce(
    (sum, account) =>
      sum + account.notifications.filter((n) => n.unread === true).length,
    0,
  );
}

/**
 * Tracks whether any detail lookup failed while enriching a list.
 */
export interface EnrichmentReport {
  failed: boolean;
}

interface EnrichedListEntry {
  key: string;
  notifications: GitifyNotification[];
}

/**
 * Last enriched list per account. A 304 answer with the same list and the
 * same settings reuses it, so an unchanged poll sends no detail requests.
 */
const enrichedListCache = new Map<string, EnrichedListEntry>();

function getEnrichedListAccountKey(account: Account): string {
  return `${account.hostname}\n${account.token}`;
}

function getEnrichedListKey(
  rawNotifications: RawGitHubNotification[],
  account: Account,
  settings: SettingsState,
): string {
  return JSON.stringify([
    settings,
    account.version ?? null,
    rawNotifications.map((raw) => [
      raw.id,
      raw.updated_at,
      raw.unread,
      raw.last_read_at ?? null,
    ]),
  ]);
}

function copyNotifications(
  notifications: GitifyNotification[],
  account: Account,
): GitifyNotification[] {
  return notifications.map((notification) => ({ ...notification, account }));
}

export function clearEnrichedNotificationCache(): void {
  enrichedListCache.clear();
}

function getNotifications(state: GitifyState) {
  return state.auth.accounts.map((account) => {
    return {
      account,
      notifications: listNotificationsForAuthenticatedUser(
        account,
        state.settings,
      ),
    };
  });
}

/**
 * Get all notifications for all accounts.
 *
 * @param state - The Gitify state.
 * @returns A promise that resolves to an array of account notifications.
 */
export async function getAllNotifications(
  state: GitifyState,
): Promise<AccountNotifications[]> {
  const accountNotifications: AccountNotifications[] = await Promise.all(
    getNotifications(state)
      .filter((response) => !!response)
      .map(async (accountNotifications) => {
        try {
          const response = await accountNotifications.notifications;
          const rawNotifications = response.data;
          const pollIntervalMs = getPollIntervalMs(response.headers);
          const sso = getGitHubSsoHeader(response.headers);
          const ssoHiddenOrganizationCount =
            sso?.type === 'partial-results'
              ? Math.max(sso.organizationIds.length, 1)
              : 0;

          if (ssoHiddenOrganizationCount > 0) {
            rendererLogWarn(
              'getAllNotifications',
              `notifications from ${ssoHiddenOrganizationCount} organization(s) were left out until the token is authorized for SAML SSO`,
            );
          }

          const { account } = accountNotifications;
          const accountKey = getEnrichedListAccountKey(account);
          const listKey = getEnrichedListKey(
            rawNotifications,
            account,
            state.settings,
          );
          const previous = enrichedListCache.get(accountKey);

          let notifications: GitifyNotification[];

          if (response.status === 304 && previous?.key === listKey) {
            notifications = copyNotifications(previous.notifications, account);
          } else {
            notifications = rawNotifications.map((raw) =>
              transformNotification(raw, account),
            );

            notifications = filterBaseNotifications(
              notifications,
              state.settings,
            );

            const report: EnrichmentReport = { failed: false };
            notifications = await enrichNotifications(
              notifications,
              state.settings,
              report,
            );

            if (report.failed) {
              enrichedListCache.delete(accountKey);
            } else {
              enrichedListCache.set(accountKey, {
                key: listKey,
                notifications: copyNotifications(notifications, account),
              });
            }
          }

          notifications = filterDetailedNotifications(
            notifications,
            state.settings,
          );

          return {
            account: accountNotifications.account,
            notifications: notifications,
            error: null,
            ssoHiddenOrganizationCount,
            pollIntervalMs,
          };
        } catch (err) {
          rendererLogError(
            'getAllNotifications',
            'error occurred while fetching account notifications',
            err,
          );

          return {
            account: accountNotifications.account,
            notifications: [],
            error: determineFailureType(
              err,
              accountNotifications.account.hostname,
            ),
          };
        }
      }),
  );

  // Set the order property for the notifications
  stabilizeNotificationsOrder(accountNotifications, state.settings);

  return accountNotifications;
}

export async function enrichNotifications(
  notifications: GitifyNotification[],
  settings: SettingsState,
  report?: EnrichmentReport,
): Promise<GitifyNotification[]> {
  if (!settings.detailedNotifications) {
    return notifications;
  }

  // Build and fetch merged details via client; returns per-notification results
  let mergedResults: Map<
    GitifyNotification,
    FetchMergedDetailsTemplateQuery['repository']
  > = new Map();
  try {
    mergedResults = await fetchNotificationDetailsForList(notifications);
  } catch (err) {
    if (report) {
      report.failed = true;
    }
    rendererLogError(
      'enrichNotifications',
      'Failed to fetch merged notification details',
      err,
    );
  }

  const enrichedNotifications = await Promise.all(
    notifications.map(async (notification: GitifyNotification) => {
      const fragment = mergedResults.get(notification);

      return enrichNotification(notification, settings, fragment, report);
    }),
  );
  return enrichedNotifications;
}

/**
 * Enrich a notification with additional details.
 *
 * @param notification - The notification to enrich.
 * @param settings - The settings to use for enrichment.
 * @returns The enriched notification.
 */
export async function enrichNotification(
  notification: GitifyNotification,
  settings: SettingsState,
  fetchedData?: unknown,
  report?: EnrichmentReport,
): Promise<GitifyNotification> {
  let additionalSubjectDetails: Partial<GitifySubject> = {};

  try {
    const handler = createNotificationHandler(notification);
    additionalSubjectDetails = await handler.enrich(
      notification,
      settings,
      fetchedData,
    );
  } catch (err) {
    if (report) {
      report.failed = true;
    }
    rendererLogError(
      'enrichNotification',
      'failed to enrich notification details for',
      err,
      notification,
    );

    rendererLogWarn(
      'enrichNotification',
      'Continuing with base notification details',
    );
  }

  return {
    ...notification,
    subject: {
      ...notification.subject,
      ...additionalSubjectDetails,
    },
  };
}

/**
 * Assign an order property to each notification to stabilize how they are displayed
 * during notification interaction events (mark as read, mark as done, etc.)
 *
 * @param accountNotifications
 * @param settings
 */
export function stabilizeNotificationsOrder(
  accountNotifications: AccountNotifications[],
  settings: SettingsState,
) {
  let orderIndex = 0;

  for (const account of accountNotifications) {
    const flattenedNotifications = getFlattenedNotificationsByRepo(
      account.notifications,
      settings,
    );

    for (const notification of flattenedNotifications) {
      notification.order = orderIndex++;
    }
  }
}
