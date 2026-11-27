import { waitFor } from '@testing-library/react';

import {
  mockMultipleAccountNotifications,
  mockSingleAccountNotifications,
} from '../../__mocks__/notifications-mocks';
import i18n from '../../i18n';
import * as helpers from '../helpers';
import * as native from './native';

describe('renderer/utils/notifications/native.ts', () => {
  const mockHtmlUrl =
    mockSingleAccountNotifications[0].notifications[0].repository.htmlUrl;

  jest
    .spyOn(helpers, 'generateGitHubWebUrl')
    .mockImplementation(async () => mockHtmlUrl);

  afterEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
  });

  it('should raise a native notification for a single new notification', async () => {
    native.raiseNativeNotification(
      mockSingleAccountNotifications[0].notifications,
    );

    // wait for async native handling (generateGitHubWebUrl) to complete
    await waitFor(() =>
      expect(window.gitify.raiseNativeNotification).toHaveBeenCalledTimes(1),
    );

    expect(window.gitify.raiseNativeNotification).toHaveBeenCalledWith(
      expect.stringContaining(
        mockSingleAccountNotifications[0].notifications[0].repository.fullName,
      ),
      expect.stringContaining(
        mockSingleAccountNotifications[0].notifications[0].subject.title,
      ),
      expect.stringContaining(mockHtmlUrl),
    );
    expect(helpers.generateGitHubWebUrl).toHaveBeenCalledTimes(1);
    expect(window.gitify.mascot.notify).not.toHaveBeenCalled();
  });

  it('should raise a native notification for multiple new notifications', async () => {
    native.raiseNativeNotification(
      mockMultipleAccountNotifications[0].notifications,
    );

    await waitFor(() =>
      expect(window.gitify.raiseNativeNotification).toHaveBeenCalledTimes(1),
    );

    expect(window.gitify.raiseNativeNotification).toHaveBeenCalledWith(
      'GitChan',
      'You have 2 notifications',
      null,
    );
    expect(helpers.generateGitHubWebUrl).toHaveBeenCalledTimes(0);
    expect(window.gitify.mascot.notify).not.toHaveBeenCalled();
  });

  it('should localise the multiple notifications body', async () => {
    await i18n.changeLanguage('ko');

    native.raiseNativeNotification(
      mockMultipleAccountNotifications[0].notifications,
    );

    await waitFor(() =>
      expect(window.gitify.raiseNativeNotification).toHaveBeenCalledTimes(1),
    );

    expect(window.gitify.raiseNativeNotification).toHaveBeenCalledWith(
      'GitChan',
      '2개의 알림이 있습니다',
      null,
    );
  });
});
