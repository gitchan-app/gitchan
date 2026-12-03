import {
  mockMultipleAccountNotifications,
  mockSingleAccountNotifications,
} from '../../__mocks__/notifications-mocks';
import type { GitifyNotification, Reason } from '../../types';
import { getReasonDetails, REASON_TYPE_DETAILS } from '../reason';
import { notifyMascot } from './mascot';

/**
 * Derived from the app's own reason source so a new GitHub reason cannot be
 * added without also adding its mascot message.
 */
const ALL_REASONS = Object.keys(REASON_TYPE_DETAILS) as Reason[];

describe('renderer/utils/notifications/mascot.ts', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should do nothing when there are no notifications', () => {
    notifyMascot([]);

    expect(window.gitify.mascot.notify).not.toHaveBeenCalled();
  });

  it('should notify with the reason code for a single notification', () => {
    const notifications = mockSingleAccountNotifications[0].notifications;

    notifyMascot(notifications);

    expect(window.gitify.mascot.notify).toHaveBeenCalledTimes(1);
    expect(window.gitify.mascot.notify).toHaveBeenCalledWith(
      notifications[0].reason.code,
      expect.any(String),
    );
  });

  it('preserves the reason and adds the subject for a pull request', () => {
    const [notification] = mockSingleAccountNotifications[0].notifications;
    notifyMascot([
      {
        ...notification,
        subject: { ...notification.subject, type: 'PullRequest' },
      },
    ]);

    expect(window.gitify.mascot.notify).toHaveBeenCalledWith(
      notification.reason.code,
      expect.any(String),
      'PullRequest',
    );
  });

  it('should notify with a translated message for every known reason', () => {
    const [notification] = mockSingleAccountNotifications[0].notifications;

    for (const reason of ALL_REASONS) {
      (window.gitify.mascot.notify as jest.Mock).mockClear();

      notifyMascot([
        {
          ...notification,
          reason: { code: reason, ...getReasonDetails(reason) },
        } as GitifyNotification,
      ]);

      expect(window.gitify.mascot.notify).toHaveBeenCalledTimes(1);

      const [type, message] = (window.gitify.mascot.notify as jest.Mock).mock
        .calls[0];

      expect(type).toBe(reason);
      expect(message).not.toContain('mascot.messages.');
    }
  });

  it('should notify with the multiple type for more than one notification', () => {
    const notifications = mockMultipleAccountNotifications[0].notifications;

    notifyMascot(notifications);

    expect(window.gitify.mascot.notify).toHaveBeenCalledTimes(1);
    expect(window.gitify.mascot.notify).toHaveBeenCalledWith(
      'multiple',
      expect.stringContaining(String(notifications.length)),
    );
    expect(window.gitify.mascot.notify).not.toHaveBeenCalledWith(
      'multiple',
      expect.stringContaining('mascot.messages.'),
    );
  });
});
