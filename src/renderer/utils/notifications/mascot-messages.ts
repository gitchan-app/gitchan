import i18n from '../../i18n';
import type { Reason } from '../../types';

const FEW_THRESHOLD = 3;
const SOME_THRESHOLD = 10;

/**
 * Localised mascot bubble message for a single notification.
 *
 * Falls back to `mascot.messages.default` when the reason has no dedicated
 * message (for example a new GitHub reason we do not know about yet).
 */
export function getMascotMessage(reason: Reason): string {
  return i18n.t(`mascot.messages.${reason}`, {
    defaultValue: i18n.t('mascot.messages.default'),
  });
}

/**
 * Localised mascot bubble message for a batch of notifications.
 */
export function getMascotMultipleMessage(count: number): string {
  if (count <= FEW_THRESHOLD) {
    return i18n.t('mascot.messages.multipleFew', { count });
  }

  if (count <= SOME_THRESHOLD) {
    return i18n.t('mascot.messages.multipleSome', { count });
  }

  return i18n.t('mascot.messages.multipleMany', { count });
}
