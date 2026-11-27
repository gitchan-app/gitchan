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
    window.gitify.mascot.notify(reason, getMascotMessage(reason));
    return;
  }

  window.gitify.mascot.notify(
    'multiple',
    getMascotMultipleMessage(notifications.length),
  );
}
