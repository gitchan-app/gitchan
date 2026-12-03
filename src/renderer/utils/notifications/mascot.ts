import type { GitifyNotification } from '../../types';
import { getMascotMessage, getMascotMultipleMessage } from './mascot-messages';

/**
 * Single entry point for making the mascot speak about new notifications.
 *
 * This is the only place in the renderer that calls `mascot.notify`, so the
 * bubble can never be overwritten by a competing raw message.
 */
export function notifyMascot(notifications: GitifyNotification[]): void {
  if (notifications.length === 0) {
    return;
  }

  if (notifications.length === 1) {
    const reason = notifications[0].reason.code;
    const message = getMascotMessage(reason);
    if (notifications[0].subject?.type === 'PullRequest') {
      window.gitify.mascot.notify(reason, message, 'PullRequest');
    } else {
      window.gitify.mascot.notify(reason, message);
    }
    return;
  }

  window.gitify.mascot.notify(
    'multiple',
    getMascotMultipleMessage(notifications.length),
  );
}
