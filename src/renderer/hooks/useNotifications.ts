import { useCallback, useMemo, useState } from 'react';

import type {
  Account,
  AccountNotifications,
  GitifyError,
  GitifyNotification,
  GitifyState,
  Status,
} from '../types';
import {
  ignoreNotificationThreadSubscription,
  markNotificationThreadAsDone,
  markNotificationThreadAsRead,
} from '../utils/api/client';
import {
  areAllAccountErrorsSame,
  doesAllAccountsHaveErrors,
} from '../utils/errors';
import { isMarkAsDoneFeatureSupported } from '../utils/features';
import { rendererLogError } from '../utils/logger';
import { notifyMascot } from '../utils/notifications/mascot';
import { raiseNativeNotification } from '../utils/notifications/native';
import {
  getAllNotifications,
  getNotificationCount,
  getUnreadNotificationCount,
} from '../utils/notifications/notifications';
import { removeNotificationsForAccount } from '../utils/notifications/remove';
import { raiseSoundNotificationByType } from '../utils/notifications/sound';
import { getNewNotifications } from '../utils/notifications/utils';

interface NotificationsState {
  status: Status;
  globalError: GitifyError;
  /** Longest polling interval any server asked for, or zero. */
  serverPollIntervalMs: number;

  notifications: AccountNotifications[];
  notificationCount: number;
  unreadNotificationCount: number;
  hasNotifications: boolean;
  hasUnreadNotifications: boolean;

  fetchNotifications: (state: GitifyState) => Promise<void>;
  removeAccountNotifications: (account: Account) => Promise<void>;

  markNotificationsAsRead: (
    state: GitifyState,
    notifications: GitifyNotification[],
  ) => Promise<void>;
  markNotificationsAsDone: (
    state: GitifyState,
    notifications: GitifyNotification[],
  ) => Promise<void>;
  unsubscribeNotification: (
    state: GitifyState,
    notification: GitifyNotification,
  ) => Promise<void>;
}

export const useNotifications = (): NotificationsState => {
  const [status, setStatus] = useState<Status>('success');
  const [globalError, setGlobalError] = useState<GitifyError>();
  const [serverPollIntervalMs, setServerPollIntervalMs] = useState(0);

  const [notifications, setNotifications] = useState<AccountNotifications[]>(
    [],
  );

  const notificationCount = getNotificationCount(notifications);

  const unreadNotificationCount = getUnreadNotificationCount(notifications);

  const hasNotifications = useMemo(
    () => notificationCount > 0,
    [notificationCount],
  );

  const hasUnreadNotifications = useMemo(
    () => unreadNotificationCount > 0,
    [unreadNotificationCount],
  );

  const removeAccountNotifications = useCallback(
    async (account: Account) => {
      setStatus('loading');

      const updatedNotifications = notifications.filter(
        (notification) => notification.account !== account,
      );

      setNotifications(updatedNotifications);

      setStatus('success');
    },
    [notifications],
  );

  const fetchNotifications = useCallback(
    async (state: GitifyState) => {
      setStatus('loading');
      setGlobalError(null);

      const previousNotifications = notifications;
      const fetchedNotifications = await getAllNotifications(state);
      setNotifications(fetchedNotifications);
      setServerPollIntervalMs(
        fetchedNotifications.reduce(
          (longest, account) => Math.max(longest, account.pollIntervalMs ?? 0),
          0,
        ),
      );

      // Set Global Error if all accounts have the same error
      const allAccountsHaveErrors =
        doesAllAccountsHaveErrors(fetchedNotifications);
      const allAccountErrorsAreSame =
        areAllAccountErrorsSame(fetchedNotifications);

      if (allAccountsHaveErrors) {
        const accountError = fetchedNotifications[0].error;
        setStatus('error');
        setGlobalError(allAccountErrorsAreSame ? accountError : null);
        return;
      }

      const diffNotifications = getNewNotifications(
        previousNotifications,
        fetchedNotifications,
      );

      if (diffNotifications.length > 0) {
        const notificationType = diffNotifications[0].reason.code;

        if (state.settings.playSound) {
          raiseSoundNotificationByType(
            state.settings.notificationVolume,
            notificationType,
          );
        }

        if (state.settings.showNotifications) {
          raiseNativeNotification(diffNotifications);
        }

        // The mascot speaking is its own channel, independent of the
        // system notification and sound settings.
        if (state.settings.mascotVisible) {
          notifyMascot(diffNotifications);
        }
      }

      setStatus('success');
    },
    [notifications],
  );

  const markNotificationsAsRead = useCallback(
    async (state: GitifyState, readNotifications: GitifyNotification[]) => {
      setStatus('loading');

      try {
        await Promise.all(
          readNotifications.map((notification) =>
            markNotificationThreadAsRead(
              notification.id,
              notification.account.hostname,
              notification.account.token,
            ),
          ),
        );

        const updatedNotifications = removeNotificationsForAccount(
          readNotifications[0].account,
          state.settings,
          readNotifications,
          notifications,
        );

        setNotifications(updatedNotifications);
      } catch (err) {
        rendererLogError(
          'markNotificationsAsRead',
          'Error occurred while marking notifications as read',
          err,
        );
      }

      setStatus('success');
    },
    [notifications],
  );

  const markNotificationsAsDone = useCallback(
    async (state: GitifyState, doneNotifications: GitifyNotification[]) => {
      if (!isMarkAsDoneFeatureSupported(doneNotifications[0].account)) {
        return;
      }

      setStatus('loading');

      try {
        await Promise.all(
          doneNotifications.map((notification) =>
            markNotificationThreadAsDone(
              notification.id,
              notification.account.hostname,
              notification.account.token,
            ),
          ),
        );

        const updatedNotifications = removeNotificationsForAccount(
          doneNotifications[0].account,
          state.settings,
          doneNotifications,
          notifications,
        );

        setNotifications(updatedNotifications);
      } catch (err) {
        rendererLogError(
          'markNotificationsAsDone',
          'Error occurred while marking notifications as done',
          err,
        );
      }

      setStatus('success');
    },
    [notifications],
  );

  const unsubscribeNotification = useCallback(
    async (state: GitifyState, notification: GitifyNotification) => {
      setStatus('loading');

      try {
        await ignoreNotificationThreadSubscription(
          notification.id,
          notification.account.hostname,
          notification.account.token,
        );

        if (state.settings.markAsDoneOnUnsubscribe) {
          await markNotificationsAsDone(state, [notification]);
        } else {
          await markNotificationsAsRead(state, [notification]);
        }
      } catch (err) {
        rendererLogError(
          'unsubscribeNotification',
          'Error occurred while unsubscribing from notification thread',
          err,
          notification,
        );
      }

      setStatus('success');
    },
    [markNotificationsAsRead, markNotificationsAsDone],
  );

  return {
    status,
    globalError,
    serverPollIntervalMs,

    notifications,
    notificationCount,
    unreadNotificationCount,
    hasNotifications,
    hasUnreadNotifications,

    fetchNotifications,
    removeAccountNotifications,

    markNotificationsAsRead,
    markNotificationsAsDone,
    unsubscribeNotification,
  };
};
