import { APPLICATION } from '../../../shared/constants';

import i18n from '../../i18n';
import type { GitifyNotification } from '../../types';
import { generateGitHubWebUrl } from '../helpers';

export async function raiseNativeNotification(
  notifications: GitifyNotification[],
) {
  let title: string;
  let body: string;
  let url: string = null;

  if (notifications.length === 1) {
    const notification = notifications[0];
    title = window.gitify.platform.isWindows()
      ? ''
      : notification.repository.fullName;
    body = notification.subject.title;
    url = await generateGitHubWebUrl(notification);
  } else {
    title = APPLICATION.NAME;
    body = i18n.t('notifications.system.multipleNotifications', {
      count: notifications.length,
    });
  }

  return window.gitify.raiseNativeNotification(title, body, url);
}
